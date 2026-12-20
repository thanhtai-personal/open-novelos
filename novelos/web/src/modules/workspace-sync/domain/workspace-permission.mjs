export async function ensureDirectoryReadWritePermission(handle, request = true) {
  const descriptor = { mode: "readwrite" };
  if (handle.queryPermission) {
    const current = await handle.queryPermission(descriptor);
    if (current === "granted") return true;
    if (!request) return false;
  }
  if (request && handle.requestPermission) {
    return (await handle.requestPermission(descriptor)) === "granted";
  }
  return false;
}
