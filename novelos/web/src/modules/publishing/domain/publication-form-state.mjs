export function isPublicationFormLoading({
  settingsPending,
  usesLocalSnapshot,
  localSnapshotPending,
}) {
  return Boolean(settingsPending || (usesLocalSnapshot && localSnapshotPending));
}
