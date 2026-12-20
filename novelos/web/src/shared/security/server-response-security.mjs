const SAFE_NONCE_PATTERN = /^[A-Za-z0-9_-]+$/u;

function assertSafeNonce(nonce) {
  if (typeof nonce !== "string" || !SAFE_NONCE_PATTERN.test(nonce)) {
    throw new TypeError("CSP nonce must be a non-empty base64url-safe string");
  }
}

export function addNonceToContentSecurityPolicy(policy, nonce) {
  assertSafeNonce(nonce);
  if (typeof policy !== "string" || !policy.trim()) return policy;

  const nonceSource = `'nonce-${nonce}'`;
  return policy
    .split(";")
    .map((directive) => directive.trim())
    .map((directive) => {
      if (!directive.toLowerCase().startsWith("script-src ")) return directive;
      if (directive.includes(nonceSource)) return directive;
      return directive.replace(/^script-src\s+/iu, `script-src ${nonceSource} `);
    })
    .join("; ");
}

export function addNonceToInlineScripts(html, nonce) {
  assertSafeNonce(nonce);
  if (typeof html !== "string" || !html) return html;

  return html.replace(/<script(?=[\s>])([^>]*)>/giu, (tag, attributes) => {
    if (/\bsrc\s*=/iu.test(attributes) || /\bnonce\s*=/iu.test(attributes)) {
      return tag;
    }
    return `<script nonce="${nonce}"${attributes}>`;
  });
}

export function addCspNonceMeta(html, nonce) {
  assertSafeNonce(nonce);
  if (typeof html !== "string" || !html) return html;
  if (/<meta\b[^>]*\bproperty=["']csp-nonce["']/iu.test(html)) return html;

  const meta = `<meta property="csp-nonce" content="${nonce}">`;
  return html.replace(/<\/head>/iu, `${meta}</head>`);
}
