import { useEffect, useRef, useState } from "react";
import type { EditorSelection } from "@/modules/authoring/presentation/editor.types";
import { importFileAsMarkdown, markdownToRichHtml, richElementToMarkdown } from "@/modules/authoring/presentation/utils/rich-markdown";

export type AuthorEditorMode = "rich" | "source" | "preview";

function findSelectionInMarkdown(markdown: string, selectedText: string, near = 0) {
  if (!selectedText) return { start: markdown.length, end: markdown.length, text: "" };
  const positions: number[] = [];
  let from = 0;
  while (from <= markdown.length) {
    const index = markdown.indexOf(selectedText, from);
    if (index < 0) break;
    positions.push(index);
    from = index + Math.max(1, selectedText.length);
  }
  if (!positions.length) return { start: 0, end: 0, text: selectedText };
  const start = positions.reduce(
    (best, current) => Math.abs(current - near) < Math.abs(best - near) ? current : best,
    positions[0],
  );
  return { start, end: start + selectedText.length, text: selectedText };
}

export function useAuthorChapterEditor({
  value,
  onChange,
  onSelectionChange,
}: {
  value: string;
  onChange: (value: string) => void;
  onSelectionChange: (selection: EditorSelection) => void;
}) {
  const richRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const lastRichValue = useRef("");
  // The exact source text last rendered into the rich surface, plus what
  // that surface serializes back to untouched. The HTML round-trip is
  // lossy (soft breaks join, blank lines collapse, a trailing newline is
  // added), so emitting the serialized form for an unedited chapter made
  // it look dirty on load. While the surface still serializes to the
  // baseline, emit the original source instead.
  const richBaseline = useRef<{ source: string; serialized: string } | null>(null);
  const renderedRichRoot = useRef<HTMLDivElement | null>(null);
  const lastSelectionStart = useRef(0);
  const [mode, setMode] = useState<AuthorEditorMode>("rich");
  const [importNotice, setImportNotice] = useState("");

  useEffect(() => {
    if (mode !== "rich") {
      renderedRichRoot.current = null;
      return;
    }
    const root = richRef.current;
    if (!root) return;
    const isNewRichRoot = renderedRichRoot.current !== root;
    if (isNewRichRoot || value !== lastRichValue.current) {
      root.innerHTML = markdownToRichHtml(value);
      lastRichValue.current = value;
      richBaseline.current = { source: value, serialized: richElementToMarkdown(root) };
    }
    renderedRichRoot.current = root;
  }, [mode, value]);

  function emitRichValue() {
    const root = richRef.current;
    if (!root) return;
    const serialized = richElementToMarkdown(root);
    const baseline = richBaseline.current;
    const markdown = baseline && serialized === baseline.serialized
      ? baseline.source
      : serialized;
    lastRichValue.current = markdown;
    onChange(markdown);
  }

  function updateRichSelection() {
    const root = richRef.current;
    if (!root || typeof window === "undefined") return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;
    const text = selection.toString();
    const mapped = findSelectionInMarkdown(value, text, lastSelectionStart.current);
    if (mapped.end > mapped.start) lastSelectionStart.current = mapped.start;
    onSelectionChange(mapped);
  }

  function richCommand(command: string, argument?: string) {
    const root = richRef.current;
    if (!root) return;
    root.focus();
    document.execCommand(command, false, argument);
    emitRichValue();
    updateRichSelection();
  }

  function changeMode(nextMode: AuthorEditorMode) {
    if (nextMode === mode) return;
    if (mode === "rich" && richRef.current) emitRichValue();
    setMode(nextMode);
  }

  async function importFile(file: File) {
    setImportNotice("");
    try {
      const result = await importFileAsMarkdown(file);
      onChange(result.markdown);
      onSelectionChange({ start: 0, end: 0, text: "" });
      setMode("rich");
      setImportNotice(
        result.warnings.length
          ? `Đã import ${result.sourceName}; DOCX có ${result.warnings.length} cảnh báo chuyển đổi.`
          : `Đã import ${result.sourceName} vào Draft. Kiểm tra lại rồi lưu.`,
      );
    } catch (caught) {
      setImportNotice(caught instanceof Error ? caught.message : "Không import được file.");
    } finally {
      if (importRef.current) importRef.current.value = "";
    }
  }

  return {
    mode,
    importNotice,
    richRef,
    importRef,
    changeMode,
    importFile,
    emitRichValue,
    updateRichSelection,
    richCommand,
  };
}
