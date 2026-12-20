import { useCallback, useEffect, useMemo, useState } from "react";
import type { IdeaCreativeScope, IdeaMutationInput, IdeaPriority, IdeaRecord, IdeaRole, IdeaStatus, IdeaType } from "@/modules/studio/domain/studio.types";
import { studioService } from "@/modules/studio/services/studio.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export const IDEA_STATUSES = ["ALL", "NEW", "CANDIDATE", "ADOPTED", "PARKED", "REJECTED"] as const;
export const IDEA_TYPES = ["ALL", "ARC", "SCENE", "FORESHADOW", "MYSTERY", "CHARACTER", "WORLDBUILDING", "PAYOFF", "CRAFT", "OTHER"] as const;
export const IDEA_PRIORITIES: readonly IdeaPriority[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const IDEA_ROLES = ["ALL", "PROJECT", "SOURCE_PATTERN"] as const;
export const IDEA_CREATIVE_SCOPES = ["ALL", "GENERAL", "WORLD_INITIAL", "MOTIF", "SCENE"] as const;

export type IdeaForm = Required<Pick<IdeaMutationInput,
  "id" | "title" | "status" | "type" | "role" | "creativeScope" | "scope" | "priority" | "origin" | "tags" |
  "ownerLinks" | "patternId" | "motifFamilies" | "storyFunctions" | "pressureAxes" | "retrievalKeys" |
  "sourceWorks" | "useWhen" | "avoidWhen" | "summary" | "storyValue" | "constraints" | "notes"
>>;

export const EMPTY_IDEA_FORM: IdeaForm = {
  id: "",
  title: "",
  status: "CANDIDATE",
  type: "ARC",
  role: "PROJECT",
  creativeScope: "MOTIF",
  scope: "OPEN",
  priority: "MEDIUM",
  origin: "APP",
  tags: "",
  ownerLinks: "",
  patternId: "",
  motifFamilies: "",
  storyFunctions: "",
  pressureAxes: "",
  retrievalKeys: "",
  sourceWorks: "",
  useWhen: "",
  avoidWhen: "",
  summary: "",
  storyValue: "",
  constraints: "",
  notes: "",
};

function normalizeIdea(value: unknown): IdeaRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.title !== "string") return null;
  return {
    id: row.id,
    title: row.title,
    status: String(row.status ?? "NEW") as IdeaStatus,
    type: String(row.type ?? "OTHER") as IdeaType,
    role: String(row.role ?? "PROJECT") as IdeaRole,
    creativeScope: String(row.creativeScope ?? "GENERAL") as IdeaCreativeScope,
    scope: String(row.scope ?? "OPEN"),
    priority: String(row.priority ?? "MEDIUM") as IdeaPriority,
    origin: String(row.origin ?? ""),
    tags: String(row.tags ?? ""),
    ownerLinks: String(row.ownerLinks ?? ""),
    patternId: String(row.patternId ?? ""),
    motifFamilies: String(row.motifFamilies ?? ""),
    storyFunctions: String(row.storyFunctions ?? ""),
    pressureAxes: String(row.pressureAxes ?? ""),
    retrievalKeys: String(row.retrievalKeys ?? ""),
    sourceWorks: String(row.sourceWorks ?? ""),
    useWhen: String(row.useWhen ?? ""),
    avoidWhen: String(row.avoidWhen ?? ""),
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

function asIdeas(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeIdea).filter((row): row is IdeaRecord => Boolean(row));
}

