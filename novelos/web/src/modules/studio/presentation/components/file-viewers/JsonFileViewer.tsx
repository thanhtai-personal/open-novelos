import { useMemo } from "react";
import { TextFileViewer } from "@/modules/studio/presentation/components/file-viewers/TextFileViewer";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function JsonFileViewer({ content }: { content: string }) {
  const { t } = useUiLanguage();
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, text: JSON.stringify(JSON.parse(content), null, 2) };
    } catch (error) {
      return { ok: false as const, text: content, error: error instanceof Error ? error.message : t("JSON không hợp lệ", "Invalid JSON") };
    }
  }, [content, t]);

  return (
    <div className="grid gap-2">
      {!parsed.ok && <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{t("Không thể phân tích JSON", "Unable to parse JSON")}: {parsed.error}. {t("Đang hiển thị nội dung gốc.", "Showing the original content.")}</div>}
      <TextFileViewer content={parsed.text} label={parsed.ok ? t("JSON đã định dạng", "Formatted JSON") : t("JSON nguồn", "Source JSON")} />
    </div>
  );
}
