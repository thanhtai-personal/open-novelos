import { BookOpenCheck, Bot, Check, Circle, FilePlus2, FileText, Layers3, Lightbulb, Loader2, Palette, Repeat2, RotateCcw, Sparkles, Square } from "lucide-react";
import type { ReactNode } from "react";
import type { AuthorWritingPhase, ChapterPlanView } from "@/modules/studio/domain/studio.types";
import type { AiChapterJob } from "@/modules/studio/domain/ai-jobs.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useAuthorWritingJobs } from "@/modules/studio/presentation/hooks/useAuthorWritingJobs";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { formatUiDecimal, formatUiNumber } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const PHASE_ORDER: AuthorWritingPhase[] = ["needs_plan", "plan_review", "ready_to_write", "raw_review"];

function Step({ label, done, active }: { label: string; done: boolean; active: boolean }) {
  return <div className={`flex min-w-0 items-center gap-2 rounded-md border px-3 py-2 text-xs transition-[background-color,border-color,color] duration-200 ${active ? "border-indigo-400/40 bg-indigo-400/10 text-indigo-100" : done ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-200" : "border-slate-800 bg-slate-950/40 text-slate-600"}`}>
    {done ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}<span className="truncate">{label}</span>
  </div>;
}

function PlanSummary({ plan }: { plan: ChapterPlanView }) {
  const { t } = useUiLanguage();
  return <div className="grid gap-4 rounded-lg border border-slate-800 bg-slate-950/55 p-4">
    <div><div className="text-[11px] uppercase tracking-wider text-slate-600">{t("Tên chương", "Chapter title")}</div><div className="mt-1 text-lg font-semibold text-slate-100">{plan.title || t("Chưa đặt tên", "Untitled")}</div></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><div className="text-[11px] uppercase tracking-wider text-slate-600">POV</div><div className="mt-1 text-sm text-slate-300">{plan.pov || t("Chưa chốt", "Not set")}</div></div>
      <div><div className="text-[11px] uppercase tracking-wider text-slate-600">{t("Tóm tắt / hướng chương", "Summary / chapter direction")}</div><div className="mt-1 text-sm leading-6 text-slate-300">{plan.purpose || "—"}</div></div>
    </div>
    {plan.beats.length > 0 && <div><div className="mb-2 text-[11px] uppercase tracking-wider text-slate-600">{t("Diễn biến đã có", "Planned beats")}</div><ol className="grid gap-2 text-sm leading-6 text-slate-300">{plan.beats.map((beat, index) => <li key={`${index}-${beat}`} className="flex gap-3"><span className="text-indigo-300">{index + 1}.</span><span>{beat}</span></li>)}</ol></div>}
    {plan.ending && <div><div className="text-[11px] uppercase tracking-wider text-slate-600">{t("Điểm kết dự kiến", "Planned ending")}</div><div className="mt-1 text-sm leading-6 text-slate-300">{plan.ending}</div></div>}
  </div>;
}