export function useIdeasTab(projectId: string, remoteProjectId?: string | null) {
  const { t } = useUiLanguage();
  const [rows, setRows] = useState<IdeaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof IDEA_STATUSES)[number]>("ALL");
  const [type, setType] = useState<(typeof IDEA_TYPES)[number]>("ALL");
  const [role, setRole] = useState<(typeof IDEA_ROLES)[number]>("PROJECT");
  const [creativeScope, setCreativeScope] = useState<(typeof IDEA_CREATIVE_SCOPES)[number]>("ALL");
  const [editing, setEditing] = useState<IdeaForm | null>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError("");
    try {
      const data = await studioService.listIdeas(projectId, {
        ...(status !== "ALL" ? { status } : {}),
        ...(type !== "ALL" ? { type } : {}),
        ...(role !== "ALL" ? { role } : {}),
        ...(creativeScope !== "ALL" ? { creativeScope } : {}),
      });
      setRows(asIdeas(data));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được Idea Registry.");
    } finally {
      setLoading(false);
    }
  }, [projectId, status, type, role, creativeScope]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    if (!needle) return rows;
    return rows.filter((row) => [row.id, row.title, row.summary, row.creativeScope, row.scope, row.tags, row.origin, row.role, row.patternId, row.motifFamilies, row.storyFunctions, row.pressureAxes, row.retrievalKeys, row.sourceWorks, row.useWhen]
      .some((value) => String(value ?? "").toLocaleLowerCase("vi").includes(needle)));
  }, [rows, query]);

  const beginCreate = () => setEditing({ ...EMPTY_IDEA_FORM });

  const beginEdit = (row: IdeaRecord) => setEditing({
    id: row.id,
    title: row.title,
    status: row.status,
    type: row.type,
    role: row.role,
    creativeScope: row.creativeScope,
    scope: row.scope,
    priority: row.priority,
    origin: row.origin,
    tags: row.tags,
    ownerLinks: row.ownerLinks,
    patternId: row.patternId,
    motifFamilies: row.motifFamilies,
    storyFunctions: row.storyFunctions,
    pressureAxes: row.pressureAxes,
    retrievalKeys: row.retrievalKeys,
    sourceWorks: row.sourceWorks,
    useWhen: row.useWhen,
    avoidWhen: row.avoidWhen,
    summary: row.summary,
    storyValue: row.storyValue,
    constraints: row.constraints,
    notes: row.notes,
  });

  const patchEditing = (patch: Partial<IdeaForm>) => {
    setEditing((current) => current ? { ...current, ...patch } : current);
  };

  const closeEditor = () => setEditing(null);

  const save = useCallback(async () => {
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload: IdeaMutationInput = { ...editing, title: editing.title.trim() };
      const result = editing.id
        ? await studioService.editIdea(projectId, payload)
        : await studioService.addIdea(projectId, payload);
      const sourceRef = result && typeof result === "object" && "file" in result && typeof result.file === "string"
        ? result.file
        : null;
      setEditing(null);
      await load();
      if (sourceRef) {
        const outcome = await syncLocalSaveToCloud(remoteProjectId, [sourceRef]);
        setNotice(localSaveOutcomeMessage(outcome, t));
      } else {
        setNotice(t("Đã lưu. Không xác định được file để cập nhật Cloud.", "Saved, but could not determine the file to update Cloud."));
      }
    } catch (cause) {
      setError(cause instanceof Error ? `Lưu Local thất bại: ${cause.message}` : "Lưu Local thất bại: không ghi được ý tưởng.");
    } finally {
      setSaving(false);
    }
  }, [editing, load, projectId, remoteProjectId, t]);

  const remove = useCallback(async (row: IdeaRecord) => {
    if (typeof window !== "undefined" && !window.confirm(`Đưa ${row.id} — ${row.title} vào archive?`)) return;
    setSaving(true);
    setError("");
    try {
      await studioService.deleteIdea(projectId, row.id, false);
      setEditing((current) => current?.id === row.id ? null : current);
      await load();
      const outcome = await syncLocalSaveToCloud(remoteProjectId, [row.file]);
      setNotice(localSaveOutcomeMessage(outcome, t));
    } catch (cause) {
      setError(cause instanceof Error ? `Lưu Local thất bại: ${cause.message}` : "Lưu Local thất bại: không xóa được ý tưởng.");
    } finally {
      setSaving(false);
    }
  }, [load, projectId, remoteProjectId, t]);

  return {
    rows,
    filtered,
    loading,
    saving,
    error,
    notice,
    query,
    setQuery,
    status,
    setStatus,
    type,
    setType,
    role,
    setRole,
    creativeScope,
    setCreativeScope,
    editing,
    patchEditing,
    beginCreate,
    beginEdit,
    closeEditor,
    load,
    save,
    remove,
  };
}
