const LOCAL_MARKER = '<<<<<<< LOCAL';
const MID_MARKER = '=======';
const CLOUD_MARKER = '>>>>>>> CLOUD';

export function createThreeWayMerge(baseContent, localContent, cloudContent) {
  const base = normalize(baseContent);
  const local = normalize(localContent);
  const cloud = normalize(cloudContent);

  if (local === cloud) return result(local, false);
  if (base && local === base) return result(cloud, false);
  if (base && cloud === base) return result(local, false);

  const baseDoc = splitMarkdown(base);
  const localDoc = splitMarkdown(local);
  const cloudDoc = splitMarkdown(cloud);
  const keys = orderedKeys(baseDoc, localDoc, cloudDoc);
  const merged = [];
  let hasConflict = false;

  for (const key of keys) {
    const baseBlock = baseDoc.blocks.get(key);
    const localBlock = localDoc.blocks.get(key);
    const cloudBlock = cloudDoc.blocks.get(key);
    const block = mergeBlock(baseBlock, localBlock, cloudBlock);
    if (block.hasConflict) hasConflict = true;
    if (block.content) merged.push(block.content);
  }

  return result(merged.join('\n\n').trim(), hasConflict);
}

export function containsMergeConflictMarkers(content) {
  return (
    String(content).includes(LOCAL_MARKER) ||
    String(content).includes(MID_MARKER) ||
    String(content).includes(CLOUD_MARKER)
  );
}

function mergeBlock(base, local, cloud) {
  if (local === cloud) return result(local ?? '', false);
  if (base !== undefined && local === base) return result(cloud ?? '', false);
  if (base !== undefined && cloud === base) return result(local ?? '', false);

  if (base === undefined) {
    if (local === undefined) return result(cloud ?? '', false);
    if (cloud === undefined) return result(local, false);
  }

  if (local === undefined && cloud === undefined) return result('', false);

  // Deletion on one side plus an independent edit on the other is destructive
  // and must remain visible for the author to decide.
  return result(
    [
      LOCAL_MARKER,
      local ?? '',
      MID_MARKER,
      cloud ?? '',
      CLOUD_MARKER,
    ].join('\n'),
    true,
  );
}

function splitMarkdown(content) {
  const blocks = new Map();
  const order = [];
  if (!content) return { blocks, order };

  const lines = content.split('\n');
  let key = '__preamble__';
  let headingCount = new Map();
  let current = [];

  const flush = () => {
    const value = current.join('\n').trim();
    if (value || key !== '__preamble__') {
      blocks.set(key, value);
      order.push(key);
    }
    current = [];
  };

  for (const line of lines) {
    const match = /^(#{1,6})\s+(.+)$/u.exec(line);
    if (match) {
      flush();
      const normalizedHeading = `${match[1].length}:${match[2]
        .trim()
        .toLocaleLowerCase()}`;
      const index = headingCount.get(normalizedHeading) ?? 0;
      headingCount.set(normalizedHeading, index + 1);
      key = `${normalizedHeading}#${index}`;
    }
    current.push(line);
  }
  flush();
  return { blocks, order };
}

function orderedKeys(...docs) {
  const output = [];
  const seen = new Set();
  for (const doc of docs) {
    for (const key of doc.order) {
      if (seen.has(key)) continue;
      seen.add(key);
      output.push(key);
    }
  }
  return output;
}

function normalize(value) {
  return String(value ?? '').replace(/\r\n?/gu, '\n').replace(/\s+$/u, '');
}

function result(content, hasConflict) {
  return { mergedContent: content, hasUnresolvedMarkers: hasConflict };
}