function JobCard({ job, onCancel }: { job: AiChapterJob; onCancel: () => void }) {
  const { language, t } = useUiLanguage();
  return <div className="rounded-lg border border-indigo-400/25 bg-indigo-400/5 p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-indigo-300" />
        <div className="min-w-0"><div className="text-sm font-semibold text-indigo-100">{job.message}</div><div className="mt-1 text-xs text-slate-500">{t("Giai đoạn", "Stage")}: <b className="text-slate-400">{job.stage}</b>{job.model ? <> · {shortModel(job.model)}</> : null}{job.latestUsage?.contextUsedTokens != null ? <> · {t("ngữ cảnh", "context")} <b className={job.latestUsage.contextPercent != null && job.latestUsage.contextPercent >= 85 ? "text-amber-300" : "text-emerald-300"}>{formatUiNumber(job.latestUsage.contextUsedTokens, language)} / {formatUiNumber(job.latestUsage.contextWindowTokens ?? job.numCtx ?? 0, language)} ({formatUiDecimal(job.latestUsage.contextPercent, language)}%)</b></> : job.numCtx ? <> · {t("cửa sổ ngữ cảnh", "context window")} {formatUiNumber(job.numCtx, language)}</> : null}</div>{job.latestUsage?.contextPercent != null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${job.latestUsage.contextPercent >= 90 ? "bg-red-400" : job.latestUsage.contextPercent >= 80 ? "bg-amber-300" : "bg-emerald-400"}`} style={{ width: `${Math.min(100, job.latestUsage.contextPercent)}%` }} /></div>}</div>
      </div>
      <ActionButton size="sm" variant="danger" onClick={onCancel} icon={<Square className="h-3 w-3" />}>{t("Hủy", "Cancel")}</ActionButton>
    </div>
    <p className="mt-2 text-[11px] leading-5 text-slate-600">{t("Tác vụ chạy nền trên máy chủ. Bạn có thể chuyển thẻ hoặc tải lại trang; NovelOS sẽ đọc lại trạng thái tác vụ.", "The task runs in the background. You can switch tabs or refresh; NovelOS will restore its status.")}</p>
  </div>;
}

function shortModel(model: string) {
  if (model.includes("EVA-Qwen2.5")) return "EVA 14B";
  if (model.includes("HighIQ")) return "HighIQ 9B";
  if (model.includes("inkos")) return "InkOS 9B";
  return model;
}

export function AuthorWritingFlow({ studio }: { studio: StudioController }) {
  const { instruction, setInstruction, aiReady, reload, setTab } = studio;
  const { t } = useUiLanguage();
  const data = studio.data!;
  const { story } = data;
  const phaseIndex = PHASE_ORDER.indexOf(story.authorPhase);
  const planReady = story.plan.status === "approved" || story.plan.status === "canonical";
  const rawFiles = data.rawChapters.filter((row) => row.chapter === story.nextChapter).sort((a, b) => a.name.localeCompare(b.name));
  const jobs = useAuthorWritingJobs({
    projectId: data.project.id,
    chapter: story.nextChapter,
    reload,
    remoteProjectId: data.cloudSync.remoteProjectId,
  });
  const activeJob = jobs.activeJob;
  const recoverableJob = jobs.recoverableJob;
  const jobNotice = jobs.notice;
  const plannedOutlineIds = story.plan.outlineNodeIds ?? [];
  const plannedCanonIds = new Set(data.storyGraph.edges
    .filter((edge) => edge.kind === "outline_links_canon" && plannedOutlineIds.includes(edge.from))
    .map((edge) => edge.to));
  const creativeResourceCounts = data.source.files.reduce((counts, row) => {
    const sourceRef = row.path.replaceAll("\\", "/").toLowerCase();
    if (sourceRef.startsWith("writing-profile/")) counts.styles += 1;
    if (sourceRef.startsWith("ideas/items/")) counts.ideas += 1;
    if (/(?:^|[/_-])motif(?:[/_.-]|$)/u.test(sourceRef)) counts.motifs += 1;
    if (sourceRef.includes("/novel-writing/references/craft/") || sourceRef.endsWith("/novel-writing/references/xianxia-scene-description.md")) counts.sceneDescriptions += 1;
    return counts;
  }, { styles: 0, ideas: 0, motifs: 0, sceneDescriptions: 0 });


  return <section className="xianxia-panel p-4 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div className="flex items-center gap-2 text-indigo-200"><Sparkles className="h-5 w-5" /><span className="text-sm font-semibold">{t("Tiếp tục sáng tác", "Continue writing")}</span></div>
        <div className="mt-3 flex items-center gap-2">
          <h2 className="text-xl font-semibold sm:text-2xl">{t("Chương", "Chapter")} {story.nextChapter}{story.nextChapterTitle ? ` · ${story.nextChapterTitle}` : ""}</h2>
          <InstructionView title={t("Gợi ý quy trình viết chương", "Chapter-writing workflow guidance")} tooltip={t("Thẻ chương và kế hoạch Cảnh/Nhịp giúp tăng độ tin cậy nhưng không phải điều kiện cho phép viết.", "Chapter cards and Scene/Beat planning improve confidence but are not permission gates.")} tone="info">
            <div className="grid gap-3">
              <p>{t("Có thể đi từ dàn ý → mạch truyện → danh sách chương → thẻ chương để tăng độ chắc. Tác giả vẫn có thể viết chỉ với một tầng dàn ý hoặc không có dàn ý; phần thiếu chỉ tạo cảnh báo.", "Use outline → arc → chapter list → chapter card for greater confidence. Authors may also write with one outline layer or no outline; missing material only raises a warning.")}</p>
              <p>{t("Cảnh/Nhịp là cấu trúc sáng tác. Khi AI cần chia chính văn thành nhiều tệp, các tệp chỉ là phần kỹ thuật và phải nối tiếp cùng một vị trí kể chuyện.", "Scene/Beat is the writing structure. If AI splits prose into multiple files, they are technical chunks and must continue the same narrative cursor.")}</p>
            </div>
          </InstructionView>
        </div>
      </div>
      <div className="grid justify-items-end gap-1.5">
        <div className={`rounded-full border px-3 py-1.5 text-xs font-medium ${aiReady ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200" : "border-amber-400/20 bg-amber-400/10 text-amber-200"}`}>{t("AI · Định tuyến Ollama", "AI · Ollama routing")} · {aiReady ? t("sẵn sàng", "ready") : t("cần kiểm tra Ollama", "check Ollama")}</div>
        <div className="text-[11px] text-slate-500">{t("Ngữ cảnh đồ thị", "Graph context")} · {plannedOutlineIds.length} {t("dàn ý", "outlines")} · {plannedCanonIds.size} {t("canon", "canon")} · {t("phong cách dự án", "project style")}</div>
      </div>
    </div>

    <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Step label={t("1. Thẻ chương", "1. Chapter card")} done={phaseIndex > 0 || planReady} active={story.authorPhase === "needs_plan"} />
      <Step label={t("2. Duyệt hướng", "2. Review direction")} done={planReady} active={story.authorPhase === "plan_review"} />
      <Step label={t("3. Viết Cảnh / Nhịp", "3. Write Scene / Beat")} done={rawFiles.length > 0} active={story.authorPhase === "ready_to_write" || story.authorPhase === "raw_review"} />
      <Step label={t("4. Chốt chương", "4. Settle chapter")} done={false} active={story.authorPhase === "raw_review"} />
    </div>

    <details className="mt-4 rounded-lg border border-indigo-300/15 bg-indigo-300/[.035] p-4 transition-[background-color,border-color] duration-200 open:border-indigo-300/25 open:bg-indigo-300/[.055]">
      <summary className="cursor-pointer list-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-indigo-100"><Layers3 className="h-4 w-4" />{t("Kho tài nguyên cho lượt sáng tác", "Creative-resource pool for this writing pass")}</div>
          <div className="text-[11px] text-slate-500">{t("Runtime chỉ nạp top-k phù hợp · không ép motif", "Runtime loads relevant top-k only · motifs are never forced")}</div>
        </div>
      </summary>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <ResourceCount icon={<Palette className="h-4 w-4" />} label={t("Hồ sơ văn phong", "Style profiles")} value={creativeResourceCounts.styles} note={t("Giọng kể và sắc thái", "Voice and register")} onOpen={() => setTab("style")} />
        <ResourceCount icon={<Lightbulb className="h-4 w-4" />} label={t("Ý tưởng theo scope", "Scoped ideas")} value={creativeResourceCounts.ideas} note={t("Cảnh chỉ nhận GENERAL / SCENE", "Scenes receive GENERAL / SCENE only")} onOpen={() => setTab("ideas")} />
        <ResourceCount icon={<Repeat2 className="h-4 w-4" />} label={t("Thư viện motif", "Motif library")} value={creativeResourceCounts.motifs} note={t("Tùy chọn, có kiểm soát lặp", "Optional, repetition-aware")} />
        <ResourceCount icon={<FileText className="h-4 w-4" />} label={t("Bộ miêu tả cảnh", "Scene-description packs")} value={creativeResourceCounts.sceneDescriptions} note={t("Nạp theo bối cảnh và mục tiêu cảnh", "Loaded by scene context and intent")} />
      </div>
      <p className="mt-3 text-[11px] leading-5 text-slate-500">{t("Runtime chốt loadout sau khi đọc thẻ chương, vị trí kể chuyện và truy vấn hiện tại. Các tài nguyên này chỉ hướng dẫn cách triển khai; Canon và owner CURRENT luôn có quyền cao hơn.", "The runtime finalizes the loadout after reading the chapter card, narrative cursor, and current request. These resources guide execution only; CURRENT canon and owners always take precedence.")}</p>
    </details>

    <AnimatedReveal show={Boolean(activeJob)} visibleClassName="mt-4">
      {activeJob && <JobCard job={activeJob} onCancel={() => void jobs.cancelActive()} />}
    </AnimatedReveal>
    {!activeJob && recoverableJob && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/20 bg-amber-400/10 p-4">
      <div><div className="text-sm font-semibold text-amber-100">{t(`Có tác vụ ${recoverableJob.status === "interrupted" ? "bị gián đoạn" : "chưa hoàn tất"} có thể khôi phục.`, `A ${recoverableJob.status === "interrupted" ? "disrupted" : "unfinished"} task can be recovered.`)}</div><div className="mt-1 text-xs text-amber-200/70">{t("NovelOS sẽ tạo một lượt chạy mới với cùng thao tác, chương và chỉ dẫn, đồng thời giữ liên kết với tác vụ cũ.", "NovelOS will create a new attempt with the same action, chapter, and instruction while preserving lineage to the previous job.")}</div></div>
      <ActionButton size="sm" variant="warning" onClick={() => void jobs.recoverLast()} icon={<RotateCcw className="h-3.5 w-3.5" />}>{t("Khôi phục tác vụ", "Recover task")}</ActionButton>
    </div>}
    <InlineNotice show={Boolean(jobNotice) && !activeJob} tone={jobNotice.startsWith("Lỗi:") ? "error" : "neutral"} visibleClassName="mt-4">
      {jobNotice}
    </InlineNotice>
    {jobs.fallbackPrompt ? <div className="mt-4"><GptFallbackPrompt prompt={jobs.fallbackPrompt} onClose={() => jobs.setFallbackPrompt("")} /></div> : null}

    {story.authorPhase === "needs_plan" && <div className="mt-5 grid gap-4">
      <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">{t(`Chương ${story.nextChapter} chưa có thẻ chương hoặc danh sách chương. Đây chỉ là cảnh báo, không phải rào cản: bạn có thể thêm kế hoạch để tăng độ chắc hoặc viết tự do ngay.`, `Chapter ${story.nextChapter} has no chapter card or chapter list. This is a warning, not a gate: add a plan for confidence or write freely now.`)}</div>
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => setTab("editor")} icon={<FileText className="h-4 w-4" />}>{t("Viết tự do", "Write freely")}</ActionButton>
        <ActionButton variant="ai" onClick={() => void jobs.start("chapter-write-segment", instruction, aiReady)} disabled={Boolean(activeJob)} icon={<Bot className="h-4 w-4" />}>{aiReady ? t("AI viết tự do", "AI write freely") : t("Tạo câu lệnh cho GPT", "Create GPT prompt")}</ActionButton>
        <ActionButton variant="success" onClick={() => setTab("plans")} icon={<FilePlus2 className="h-4 w-4" />}>{t("Thêm kế hoạch", "Add plan")}</ActionButton>
      </div>
    </div>}

    {story.authorPhase === "plan_review" && <div className="mt-5 grid gap-4">
      <PlanSummary plan={story.plan} />
      <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 p-3 text-xs leading-5 text-amber-100">{t("Kế hoạch này chưa được duyệt hoặc chốt. Bạn có thể xem xét trước để tăng độ tin cậy, hoặc viết ngay; trạng thái đề xuất chỉ là tín hiệu sẵn sàng.", "This plan is not approved or settled. Review it for confidence or write now; proposal status is only a readiness signal.")}</div>
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => setTab("editor")} icon={<FileText className="h-4 w-4" />}>{t("Viết ngay", "Write now")}</ActionButton>
        <ActionButton variant="ai" onClick={() => void jobs.start("chapter-write-segment", instruction, aiReady)} disabled={Boolean(activeJob)} icon={<Bot className="h-4 w-4" />}>{aiReady ? t("AI viết theo đề xuất", "AI write from proposal") : t("Tạo lời nhắc cho GPT", "Create GPT prompt")}</ActionButton>
        <ActionButton variant="success" onClick={() => setTab("plans")} icon={<FilePlus2 className="h-4 w-4" />}>{t("Mở kế hoạch", "Open plan")}</ActionButton>
      </div>
    </div>}

    {story.authorPhase === "ready_to_write" && <div className="mt-5 grid gap-4">
      <details className="rounded-lg border border-slate-800 bg-slate-950/45 p-4"><summary className="cursor-pointer text-sm font-medium text-slate-300">{t("Thẻ chương", "Chapter card")} · {story.plan.title}</summary><div className="mt-4"><PlanSummary plan={story.plan} /></div></details>
      <div className="rounded-lg border border-slate-800 bg-slate-950/35 p-3 text-xs leading-5 text-slate-400">{t("AI viết theo đúng vị trí đang viết trong kế hoạch Cảnh/Nhịp. Nếu chính văn phải chia thành nhiều tệp, mỗi tệp chỉ là một phần kỹ thuật; AI không được tự tạo cảnh mới hoặc bỏ qua nhịp.", "AI follows the Scene/Beat narrative cursor. If prose is split into multiple files, each is only a technical chunk; AI must not invent a new scene or skip a beat.")}</div>
      <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={3} placeholder={t("Ghi chú cho Cảnh/Nhịp hiện tại: tiết tấu, hàm ý, điều cần nhấn…", "Notes for the current Scene/Beat: pacing, subtext, emphasis…")} className="w-full resize-y rounded-md border border-slate-700 bg-slate-950/70 p-4 text-sm leading-6 outline-none focus:border-emerald-300/50" />
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => setTab("editor")} icon={<FileText className="h-4 w-4" />}>{t("Tự viết", "Write manually")}</ActionButton>
        <ActionButton variant="ai" onClick={() => void jobs.start("chapter-write-segment", instruction, aiReady)} disabled={Boolean(activeJob)} icon={<Bot className="h-4 w-4" />}>{aiReady ? t("AI viết từ vị trí hiện tại", "AI write from cursor") : t("Tạo lời nhắc cho GPT", "Create GPT prompt")}</ActionButton>
      </div>
    </div>}

    {story.authorPhase === "raw_review" && <div className="mt-5 grid gap-4 rounded-lg border border-amber-400/20 bg-amber-400/10 p-4 sm:p-5">
      <div className="flex items-start gap-3"><FileText className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" /><div><div className="font-medium text-amber-100">{t(`Chương ${story.nextChapter} hiện có ${rawFiles.length} tệp chính văn`, `Chapter ${story.nextChapter} has ${rawFiles.length} prose files`)}</div><div className="mt-1 text-xs text-amber-100/60">{rawFiles.map((row) => row.name).join(" · ")}</div><p className="mt-2 text-xs leading-5 text-amber-100/70">{t("Nếu Cảnh/Nhịp hiện tại chưa xong, AI sẽ tiếp tục từ vị trí đang viết. Chỉ chốt khi toàn bộ diễn biến của chương đã hoàn thành.", "If the current Scene/Beat is unfinished, AI continues from the narrative cursor. Settle only after the chapter's full scene logic is complete.")}</p></div></div>
      <textarea value={instruction} onChange={(e) => setInstruction(e.target.value)} rows={2} placeholder={t("Ghi chú cho lần viết tiếp từ vị trí hiện tại…", "Notes for the next continuation from the narrative cursor…")} className="w-full resize-y rounded-md border border-amber-200/20 bg-slate-950/50 p-3 text-sm outline-none focus:border-amber-200/45" />
      <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => setTab("editor")}>{t("Mở trình soạn thảo chương", "Open chapter editor")}</ActionButton>
        <ActionButton variant="ai" onClick={() => void jobs.start("chapter-write-segment", instruction, aiReady)} disabled={Boolean(activeJob)} icon={<FilePlus2 className="h-4 w-4" />}>{aiReady ? t("AI viết tiếp từ vị trí hiện tại", "AI continue from cursor") : t("Tạo lời nhắc cho GPT", "Create GPT prompt")}</ActionButton>
        <ActionButton variant="success" onClick={() => setTab("editor")} icon={<BookOpenCheck className="h-4 w-4" />}>{t("Mở bản nháp → Bản sẵn sàng", "Open Draft → Publish Ready")}</ActionButton>
      </div>
    </div>}
  </section>;
}

function ResourceCount({ icon, label, value, note, onOpen }: { icon: ReactNode; label: string; value: number; note: string; onOpen?: () => void }) {
  const content = <><div className="flex items-center justify-between gap-2"><span className="text-indigo-200">{icon}</span><strong className="text-lg text-slate-100">{value}</strong></div><div className="mt-2 text-xs font-medium text-slate-300">{label}</div><div className="mt-1 text-[11px] leading-4 text-slate-600">{note}</div></>;
  return onOpen
    ? <button type="button" onClick={onOpen} className="rounded-md border border-slate-800 bg-slate-950/40 p-3 text-left transition-[background-color,border-color] duration-200 hover:border-indigo-300/25 hover:bg-indigo-300/5">{content}</button>
    : <div className="rounded-md border border-slate-800 bg-slate-950/40 p-3">{content}</div>;
}
