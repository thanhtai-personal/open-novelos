export function isCorsOriginAllowed(input: {
  allowedOrigins: ReadonlySet<string>;
  isProduction: boolean;
  origin: string | undefined;
}): boolean {
  const { allowedOrigins, isProduction, origin } = input;
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  if (isProduction) return false;
  return allowedOrigins.size === 0 || allowedOrigins.has('*');
}
