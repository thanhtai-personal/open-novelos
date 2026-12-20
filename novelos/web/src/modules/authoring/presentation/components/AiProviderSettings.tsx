import {
  Bot,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Wifi,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  AiSettingsView,
  AuthoringProvider,
} from "@/modules/authoring/domain/authoring.types";
import { OllamaModelSettings } from "@/modules/authoring/presentation/components/OllamaModelSettings";
import { useAiProviderSettings } from "@/modules/authoring/presentation/hooks/useAiProviderSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useToggleState } from "@/shared/presentation/hooks/useToggleState";

const PROVIDER_LABEL: Record<AuthoringProvider, string> = {
  ollama: "Ollama local",
  openai: "GPT / OpenAI",
  anthropic: "Claude / Anthropic",
};

export function AiProviderSettings({
  projectId,
  cloudProjectId,
  onSaved,
}: {
  projectId: string;
  cloudProjectId?: string | null;
  onSaved?: (next: AiSettingsView) => void | Promise<void>;
}) {
  const ai = useAiProviderSettings(projectId, onSaved, cloudProjectId);
  const { t } = useUiLanguage();
  if (!ai.view || !ai.draft) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/45 p-4 text-xs text-slate-500">
        {t("Đang tải cấu hình AI...", "Loading AI settings...")}
      </div>
    );
  }
  const currentView = ai.view;
  const currentDraft = ai.draft;
  const providers = ai.providers;
  const credentials = ai.credentials;
  const busy = ai.busy;
  const notice = ai.notice;
  const selected = currentDraft.defaultProvider;
  const normalizeBaseUrl = (value: string) => value.trim().replace(/\/+$/, "");
  const scanMatchesDraft = ai.ollamaScan && normalizeBaseUrl(ai.ollamaScan.baseUrl) === normalizeBaseUrl(currentDraft.ollama.baseUrl);
  const viewMatchesDraft = normalizeBaseUrl(currentView.ollama.baseUrl) === normalizeBaseUrl(currentDraft.ollama.baseUrl);
  const discoveredOllama = scanMatchesDraft ? ai.ollamaScan : viewMatchesDraft ? currentView.ollama : null;
  const ollamaModels = discoveredOllama?.models ?? [];
  return (
    <section className="border-y border-border/70 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-medium text-slate-200">
            <Bot className="h-4 w-4 text-indigo-300" /> {t("AI sáng tác", "Writing AI")}
            <InstructionView
              title={t("Cách chọn nhà cung cấp", "How to choose a provider")}
              tooltip={t("Chọn nhà cung cấp đang dùng; cấu hình của các nhà cung cấp khác được lưu riêng và không ảnh hưởng đến tác vụ hiện tại.", "Choose the active provider; other provider settings stay separate and do not affect the current task.")}
              tone="help"
            >
              {t("Khóa API là thông tin xác thực chỉ lưu cục bộ trong trình duyệt; cấu hình nhà cung cấp được lưu riêng qua dịch vụ.", "API keys are browser-local credentials; provider settings are stored separately through the service.")}
            </InstructionView>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void ai.save()}
          disabled={Boolean(busy)}
          className="inline-flex h-10 items-center gap-2 rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white transition-[background-color,opacity] duration-200 hover:bg-indigo-400 disabled:opacity-40"
        >
          {busy === "save" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}{" "}
          {t("Lưu AI", "Save AI")}
        </button>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-300/15 bg-amber-300/5 px-3 py-2.5 text-xs leading-5 text-slate-400">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
        <p>
          {cloudProjectId
            ? t("Khóa API được mã hóa và lưu trên đám mây; khóa đã lưu không được điền lại. Chỉ nhập khóa trên thiết bị tin cậy vì nhà cung cấp có thể tính phí vào tài khoản của bạn. Hãy xóa khóa khi không còn dùng.", "API keys are encrypted and stored in Cloud; saved keys are never filled back in. Only enter a key on a trusted device because your provider may charge your account. Delete keys when you no longer use them.")
            : t("Khóa API của dự án cục bộ chỉ được giữ trong sessionStorage của trình duyệt này. Chỉ nhập khóa trên thiết bị tin cậy vì nhà cung cấp có thể tính phí vào tài khoản của bạn. Hãy xóa khóa khi không còn dùng.", "Local-project API keys stay in this browser's sessionStorage. Only enter them on a trusted device; your provider may charge your account. Delete keys when you no longer use them.")}
        </p>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {(["ollama", "openai", "anthropic"] as AuthoringProvider[]).map(
          (id) => {
            const row = providers.find((item) => item.id === id);
            const ready = ai.canChoose(id);
            const active = selected === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() =>
                  ai.setDraft({ ...currentDraft, defaultProvider: id })
                }
                className={`min-w-0 border-l-2 px-3 py-2.5 text-left transition-[background-color,border-color] duration-200 ${active ? "border-indigo-400/70 bg-indigo-400/10" : "border-slate-800 hover:border-slate-700 hover:bg-slate-900/30"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-200">
                    {row?.label ?? t(PROVIDER_LABEL[id], PROVIDER_LABEL[id])}
                  </span>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${ready ? "bg-emerald-400" : "bg-amber-400"}`}
                  />
                </div>
                <div className="mt-1 truncate text-[11px] text-slate-500">
                  {id === "ollama"
                    ? currentDraft.ollama.model
                    : id === "openai"
                      ? currentDraft.openai.model
                      : currentDraft.anthropic.model}
                </div>
              </button>
            );
          },
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2 border-y border-slate-800 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${discoveredOllama?.available ? "bg-emerald-400" : "bg-red-400"}`}
            />
            {discoveredOllama?.available
              ? t("Ollama trực tuyến", "Ollama online")
              : t("Ollama ngoại tuyến", "Ollama offline")}
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-500">
            {currentDraft.ollama.baseUrl} ·{" "}
            {discoveredOllama?.available
              ? t(
                  `${discoveredOllama.models.length} model local`,
                  `${discoveredOllama.models.length} local models`,
                )
              : (discoveredOllama?.error ??
                t("Không kết nối được Ollama", "Cannot connect to Ollama"))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void ai.test("ollama")}
          disabled={Boolean(busy)}
          className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          {busy === "ollama" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}{" "}
          {t("Kiểm tra Ollama", "Check Ollama")}
        </button>
      </div>

      <div className="mt-3 border-b border-slate-800 pb-3">
        {selected === "ollama" && (
          <OllamaModelSettings
            baseUrl={currentDraft.ollama.baseUrl}
            model={currentDraft.ollama.model}
            models={ollamaModels}
            discovery={discoveredOllama}
            busy={busy}
            onBaseUrlChange={(baseUrl) => ai.setDraft({ ...currentDraft, ollama: { ...currentDraft.ollama, baseUrl } })}
            onModelChange={(model) => ai.setDraft({ ...currentDraft, ollama: { ...currentDraft.ollama, model } })}
            onTest={() => void ai.test("ollama")}
            onScan={() => void ai.refreshOllamaModels()}
          />
        )}

        {selected === "openai" && (
          <div className="grid gap-3 lg:grid-cols-[minmax(14rem,0.55fr)_minmax(20rem,1fr)_auto] lg:items-end">
            <CompactField label={t("Mô hình GPT", "GPT model")}>
              <input
                value={currentDraft.openai.model}
                onChange={(event) =>
                  ai.setDraft({
                    ...currentDraft,
                    openai: {
                      ...currentDraft.openai,
                      model: event.target.value,
                    },
                  })
                }
                placeholder="gpt-5.6"
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-emerald-300/50"
              />
            </CompactField>
            <CompactField label={t("OpenAI API key", "OpenAI API key")}>
              <div className="grid gap-1.5">
                <ApiKeyInput
                  value={credentials.openaiApiKey}
                  saved={Boolean(cloudProjectId && ai.cloudConfigured.openai)}
                  placeholder={cloudProjectId && ai.cloudConfigured.openai ? t("Nhập để thay key đã lưu", "Enter to replace saved key") : "OpenAI API key"}
                  onChange={(value) => ai.updateCredential("openai", value)}
                  onClear={() => void ai.clearCredential("openai")}
                />
                {cloudProjectId && <span className="text-[11px] text-slate-500">{ai.cloudCredentialStatusLoading ? t("Đang đọc trạng thái khóa trên đám mây…", "Checking Cloud key…") : ai.cloudConfigured.openai ? t("Khóa API đã được mã hóa và lưu trên đám mây", "API key is encrypted and saved in Cloud") : t("Khóa API sẽ được mã hóa khi bấm Lưu AI", "API key will be encrypted when you save AI")}</span>}
              </div>
            </CompactField>
            <TestButton
              busy={busy === "openai"}
              disabled={!credentials.openaiApiKey.trim() && !ai.cloudConfigured.openai}
              onClick={() => void ai.test("openai")}
            />
          </div>
        )}

        {selected === "anthropic" && (
          <div className="grid gap-3 lg:grid-cols-[minmax(14rem,0.55fr)_minmax(20rem,1fr)_auto] lg:items-end">
            <CompactField label={t("Mô hình Claude", "Claude model")}>
              <input
                value={currentDraft.anthropic.model}
                onChange={(event) =>
                  ai.setDraft({
                    ...currentDraft,
                    anthropic: { model: event.target.value },
                  })
                }
                placeholder="claude-sonnet-4-20250514"
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-emerald-300/50"
              />
            </CompactField>
            <CompactField label={t("Anthropic API key", "Anthropic API key")}>
              <div className="grid gap-1.5">
                <ApiKeyInput
                  value={credentials.anthropicApiKey}
                  saved={Boolean(cloudProjectId && ai.cloudConfigured.anthropic)}
                  placeholder={cloudProjectId && ai.cloudConfigured.anthropic ? t("Nhập để thay key đã lưu", "Enter to replace saved key") : "Anthropic API key"}
                  onChange={(value) => ai.updateCredential("anthropic", value)}
                  onClear={() => void ai.clearCredential("anthropic")}
                />
                {cloudProjectId && <span className="text-[11px] text-slate-500">{ai.cloudCredentialStatusLoading ? t("Đang đọc trạng thái khóa trên đám mây…", "Checking Cloud key…") : ai.cloudConfigured.anthropic ? t("Khóa API đã được mã hóa và lưu trên đám mây", "API key is encrypted and saved in Cloud") : t("Khóa API sẽ được mã hóa khi bấm Lưu AI", "API key will be encrypted when you save AI")}</span>}
              </div>
            </CompactField>
            <TestButton
              busy={busy === "anthropic"}
              disabled={!credentials.anthropicApiKey.trim() && !ai.cloudConfigured.anthropic}
              onClick={() => void ai.test("anthropic")}
            />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
        <InlineNotice
          show={Boolean(notice)}
          visibleClassName=""
          className="min-w-[16rem] flex-1"
        >
          {notice}
        </InlineNotice>
        {!notice && (
          <span className="min-h-5 flex-1 text-xs text-slate-600">
            {t("Thay đổi chỉ có hiệu lực sau khi bấm Lưu AI. Key đã lưu được xóa ngay bằng nút thùng rác.", "Changes take effect after you click Save AI. Saved keys are deleted immediately with the trash button.")}
          </span>
        )}
        <details className="text-[11px] text-slate-600">
          <summary className="cursor-pointer">{t("Bảo mật API key", "API key security")}</summary>
          <p className="mt-2 max-w-xl leading-5">
            {cloudProjectId
              ? t("Khóa được mã hóa bằng AES-256-GCM trên API NovelOS và dùng chung với dự án cục bộ đã liên kết. Trình duyệt chỉ nhận trạng thái đã lưu, không nhận lại khóa. Hãy xóa khóa khi bạn không còn dùng.", "Keys are encrypted with AES-256-GCM by the NovelOS API and shared with the linked Local project. The browser only receives saved status and never receives the key. Delete keys when you no longer use them.")
              : t("Khóa của dự án cục bộ chưa liên kết chỉ được lưu trong sessionStorage của trình duyệt, không ghi vào .env, tệp cấu hình hay Git. Hãy xóa khóa khi không còn dùng và tránh dùng trên máy hoặc hồ sơ trình duyệt không tin cậy.", "Keys for an unlinked Local project stay in browser sessionStorage; they are not written to .env, config, or Git. Delete keys when you no longer use them and avoid untrusted devices or browser profiles.")}
          </p>
        </details>
      </div>
    </section>
  );
}

function CompactField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[11px] font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function ApiKeyInput({
  value,
  saved = false,
  placeholder,
  onChange,
  onClear,
}: {
  value: string;
  saved?: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onClear: () => void;
}) {
  const { t } = useUiLanguage();
  const visible = useToggleState(false);
  return (
    <div className="flex gap-1.5">
      <input
        type={visible.value ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-emerald-300/50"
      />
      <button
        type="button"
        onClick={visible.toggle}
        aria-label={visible.value ? t("Ẩn API key", "Hide API key") : t("Hiện API key", "Show API key")}
        className="grid w-9 shrink-0 place-items-center rounded-md border border-slate-700 text-slate-400 hover:bg-slate-800"
      >
        {visible.value ? (
          <EyeOff className="h-4 w-4" />
        ) : (
          <Eye className="h-4 w-4" />
        )}
      </button>
      <button
        type="button"
        onClick={onClear}
        disabled={!value && !saved}
        aria-label={t("Xóa API key", "Clear API key")}
        className="grid w-9 shrink-0 place-items-center rounded-md border border-slate-700 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function TestButton({
  busy,
  disabled,
  onClick,
}: {
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useUiLanguage();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Wifi className="h-3.5 w-3.5" />
      )}{" "}
      {t("Kiểm tra", "Check")}
    </button>
  );
}
