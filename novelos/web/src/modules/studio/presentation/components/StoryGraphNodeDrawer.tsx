import { BookOpenText, ExternalLink, FileCheck2, Link2, Network, PenLine, ScrollText, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import type { JsonValue, StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryGraphMutation, StoryGraphMutationResult } from "@/modules/studio/domain/story-graph-editor.types";
import { useStoryGraphEditorController } from "@/modules/studio/presentation/hooks/useStoryGraphEditorController";
import { StoryGraphEdgeForm } from "@/modules/studio/presentation/components/graph/forms/StoryGraphEdgeForm";
import { StoryGraphNodeForm } from "@/modules/studio/presentation/components/graph/forms/StoryGraphNodeForm";
import { storyGraphFieldLabel } from "@/modules/studio/presentation/components/graph/forms/storyGraphFormSchema";
import { StoryGraphNodeActions } from "@/modules/studio/presentation/components/graph/molecules/StoryGraphNodeActions";
import { kindLabel, statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { currentNodeSkillProvenance } from "@/modules/studio/domain/story-skill-provenance.mjs";

import "@/modules/studio/presentation/components/graph/forms/storyGraphEditor.css";

export function StoryGraphNodeDrawer({
  projectId,
  remoteProjectId,
  open,
  node,
  allNodes,
  edges,
  reload,
  onClose,
  onSelectNode,
  onSelectNodeId,
  onOpenSource,
  onOpenChapter,
  onOpenOutline,
  onOpenReview,
  onOpenForeshadow,
  createKind = null,
  mutateGraph,
  readOnly = false,
  hosted = false,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  open: boolean;
  node: StoryGraphNode | null;
  allNodes: StoryGraphNode[];
  edges: StoryGraphEdge[];
  reload: () => Promise<unknown>;
  onClose: () => void;
  onSelectNode?: (node: StoryGraphNode) => void;
  onSelectNodeId?: (id: string) => void;
  onOpenSource?: (path: string) => void;
  onOpenChapter?: (chapter: number) => void;
  onOpenOutline?: () => void;
  onOpenReview?: (reviewId: string) => void;
  onOpenForeshadow?: () => void;
  createKind?: string | null;
  mutateGraph?: (mutation: StoryGraphMutation) => Promise<StoryGraphMutationResult>;
  readOnly?: boolean;
  hosted?: boolean;
}) {
  const { t } = useUiLanguage();
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setPortalTarget(document.body), []);
  const presence = useOverlayPresence(open);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  const editor = useStoryGraphEditorController({ projectId, remoteProjectId, node, allNodes, edges, reload, onClose, onSelectNodeId, enabled: open && !readOnly, initialCreateKind: createKind, mutateGraph });
  if ((!node && !createKind) || !presence.mounted || (!hosted && !portalTarget)) return null;

  const displayNode: StoryGraphNode = node ?? {
    id: "",
    kind: createKind ?? "fact",
    subtype: createKind ?? "fact",
    label: "",
    status: "",
    provenance: {},
    data: {},
  };

  const data = isRecord(displayNode.data) ? displayNode.data : {};
  const provenance = isRecord(displayNode.provenance) ? displayNode.provenance : {};
  const sourceFile = typeof provenance.sourceFile === "string" ? provenance.sourceFile : "";
  const editorSourceFile = typeof provenance.editorSourceFile === "string" ? provenance.editorSourceFile : "";
  const reviewId = typeof provenance.reviewId === "string" ? provenance.reviewId : "";
  const dirtySources = Array.isArray(data.dirtySources) ? data.dirtySources.filter((value): value is string => typeof value === "string") : [];
  const isDirty = data.dirty === true;
  const chapter = displayNode.kind === "chapter" ? chapterNumber(displayNode) : null;
  const relatedEdges = node ? edges.filter((edge) => edge.from === node.id || edge.to === node.id) : [];
  const skillProvenance = currentNodeSkillProvenance(displayNode);
  const skillStages = [...new Set(skillProvenance.map((entry) => entry.usageStage))];
  const nodeById = new Map(allNodes.map((candidate) => [candidate.id, candidate]));
  const entries = Object.entries(data)
    .filter(([key]) => !["id", "title", "sourceFile", "line", "type", "status", "dirty", "dirtySources", "dirtyMarkedAt", "skillProvenance", "contentVersionId"].includes(key))
    .sort(([a], [b]) => storyGraphFieldLabel(a).localeCompare(storyGraphFieldLabel(b), "vi"));

  const panel = (
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={drawerTitle(editor.mode, displayNode, t)}
        className={`pointer-events-auto absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col rounded-t-2xl border-t border-border bg-card shadow-2xl transition-transform duration-300 sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-dvh sm:max-h-none sm:w-[min(34rem,96vw)] sm:rounded-none sm:border-l sm:border-t-0 ${presence.visible ? "translate-y-0 sm:translate-x-0" : "translate-y-full sm:translate-y-0 sm:translate-x-full"}`}
        data-visible={presence.visible}
      >
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[.18em] text-jade">
              {displayNode.kind === "outline" ? <BookOpenText className="h-3.5 w-3.5" /> : <Network className="h-3.5 w-3.5" />}
              {modeLabel(editor.mode, displayNode.kind, t)}
              {isDirty ? <span className="rounded-full border border-amber-400/30 bg-amber-400/[.08] px-2 py-0.5 text-amber-200">{t("Cần AI cập nhật", "AI update needed")}</span> : null}
            </div>
            <h3 className="mt-2 font-serif text-xl leading-snug text-foreground">{editor.mode === "create-node" ? t("Mục mới", "New entry") : displayNode.label || t("Mục chưa đặt tên", "Untitled entry")}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>{kindLabel(displayNode.kind, t)}</span><span>·</span><span>{statusLabel(displayNode.status, t)}</span>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={readOnly ? t("Đóng chi tiết", "Close details") : t("Đóng trình chỉnh sửa", "Close editor")} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-jade">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <InlineNotice show={Boolean(editor.notice)} tone={editor.notice.startsWith("Đã ") ? "success" : "error"} visibleClassName="mb-4">{editor.notice}</InlineNotice>

          {isDirty ? (
            <div className="mb-4 border border-amber-400/25 bg-amber-400/[.05] px-3 py-2 text-xs leading-5 text-amber-100/85">
              <p>{t("Nguồn liên quan đã thay đổi nên mục này có thể đã cũ. Nội dung AI tạo vẫn cần bạn xem và duyệt trước khi áp dụng.", "A related source changed, so this entry may be outdated. AI-generated changes still need your review before they apply.")}</p>
              {dirtySources.length ? <p className="mt-1 font-mono text-[11px] text-amber-100/65">{dirtySources.join(" · ")}</p> : null}
            </div>
          ) : null}

          <div key={editor.mode} className="story-graph-editor-panel">
          {editor.mode === "edit-node" || editor.mode === "create-node" ? (
            <StoryGraphNodeForm
              draft={editor.nodeDraft}
              kinds={editor.kinds}
              creating={editor.mode === "create-node"}
              busy={editor.busy}
              onBaseChange={editor.updateNodeBase}
              onDataChange={editor.updateNodeData}
              onSubmit={() => void editor.saveNode()}
              onCancel={() => createKind || !node ? onClose() : editor.setMode("details")}
            />
          ) : editor.mode === "create-edge" ? (
            <StoryGraphEdgeForm
              draft={editor.edgeDraft}
              nodes={allNodes}
              busy={editor.busy}
              onChange={editor.updateEdge}
              onSubmit={() => void editor.saveEdge()}
              onCancel={() => editor.setMode("details")}
            />
          ) : editor.mode === "delete-node" ? (
            <DeleteNodeConfirmation node={displayNode} edgeCount={relatedEdges.length} busy={editor.busy} onConfirm={() => void editor.confirmDeleteNode()} onCancel={() => editor.setMode("details")} />
          ) : (
            <>
              {!readOnly ? (
                <StoryGraphNodeActions
                  onEdit={editor.beginEditNode}
                  onCreate={editor.beginCreateNode}
                  onConnect={editor.beginCreateEdge}
                  onDelete={() => editor.setMode("delete-node")}
                  disabled={editor.busy}
                />
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                {sourceFile && onOpenSource ? <OpenButton icon={<ScrollText />} label={t("Mở tài liệu gốc", "Open source document")} onClick={() => onOpenSource(sourceFile)} /> : null}
                {editorSourceFile && onOpenSource ? <OpenButton icon={<ScrollText />} label={t("Mở tài liệu để sửa", "Open document to edit")} onClick={() => onOpenSource(editorSourceFile)} /> : null}
                {chapter && onOpenChapter ? <OpenButton icon={<PenLine />} label={t("Mở trình soạn chương", "Open chapter editor")} onClick={() => onOpenChapter(chapter)} accent="sky" /> : null}
                {displayNode.kind === "outline" && onOpenOutline ? <OpenButton icon={<ExternalLink />} label={t("Mở màn hình dàn ý", "Open outline screen")} onClick={onOpenOutline} /> : null}
                {reviewId && onOpenReview ? <OpenButton icon={<FileCheck2 />} label={t("Mở đề xuất trong hộp duyệt", "Open proposal in review inbox")} onClick={() => onOpenReview(reviewId)} accent="sky" /> : null}
                {displayNode.kind === "foreshadow" && onOpenForeshadow ? <OpenButton icon={<ExternalLink />} label={t("Mở phục bút", "Open foreshadowing")} onClick={onOpenForeshadow} accent="fuchsia" /> : null}
              </div>

              <div className="mt-5 grid gap-4">
                {displayNode.kind === "outline" ? (
                  <details className="rounded-md border border-border px-3 py-2" open={skillProvenance.length > 0}>
                    <summary className="cursor-pointer text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-jade">
                      {t("Kỹ năng AI đã dùng", "AI skills used")} · {new Set(skillProvenance.map((entry) => entry.skillId)).size}
                    </summary>
                    {skillProvenance.length ? (
                      <div className="mt-3 grid gap-3">
                        {skillStages.map((stage) => <section key={stage}>
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{skillStageLabel(stage, t)}</div>
                          <div className="grid gap-2">{skillProvenance.filter((entry) => entry.usageStage === stage).map((entry) => (
                          <div key={`${entry.skillId}:${entry.usageStage}:${entry.usageStatus}:${entry.runId}`} className="rounded border border-border/70 px-2 py-1.5 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-foreground">{entry.skillName}</span>
                              <span className="text-muted-foreground">v{entry.skillVersion}</span>
                              <span title={skillStatusHint(entry.usageStatus, t)} className="rounded border border-border px-1.5 py-0.5 text-[11px] text-jade">{skillStatusLabel(entry.usageStatus, t)}</span>
                            </div>
                            <div className="mt-1 text-[11px] text-muted-foreground">{entry.skillScope} · {entry.usedAt}</div>
                            <div className="mt-1 break-all font-mono text-[10px] text-muted-foreground" title={entry.runId}>{t("Lần chạy", "Run")} {entry.runId}</div>
                            {entry.evidenceRef ? <div className="mt-1 break-all text-[11px] text-muted-foreground">{t("Bằng chứng", "Evidence")}: {entry.evidenceRef}</div> : null}
                          </div>
                        ))}</div></section>)}
                      </div>
                    ) : <p className="mt-2 text-xs text-muted-foreground">{t("Chưa xác minh được kỹ năng AI cho phiên bản nội dung này.", "No AI skill evidence verified for this content version.")}</p>}
                  </details>
                ) : null}
                {entries.map(([key, value]) => (
                  <section key={key}>
                    <div className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-foreground">{storyGraphFieldLabel(key)}</div>
                    <div className="mt-1 whitespace-pre-wrap text-xs leading-5 text-foreground">{formatValue(value)}</div>
                  </section>
                ))}
                {!entries.length && !skillProvenance.length ? <div className="text-xs text-muted-foreground">{t("Mục này chưa có thông tin bổ sung.", "This entry has no additional information.")}</div> : null}
              </div>

              <section className="mt-6 border-t border-border pt-4">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.14em] text-muted-foreground">
                  <Link2 className="h-3.5 w-3.5" /> {t("Liên kết trực tiếp", "Direct links")} · {relatedEdges.length}
                </div>
                <div className="mt-2 grid gap-1.5">
                  {relatedEdges.map((edge) => (
                    <RelatedEdgeRow
                      key={edge.id}
                      edge={edge}
                      currentNodeId={displayNode.id}
                      related={nodeById.get(edge.from === displayNode.id ? edge.to : edge.from)}
                      pendingDelete={editor.pendingEdgeId === edge.id}
                      busy={editor.busy}
                      readOnly={readOnly}
                      onSelect={onSelectNode}
                      onRequestDelete={() => editor.setPendingEdgeId(edge.id)}
                      onCancelDelete={() => editor.setPendingEdgeId("")}
                      onConfirmDelete={() => void editor.confirmDeleteEdge()}
                    />
                  ))}
                  {!relatedEdges.length ? <div className="text-xs text-muted-foreground">{t("Mục này chưa nối với mục nào khác.", "This entry is not linked to anything else yet.")}</div> : null}
                </div>
              </section>
            </>
          )}
          </div>
        </div>
      </aside>
  );
  if (hosted) return panel;
  return createPortal(
    <div className="fixed inset-0 z-[80]" aria-hidden={!presence.visible}>
      <button type="button" aria-label={t("Đóng chi tiết", "Close details")} onClick={onClose} data-visible={presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/55" />
      {panel}
    </div>,
    portalTarget!,
  );
}

function skillStatusLabel(status: "LOADED" | "APPLIED_REPORTED" | "EXECUTED", t: (vi: string, en: string) => string) {
  if (status === "LOADED") return t("Đã nạp", "Loaded");
  if (status === "APPLIED_REPORTED") return t("AI khai báo áp dụng", "AI reported applied");
  return t("Đã thực thi", "Executed");
}

function skillStageLabel(stage: "GENERATION" | "REVISION" | "CRITIQUE" | "VALIDATION", t: (vi: string, en: string) => string) {
  if (stage === "GENERATION") return t("Tạo nội dung", "Generation");
  if (stage === "REVISION") return t("Chỉnh sửa", "Revision");
  if (stage === "CRITIQUE") return t("Đánh giá", "Critique");
  return t("Kiểm tra", "Validation");
}

function skillStatusHint(status: "LOADED" | "APPLIED_REPORTED" | "EXECUTED", t: (vi: string, en: string) => string) {
  if (status === "LOADED") return t("Hệ thống xác nhận đã đọc kỹ năng AI; chưa chứng minh đã áp dụng.", "The system confirmed a skill read; application is unverified.");
  if (status === "APPLIED_REPORTED") return t("AI tự khai báo áp dụng; chưa có bằng chứng kiểm tra độc lập.", "The AI reported using this skill; no independent execution evidence is implied.");
  return t("Một bước kiểm tra cấu trúc gắn với kỹ năng AI đã chạy; điều này không chứng minh toàn bộ hướng dẫn sáng tác đã được áp dụng.", "A skill-linked structural check ran; this does not prove the full craft guidance was applied.");
}

function DeleteNodeConfirmation({ node, edgeCount, busy, onConfirm, onCancel }: { node: StoryGraphNode; edgeCount: number; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useUiLanguage();
  return (
    <div className="rounded-md border border-destructive/25 bg-destructive/5 p-4">
      <div className="text-sm font-semibold text-destructive">{t("Xóa mục", "Delete entry")} “{node.label || t("chưa đặt tên", "untitled")}”?</div>
      <p className="mt-2 text-xs leading-5 text-foreground">{t(`Mục này và ${edgeCount} liên kết của nó sẽ bị gỡ khỏi danh sách hiện hành. Tài liệu gốc không bị xóa.`, `This entry and its ${edgeCount} link(s) will be removed from the current list. The source document is not deleted.`)}</p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onConfirm} disabled={busy} className="rounded-md bg-destructive px-3 py-2 text-xs font-semibold text-destructive-foreground transition hover:opacity-85 disabled:opacity-40">{busy ? t("Đang đồng bộ…", "Syncing…") : t("Xác nhận xóa", "Confirm deletion")}</button>
        <button type="button" onClick={onCancel} disabled={busy} className="rounded-md border border-border px-3 py-2 text-xs text-muted-foreground transition hover:bg-secondary disabled:opacity-40">{t("Hủy", "Cancel")}</button>
      </div>
    </div>
  );
}

function RelatedEdgeRow({ edge, currentNodeId, related, pendingDelete, busy, readOnly, onSelect, onRequestDelete, onCancelDelete, onConfirmDelete }: {
  edge: StoryGraphEdge;
  currentNodeId: string;
  related?: StoryGraphNode;
  pendingDelete: boolean;
  busy: boolean;
  readOnly: boolean;
  onSelect?: (node: StoryGraphNode) => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const { t } = useUiLanguage();
  if (pendingDelete) return (
    <div className="rounded-md border border-destructive/25 bg-destructive/5 p-2.5 text-[11px] text-foreground">
      {t("Xóa liên kết này?", "Delete this link?")}
      <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={onConfirmDelete} className="rounded bg-destructive px-2 py-1 text-destructive-foreground disabled:opacity-40">{t("Xóa", "Delete")}</button><button type="button" disabled={busy} onClick={onCancelDelete} className="rounded border border-border px-2 py-1 disabled:opacity-40">{t("Hủy", "Cancel")}</button></div>
    </div>
  );
  const direction = edge.from === currentNodeId ? t("Nối tới", "Links to") : t("Được nối từ", "Linked from");
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-background p-2 transition hover:border-jade/30 hover:bg-secondary">
      <button type="button" disabled={!related} onClick={() => related && onSelect?.(related)} className="min-w-0 flex-1 text-left disabled:cursor-default">
        <div className="flex items-center justify-between gap-2"><span className="truncate text-xs text-foreground">{related?.label || (edge.from === currentNodeId ? edge.to : edge.from)}</span><span className="shrink-0 text-[10px] uppercase text-muted-foreground">{related ? kindLabel(related.kind, t) : t("mục", "entry")}</span></div>
        <div className="mt-0.5 truncate text-[10px] text-muted-foreground">{direction} · {localizeUiEnum(edge.kind, t)}{edge.role ? " · " + localizeUiEnum(edge.role, t) : ""}</div>
      </button>
      {!readOnly ? <button type="button" onClick={onRequestDelete} aria-label={t("Xóa liên kết này", "Delete this link")} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></button> : null}
    </div>
  );
}

function OpenButton({ icon, label, onClick, accent = "emerald" }: { icon: ReactNode; label: string; onClick: () => void; accent?: "emerald" | "sky" | "fuchsia" }) {
  const tone = accent === "sky" ? "border-info/25 text-info hover:bg-info/8" : accent === "fuchsia" ? "border-indigo-ink/25 text-indigo-ink hover:bg-indigo-ink/8" : "border-jade/25 text-jade hover:bg-jade/8";
  return <button type="button" onClick={onClick} className={"inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] transition " + tone}><span className="[&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>{label}</button>;
}

function chapterNumber(node: StoryGraphNode) {
  const data = isRecord(node.data) ? node.data : {};
  const value = Number(data.chapter ?? node.id.match(/(\d+)/)?.[1] ?? 0);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function isRecord(value: unknown): value is Record<string, JsonValue> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function formatValue(value: JsonValue | undefined) {
  if (value == null) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join("\n");
  return JSON.stringify(value, null, 2);
}

function drawerTitle(mode: string, node: StoryGraphNode, t: (vietnamese: string, english: string) => string) {
  if (mode === "edit-node") return t("Chỉnh sửa ", "Edit ") + (node.label || t("mục chưa đặt tên", "untitled entry"));
  if (mode === "create-node") return t("Thêm mục mới", "Add entry");
  if (mode === "create-edge") return t("Thêm liên kết từ ", "Add link from ") + (node.label || t("mục chưa đặt tên", "untitled entry"));
  if (mode === "delete-node") return t("Xác nhận xóa ", "Confirm deletion of ") + (node.label || t("mục chưa đặt tên", "untitled entry"));
  return t("Chi tiết ", "Details: ") + (node.label || t("mục chưa đặt tên", "untitled entry"));
}

function modeLabel(mode: string, kind: string, t: (vietnamese: string, english: string) => string) {
  if (mode === "edit-node") return t("Chỉnh sửa ", "Edit ") + kindLabel(kind, t);
  if (mode === "create-node") return t("Thêm mục", "Add entry");
  if (mode === "create-edge") return t("Thêm liên kết", "Add link");
  if (mode === "delete-node") return t("Xóa mục", "Delete entry");
  return kindLabel(kind, t);
}
