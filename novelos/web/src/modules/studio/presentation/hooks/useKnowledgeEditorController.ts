import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { importFileAsMarkdown, markdownToRichHtml, richElementToMarkdown } from "@/modules/authoring/presentation/utils/rich-markdown";
import type { KnowledgeImportProposal, KnowledgeKind, KnowledgeTemplateView } from "@/modules/studio/domain/knowledge.types";
import { knowledgeTemplatesQuery } from "@/modules/studio/queries/knowledge.queries";
import { knowledgeService } from "@/modules/studio/services/knowledge.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export type KnowledgeEditorMode = "rich" | "source" | "preview";

function kindFromPath(path: string): KnowledgeKind {
  if (path.startsWith("characters/")) return "character";
  if (path.startsWith("writing-profile/")) return "style";
  if (path.startsWith("research/")) return "reference";
  if (/timeline/i.test(path)) return "timeline";
  return "worldbuilding";
}

export function useKnowledgeEditorController(studio: StudioController, styleOnly: boolean) {
  const { t } = useUiLanguage();
  const projectId = studio.data?.project.id ?? "";
  const templatesQuery = useQuery(knowledgeTemplatesQuery(projectId));
  const [path, setPath] = useState("");
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [kind, setKind] = useState<KnowledgeKind>(styleOnly ? "style" : "worldbuilding");
  const [mode, setMode] = useState<KnowledgeEditorMode>("rich");
  const [proposal, setProposal] = useState<KnowledgeImportProposal | null>(null);
  const [lastRevisionId, setLastRevisionId] = useState("");
  const [lastRevisionPath, setLastRevisionPath] = useState("");
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const richRef = useRef<HTMLDivElement>(null);
  const lastRichValue = useRef("");
  const renderedRichRoot = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const preview = studio.preview;
    if (!preview || !/\.md$/i.test(preview.path)) return;
    if (styleOnly && !preview.path.startsWith("writing-profile/")) return;
    setPath(preview.path);
    setContent(preview.content);
    setSavedContent(preview.content);
    setKind(kindFromPath(preview.path));
    setProposal(null);
    setLastRevisionId("");
    setLastRevisionPath("");
    setNotice("");
    setMode("rich");
  }, [studio.preview, styleOnly]);

  useEffect(() => {
    if (mode !== "rich") {
      renderedRichRoot.current = null;
      return;
    }
    const root = richRef.current;
    if (!root) return;
    const isNewRoot = renderedRichRoot.current !== root;
    if (isNewRoot || content !== lastRichValue.current) {
      root.innerHTML = markdownToRichHtml(content);
      lastRichValue.current = content;
    }
    renderedRichRoot.current = root;
  }, [content, mode]);

  function emitRichContent() {
    const root = richRef.current;
    if (!root) return;
    const markdown = richElementToMarkdown(root);
    lastRichValue.current = markdown;
    setContent(markdown);
  }

  function richCommand(command: string, argument?: string) {
    const root = richRef.current;
    if (!root) return;
    root.focus();
    document.execCommand(command, false, argument);
    emitRichContent();
  }

  function changeMode(nextMode: KnowledgeEditorMode) {
    if (nextMode === mode) return;
    if (mode === "rich" && richRef.current) emitRichContent();
    setMode(nextMode);
  }

  function resetEditorState() {
    setLastRevisionId("");
    setLastRevisionPath("");
  }

  async function importKnowledgeFile(file: File) {
    if (!projectId) return;
    setWorking(true);
    setNotice("");
    try {
      const imported = await importFileAsMarkdown(file);
      const normalizedName = file.name.replace(/\.(?:txt|docx)$/i, ".md");
      const next = await knowledgeService.previewImport(projectId, {
        fileName: normalizedName,
        content: imported.markdown,
      });
      setProposal(next);
      setPath(next.proposedPath);
      setContent(next.content);
      setSavedContent("");
      setKind(styleOnly ? "style" : next.kind);
      setMode("rich");
      resetEditorState();
      setNotice(imported.warnings.length
        ? `Đã phân tích ${imported.sourceName}; có ${imported.warnings.length} cảnh báo chuyển đổi. Đây mới là đề xuất.`
        : `Đã phân tích ${imported.sourceName}. Đây mới là đề xuất; chưa ghi vào Canon/source.`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không import được file.");
    } finally {
      setWorking(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function useTemplate(row: KnowledgeTemplateView) {
    setProposal(null);
    setPath(row.proposedPath);
    setContent(row.content);
    setSavedContent("");
    setKind(styleOnly ? "style" : row.kind);
    setMode("rich");
    resetEditorState();
    setNotice(`Đã nạp mẫu “${row.label}”. Hãy đổi tên/đường dẫn và điền dữ liệu trước khi lưu.`);
  }

  function startBlank() {
    setProposal(null);
    setPath(styleOnly ? "writing-profile/imports/huong-dan-moi.md" : "canon/imports/worldbuilding/ghi-chu-moi.md");
    setContent(styleOnly ? "# Hướng dẫn văn phong mới\n\n" : "# Ghi chú tri thức mới\n\n");
    setSavedContent("");
    setKind(styleOnly ? "style" : "worldbuilding");
    setMode("rich");
    resetEditorState();
    setNotice("Đang tạo tài liệu mới. Chưa ghi vào source.");
  }

  async function save() {
    if (!projectId || !path.trim() || !content.trim()) return;
    setWorking(true);
    setNotice("");
    try {
      let result: Awaited<ReturnType<typeof knowledgeService.saveSource>>;
      try {
        result = await knowledgeService.saveSource(projectId, { path: path.trim(), content, kind });
      } catch (caught) {
        throw new Error(`Lưu Local thất bại: ${caught instanceof Error ? caught.message : "không ghi được source."}`);
      }
      setSavedContent(content.endsWith("\n") ? content : `${content}\n`);
      setLastRevisionId(result.revisionId);
      setLastRevisionPath(result.path);
      setProposal(null);
      setNotice(t(`Đã lưu ${result.path}. Đang cập nhật chỉ mục...`, `Saved ${result.path}. Updating the index...`));
      let indexError = "";
      try {
        await studio.sync();
        await studio.openFile({ path: result.path }, styleOnly ? "style" : "source");
      } catch (caught) {
        indexError = caught instanceof Error ? caught.message : "lỗi không xác định.";
      }
      const outcome = await syncLocalSaveToCloud(studio.data?.cloudSync.remoteProjectId, [result.path]);
      const cloudMessage = localSaveOutcomeMessage(outcome, t);
      const indexMessage = indexError
        ? t(`Cập nhật chỉ mục thất bại: ${indexError}`, `Index update failed: ${indexError}`)
        : t(`Chỉ mục đã cập nhật: ${result.path}. Có thể hoàn tác revision vừa ghi.`, `Index updated: ${result.path}. You can roll back this revision.`);
      setNotice(`${cloudMessage} ${indexMessage}`);
    } catch (caught) {
      setNotice(caught instanceof Error
        ? caught.message
        : t("Lưu Local thất bại: không ghi được tri thức.", "Local save failed: could not write the knowledge source."));
    } finally {
      setWorking(false);
    }
  }

  async function rollback() {
    if (!projectId || !lastRevisionId) return;
    setWorking(true);
    setNotice("");
    try {
      const result = await knowledgeService.rollback(projectId, lastRevisionId);
      resetEditorState();
      let indexError = "";
      try {
        await studio.sync();
        if (result.restored) await studio.openFile({ path: result.path }, styleOnly ? "style" : "source");
        else {
          setPath("");
          setContent("");
          setSavedContent("");
        }
      } catch (cause) {
        indexError = cause instanceof Error ? cause.message : "lỗi không xác định.";
      }
      const outcome = await syncLocalSaveToCloud(studio.data?.cloudSync.remoteProjectId, [result.path]);
      const action = result.deletedCreatedFile ? `Đã hoàn tác: xóa file mới ${result.path}.` : `Đã hoàn tác ${result.path} về bản trước.`;
      setNotice(`${action} ${localSaveOutcomeMessage(outcome, t)}${indexError ? ` ${t(`Cập nhật chỉ mục thất bại: ${indexError}`, `Index update failed: ${indexError}`)}` : ""}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? t(`Lưu Local thất bại: ${caught.message}`, `Local save failed: ${caught.message}`) : t("Lưu Local thất bại: không hoàn tác được revision.", "Local save failed: could not roll back the revision."));
    } finally {
      setWorking(false);
    }
  }

  const templates = templatesQuery.data ?? [];
  return {
    path, setPath, content, setContent, savedContent, kind, setKind, mode, changeMode,
    templates: templates.filter((row) => !styleOnly || row.kind === "style"),
    proposal, lastRevisionId, lastRevisionPath, working, notice,
    fileRef, richRef, emitRichContent, richCommand, importKnowledgeFile, useTemplate, startBlank, save, rollback,
    dirty: content !== savedContent,
  };
}
