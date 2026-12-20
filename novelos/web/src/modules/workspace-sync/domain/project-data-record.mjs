const PROJECT_DATA_PATHS = [
  {
    pattern: /^\.novelos\/plans\/scenes\/chapter-(\d{4,6})\.json$/iu,
    subtype: (match) => "SCENE_PLAN",
    title: (match) => `Scene plan · Chapter ${Number(match[1])}`,
  },
  {
    pattern: /^\.novelos\/plans\/chapter-list\/draft\.json$/iu,
    subtype: () => "CHAPTER_LIST_DRAFT",
    title: () => "Chapter list draft",
  },
  {
    pattern: /^\.novelos\/plans\/chapter-list\/ready\/chapter-list-ready-(\d+)\.json$/iu,
    subtype: () => "CHAPTER_LIST_READY",
    title: (match) => `Chapter list ready ${Number(match[1])}`,
  },
  {
    pattern: /^\.novelos\/plans\/chapters\/(?:chapter-)?(\d{1,6})\.(approved|proposal)\.json$/iu,
    subtype: (match) => `CHAPTER_PLAN_${match[2].toUpperCase()}`,
    title: (match) => `Chapter ${Number(match[1])} plan ${match[2]}`,
  },
  {
    pattern: /^\.novelos\/config\/novel-os\.json$/iu,
    subtype: () => "PROJECT_SETTINGS",
    title: () => "Project settings",
  },
  {
    pattern: /^\.novelos\/state\/characters\/characters\.json$/iu,
    subtype: () => "CHARACTER_STATE",
    title: () => "Derived character state",
  },
  {
    pattern: /^\.novelos\/state\/timeline\/timeline\.json$/iu,
    subtype: () => "TIMELINE_STATE",
    title: () => "Derived timeline state",
  },
  {
    pattern: /^\.novelos\/state\/timeline\/chapter-state-timeline\.json$/iu,
    subtype: () => "CHAPTER_STATE_TIMELINE",
    title: () => "Derived chapter state timeline",
  },
  {
    pattern: /^\.novelos\/state\/timeline\/chapter-projection-corrections\.json$/iu,
    subtype: () => "CHAPTER_PROJECTION_CORRECTIONS",
    title: () => "Author chapter projection corrections",
  },
];

export async function parseLocalProjectDataRecord(sourceRef, sourceContent, forcedSyncId) {
  const normalizedPath = String(sourceRef ?? "").replaceAll("\\", "/");
  const matchRule = PROJECT_DATA_PATHS
    .map((rule) => ({ rule, match: rule.pattern.exec(normalizedPath) }))
    .find((row) => row.match);
  if (!matchRule) return null;

  let contentJson;
  try {
    contentJson = JSON.parse(String(sourceContent ?? ""));
  } catch {
    throw new Error(`PROJECT_DATA_JSON_INVALID: ${normalizedPath}`);
  }
  if (!contentJson || typeof contentJson !== "object" || Array.isArray(contentJson)) {
    throw new Error(`PROJECT_DATA_JSON_INVALID: ${normalizedPath}`);
  }

  const syncId = forcedSyncId || await deterministicSyncId(normalizedPath);
  const originalContent = String(sourceContent ?? "");
  const record = {
    syncId,
    recordType: "PROJECT_DATA",
    subtype: matchRule.rule.subtype(matchRule.match),
    title: matchRule.rule.title(matchRule.match),
    sourceRef: normalizedPath,
    status: "SYNC_STATE",
    contentMd: originalContent,
    contentJson,
    localPath: normalizedPath,
  };
  const { hashSyncRecord } = await import("../../../../../shared/story-markdown/sync-record.mjs");
  record.contentHash = await hashSyncRecord(record);
  return record;
}


/**
 * Validate Cloud project data against its original sync metadata. Local parsing
 * reconstructs a default title/status, which need not match the Cloud record
 * that was hashed. Never write data unless its structured content matches the
 * Cloud's committed content hash.
 */
export async function parseCloudProjectDataForLocalWrite(targetPath, cloudRecord) {
  const { hashSyncRecord } = await import("../../../../../shared/story-markdown/sync-record.mjs");
  const candidates = [cloudRecord.contentMd];
  if (cloudRecord.contentJson && typeof cloudRecord.contentJson === "object"
    && !Array.isArray(cloudRecord.contentJson)) {
    candidates.push(JSON.stringify(cloudRecord.contentJson, null, 2) + "\n");
  }

  for (const content of candidates) {
    if (typeof content !== "string") continue;
    try {
      const parsed = await parseLocalProjectDataRecord(targetPath, content, cloudRecord.syncId);
      if (!parsed || parsed.subtype !== cloudRecord.subtype) continue;
      const hash = await hashSyncRecord({ ...cloudRecord, contentJson: parsed.contentJson });
      if (hash === cloudRecord.contentHash) return { content, parsed };
    } catch {
      // An invalid text mirror may be recovered from trusted structured JSON.
    }
  }
  throw new Error(`PROJECT_DATA_SYNC_CONTENT_INVALID: ${targetPath}`);
}

export function isProjectDataRecord(record) {
  return record?.recordType === "PROJECT_DATA"
    && PROJECT_DATA_PATHS.some(({ pattern }) => pattern.test(String(record.sourceRef ?? "").replaceAll("\\", "/")));
}

async function deterministicSyncId(sourceRef) {
  const normalized = sourceRef.toLocaleLowerCase("en-US");
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`novelos-project-data:${normalized}`),
  );
  const bytes = new Uint8Array(digest).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => `${JSON.stringify(key)}:${stableStringify(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
