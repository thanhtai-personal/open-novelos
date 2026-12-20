import { useState } from "react";

export function useWorkspaceSyncUiState() {
  const [cloudName, setCloudName] = useState("");
  const [cloudSlug, setCloudSlug] = useState("");
  const [claimRef, setClaimRef] = useState("");
  const [claimOwnerUserId, setClaimOwnerUserId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function runBusy<T>(
    label: string,
    action: () => Promise<T>,
  ): Promise<T | null> {
    setBusy(label);
    setError("");
    try {
      return await action();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Workspace sync thất bại.",
      );
      return null;
    } finally {
      setBusy("");
    }
  }

  return {
    busy,
    error,
    setError,
    runBusy,
    form: {
      cloudName,
      cloudSlug,
      claimRef,
      claimOwnerUserId,
      setCloudName,
      setCloudSlug,
      setClaimRef,
      setClaimOwnerUserId,
    },
  };
}
