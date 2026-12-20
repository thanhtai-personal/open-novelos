export function splitBulkReviewRows(rows = []) {
  const eligible = [];
  const stale = [];
  const other = [];
  for (const row of rows) {
    if (row?.status !== "PENDING_REVIEW") {
      other.push(row);
      continue;
    }

    eligible.push(row);
    if (row.stale) stale.push(row);
  }
  return { eligible, stale, other };
}
