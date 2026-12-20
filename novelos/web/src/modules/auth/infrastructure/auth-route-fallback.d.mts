export function requestWithNotFoundFallback<T>(
  request: (path: string) => Promise<T>,
  preferredPath: string,
  legacyPath: string,
): Promise<T>;
