import { KeyRound, Loader2, Save, ShieldCheck, Trash2 } from "lucide-react";
import { useAiProjectCredentialSettings } from "@/modules/ai-credits/presentation/hooks/useAiProjectCredentialSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AiProjectCredentialSettings({
  projectId,
  localProjectId,
}: {
  projectId: string;
  localProjectId?: string;
}) {
  const { t } = useUiLanguage();
  const { keys, setKeys, configured, loading, busy, notice, save, remove } =
    useAiProjectCredentialSettings(projectId, localProjectId);

  return (
    <section className="xianxia-panel grid gap-4 p-4 sm:p-5">
      <header className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-jade/20 bg-jade/10"><KeyRound className="h-4 w-4 text-jade" /></div>
        <div>
          <h3 className="font-semibold">{t("API key cho chat AI", "API keys for AI chat")}</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Khóa được mã hóa bằng AES-256-GCM trước khi lưu trên đám mây. Trình duyệt chỉ nhận trạng thái đã cấu hình và không bao giờ đọc lại khóa.", "Keys are encrypted with AES-256-GCM before storage in Cloud. The browser only receives configured status and can never read the key back.")}</p>
        </div>
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        {(["openai", "anthropic"] as const).map((provider) => (
          <div key={provider} className="grid gap-2 rounded-md border border-border bg-background/25 p-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`ai-key-${provider}`} className="text-xs font-medium text-foreground">{provider === "openai" ? "OpenAI" : "Anthropic"}</label>
              <span className={`text-[11px] ${configured[provider] ? "text-emerald-300" : "text-muted-foreground"}`}>{loading ? t("Đang kiểm tra…", "Checking…") : configured[provider] ? t("Đã lưu", "Saved") : t("Chưa cấu hình", "Not configured")}</span>
            </div>
            <input
              id={`ai-key-${provider}`}
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              value={keys[provider]}
              onChange={(event) => setKeys((current) => ({ ...current, [provider]: event.target.value }))}
              placeholder={configured[provider] ? t("Nhập để thay API key đã lưu", "Enter to replace saved API key") : provider === "openai" ? "sk-..." : "sk-ant-..."}
              className="min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:border-jade/50"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void save(provider)} disabled={Boolean(busy) || loading || !keys[provider].trim()} className="inline-flex h-8 items-center gap-1.5 rounded bg-jade/15 px-3 text-xs font-medium text-jade hover:bg-jade/20 disabled:opacity-40">
                {busy === provider ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{t("Lưu key", "Save key")}
              </button>
              {configured[provider] && <button type="button" onClick={() => void remove(provider)} disabled={Boolean(busy)} className="inline-flex h-8 items-center gap-1.5 rounded border border-red-300/20 px-3 text-xs text-red-200 hover:bg-red-300/5 disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" />{t("Xóa key", "Delete key")}</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-2 rounded-md border border-amber-300/15 bg-amber-300/5 p-3 text-xs leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
        <p>{t("Chỉ nhập khóa trên thiết bị tin cậy. Khóa có thể làm phát sinh chi phí theo tài khoản nhà cung cấp của bạn; hãy xóa khóa khi không còn dùng.", "Only enter keys on a trusted device. A key can incur charges on your provider account; delete it when you no longer use it.")}</p>
      </div>
      <InlineNotice show={Boolean(notice)} visibleClassName="">{notice}</InlineNotice>
    </section>
  );
}
