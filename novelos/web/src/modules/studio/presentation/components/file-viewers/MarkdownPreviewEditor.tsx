import { Code2, Eye } from "lucide-react";
import { MarkdownFileViewer } from "@/modules/studio/presentation/components/file-viewers/MarkdownFileViewer";
import { useMarkdownPreviewMode } from "@/modules/studio/presentation/hooks/useMarkdownPreviewMode";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type MarkdownPreviewEditorProps = {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  rows?: number;
  maxLength?: number;
  spellCheck?: boolean;
  editorClassName?: string;
  previewClassName?: string;
};

export function MarkdownPreviewEditor({
  value,
  onChange,
  ariaLabel,
  disabled = false,
  rows = 18,
  maxLength,
  spellCheck = false,
  editorClassName = "",
  previewClassName = "",
}: MarkdownPreviewEditorProps) {
  const { t } = useUiLanguage();
  const [mode, setMode] = useMarkdownPreviewMode();

  return (
    <div className="min-w-0">
      <div
        role="group"
        aria-label={t("Chế độ nội dung Markdown", "Markdown content mode")}
        className="mb-2 inline-flex max-w-full rounded-md border border-border bg-background/50 p-0.5 text-xs"
      >
        <button
          type="button"
          aria-pressed={mode === "write"}
          onClick={() => setMode("write")}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade ${mode === "write" ? "bg-jade/15 font-semibold text-jade" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Code2 className="h-3.5 w-3.5" />
          {t("Soạn thảo", "Write")}
        </button>
        <button
          type="button"
          aria-pressed={mode === "preview"}
          onClick={() => setMode("preview")}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded px-3 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade ${mode === "preview" ? "bg-jade/15 font-semibold text-jade" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Eye className="h-3.5 w-3.5" />
          {t("Xem trước", "Preview")}
        </button>
      </div>
      {mode === "preview" ? (
        <div
          role="region"
          aria-label={t("Xem trước nội dung Markdown", "Markdown content preview")}
          className={`min-w-0 rounded-md border border-border bg-background/30 ${previewClassName}`}
        >
          <MarkdownFileViewer content={value} previewOnly />
        </div>
      ) : (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          rows={rows}
          maxLength={maxLength}
          spellCheck={spellCheck}
          aria-label={ariaLabel}
          className={`w-full resize-y rounded-md border border-input bg-background/40 p-4 font-mono text-sm leading-7 text-foreground/90 outline-none transition-colors focus:border-jade disabled:cursor-wait disabled:opacity-70 ${editorClassName}`}
        />
      )}
    </div>
  );
}
