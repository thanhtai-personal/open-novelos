export async function transferAiCredentialToCloud({ apiKey, saveCloud, clearLocal }) {
  const normalizedKey = String(apiKey ?? "").trim();
  if (!normalizedKey) return "empty";
  try {
    await saveCloud(normalizedKey);
  } catch {
    return "failed";
  }
  try {
    await clearLocal();
  } catch {
    return "cloud-saved-local-retained";
  }
  return "migrated";
}
