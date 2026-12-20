export function addNonceToContentSecurityPolicy(
  policy: string,
  nonce: string,
): string;

export function addNonceToInlineScripts(html: string, nonce: string): string;

export function addCspNonceMeta(html: string, nonce: string): string;
