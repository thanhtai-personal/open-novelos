import { BrainCircuit, ShieldCheck } from "lucide-react";
import type {
  CreateSkillSynthesisRunInput,
  SkillSynthesisRun,
} from "@/modules/admin-skills/domain/correction-learning.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { useSkillSynthesisRunForm } from "@/modules/admin-skills/presentation/hooks/useSkillSynthesisRunForm";

const inputClass =
  "min-h-10 w-full rounded-md border border-input bg-background/60 px-3 py-2 text-sm text-foreground";

export function SkillSynthesisRunPanel({
  selectedCount,
  run,
  busy,
  onCreate,
  onRefresh,
}: {
  selectedCount: number;
  run: SkillSynthesisRun | null;
  busy: string | null;
  onCreate: (
    input: Omit<CreateSkillSynthesisRunInput, "experienceIds">,
  ) => void;
  onRefresh: () => void;
}) {
  const { t } = useUiLanguage();
  const form = useSkillSynthesisRunForm(selectedCount, onCreate);
  const { provider, setProvider, mode, setMode, model, setModel, apiKey, setApiKey, endpoint, setEndpoint, billingProjectId, setBillingProjectId, approvalPolicy, setApprovalPolicy, accepted, setAccepted, canRun } = form;

  return (
    <section className="rounded-xl border border-indigo-400/20 bg-gradient-to-br from-indigo-ink/10 to-transparent p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-indigo-300/20 bg-indigo-400/10">
          <BrainCircuit className="h-5 w-5 text-indigo-200" />
        </span>
        <div>
          <h2 className="font-semibold text-foreground">
            {t("Đúc kết bằng AI", "AI skill synthesis")}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t(
              "AI đọc tập bằng chứng đã chọn để đề xuất kỹ năng mới hoặc phiên bản cải tiến. Bằng chứng gốc không được đưa cho tác giả.",
              "AI reads the selected evidence set to propose a new skill or improved version. Raw evidence is never exposed to authors.",
            )}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("Nhà cung cấp", "Provider")}
          <select
            className={inputClass}
            value={provider}
            onChange={(event) =>
              setProvider(event.target.value as typeof provider)
            }
          >
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="openai_compatible">OpenAI-compatible</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("Phương thức", "Mode")}
          <select
            className={inputClass}
            value={mode}
            onChange={(event) => setMode(event.target.value as typeof mode)}
          >
            <option value="byok">BYOK</option>
            <option value="platform_credits">
              {t("Điểm AI hệ thống", "Platform credits")}
            </option>
          </select>
        </label>
        <Field
          label={t("Mô hình", "Model")}
          value={model}
          onChange={setModel}
        />
        {provider === "openai_compatible" ? (
          <Field
            label={t("Địa chỉ HTTPS", "HTTPS endpoint")}
            value={endpoint}
            onChange={setEndpoint}
          />
        ) : null}
        {mode === "byok" ? (
          <Field
            secret
            label={t("Khóa API · chỉ dùng lượt này", "API key · this run only")}
            value={apiKey}
            onChange={setApiKey}
          />
        ) : (
          <Field
            label={t("Mã dự án thanh toán", "Billing project ID")}
            value={billingProjectId}
            onChange={setBillingProjectId}
          />
        )}
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("Quyền duyệt", "Approval authority")}
          <select
            className={inputClass}
            value={approvalPolicy}
            onChange={(event) =>
              setApprovalPolicy(event.target.value as typeof approvalPolicy)
            }
          >
            <option value="MANUAL">
              {t("Admin duyệt thủ công", "Manual admin review")}
            </option>
            <option value="AI_ALLOWED">
              {t("Cho AI duyệt trong lượt này", "Allow AI for this run")}
            </option>
          </select>
        </label>
      </div>
      {mode === "platform_credits" ? (
        <label className="mt-3 flex items-start gap-2 rounded-md border border-amber-300/25 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100">
          <input
            className="mt-1"
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
          />
          {t(
            "Tôi xác nhận dùng điểm AI hệ thống cho đợt tổng hợp này.",
            "I accept platform-credit use for this synthesis run.",
          )}
        </label>
      ) : null}
      {approvalPolicy === "AI_ALLOWED" ? (
        <div className="mt-3 rounded-md border border-amber-300/30 bg-amber-300/8 p-3 text-xs leading-5 text-amber-100">
          <ShieldCheck className="mr-2 inline h-4 w-4" />
          {t(
            "Quyền này chỉ có hiệu lực một lần cho đợt sắp tạo. AI chỉ tự xuất bản đề xuất mà chính AI đánh dấu nên xuất bản; các đợt sau trở lại duyệt thủ công.",
            "This authority applies once to the run being created. AI only publishes proposals it recommends; future runs return to manual review.",
          )}
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <ActionButton
          variant="ai"
          loading={busy === "synthesis"}
          disabled={!canRun}
          icon={<BrainCircuit className="h-4 w-4" />}
          onClick={form.submit}
        >
          {t(
            `Tổng hợp ${selectedCount} bản ghi`,
            `Synthesize ${selectedCount} records`,
          )}
        </ActionButton>
        {run ? (
          <ActionButton
            size="sm"
            loading={busy === "refresh-run"}
            onClick={onRefresh}
          >
            {t("Làm mới kết quả", "Refresh result")}
          </ActionButton>
        ) : null}
        <span className="text-xs text-muted-foreground">
          {run
            ? `${run.status} · ${run.provider}/${run.model}`
            : t(
                "Chưa có đợt tổng hợp trong phiên này",
                "No synthesis run in this session",
              )}
        </span>
      </div>
      {run?.failureCode ? (
        <p className="mt-3 text-xs text-destructive">{run.failureCode}</p>
      ) : null}
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  secret = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  secret?: boolean;
}) {
  return (
    <label className="grid gap-1 text-xs text-muted-foreground">
      {label}
      <input
        type={secret ? "password" : "text"}
        autoComplete={secret ? "off" : undefined}
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
