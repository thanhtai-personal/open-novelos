import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bot,
  BookOpenText,
  CheckCircle2,
  ChevronRight,
  GitBranch,
  Layers3,
  Lightbulb,
  ListTree,
  MessagesSquare,
  PenLine,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { STORY_WORKFLOW_STAGES } from "@/modules/studio/domain/story-workflow";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { AppLink } from "@/shared/presentation/AppLink";

const icons = [Lightbulb, Sparkles, GitBranch, Layers3, ListTree, BookOpenText, MessagesSquare, PenLine];

function FlowStage({ stage, compact = false }: { stage: (typeof STORY_WORKFLOW_STAGES)[number]; compact?: boolean }) {
  const { t } = useUiLanguage();
  const Icon = icons[stage.index - 1] ?? GitBranch;
  return (
    <div className={`relative border-l-2 p-3.5 ${stage.automatedFromIdea ? "border-jade bg-jade/5" : "border-border bg-card/70"} ${compact ? "" : "min-h-40"}`}>
      <div className="flex items-center justify-between gap-3">
        <div className={`grid h-9 w-9 place-items-center border ${stage.automatedFromIdea ? "border-jade/20 bg-jade/10 text-jade" : "border-border bg-secondary text-muted-foreground"}`}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">0{stage.index}</span>
      </div>
      <h3 className="mt-3 text-sm font-semibold text-foreground">{t(stage.titleVi, stage.titleEn)}</h3>
      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{t(stage.shortVi, stage.shortEn)}</p>
      {stage.automatedFromIdea && <div className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-jade"><Bot className="h-3 w-3" /> {t("Quy trình tự động", "Automated flow")}</div>}
    </div>
  );
}

export function StoryWorkflowGuidePage() {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();

  return (
    <WorkspaceShell
      active="guide"
      title={t("Hướng dẫn quy trình", "Workflow guide")}
      description={t(
        "Bản đồ quy trình sáng tác từ ý tưởng đến lời văn.",
        "The story workflow from idea to prose.",
      )}
    >
      <div className="mx-auto max-w-[1560px]">
        <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <AppLink href="/projects" className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-jade">
              <ArrowLeft className="h-4 w-4" /> {t("Dự án", "Projects")}
            </AppLink>
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-lg border border-jade/25 bg-jade/10 text-jade"><GitBranch className="h-5 w-5" /></div>
              <div>
                <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{t("Quy trình sáng tác NovelOS", "NovelOS Story Workflow")}</h1>
                <p className="mt-1 max-w-4xl text-sm leading-6 text-muted-foreground">
                  {t("Tác giả có thể viết và chỉnh cấu trúc theo nhu cầu. Khi AI tạo dàn ý, mỗi cấp mới phải dựa trên cấp trước đã được duyệt.", "Authors can write and revise structure as needed. When AI creates an outline, each new level must build on the approved previous level.")}
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {account.user.role === "admin" ? <AppLink href="/ideas" className="inline-flex items-center gap-2 rounded-md border border-amber-300/25 bg-amber-300/5 px-3 py-2 text-sm font-medium text-amber-200 hover:bg-amber-300/10"><Lightbulb className="h-4 w-4" />{t("Bắt đầu từ ý tưởng", "Start from an idea")}</AppLink> : null}
          </div>
        </header>

        <section className="overflow-hidden border-y border-border/70 py-4 sm:py-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[.16em] text-jade">{t("Bản đồ sáng tác", "Creation map")}</div>
              <h2 className="mt-2 text-xl font-semibold">{t("Từ một ý tưởng đến lời văn", "From an idea to prose")}</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                {t("AI tạo đề xuất L1 từ ý tưởng rồi dừng để duyệt. Muốn tạo L2, L3 hoặc cấp sâu hơn, AI phải đọc lại node CURRENT đã duyệt ở cấp liền trước; quyền duyệt tác giả cấp cho AI vẫn phải theo thứ tự này.", "AI proposes Level 1 from an idea and waits for approval. Before creating Level 2, Level 3, or a deeper level, AI must reload the approved CURRENT node at the immediately preceding level, even when the author has delegated approval.")}
              </p>
            </div>
            <div className="border-l-2 border-jade/30 bg-jade/5 px-4 py-3 text-xs leading-5 text-muted-foreground">
              <div className="flex items-center gap-2 font-semibold text-jade"><ShieldCheck className="h-4 w-4" /> {t("Nguyên tắc", "Rule")}</div>
              <div className="mt-1">{t("Bước sau mở rộng bước trước, không âm thầm viết lại tiền đề.", "Each later stage expands the previous one; it never silently rewrites the premise.")}</div>
            </div>
          </div>

          <div className="mt-6 hidden grid-cols-[repeat(8,minmax(9rem,1fr))] items-stretch gap-2 2xl:grid">
            {STORY_WORKFLOW_STAGES.map((stage, index) => (
              <div key={stage.id} className="relative">
                <FlowStage stage={stage} />
                {index < STORY_WORKFLOW_STAGES.length - 1 && <ChevronRight className="absolute -right-3 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-muted-foreground/50" />}
              </div>
            ))}
          </div>

          <div className="mt-6 grid gap-2 2xl:hidden">
            {STORY_WORKFLOW_STAGES.map((stage, index) => (
              <div key={stage.id}>
                <FlowStage stage={stage} compact />
                {index < STORY_WORKFLOW_STAGES.length - 1 && <div className="grid h-7 place-items-center"><ArrowDown className="h-4 w-4 text-muted-foreground/50" /></div>}
              </div>
            ))}
          </div>
        </section>

        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(22rem,.85fr)]">
          <section className="border-y border-border/70 py-5 sm:py-6">
            <div className="flex items-center gap-2"><Bot className="h-5 w-5 text-jade" /><h2 className="text-lg font-semibold">{t("Chuỗi câu lệnh AI", "AI prompt chain")}</h2></div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("Mỗi câu lệnh AI chỉ đảm nhiệm một mức chi tiết. NovelOS chỉ chuyển node CURRENT đã duyệt sang cấp kế tiếp.", "Each AI prompt owns one resolution level. NovelOS passes only an approved CURRENT node to the next level.")}</p>

            <div className="mt-5 border-t border-border/70">
              {STORY_WORKFLOW_STAGES.slice(1).map((stage) => {
                const Icon = icons[stage.index - 1] ?? GitBranch;
                return (
                  <article key={stage.id} className="border-b border-border/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-secondary text-jade"><Icon className="h-4 w-4" /></div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold">{stage.index}. {t(stage.titleVi, stage.titleEn)}</h3>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t(stage.aiActionVi, stage.aiActionEn)}</p>
                        </div>
                      </div>
                      <code className="rounded-md border border-border bg-background px-2 py-1 text-[11px] text-jade">{stage.promptFile}</code>
                    </div>
                    <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                      <div className="border-l-2 border-border pl-2.5"><div className="text-[11px] uppercase tracking-wider text-muted-foreground">{t("Đầu vào", "Input")}</div><div className="mt-1 text-foreground/85">{t(stage.inputVi, stage.inputEn)}</div></div>
                      <div className="border-l-2 border-jade/25 pl-2.5"><div className="text-[11px] uppercase tracking-wider text-muted-foreground">{t("Kết quả", "Output")}</div><div className="mt-1 text-foreground/85">{t(stage.outputVi, stage.outputEn)}</div></div>
                      <div className="border-l-2 border-amber-300/25 pl-2.5"><div className="text-[11px] uppercase tracking-wider text-muted-foreground">{t("Duyệt khi AI làm", "Approval for AI work")}</div><div className="mt-1 text-foreground/85">{t(stage.authorGateVi, stage.authorGateEn)}</div></div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <aside className="grid content-start gap-4">
            <section className="border-y border-border/70 py-5">
              <div className="flex items-center gap-2 text-amber-200"><Play className="h-5 w-5" /><h2 className="text-lg font-semibold">{t("Tự động hóa từ Ý tưởng chung", "Automate from Workspace Idea")}</h2></div>
              <ol className="mt-4 grid gap-3 text-sm leading-6 text-muted-foreground">
                <li className="flex gap-3"><span className="font-mono text-jade">01</span><span>{t("Mở Ý tưởng chung và chọn một WIDEA.", "Open Workspace Ideas and select a WIDEA.")}</span></li>
                <li className="flex gap-3"><span className="font-mono text-jade">02</span><span>{t("Bấm “AI tạo Cloud + đề xuất L1”. NovelOS sẽ khởi tạo dự án nếu cần.", "Click “AI create Cloud + propose L1”. NovelOS bootstraps the project if needed.")}</span></li>
                <li className="flex gap-3"><span className="font-mono text-jade">03</span><span>{t("AI tạo Khung truyện và đề xuất L1 ở trạng thái DRAFT_REVIEW, rồi dừng chờ duyệt.", "AI creates the Blueprint and a Level 1 DRAFT_REVIEW proposal, then waits for approval.")}</span></li>
                <li className="flex gap-3"><span className="font-mono text-jade">04</span><span>{t("Duyệt L1 trước khi AI tạo L2; lặp lại cho mỗi cấp. Tác giả vẫn có thể mở Soạn thảo và viết trực tiếp bất cứ lúc nào.", "Approve L1 before AI creates L2 and repeat at every level. Authors can still open the editor and write directly at any time.")}</span></li>
              </ol>
              {account.user.role === "admin" ? <AppLink href="/ideas" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-jade px-3 py-2.5 text-sm font-semibold text-background hover:bg-jade/90"><Lightbulb className="h-4 w-4" />{t("Mở Ý tưởng chung", "Open Workspace Ideas")}</AppLink> : null}
            </section>

            <section className="border-y border-border/70 py-5">
              <div className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-jade" /><h2 className="text-lg font-semibold">{t("Khi nào lùi một bước?", "When should you step back?")}</h2></div>
              <div className="mt-4 grid gap-3 text-xs leading-5 text-muted-foreground">
                <p>{t("Danh sách chương giống danh sách nhiệm vụ hoặc tiến trình quá nhanh → sửa Dàn ý cấp 3.", "Chapter list feels task-like or progression is rushed → revise Level 3.")}</p>
                <p>{t("Nhiều mạch truyện lặp cùng một công thức → sửa Dàn ý cấp 2.", "Several arcs repeat the same formula → revise Level 2.")}</p>
                <p>{t("Toàn truyện hợp lý nhưng đánh mất lời hứa ban đầu → sửa Dàn ý cấp 1 hoặc Khung truyện.", "The plot is logical but lost the original promise → revise Level 1 / Blueprint.")}</p>
                <p>{t("Chính văn sai giọng nhưng cấu trúc vẫn đúng → giữ dàn ý, sửa Cảnh/Nhịp hoặc hồ sơ sáng tác.", "Prose voice is wrong but structure is sound → keep the outline, revise Scene/Beat or writing profile.")}</p>
              </div>
            </section>
          </aside>
        </div>

        <section className="mt-4 border-y border-border/70 py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div><div className="text-sm font-semibold">{t("Quy tắc một chiều", "One-way resolution rule")}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Không sửa lỗi cấu trúc cấp cao bằng cách vá hàng loạt ở cấp thấp. Khi phát hiện sai tiền đề, chặng hoặc mạch truyện, hãy quay lại đúng bước chịu trách nhiệm rồi tạo lại phần phía sau.", "Do not patch a high-level structural error across many low-level artifacts. Return to the owning stage, fix it there, then regenerate downstream.")}</p></div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>{t("Ý tưởng", "Idea")}</span><ArrowRight className="h-3.5 w-3.5" /><span>L1</span><ArrowRight className="h-3.5 w-3.5" /><span>L2</span><ArrowRight className="h-3.5 w-3.5" /><span>L3</span><ArrowRight className="h-3.5 w-3.5" /><span>{t("Chương", "Chapter")}</span><ArrowRight className="h-3.5 w-3.5" /><span>{t("Chính văn", "Prose")}</span></div>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
