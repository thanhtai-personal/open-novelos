import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminGptKey } from "@/modules/auth/domain/admin-gpt.types";
import { adminGptService } from "@/modules/auth/services/admin-gpt.service";

export function useAdminGptSettings(enabled: boolean) {
  const [keys, setKeys] = useState<AdminGptKey[]>([]);
  // A raw credential is ephemeral component state: never persist it or fetch it again.
  const [createdKey, setCreatedKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++loadSequence.current;
    try {
      const result = await adminGptService.listKeys();
      if (requestId === loadSequence.current) setKeys(result);
    } catch (cause) {
      if (requestId === loadSequence.current) {
        setError(cause instanceof Error ? cause.message : "ADMIN_GPT_KEYS_LOAD_FAILED");
      }
    }
  }, [enabled]);

  useEffect(() => {
    if (enabled) {
      void load();
    } else {
      // Discard one-time credentials and listings if the account loses admin access.
      setCreatedKey("");
      setKeys([]);
      setError("");
    }
    return () => { loadSequence.current += 1; };
  }, [enabled, load]);

  async function runAction(action: () => Promise<void>) {
    if (!enabled || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ADMIN_GPT_ACTION_FAILED");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function create() {
    await runAction(async () => {
      setCreatedKey("");
      const value = await adminGptService.createKey();
      setCreatedKey(value.apiKey);
      await load();
    });
  }

  async function revoke(id: string) {
    await runAction(async () => {
      await adminGptService.revokeKey(id);
      await load();
    });
  }

  async function downloadPrivateArtifact(id: string, filename: string) {
    await runAction(async () => {
      const blob = await adminGptService.privateArtifact(id);
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
      } finally {
        URL.revokeObjectURL(url);
      }
    });
  }

  return {
    keys,
    createdKey,
    busy,
    error,
    create,
    revoke,
    dismissCreatedKey: () => setCreatedKey(""),
    downloadPrivateArtifact,
  };
}
