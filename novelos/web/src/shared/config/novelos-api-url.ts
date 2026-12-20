const LOCAL_NOVELOS_API_BASE_URL = "http://localhost:3056";
const API_V1_PATH = "/api/v1";

export function resolveNovelOsApiBaseUrl(configured?: string): string {
  const normalized = (configured?.trim() || LOCAL_NOVELOS_API_BASE_URL).replace(
    /\/+$/u,
    "",
  );

  return normalized.endsWith(API_V1_PATH)
    ? normalized.slice(0, -API_V1_PATH.length)
    : normalized;
}

export function resolveNovelOsApiV1Url(configured?: string): string {
  return `${resolveNovelOsApiBaseUrl(configured)}${API_V1_PATH}`;
}

export function novelOsApiV1Url(): string {
  return resolveNovelOsApiV1Url(
    import.meta.env.VITE_NOVELOS_API_BASE_URL,
  );
}
