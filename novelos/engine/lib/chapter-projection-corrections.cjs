const FIELDS = new Set(['cultivation', 'location', 'condition', 'currentActivity', 'goal', 'stateSummary']);
const clean = (value) => String(value ?? '').trim();

function groupAuthorProjectionCorrectionsByChapter(document) {
  const grouped = new Map();
  for (const revision of Array.isArray(document?.revisions) ? document.revisions : []) {
    const chapter = Number(revision?.chapter);
    if (!Number.isInteger(chapter) || chapter < 1) continue;
    const current = grouped.get(chapter) ?? { revisions: [] };
    current.revisions.push(revision);
    grouped.set(chapter, current);
  }
  return grouped;
}

function appendAuthorProjectionCorrection(document, input, now = () => new Date().toISOString()) {
  const chapter = Number(input?.chapter);
  const characterId = clean(input?.characterId);
  const characterSourcePath = clean(input?.characterSourcePath);
  const sourceHash = clean(input?.sourceHash);
  if (!Number.isInteger(chapter) || chapter < 1 || !characterId || !characterSourcePath || !sourceHash) {
    throw new Error('Correction requires a chapter, character ID, profile source and manuscript source hash.');
  }
  if (Object.keys(input?.patch ?? {}).some((field) => !FIELDS.has(field))) {
    throw new Error('Correction contains an unsupported character state field.');
  }
  const patch = Object.fromEntries(Object.entries(input?.patch ?? {})
    .filter(([key, value]) => FIELDS.has(key) && (value === null || typeof value === 'string'))
    .map(([key, value]) => [key, value === null ? null : clean(value)]));
  if (!Object.keys(patch).length) throw new Error('Correction must change at least one character state field.');
  const revisions = Array.isArray(document?.revisions) ? document.revisions : [];
  const prior = revisions.filter((row) => Number(row?.chapter) === chapter && clean(row?.characterId) === characterId)
    .sort((left, right) => Number(right.revision) - Number(left.revision))[0];
  const expectedRevision = Number(input?.expectedRevision ?? 0);
  if (!Number.isInteger(expectedRevision) || expectedRevision !== Number(prior?.revision ?? 0)) {
    throw new Error('Projection correction changed since it was opened. Reload before saving.');
  }
  const revision = expectedRevision + 1;
  const cumulativePatch = {
    ...(prior && clean(prior.sourceHash) === sourceHash
      && clean(prior.characterSourcePath) === characterSourcePath ? prior.patch : {}),
    ...patch,
  };
  const entry = {
    id: `chapter-${String(chapter).padStart(4, '0')}::${characterId}::revision-${revision}`,
    chapter,
    characterId,
    characterSourcePath,
    sourceHash,
    revision,
    patch: cumulativePatch,
    note: clean(input?.note),
    authorId: clean(input?.authorId) || 'local-author',
    updatedAt: now(),
  };
  return { schemaVersion: '1.0', revisions: [...revisions, entry] };
}

function applyAuthorProjectionCorrections({ chapter, sourceHash, projections, characters, projectionStatus, document }) {
  const latest = new Map();
  for (const row of Array.isArray(document?.revisions) ? document.revisions : []) {
    if (Number(row?.chapter) !== chapter || !clean(row?.characterId)) continue;
    const previous = latest.get(clean(row.characterId));
    if (!previous || Number(row.revision) > Number(previous.revision)) latest.set(clean(row.characterId), row);
  }
  const nextCharacters = { ...characters };
  const unresolvedCorrections = [];
  const applied = new Set();
  const nextProjections = projections.map((projection) => {
    const correction = latest.get(clean(projection.characterId))
      ?? [...latest.values()].find((row) => clean(row.characterSourcePath)
        && clean(row.characterSourcePath) === clean(projection.characterSourcePath));
    if (!correction) {
      if (projection.reviewStatus !== 'author_confirmed' || Number(projection.correctionRevision ?? 0) < 1) {
        return projection;
      }
      unresolvedCorrections.push(clean(projection.canonicalName) || clean(projection.name) || clean(projection.characterId));
      return { ...projection, stale: true };
    }
    applied.add(clean(correction.characterId));
    if (clean(correction.sourceHash) !== sourceHash
      || clean(correction.characterSourcePath) !== clean(projection.characterSourcePath)) {
      unresolvedCorrections.push(clean(projection.canonicalName) || clean(projection.name) || clean(projection.characterId));
      return { ...projection, stale: true };
    }
    const stateAfterChapter = { ...(projection.stateAfterChapter ?? {}) };
    for (const [field, value] of Object.entries(correction.patch ?? {})) {
      if (!FIELDS.has(field)) continue;
      if (value === null || value === '') delete stateAfterChapter[field];
      else if (typeof value === 'string') stateAfterChapter[field] = value;
    }
    const name = clean(projection.canonicalName) || clean(projection.name);
    if (name) nextCharacters[name] = { ...(nextCharacters[name] ?? {}), ...stateAfterChapter };
    if (name) for (const [field, value] of Object.entries(correction.patch ?? {})) {
      if (FIELDS.has(field) && (value === null || value === '')) delete nextCharacters[name][field];
    }
    return {
      ...projection,
      stateAfterChapter,
      changedFields: [...new Set([...(projection.changedFields ?? []), ...Object.keys(correction.patch ?? {})])],
      derivedFrom: 'author',
      reviewStatus: 'author_confirmed',
      correctionRevision: Number(correction.revision),
      correctionSource: '.novelos/state/timeline/chapter-projection-corrections.json',
    };
  });
  for (const [characterId, correction] of latest) {
    if (!applied.has(characterId)) unresolvedCorrections.push(clean(correction.characterSourcePath) || characterId);
  }
  return {
    projections: nextProjections,
    characters: nextCharacters,
    projectionStatus: unresolvedCorrections.length && projectionStatus === 'current' ? 'stale' : projectionStatus,
    unresolvedCorrections,
  };
}

module.exports = { appendAuthorProjectionCorrection, applyAuthorProjectionCorrections,
  groupAuthorProjectionCorrectionsByChapter };
