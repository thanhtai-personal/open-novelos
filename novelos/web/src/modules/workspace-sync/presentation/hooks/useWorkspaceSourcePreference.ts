import { useEffect, useState } from "react";
import {
  DEFAULT_WORKSPACE_SOURCE_PREFERENCE,
} from "@/modules/workspace-sync/domain/workspace-source-policy.mjs";

export type WorkspaceSourcePreference = "local" | "cloud";

const STORAGE_PREFIX = "novelos.author.workspace-source.";

export function useWorkspaceSourcePreference(
  userId: string | null,
  projectId: string | null = null,
) {
  const preferenceKey = buildPreferenceKey(userId, projectId);
  const [selection, setSelection] = useState<{
    key: string;
    preference: WorkspaceSourcePreference;
  } | null>(null);
  const preference = selection?.key === preferenceKey
    ? selection.preference
    : readPreference(preferenceKey);

  useEffect(() => {
    if (!preferenceKey || typeof window === "undefined") return;

    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || event.key !== preferenceKey) return;
      setSelection({
        key: preferenceKey,
        preference: storedPreference(event.newValue),
      });
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [preferenceKey]);

  function setPreference(next: WorkspaceSourcePreference) {
    if (preferenceKey) {
      setSelection({ key: preferenceKey, preference: next });
    }
    if (!preferenceKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(preferenceKey, next);
    } catch {
      // Preference persistence is optional and must not block workspace access.
    }
  }

  return { preference, setPreference };
}

export function readWorkspaceSourcePreference(
  userId: string,
  projectId: string,
): WorkspaceSourcePreference {
  return readPreference(buildPreferenceKey(userId, projectId));
}

function buildPreferenceKey(
  userId: string | null,
  projectId: string | null,
): string | null {
  if (!userId || !projectId) return null;
  return `${STORAGE_PREFIX}${userId}.${projectId}`;
}

function readPreference(key: string | null): WorkspaceSourcePreference {
  if (!key || typeof window === "undefined") {
    return DEFAULT_WORKSPACE_SOURCE_PREFERENCE;
  }
  try {
    return storedPreference(window.localStorage.getItem(key));
  } catch {
    return DEFAULT_WORKSPACE_SOURCE_PREFERENCE;
  }
}

function storedPreference(value: string | null): WorkspaceSourcePreference {
  if (value === "local" || value === "cloud") return value;
  return DEFAULT_WORKSPACE_SOURCE_PREFERENCE;
}
