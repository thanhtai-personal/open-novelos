function isNotFoundError(error) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 404
  );
}

export async function requestWithNotFoundFallback(
  request,
  preferredPath,
  legacyPath,
) {
  try {
    return await request(preferredPath);
  } catch (error) {
    if (!isNotFoundError(error)) throw error;
    return request(legacyPath);
  }
}
