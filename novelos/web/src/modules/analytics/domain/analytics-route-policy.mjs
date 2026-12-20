export function shouldTrackProjectOpen(previous, projectId, consentRevision) {
  return (
    !previous ||
    previous.projectId !== projectId ||
    previous.consentRevision !== consentRevision
  );
}
