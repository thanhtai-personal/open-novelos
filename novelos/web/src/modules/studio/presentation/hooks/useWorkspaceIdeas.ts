import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  IdeaPriority,
  IdeaStatus,
  IdeaType,
  WorkspaceIdeaRecord,
  WorkspaceIdeaMutationInput,
} from "@/modules/studio/domain/studio.types";
import {
  EMPTY_IDEA_FORM,
  IDEA_PRIORITIES,
  IDEA_STATUSES,
  IDEA_TYPES,
  type IdeaForm,
} from "@/modules/studio/presentation/hooks/useIdeasTab";
import { workspaceIdeasService } from "@/modules/studio/services/workspace-ideas.service";
import { authorWorkspaceIdeasService } from "@/modules/studio/services/author-workspace-ideas.service";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { aiJobsService } from "@/modules/studio/services/ai-jobs.service";
import type { AiChapterJob } from "@/modules/studio/domain/ai-jobs.types";
import { studioErrorMessage } from "@/modules/studio/domain/studio-error-message.mjs";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";

function normalizeWorkspaceIdea(value: unknown): WorkspaceIdeaRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.title !== "string") return null;
  return {
    id: row.id,
    title: row.title,
    status: String(row.status ?? "NEW") as IdeaStatus,
    type: String(row.type ?? "OTHER") as IdeaType,
    role: "PROJECT",
    creativeScope: "GENERAL",
    scope: String(row.scope ?? "OPEN"),
    priority: String(row.priority ?? "MEDIUM") as IdeaPriority,
    origin: String(row.origin ?? "WORKSPACE"),
    tags: String(row.tags ?? ""),
    ownerLinks: String(row.ownerLinks ?? ""),
    patternId: "",
    motifFamilies: "",
    storyFunctions: "",
    pressureAxes: "",
    retrievalKeys: "",
    sourceWorks: "",
    useWhen: "",
    avoidWhen: "",
    createdProjectId: row.createdProjectId ? String(row.createdProjectId) : undefined,
    createdByUserId: row.createdByUserId ? String(row.createdByUserId) : undefined,
    createdByDisplayName: row.createdByDisplayName ? String(row.createdByDisplayName) : null,
    createdByEmail: row.createdByEmail ? String(row.createdByEmail) : null,
    createdAt: row.createdAt ? String(row.createdAt) : undefined,
    updatedAt: row.updatedAt ? String(row.updatedAt) : undefined,
    summary: String(row.summary ?? ""),
    storyValue: String(row.storyValue ?? ""),
    constraints: String(row.constraints ?? ""),
    notes: String(row.notes ?? ""),
    file: String(row.file ?? ""),
    archived: Boolean(row.archived),
  };
}

function asRows(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeWorkspaceIdea).filter((row): row is WorkspaceIdeaRecord => Boolean(row));
}

function formFrom(row: WorkspaceIdeaRecord): IdeaForm {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    type: row.type,
    role: "PROJECT",
    creativeScope: row.creativeScope ?? "GENERAL",
    scope: row.scope,
    priority: row.priority,
    origin: row.origin,
    tags: row.tags,
    ownerLinks: row.ownerLinks,
    patternId: "",
    motifFamilies: "",
    storyFunctions: "",
    pressureAxes: "",
    retrievalKeys: "",
    sourceWorks: "",
    useWhen: "",
    avoidWhen: "",
    summary: row.summary,
    storyValue: row.storyValue,
    constraints: row.constraints,
    notes: row.notes,
  };
}

export type WorkspaceIdeaScope = "admin" | "author";

type WorkspaceIdeaProjectCreation =
  | { destination: "cloud"; id: string }
  | {
      destination: "local";
      id: string;
      workspaceId: string;
      workspaceName: string;
      folderName: string;
    };

