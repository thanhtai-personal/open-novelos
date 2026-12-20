import { useCallback, useEffect, useState } from "react";
import type {
  NotionConnectionStatus,
  NotionPageReference,
  NotionProjectBinding,
  NotionSyncDirection,
  NotionSyncPreview,
  NotionSyncResult,
} from "@/modules/notion-sync/domain/notion-sync.types";
import {
  disconnectNotion,
  getNotionBinding,
  getNotionConnection,
  listNotionCloudProjects,
  listNotionPages,
  saveNotionBinding,
  startNotionConnection,
} from "@/modules/notion-sync/services/notion-sync.service";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { getWorkspaceStorageSyncAdapter } from "@/modules/storage-providers/services/workspace-storage-provider-registry";

const cloudNotionSync = getWorkspaceStorageSyncAdapter("cloud-notion");

export function useNotionSyncSettings(requestedProjectId?: string) {
  const [connection, setConnection] = useState<NotionConnectionStatus | null>(null);
  const [projects, setProjects] = useState<CloudWorkspaceSummary[]>([]);
  const [pages, setPages] = useState<NotionPageReference[]>([]);
  const [projectId, setProjectId] = useState("");
  const [pageId, setPageId] = useState("");
  const [binding, setBinding] = useState<NotionProjectBinding | null>(null);
  const [direction, setDirection] = useState<NotionSyncDirection>("CLOUD_TO_NOTION");
  const [preview, setPreview] = useState<NotionSyncPreview | null>(null);
  const [result, setResult] = useState<NotionSyncResult | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<"connected" | "denied" | "">("");

  const load = useCallback(async () => {
    setBusy("load");
    setError("");
    try {
      const [nextConnection, nextProjects] = await Promise.all([
        getNotionConnection(),
        listNotionCloudProjects(),
      ]);
      setConnection(nextConnection);
      setProjects(nextProjects);
      setProjectId((current) =>
        nextProjects.find((project) => project.id === requestedProjectId)?.id ||
        (nextProjects.some((project) => project.id === current)
          ? current
          : nextProjects[0]?.id || ""),
      );
      setPages(nextConnection.connected ? await listNotionPages() : []);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }, [requestedProjectId]);

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("notion");
    if (status === "connected" || status === "denied") setNotice(status);
    void load();
  }, [load]);

  useEffect(() => {
    if (!projectId || !connection?.connected) {
      setBinding(null);
      return;
    }
    let active = true;
    void getNotionBinding(projectId)
      .then((response) => {
        if (!active) return;
        setBinding(response.binding);
        setPageId(response.binding?.pageId ?? "");
      })
      .catch((cause) => active && setError(errorText(cause)));
    return () => {
      active = false;
    };
  }, [connection?.connected, projectId]);

  async function connect() {
    setBusy("connect");
    setError("");
    try {
      const response = await startNotionConnection();
      window.location.assign(response.authorizationUrl);
    } catch (cause) {
      setError(errorText(cause));
      setBusy("");
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try {
      await disconnectNotion();
      setBinding(null);
      setPages([]);
      await load();
    } catch (cause) {
      setError(errorText(cause));
      setBusy("");
    }
  }

  async function bind() {
    if (!projectId || !pageId) return;
    const page = pages.find((item) => item.id === pageId);
    if (!page) {
      setError("NOTION_PAGE_NOT_AVAILABLE");
      return;
    }
    if (binding && binding.pageId !== pageId && !window.confirm(
      "Đổi trang gốc sẽ tạo sync base mới cho project. Tiếp tục?",
    )) return;
    setBusy("bind");
    setError("");
    setPreview(null);
    setResult(null);
    try {
      const response = await saveNotionBinding(projectId, { pageId, pageTitle: page.title });
      setBinding(response.binding);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  async function inspect(nextDirection = direction) {
    if (!projectId) return;
    setDirection(nextDirection);
    setBusy(`preview:${nextDirection}`);
    setError("");
    setResult(null);
    try {
      setPreview(await cloudNotionSync.preview({ projectId, direction: nextDirection }));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  async function synchronize() {
    if (!projectId || !preview) return;
    setBusy("sync");
    setError("");
    try {
      const next = await cloudNotionSync.execute({ projectId, preview });
      setResult(next);
      setPreview(null);
      setBinding((await getNotionBinding(projectId)).binding);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  function selectProject(value: string) {
    setProjectId(value);
    setBinding(null);
    setPageId("");
    setPreview(null);
    setResult(null);
  }

  function selectDirection(value: NotionSyncDirection) {
    setDirection(value);
    setPreview(null);
    setResult(null);
  }

  return {
    binding,
    bind,
    busy,
    connect,
    connection,
    disconnect,
    direction,
    error,
    inspect,
    notice,
    pageId,
    pages,
    preview,
    projectId,
    projects,
    result,
    selectProject,
    setDirection: selectDirection,
    setPageId,
    synchronize,
  };
}

export type NotionSyncSettingsController = ReturnType<typeof useNotionSyncSettings>;

function errorText(value: unknown): string {
  return value instanceof Error ? value.message : "NOTION_SYNC_FAILED";
}
