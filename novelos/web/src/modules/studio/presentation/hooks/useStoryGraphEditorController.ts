import { useCallback, useEffect, useMemo, useState } from "react";
import type { StoryGraphEdgeInput, StoryGraphMutation, StoryGraphMutationResult, StoryGraphNodeInput } from "@/modules/studio/domain/story-graph-editor.types";
import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { storyGraphEditorService } from "@/modules/studio/services/story-graph-editor.service";
import { syncLocalStoryGraphToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import {
  createStoryGraphNodeFormDraft,
  storyGraphNodeInputFromDraft,
  updateStoryGraphDataField,
  type StoryGraphNodeFormDraft,
} from "@/modules/studio/presentation/components/graph/forms/storyGraphFormSchema";

export type StoryGraphEditorMode = "details" | "edit-node" | "create-node" | "create-edge" | "delete-node";

export type StoryGraphEdgeFormDraft = {
  id: string;
  kind: string;
  from: string;
  to: string;
  scope: string;
  role: string;
};

type Input = {
  projectId: string;
  remoteProjectId?: string | null;
  node: StoryGraphNode | null;
  allNodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  reload: () => Promise<unknown>;
  onClose: () => void;
  onSelectNodeId?: (id: string) => void;
  enabled?: boolean;
  initialCreateKind?: string | null;
  mutateGraph?: (mutation: StoryGraphMutation) => Promise<StoryGraphMutationResult>;
};

const KNOWN_KINDS = ["outline", "chapter", "foreshadow", "character", "geography", "faction", "world", "canon", "fact", "hook", "decision"];

export function useStoryGraphEditorController({ projectId, remoteProjectId, node, allNodes, edges, reload, onClose, onSelectNodeId, enabled = true, initialCreateKind = null, mutateGraph }: Input) {
  const { t } = useUiLanguage();
  const [mode, setMode] = useState<StoryGraphEditorMode>("details");
  const [nodeDraft, setNodeDraft] = useState<StoryGraphNodeFormDraft>(() => createStoryGraphNodeFormDraft(node));
  const [edgeDraft, setEdgeDraft] = useState<StoryGraphEdgeFormDraft>(() => emptyEdgeDraft(node?.id ?? ""));
  const [pendingEdgeId, setPendingEdgeId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const createKind = initialCreateKind || null;
    setMode(createKind ? "create-node" : "details");
    setPendingEdgeId("");
    setNotice("");
    const draft = createStoryGraphNodeFormDraft(node, createKind ?? undefined);
    setNodeDraft(createKind ? { ...draft, id: suggestedNodeId(createKind) } : draft);
    setEdgeDraft(emptyEdgeDraft(node?.id ?? ""));
  }, [enabled, initialCreateKind, node?.id]);

  useEffect(() => {
    if ((!node && !initialCreateKind) || !enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (mode === "details" || initialCreateKind || !node) onClose();
      else setMode("details");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, initialCreateKind, mode, node, onClose]);

  const kinds = useMemo(
    () => [...new Set([...KNOWN_KINDS, ...allNodes.map((candidate) => candidate.kind).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "vi")),
    [allNodes],
  );

  const mutate = useCallback(async (mutation: StoryGraphMutation) => {
    setBusy(true);
    setNotice("");
    try {
      const result = mutateGraph
        ? await mutateGraph(mutation)
        : await storyGraphEditorService.mutate(projectId, mutation);
      let reloadError = "";
      try {
        await reload();
      } catch (cause) {
        reloadError = cause instanceof Error ? cause.message : "lỗi không xác định";
      }
      const cloud = mutateGraph ? null : await syncLocalStoryGraphToCloud(remoteProjectId);
      const savedMessage = mutateGraph
        ? t("Đã lưu phiên bản đồ thị trên NovelOS Cloud.", "Saved a new graph snapshot to NovelOS Cloud.")
        : `${t("Đã lưu source", "Saved source")} ${result.sourceFile}. ${localSaveOutcomeMessage(cloud!, t)}`;
      setNotice(`${savedMessage}${reloadError ? ` ${t("Cập nhật màn hình thất bại:", "Screen refresh failed:")} ${reloadError}` : ""}`);
      return result;
    } catch (caught) {
      const target = mutateGraph ? t("Cloud", "Cloud") : "Local";
      const cause = caught instanceof Error ? caught.message : "";
      if (cause === "CLOUD_GRAPH_CHANGED_REFRESH_BEFORE_EDIT") {
        setNotice(t("Đồ thị Cloud đã thay đổi ở phiên khác. Hãy tải lại trang rồi thử lại.", "The Cloud graph changed in another session. Reload the page and try again."));
      } else {
        setNotice(cause ? `${t(`Lưu ${target} thất bại`, `Saving to ${target} failed`)}: ${cause}` : t("Không cập nhật được story graph.", "Could not update the story graph."));
      }
      return null;
    } finally {
      setBusy(false);
    }
  }, [mutateGraph, projectId, reload, remoteProjectId, t]);

  function beginEditNode() {
    if (!node) return;
    setNodeDraft(createStoryGraphNodeFormDraft(node));
    setMode("edit-node");
  }

  function beginCreateNode() {
    const next = createStoryGraphNodeFormDraft(null, node?.kind || "fact");
    setNodeDraft({ ...next, id: suggestedNodeId(next.kind) });
    setMode("create-node");
  }

  function beginCreateEdge() {
    if (!node) return;
    const target = allNodes.find((candidate) => candidate.id !== node.id);
    setEdgeDraft({
      ...emptyEdgeDraft(node.id),
      id: suggestedEdgeId(node.id, target?.id ?? "target"),
      to: target?.id ?? "",
    });
    setMode("create-edge");
  }

  function updateNodeBase(key: "id" | "kind" | "subtype" | "label" | "status", value: string) {
    setNodeDraft((current) => {
      if (key !== "kind" || mode !== "create-node" || value === current.kind) return { ...current, [key]: value };
      const template = createStoryGraphNodeFormDraft(null, value);
      return { ...template, id: current.id, kind: value, label: current.label };
    });
  }

  function updateNodeData(key: string, value: string | boolean) {
    setNodeDraft((current) => ({ ...current, dataFields: updateStoryGraphDataField(current.dataFields, key, value) }));
  }

  function updateEdge(key: keyof StoryGraphEdgeFormDraft, value: string) {
    setEdgeDraft((current) => ({ ...current, [key]: value }));
  }

  async function saveNode() {
    let input: StoryGraphNodeInput;
    try { input = storyGraphNodeInputFromDraft(nodeDraft); }
    catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Dữ liệu node không hợp lệ.");
      return;
    }
    if (!input.id || !input.kind || !input.label) {
      setNotice("ID, loại node và nhãn là bắt buộc.");
      return;
    }
    const action = mode === "create-node" ? "create-node" : "update-node";
    const result = await mutate({ action, node: input });
    if (!result) return;
    setMode("details");
    onSelectNodeId?.(input.id);
  }

  async function confirmDeleteNode() {
    if (!node) return;
    const result = await mutate({ action: "delete-node", nodeId: node.id });
    if (result) onClose();
  }

  async function saveEdge() {
    const input: StoryGraphEdgeInput = {
      id: edgeDraft.id.trim(),
      kind: edgeDraft.kind.trim(),
      from: edgeDraft.from.trim(),
      to: edgeDraft.to.trim(),
      ...(edgeDraft.scope.trim() ? { scope: edgeDraft.scope.trim() } : {}),
      ...(edgeDraft.role.trim() ? { role: edgeDraft.role.trim() } : {}),
    };
    if (!input.id || !input.kind || !input.from || !input.to) {
      setNotice("ID, loại cạnh, node nguồn và node đích là bắt buộc.");
      return;
    }
    const result = await mutate({ action: "create-edge", edge: input });
    if (result) setMode("details");
  }

  async function confirmDeleteEdge() {
    if (!pendingEdgeId || !edges.some((edge) => edge.id === pendingEdgeId)) return;
    const result = await mutate({ action: "delete-edge", edgeId: pendingEdgeId });
    if (result) setPendingEdgeId("");
  }

  return {
    mode,
    setMode,
    nodeDraft,
    edgeDraft,
    pendingEdgeId,
    setPendingEdgeId,
    busy,
    notice,
    kinds,
    beginEditNode,
    beginCreateNode,
    beginCreateEdge,
    updateNodeBase,
    updateNodeData,
    updateEdge,
    saveNode,
    saveEdge,
    confirmDeleteNode,
    confirmDeleteEdge,
  };
}

function emptyEdgeDraft(from: string): StoryGraphEdgeFormDraft {
  return { id: "", kind: "references", from, to: "", scope: "", role: "" };
}

function suggestedNodeId(kind: string) {
  return (kind || "NODE").toUpperCase().replace(/[^A-Z0-9]+/g, "-") + "-" + Date.now().toString(36).toUpperCase();
}

function suggestedEdgeId(from: string, to: string) {
  const slug = (from + "-" + to).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
  return "EDGE-USER-" + slug + "-" + Date.now().toString(36).toUpperCase();
}
