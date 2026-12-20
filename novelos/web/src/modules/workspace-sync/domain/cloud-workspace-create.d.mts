export interface CloudWorkspaceCreateOptions {
  name: string;
  slug: string;
  localWorkspaceId?: string;
  localWorkspaceName?: string;
}

export interface CloudWorkspaceCreateInput {
  name: string;
  slug: string;
  syncId?: string;
}

export interface CloudWorkspaceSlugValidation {
  normalizedSlug: string;
  valid: boolean;
  reason: "INVALID" | "TAKEN" | null;
}

export function buildCloudWorkspaceCreateInput(
  options: CloudWorkspaceCreateOptions,
): CloudWorkspaceCreateInput;

export function validateCloudWorkspaceSlug(
  slug: string,
  existingSlugs: readonly string[],
): CloudWorkspaceSlugValidation;
