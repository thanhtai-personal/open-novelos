import { Bot, CheckCircle2, RotateCcw, Sparkles, Square } from "lucide-react";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { InstructionView } from "@/shared/presentation/InstructionView";
import type { ChapterListController } from "@/modules/studio/presentation/hooks/useChapterListController";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDecimal } from "@/shared/i18n/formatters";

export function ChapterListAiToolbar({ controller }: { controller: ChapterListController }) {
  const { language, t } = useUiLanguage();
  const {
    fromChapter, setFromChapter,
    toChapter, setToChapter,
    instruction, setInstruction,
    activeJob, latestListJob, recoverableListJob, jobActionBusy, outlineChapterizationPlan,
  } = controller;
  const unreviewedCount = outlineChapterizationPlan.eligibleNodeIds.length
    + outlineChapterizationPlan.unreviewedReadyNodeIds.length;
  const warningCount = outlineChapterizationPlan.warningNodeIds.length;
  const latestResult = latestListJob?.result && typeof latestListJob.result === "object" && !Array.isArray(latestListJob.result)
    ? latestListJob.result as Record<string, unknown>
    : null;
  const latestEnvelope = latestResult?.graphContextEnvelope && typeof latestResult.graphContextEnvelope === "object" && !Array.isArray(latestResult.graphContextEnvelope)
    ? latestResult.graphContextEnvelope as Record<string, unknown>
    : null;
  const envelopeCount = (key: string) => Array.isArray(latestEnvelope?.[key]) ? latestEnvelope[key].length : 0;

  return (
    <section className="border-y border-border/70 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs text-slate-500">
          {t("Từ chương", "From chapter")}
          <input
            type="number"
            min={1}
            value={fromChapter}
            onChange={(event) => setFromChapter(Math.max(1, Number(event.target.value)))}
            className="w-28 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50"
          />
        </label>
        <label className="grid gap-1 text-xs text-slate-500">
          {t("Đến chương", "To chapter")}
          <input
            type="number"
            min={fromChapter}
            value={toChapter}
            onChange={(event) => setToChapter(Math.max(fromChapter, Number(event.target.value)))}
            className="w-28 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-200 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50"
          />
        </label>
        <input
          value={instruction}
          onChange={(event) => setInstruction(event.target.value)}
          placeholder={t("Ý tác giả cho mạch truyện/chặng này...", "Author direction for this arc/section...")}
          className="min-w-[16rem] flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50 focus:bg-slate-950/95"
        />
        <ActionButton
          variant="ai"
          onClick={() => void controller.generateAi()}
          disabled={Boolean(activeJob) || Boolean(jobActionBusy)}
          loading={Boolean(activeJob) || jobActionBusy === "start"}
          icon={<Bot className="h-4 w-4" />}
          className="min-w-[11.5rem]"
        >
          {activeJob
            ? t("AI đang tạo...", "AI is generating...")
            : jobActionBusy === "start"
              ? t("Đang khởi động AI...", "Starting AI...")
              : controller.aiReady
                ? t("AI tạo danh sách", "AI generate list")
                : t("Tạo câu lệnh cho GPT", "Create GPT prompt")}
        </ActionButton>

        {!activeJob && unreviewedCount > 0 && (
          <ActionButton
            variant="warning"
            onClick={() => void controller.confirmOutlineReview()}
            disabled={Boolean(jobActionBusy)}
            loading={jobActionBusy === "confirm-review"}
            icon={<CheckCircle2 className="h-4 w-4" />}
          >
            {t("Xác nhận đã xem lại", "Confirm reviewed")}
          </ActionButton>
        )}

        {activeJob && (
          <ActionButton
            variant="danger"
            onClick={() => void controller.cancelAi()}
            disabled={Boolean(jobActionBusy)}
            loading={jobActionBusy === "cancel"}
            icon={<Square className="h-3.5 w-3.5" />}
          >
            {t("Hủy", "Cancel")}
          </ActionButton>
        )}

        {!activeJob && latestListJob?.status === "completed" && latestListJob.rollbackAvailable && (
          <div className="flex items-center gap-1.5">
            <ActionButton
              variant="warning"
              onClick={() => void controller.rollbackAi()}
              disabled={Boolean(jobActionBusy)}
              loading={jobActionBusy === "rollback"}
              icon={<RotateCcw className="h-4 w-4" />}
            >
              {t("Hoàn tác AI", "Undo AI")}
            </ActionButton>
            <InstructionView
              title={t("Hoàn tác AI", "Undo AI")}
              tooltip={t(`Khôi phục Chương ${latestListJob.chapter}-${latestListJob.toChapter ?? latestListJob.chapter} về ảnh chụp trước khi AI chạy.`, `Restore Chapters ${latestListJob.chapter}-${latestListJob.toChapter ?? latestListJob.chapter} to the snapshot from before the AI job.`)}
              tone="warning"
            >
              <p>{t("NovelOS chỉ hoàn tác phần danh sách chương do tác vụ AI này thay đổi, dựa trên ảnh chụp được lưu trước khi tác vụ chạy.", "NovelOS only rolls back the chapter-list portion changed by this AI job, using the snapshot stored before it ran.")}</p>
            </InstructionView>
          </div>
        )}

        {!activeJob && recoverableListJob && (
          <div className="flex items-center gap-1.5">
            <ActionButton
              variant="ai"
              onClick={() => void controller.recoverAi()}
              disabled={Boolean(jobActionBusy)}
              loading={jobActionBusy === "recover"}
              icon={<RotateCcw className="h-4 w-4" />}
            >
              {t("Khôi phục AI", "Recover AI")}
            </ActionButton>
            <InstructionView
              title={t("Khôi phục AI", "Recover AI")}
              tooltip={t(`Chạy lại với cùng tham số từ tác vụ ${recoverableListJob.id}.`, `Rerun with the same parameters as job ${recoverableListJob.id}.`)}
              tone="info"
            >
              <p>{t("Khôi phục sẽ tạo một lượt chạy mới với cùng tham số của tác vụ bị gián đoạn; tác vụ cũ vẫn được giữ trong lịch sử.", "Recovery creates a new attempt using the interrupted job parameters; the previous job remains in history.")}</p>
            </InstructionView>
          </div>
        )}
      </div>

      <div aria-live="polite" className="mt-3 min-h-5 overflow-hidden">
        {warningCount > 0 && (
          <div className="mb-1 text-[11px] text-amber-200/80">
            {t("Cảnh báo", "Warning")}: {warningCount} {t("mạch truyện còn thiếu tín hiệu sẵn sàng hoặc xem lại. Đây chỉ là cảnh báo; AI và tác giả vẫn có thể chia chương hoặc viết lệch kế hoạch.", "arcs still have readiness/review warnings. These are advisory; AI and the author may still chapterize or go off-plan.")}
          </div>
        )}
        <div className={`text-xs text-indigo-200 transition-[opacity,transform] duration-200 ${activeJob ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"}`}>
          <Sparkles className="mr-1 inline h-3.5 w-3.5" />
          {activeJob ? `${activeJob.message}${activeJob.latestUsage?.contextPercent != null ? ` · ${t("ngữ cảnh", "context")} ${formatUiDecimal(activeJob.latestUsage.contextPercent, language, 0)}%` : ""}` : "\u00a0"}
        </div>
        {!activeJob && latestListJob?.status === "completed" && latestEnvelope && (
          <div className="text-[11px] text-slate-500">
            {t("Ngữ cảnh lượt gần nhất", "Latest context")} · {envelopeCount("outlineNodeIds")} {t("dàn ý", "outline")} · {envelopeCount("canonNodeIds")} {t("ngữ cảnh truyện", "story context")} · {envelopeCount("styleNodeIds")} {t("phong cách", "style")}
          </div>
        )}
      </div>
    </section>
  );
}
