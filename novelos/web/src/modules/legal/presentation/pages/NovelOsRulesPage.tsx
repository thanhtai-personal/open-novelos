import { ArrowLeft, ExternalLink, Landmark, Scale } from "lucide-react";
import novelOsMark from "@/assets/brand/novelos-mark.png";
import {
  NATIONAL_SOVEREIGNTY_STATEMENT_EN,
  NATIONAL_SOVEREIGNTY_STATEMENT_VI,
  NOVEL_OS_RULE_SECTIONS,
  NOVEL_OS_RULE_SOURCES,
  NOVEL_OS_RULES_UPDATED_AT,
} from "@/modules/legal/domain/novelos-rules.mjs";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";

export function NovelOsRulesPage() {
  const { t } = useUiLanguage();

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background">
        <div className="mx-auto flex min-h-16 w-full max-w-[960px] items-center justify-between gap-3 px-5 sm:px-6">
          <AppLink href="/" className="flex min-w-0 items-center gap-2.5">
            <img src={novelOsMark} alt="" width={32} height={32} loading="eager" className="h-8 w-8 shrink-0 object-contain" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">NovelOS</span>
              <span className="block truncate text-[10px] uppercase tracking-[.12em] text-muted-foreground">
                {t("Luật lệ sáng tác", "Writing rules")}
              </span>
            </span>
          </AppLink>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle compact />
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[960px] px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
        <AppLink
          href="/"
          className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-jade focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("Quay lại NovelOS", "Back to NovelOS")}
        </AppLink>

        <div className="mt-7 border-b border-border/70 pb-8 sm:mt-10 sm:pb-11">
          <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-amber-ink">
            {t("Quy tắc bắt buộc", "Mandatory rules")}
          </p>
          <h1 className="mt-3 max-w-[22ch] font-serif text-[30px] leading-tight text-foreground sm:text-[42px]">
            {t(
              "Sáng tác có trách nhiệm với lịch sử và chủ quyền Việt Nam.",
              "Write responsibly about Vietnamese history and sovereignty.",
            )}
          </h1>
          <p className="mt-5 max-w-[72ch] text-sm leading-7 text-muted-foreground sm:text-base">
            {t(
              "NovelOS hỗ trợ hư cấu và nghiên cứu có nguồn, nhưng không hỗ trợ nội dung nhằm chống phá Nhà nước, cổ súy tư tưởng phản động, xuyên tạc lịch sử Việt Nam hoặc thể hiện sai chủ quyền quốc gia.",
              "NovelOS supports fiction and sourced research, but does not assist content intended to attack the State, promote reactionary ideology, distort Vietnamese history, or misrepresent national sovereignty.",
            )}
          </p>
          <div className="mt-7 max-w-[72ch] border-l-2 border-amber/60 bg-amber/5 px-4 py-3 text-xs leading-6 text-muted-foreground">
            <div className="flex items-center gap-2 font-semibold text-amber-ink">
              <Landmark className="h-4 w-4" />
              {t("Tham chiếu pháp lý", "Legal reference")}
            </div>
            <p className="mt-1">
              {t(
                `Rà soát lần cuối: ${NOVEL_OS_RULES_UPDATED_AT}. Đây là thông tin vận hành, không phải tư vấn pháp lý cho một vụ việc cụ thể.`,
                `Last reviewed: ${NOVEL_OS_RULES_UPDATED_AT}. This is operational information, not legal advice for a specific matter.`,
              )}
            </p>
          </div>
        </div>

        <section className="my-8 border-l-[3px] border-amber bg-amber/10 px-5 py-5 sm:my-10 sm:px-7 sm:py-7" aria-label={t("Khẳng định chủ quyền", "Sovereignty statement")}>
          <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-amber-ink">
            {t("Khẳng định chủ quyền", "Sovereignty statement")}
          </p>
          <p className="mt-3 max-w-[64ch] font-serif text-xl leading-8 text-foreground sm:text-2xl sm:leading-9">
            {t(NATIONAL_SOVEREIGNTY_STATEMENT_VI, NATIONAL_SOVEREIGNTY_STATEMENT_EN)}
          </p>
        </section>

        <article aria-label={t("Nội dung luật lệ sáng tác", "Writing rules content")}>
          {NOVEL_OS_RULE_SECTIONS.map((section, index) => (
            <section key={section.id} className="border-b border-border/70 py-7 sm:py-10">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-jade" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h2 className="font-serif text-xl leading-snug text-foreground sm:text-[22px]">
                  {t(section.titleVi, section.titleEn)}
                </h2>
              </div>
              <div className="mt-5 grid max-w-[78ch] gap-4 text-sm leading-7 text-foreground/85 sm:text-[15px] sm:leading-8">
                {section.bodyVi.map((paragraph, paragraphIndex) => (
                  <p key={paragraph}>{t(paragraph, section.bodyEn[paragraphIndex] ?? paragraph)}</p>
                ))}
              </div>
            </section>
          ))}
        </article>

        <section className="pt-9 sm:pt-11">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-amber-ink" />
            <h2 className="font-serif text-xl text-foreground sm:text-[22px]">
              {t("Nguồn chính thức", "Official sources")}
            </h2>
          </div>
          <p className="mt-2 max-w-[72ch] text-sm leading-7 text-muted-foreground">
            {t(
              "Tác giả cần kiểm tra phiên bản văn bản đang có hiệu lực trước khi phát hành.",
              "Authors should verify the currently effective version of each instrument before publication.",
            )}
          </p>
          <div className="mt-5 border-t border-border/70">
            {NOVEL_OS_RULE_SOURCES.map((source) => (
              <a
                key={source.href}
                href={source.href}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-12 items-center justify-between gap-4 border-b border-border/70 py-3 text-sm text-foreground transition-colors hover:text-jade focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
              >
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">{source.authority}</span>
                  <span className="block">{t(source.labelVi, source.labelEn)}</span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      </div>

      <footer className="border-t border-border/70">
        <nav className="mx-auto flex w-full max-w-[960px] flex-wrap gap-x-5 gap-y-3 px-5 py-7 text-sm text-muted-foreground sm:px-6" aria-label={t("Tài liệu pháp lý", "Legal documents")}>
          <AppLink href="/privacy" className="hover:text-jade">{t("Quyền riêng tư", "Privacy")}</AppLink>
          <AppLink href="/terms" className="hover:text-jade">{t("Điều khoản", "Terms")}</AppLink>
          <AppLink href="/support" className="hover:text-jade">{t("Hỗ trợ", "Support")}</AppLink>
          <AppLink href="/rules" aria-current="page" className="font-medium text-jade">{t("Luật lệ sáng tác", "Writing rules")}</AppLink>
        </nav>
      </footer>
    </main>
  );
}
