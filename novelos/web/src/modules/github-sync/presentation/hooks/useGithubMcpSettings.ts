import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  GithubConnectionStatus,
  GithubProjectBinding,
  GithubRepository,
  GithubSyncDirection,
  GithubSyncPreview,
  GithubSyncResult,
} from "@/modules/github-sync/domain/github-sync.types";
import {
  createGithubRepository,
  disconnectGithub,
  getGithubBinding,
  getGithubConnection,
  listAuthorCloudProjects,
  listGithubRepositories,
  saveGithubBinding,
  startGithubConnection,
} from "@/modules/github-sync/services/github-sync.service";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { getWorkspaceStorageSyncAdapter } from "@/modules/storage-providers/services/workspace-storage-provider-registry";

export const CREATE_REPOSITORY_OPTION = "__create_repository__";
const cloudGithubSync = getWorkspaceStorageSyncAdapter("cloud-github");

export function useGithubMcpSettings(requestedProjectId?: string) {
  const { t } = useUiLanguage();
  const [connection, setConnection] = useState<GithubConnectionStatus | null>(
    null,
  );
  const [projects, setProjects] = useState<CloudWorkspaceSummary[]>([]);
  const [repositories, setRepositories] = useState<GithubRepository[]>([]);
  const [projectId, setProjectId] = useState("");
  const [repositoryId, setRepositoryId] = useState("");
  const [branch, setBranch] = useState("main");
  const [rootPath, setRootPath] = useState("");
  const [binding, setBinding] = useState<GithubProjectBinding | null>(null);
  const [preview, setPreview] = useState<GithubSyncPreview | null>(null);
  const [result, setResult] = useState<GithubSyncResult | null>(null);
  const [busy, setBusy] = useState("load");
  const [error, setError] = useState("");
  const [creatingRepository, setCreatingRepository] = useState(false);
  const [newRepositoryName, setNewRepositoryName] = useState("");
  const [newRepositoryDescription, setNewRepositoryDescription] = useState("");
  const [newRepositoryIsPrivate, setNewRepositoryIsPrivate] = useState(true);

  const load = useCallback(async () => {
    setBusy("load");
    setError("");
    try {
      const [nextConnection, nextProjects] = await Promise.all([
        getGithubConnection(),
        listAuthorCloudProjects(),
      ]);
      setConnection(nextConnection);
      setProjects(nextProjects);
      setProjectId((current) =>
        nextProjects.find((project) => project.id === requestedProjectId)?.id ||
        (nextProjects.some((project) => project.id === current)
          ? current
          : nextProjects[0]?.id || ""),
      );
      setRepositories(
        nextConnection.connected ? await listGithubRepositories() : [],
      );
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }, [requestedProjectId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!projectId || !connection?.connected) {
      setBinding(null);
      return;
    }
    let active = true;
    void getGithubBinding(projectId)
      .then((response) => {
        if (!active) return;
        setBinding(response.binding);
        if (response.binding) {
          setRepositoryId(String(response.binding.repositoryId));
          setBranch(response.binding.branch);
          setRootPath(response.binding.rootPath);
        }
      })
      .catch((cause) => active && setError(errorText(cause)));
    return () => {
      active = false;
    };
  }, [connection?.connected, projectId]);

  const selectedRepository = useMemo(
    () =>
      repositories.find((repository) => String(repository.id) === repositoryId),
    [repositories, repositoryId],
  );

  async function connect() {
    setBusy("connect");
    setError("");
    try {
      const response = await startGithubConnection();
      window.location.assign(response.authorizationUrl);
    } catch (cause) {
      setError(errorText(cause));
      setBusy("");
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try {
      await disconnectGithub();
      setBinding(null);
      setRepositories([]);
      await load();
    } catch (cause) {
      setError(errorText(cause));
      setBusy("");
    }
  }

  function selectProject(value: string) {
    setBinding(null);
    setRepositoryId("");
    setBranch("main");
    setRootPath("");
    setProjectId(value);
    setPreview(null);
    setResult(null);
  }

  function selectRepository(value: string) {
    if (value === CREATE_REPOSITORY_OPTION) {
      setRepositoryId("");
      setCreatingRepository(true);
      setError("");
      return;
    }
    setRepositoryId(value);
    setCreatingRepository(false);
    const repository = repositories.find((item) => String(item.id) === value);
    if (repository) setBranch(repository.defaultBranch);
  }

  async function createRepository() {
    if (!newRepositoryName.trim()) return;
    setBusy("create-repository");
    setError("");
    try {
      const created = await createGithubRepository({
        name: newRepositoryName.trim(),
        description: newRepositoryDescription.trim() || undefined,
        isPrivate: newRepositoryIsPrivate,
      });
      setRepositories((current) => [
        created,
        ...current.filter((repository) => repository.id !== created.id),
      ]);
      setRepositoryId(String(created.id));
      setBranch(created.defaultBranch || "main");
      setCreatingRepository(false);
      setNewRepositoryName("");
      setNewRepositoryDescription("");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  async function bind() {
    if (!projectId || !repositoryId) return;
    const changedBinding =
      binding &&
      (binding.repositoryId !== Number(repositoryId) ||
        binding.branch !== branch.trim() ||
        binding.rootPath !== rootPath.trim());
    if (
      changedBinding &&
      !window.confirm(
        t(
          "Đổi repository, branch hoặc thư mục gốc sẽ tạo một sync base mới. Tiếp tục?",
          "Changing repository, branch, or root creates a new sync base. Continue?",
        ),
      )
    ) {
      return;
    }
    setBusy("bind");
    setError("");
    setPreview(null);
    setResult(null);
    try {
      const response = await saveGithubBinding(projectId, {
        repositoryId: Number(repositoryId),
        branch: branch.trim(),
        rootPath: rootPath.trim(),
      });
      setBinding(response.binding);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  async function inspect(direction: GithubSyncDirection) {
    if (!projectId) return;
    setBusy(`preview:${direction}`);
    setError("");
    setResult(null);
    try {
      setPreview(await cloudGithubSync.preview({ projectId, direction }));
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
      const next = await cloudGithubSync.execute({ projectId, preview });
      setResult(next);
      setPreview(null);
      setBinding((await getGithubBinding(projectId)).binding);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy("");
    }
  }

  return {
    binding,
    branch,
    busy,
    connect,
    connection,
    createRepository,
    creatingRepository,
    repositorySelection: creatingRepository
      ? CREATE_REPOSITORY_OPTION
      : repositoryId,
    disconnect,
    bind,
    error,
    inspect,
    preview,
    projectId,
    projects,
    newRepositoryDescription,
    newRepositoryIsPrivate,
    newRepositoryName,
    repositories,
    repositoryId,
    result,
    rootPath,
    selectedRepository,
    selectProject,
    selectRepository,
    setBranch,
    setNewRepositoryDescription,
    setNewRepositoryIsPrivate,
    setNewRepositoryName,
    setRootPath,
    synchronize,
  };
}

export type GithubMcpSettingsController = ReturnType<
  typeof useGithubMcpSettings
>;

function errorText(value: unknown): string {
  return value instanceof Error ? value.message : "GITHUB_SYNC_FAILED";
}
