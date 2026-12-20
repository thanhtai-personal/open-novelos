/** A public story is controlled by stories.is_public. Lifecycle status is intentionally independent. */
export function isPublicStory(isPublic: boolean | null | undefined): boolean {
  return isPublic === true;
}

export function canPreviewUnpublished(role: string | undefined): boolean {
  return role === 'editor' || role === 'admin';
}
