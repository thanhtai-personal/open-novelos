import { Link } from "@tanstack/react-router";
import { PublicReaderShell } from "@/modules/public-stories/presentation/components/PublicReaderShell";
import { StoryHero } from "@/modules/public-stories/presentation/components/StoryHero";
import { ChapterList, PublicEmptyState, SectionHeading } from "@/modules/public-stories/presentation/components/ChapterList";
import { PublicStoryCard } from "@/modules/public-stories/presentation/components/PublicStoryCard";
import { usePublicStoryPageData } from "@/modules/public-stories/presentation/hooks/usePublicStoriesPageData";
import { toIntlLocale } from "@/shared/i18n/locale-policy.mjs";
import { useUiLanguage, type UiLanguage } from "@/shared/i18n/ui-language";

export function PublicStoryPage({ slug }: { slug: string }) {
  const { language, t } = useUiLanguage();
  const { progressQuery, related, storyQuery } = usePublicStoryPageData(slug);

  if (storyQuery.isLoading) return <PublicStoryLoading />;
  if (storyQuery.isError || !storyQuery.data) {
    const notFound = storyQuery.error instanceof Error && storyQuery.error.message.toLowerCase().includes("not found");
    return <PublicReaderShell><main className="mx-auto flex min-h-[65vh] max-w-3xl items-center px-4 py-20 text-center sm:px-6"><div className="w-full rounded-sm border border-border/70 bg-card px-6 py-12"><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-ink">{notFound ? t("404 · KHÔNG TÌM THẤY TRUYỆN", "404 · STORY NOT FOUND") : t("LỖI TRÌNH ĐỌC", "READER ERROR")}</p><h1 className="mt-4 font-serif text-3xl text-foreground">{notFound ? t("Không tìm thấy truyện công khai", "Published story not found") : t("Không tải được truyện", "Unable to load story")}</h1><p className="mt-3 text-sm leading-6 text-muted-foreground">{notFound ? t("Tác phẩm không tồn tại hoặc hiện chưa được tác giả công khai.", "The work does not exist or is not currently published by its author.") : storyQuery.error instanceof Error ? storyQuery.error.message : t("Vui lòng thử lại.", "Please try again.")}</p><Link to="/stories" className="mt-7 inline-flex rounded-sm border border-amber-ink/40 px-5 py-2.5 text-sm text-amber-ink">{t("Về danh sách truyện", "Back to stories")}</Link></div></main></PublicReaderShell>;
  }

  const story = storyQuery.data;

  return (
    <PublicReaderShell>
      <main>
        <StoryHero story={story} progress={progressQuery.data} />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <section className="grid gap-10 py-16 sm:py-20 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
            <div>
              <SectionHeading eyebrow={t("TỔNG QUAN", "OVERVIEW")} title={t("Về tác phẩm", "About this work")} />
              <div className="mt-6 space-y-5 font-serif text-base leading-8 text-foreground">
                <p>{story.description || story.summary || t("Tác giả chưa bổ sung mô tả công khai cho tác phẩm này.", "The author has not added a public description for this work.")}</p>
                {story.seoIntro && story.seoIntro !== story.description ? <p className="text-muted-foreground">{story.seoIntro}</p> : null}
              </div>
            </div>
            <aside className="border-l border-border/70 pl-6">
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t("HỒ SƠ TÁC PHẨM", "WORK PROFILE")}</div>
              <dl className="mt-5 space-y-4 text-sm">
                <Meta label={t("Tác giả", "Author")} value={story.penName || story.authorName} />
                <Meta label={t("Thể loại", "Genre")} value={story.genre || "—"} />
                <Meta label={t("Trạng thái", "Status")} value={t("CÔNG KHAI", "PUBLIC")} />
                <Meta label={t("Số chương công khai", "Published chapters")} value={String(story.chapters.length)} />
                <Meta label={t("Bắt đầu", "Started")} value={formatDate(story.startedAt, language)} />
              </dl>
            </aside>
          </section>

          <section className="border-t border-border/70 py-16 sm:py-20">
            <SectionHeading eyebrow={t("THẾ GIỚI", "WORLD")} title={t("Thế giới truyện", "Story world")} />
            {story.publicWorldIntro ? <p className="mt-6 max-w-4xl font-serif text-base leading-8 text-foreground">{story.publicWorldIntro}</p> : <PublicEmptyState>{t("Tác giả chưa công khai tư liệu thế giới cho tác phẩm này.", "The author has not shared world material for this work.")}</PublicEmptyState>}
          </section>

          <section className="border-t border-border/70 py-16 sm:py-20">
            <SectionHeading eyebrow={t("NHÂN VẬT", "CHARACTERS")} title={t("Nhân vật công khai", "Published characters")} />
            {story.publicCharacters.length ? <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{story.publicCharacters.map((character, index) => <article key={`${character.name ?? "character"}-${index}`} className="rounded-sm border border-border/70 bg-card p-5"><div className="font-serif text-lg text-foreground">{character.name || t("Nhân vật", "Character")}</div>{character.role ? <div className="mt-1 text-[10px] uppercase tracking-[0.14em] text-amber-ink">{character.role}</div> : null}{character.description ? <p className="mt-4 text-sm leading-6 text-muted-foreground">{character.description}</p> : null}</article>)}</div> : <PublicEmptyState>{t("Tác giả chưa công khai hồ sơ nhân vật.", "The author has not published any character profiles.")}</PublicEmptyState>}
          </section>

          <ChapterList storySlug={story.slug} chapters={story.chapters} />

          <section className="border-t border-border/70 py-16 sm:py-20">
            <SectionHeading eyebrow={t("TÁC GIẢ", "AUTHOR")} title={story.penName || story.authorName} />
            <p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground">{t("Tác giả quyết định phiên bản nào được công khai, chương nào xuất hiện trước độc giả và có hiển thị thông tin sử dụng AI hay không.", "The author decides which version is published, which chapters readers can see, and whether AI-use disclosure is shown.")}</p>
            {story.copyrightNotice ? <p className="mt-4 text-xs leading-6 text-muted-foreground">{story.copyrightNotice}</p> : null}
          </section>

          {related.length ? <section className="border-t border-border/70 py-16 sm:py-20"><SectionHeading eyebrow={t("KHÁM PHÁ THÊM", "EXPLORE MORE")} title={t("Những thế giới khác", "Other worlds")} /><div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{related.map((item) => <PublicStoryCard key={item.id} story={item} />)}</div></section> : null}
        </div>
      </main>
    </PublicReaderShell>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return <div className="border-b border-border/70 pb-3"><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{label}</dt><dd className="mt-1 font-serif text-foreground">{value}</dd></div>;
}

function formatDate(value: string | null, language: UiLanguage) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(toIntlLocale(language), { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

function PublicStoryLoading() {
  return <PublicReaderShell><main><div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-[220px_1fr] lg:px-8"><div className="aspect-[2/3] animate-pulse bg-panel" /><div className="space-y-5 py-4"><div className="h-3 w-28 animate-pulse bg-foreground/10" /><div className="h-14 w-3/4 animate-pulse bg-foreground/10" /><div className="h-28 animate-pulse bg-foreground/10" /></div></div></main></PublicReaderShell>;
}
