export interface ContentSecurityPolicyOptions {
  apiBaseUrl?: string;
  supabaseUrl?: string;
  production?: boolean;
}

export function buildContentSecurityPolicy(
  options?: ContentSecurityPolicyOptions,
): string;