export function useWorkspaceIdeas(scope: WorkspaceIdeaScope = "admin") {
  const ideaService = scope === "admin" ? workspaceIdeasService : authorWorkspaceIdeasService;
  const [rows, setRows] = useState<WorkspaceIdeaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof IDEA_STATUSES)[number]>("ALL");
  const [type, setType] = useState<(typeof IDEA_TYPES)[number]>("ALL");
  const [editing, setEditing] = useState<IdeaForm | null>(null);
  const [linkedProjectId, setLinkedProjectId] = useState("");
  const [createdProject, setCreatedProject] = useState<WorkspaceIdeaProjectCreation | null>(null);
  const [workflowJob, setWorkflowJob] = useState<AiChapterJob | null>(null);
  const [workflowNotice, setWorkflowNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await ideaService.list({
        ...(status !== "ALL" ? { status } : {}),
        ...(type !== "ALL" ? { type } : {}),
      });
      setRows(asRows(data));
    } catch (cause) {
      setError(studioErrorMessage(cause, "Không tải được workspace ideas."));
    } finally {
      setLoading(false);
    }
  }, [ideaService, status, type]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!workflowJob || !["queued", "running"].includes(workflowJob.status)) return;
    const timer = window.setInterval(() => {
      void aiJobsService.list(workflowJob.projectId).then((jobs) => {
        const next = jobs.find((job) => job.id === workflowJob.id);
        if (!next) return;
        setWorkflowJob(next);
        if (next.status === "completed") {
          setWorkflowNotice("AI đã tạo xong Story Blueprint + dàn ý Level 1/2/3. Mở project để review nếu muốn; bạn vẫn có thể viết trước hoặc đi lệch dàn ý.");
        } else if (["failed", "interrupted"].includes(next.status)) {
          setWorkflowNotice(`Workflow dừng: ${next.error?.message ?? next.message}`);
          setFallbackPrompt(buildGptFallbackPrompt({
            projectId: next.projectId,
            task: "Develop the story workflow from the selected workspace idea into a non-canon Story Blueprint and Level 1/2/3 outline proposal. Keep every result pending for author review; do not chapterize or approve source.",
          }));
        } else if (next.status === "cancelled") {
          setWorkflowNotice(`Workflow dừng: ${next.message}`);
        }
      }).catch((cause) => {
        setWorkflowNotice(studioErrorMessage(cause, "Không đọc được trạng thái workflow AI."));
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [workflowJob]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    if (!needle) return rows;
    return rows.filter((row) => [row.id, row.title, row.summary, row.scope, row.tags, row.origin, row.createdProjectId]
      .some((value) => String(value ?? "").toLocaleLowerCase("vi").includes(needle)));
  }, [query, rows]);

  const beginCreate = () => {
    setEditing({ ...EMPTY_IDEA_FORM, origin: "WORKSPACE" });
    setLinkedProjectId("");
    setCreatedProject(null);
    setWorkflowJob(null);
    setWorkflowNotice("");
  };

  const beginEdit = (row: WorkspaceIdeaRecord) => {
    setEditing(formFrom(row));
    setLinkedProjectId(row.createdProjectId ?? "");
    setCreatedProject(null);
    setWorkflowJob(null);
    setWorkflowNotice("");
  };

  const patchEditing = (patch: Partial<IdeaForm>) => {
    setEditing((current) => current ? { ...current, ...patch } : current);
  };

  const closeEditor = () => {
    setEditing(null);
    setLinkedProjectId("");
    setCreatedProject(null);
  };

  const save = useCallback(async () => {
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    setError("");
    try {
      const payload: WorkspaceIdeaMutationInput = { ...editing, title: editing.title.trim() };
      if (editing.id) await ideaService.update({ ...payload, id: editing.id });
      else {
        await ideaService.create(payload);
        analyticsClient.track("idea_created", { properties: {} });
      }
      closeEditor();
      await load();
    } catch (cause) {
      setError(studioErrorMessage(cause, "Không lưu được workspace idea."));
    } finally {
      setSaving(false);
    }
  }, [editing, ideaService, load]);

  const remove = useCallback(async (row: WorkspaceIdeaRecord) => {
    if (typeof window !== "undefined" && !window.confirm(`Đưa ${row.id} — ${row.title} vào archive?`)) return;
    setSaving(true);
    setError("");
    try {
      await ideaService.archive(row.id);
      if (editing?.id === row.id) closeEditor();
      await load();
    } catch (cause) {
      setError(studioErrorMessage(cause, "Không archive được workspace idea."));
    } finally {
      setSaving(false);
    }
  }, [editing?.id, ideaService, load]);

  const createCloudProject = useCallback(async () => {
    if (!editing?.id || linkedProjectId) return;
    setCreatingProject(true);
    setError("");
    try {
      const result = scope === "admin"
        ? await workspaceIdeasService.createProjectFromIdea(editing.id)
        : await authorWorkspaceIdeasService.createProjectFromIdea(editing.id);
      analyticsClient.track("project_created", {
        projectId: result.id,
        properties: { creation_source: "workspace_idea_cloud" },
      });
      setCreatedProject({ destination: "cloud", id: result.id });
      setLinkedProjectId(result.id);
      await load();
    } catch (cause) {
      setError(studioErrorMessage(cause, "Không tạo được project từ ý tưởng."));
    } finally {
      setCreatingProject(false);
    }
  }, [editing?.id, linkedProjectId, load, scope]);

  const createLocalProject = useCallback(async () => {
    if (!editing?.id || createdProject?.destination === "local") return;
    const sourceIdea = rows.find((row) => row.id === editing.id);
    if (!sourceIdea) return;
    setCreatingProject(true);
    setError("");
    try {
      const result = await workspaceConnectionService.createLocalWorkspaceFromIdea(sourceIdea);
      analyticsClient.track("project_created", {
        projectId: result.projectId,
        properties: { creation_source: "workspace_idea_local" },
      });
      setCreatedProject({
        destination: "local",
        id: result.projectId,
        workspaceId: result.workspaceId,
        workspaceName: result.workspaceName,
        folderName: result.folderName,
      });
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) {
        setError(studioErrorMessage(cause, "Không tạo được dự án trong Local Workspace."));
      }
    } finally {
      setCreatingProject(false);
    }
  }, [createdProject?.destination, editing?.id, rows]);

  const developOutline = useCallback(async () => {
    if (scope !== "admin") return;
    if (!editing?.id) return;
    setCreatingProject(true);
    setError("");
    setWorkflowNotice("");
    setFallbackPrompt("");
    let targetProjectId = linkedProjectId;
    try {
      if (!targetProjectId) {
        const result = await workspaceIdeasService.createProjectFromIdea(editing.id);
        analyticsClient.track("project_created", {
          projectId: result.id,
          properties: { creation_source: "workspace_idea_ai_outline_cloud" },
        });
        setCreatedProject({ destination: "cloud", id: result.id });
        setLinkedProjectId(result.id);
        targetProjectId = result.id;
        await load();
      }
      const job = await aiJobsService.start(
        targetProjectId,
        "story-workflow-outline",
        1,
        `Phát triển từ workspace idea ${editing.id}: ${editing.title}`,
        undefined,
        undefined,
        undefined,
        undefined,
        editing.id,
      );
      setWorkflowJob(job);
      setWorkflowNotice("Đã khởi động chuỗi AI: Story Blueprint → Level 1 → Level 2 → Level 3.");
    } catch (cause) {
      if (targetProjectId) {
        setFallbackPrompt(buildGptFallbackPrompt({
          projectId: targetProjectId,
          task: `Develop a non-canon outline for the new story project created from idea ${editing.id}: ${editing.title}.`,
          context: [editing.summary, editing.storyValue, editing.constraints, editing.notes]
            .filter(Boolean)
            .join("\n\n"),
        }));
        setWorkflowNotice("AI chưa khởi động được. Project vẫn được tạo; bạn có thể tiếp tục với prompt GPT bên dưới.");
      } else {
        setError(studioErrorMessage(cause, "Không khởi động được workflow AI từ ý tưởng."));
      }
    } finally {
      setCreatingProject(false);
    }
  }, [editing?.id, editing?.title, linkedProjectId, load, scope]);

  return {
    filtered,
    loading,
    saving,
    creatingProject,
    canCreateProject: true,
    error,
    query,
    setQuery,
    status,
    setStatus,
    type,
    setType,
    editing,
    linkedProjectId,
    createdProject,
    workflowJob,
    workflowNotice,
    fallbackPrompt,
    setFallbackPrompt,
    patchEditing,
    beginCreate,
    beginEdit,
    closeEditor,
    load,
    save,
    remove,
    createCloudProject,
    createLocalProject,
    localWorkspaceSupported: workspaceConnectionService.supportsLocalWorkspace(),
    developOutline,
    constants: { statuses: IDEA_STATUSES, types: IDEA_TYPES, priorities: IDEA_PRIORITIES },
  };
}
