export function buildCloudWorkspaceView(snapshot) {
  const records = snapshot.records
    .filter((record) => !record.deleted)
    .toSorted((left, right) => left.sourceRef.localeCompare(right.sourceRef, "vi"));
  const chapterRawRecords = (snapshot.chapterRawRecords ?? [])
    .filter((record) => !record.deleted && record.subtype === "CHAPTER"
      && record.versionKind === "RAW" && record.status === "RAW")
    .toSorted((left, right) => left.sourceRef.localeCompare(right.sourceRef, "vi"));
  const chapterApprovedRecords = (snapshot.chapterApprovedRecords ?? [])
    .filter((record) => !record.deleted && record.subtype === "CHAPTER"
      && record.versionKind === "APPROVED" && record.status === "APPROVED")
    .toSorted((left, right) => left.sourceRef.localeCompare(right.sourceRef, "vi"));
  const counts = new Map();
  for (const record of records) {
    counts.set(record.recordType, (counts.get(record.recordType) ?? 0) + 1);
  }

  return {
    project: snapshot.project,
    records,
    chapterRawRecords,
    chapterApprovedRecords,
    totalRecords: records.length,
    groups: [...counts.entries()]
      .map(([recordType, count]) => ({ recordType, count }))
      .toSorted((left, right) => left.recordType.localeCompare(right.recordType)),
  };
}

export function selectCloudWorkspaceRecord(records, syncId) {
  return records.find((record) => record.syncId === syncId) ?? null;
}
