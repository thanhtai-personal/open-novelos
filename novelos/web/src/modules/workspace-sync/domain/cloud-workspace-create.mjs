export function buildCloudWorkspaceCreateInput({
  name,
  slug,
  localWorkspaceId,
  localWorkspaceName,
}) {
  const input = {
    name: name.trim() || localWorkspaceName?.trim() || "Cloud Workspace",
    slug: normalizeCloudWorkspaceSlug(slug),
  };

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(localWorkspaceId ?? "")
    ? { ...input, syncId: localWorkspaceId }
    : input;
}

export function validateCloudWorkspaceSlug(slug, existingSlugs) {
  const normalizedSlug = normalizeCloudWorkspaceSlug(slug);
  if (!normalizedSlug) {
    return { normalizedSlug, valid: false, reason: "INVALID" };
  }

  const taken = existingSlugs.some(
    (existingSlug) => normalizeCloudWorkspaceSlug(existingSlug) === normalizedSlug,
  );
  return taken
    ? { normalizedSlug, valid: false, reason: "TAKEN" }
    : { normalizedSlug, valid: true, reason: null };
}

function normalizeCloudWorkspaceSlug(slug) {
  return slug
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/đ/giu, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 180)
    .replace(/-$/u, "");
}
