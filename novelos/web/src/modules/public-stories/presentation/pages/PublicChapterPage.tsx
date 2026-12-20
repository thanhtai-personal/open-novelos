import { Link } from "@tanstack/react-router";
import { PublicReaderShell } from "@/modules/public-stories/presentation/components/PublicReaderShell";
import { usePublicChapterPageData } from "@/modules/public-stories/presentation/hooks/usePublicStoriesPageData";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function PublicChapterPage({ storySlug, chapterSlug }: { storySlug: string; chapterSlug: string }) {
  const { t } = useUiLanguage();
  const { chapterQuery, next, previous, storyQuery } =
    usePublicChapterPageData(storySlug, chapterSlug);

  if (storyQuery.isLoading || chapterQuery.isLoading) return <PublicReaderShell><main className="mx-auto max-w-3xl px-4 py-20 sm:px-6"><div className="h-10 w-2/3 animate-pulse bg-foreground/10" /><div className="mt-12 space-y-5">{Array.from({ length: 7 }, (_, index) => <div key={index} className="h-5 animate-pulse bg-foreground/10" />)}</div></main></PublicReaderShell>;

  if (storyQuery.isError || chapterQuery.isError || !storyQuery.data || !chapterQuery.data) {
    return <PublicReaderShell><main className="mx-auto flex min-h-[65vh] max-w-3xl items-center px-4 py-20 text-center sm:px-6"><div className="w-full rounded-sm border border-border/70 bg-card px-6 py-12"><p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-ink">{t("KHÔNG TÌM THẤY CHƯƠNG", "CHAPTER NOT FOUND")}</p><h1 className="mt-4 font-serif text-3xl text-foreground">{t("Không thể mở chương này", "This chapter cannot be opened")}</h1><p className="mt-3 text-sm text-muted-foreground">{t("Chương không tồn tại, chưa được công khai hoặc truyện hiện đang ẩn.", "The chapter does not exist, has not been published, or its story is currently private.")}</p><Link to="/stories/$slug" params={{ slug: storySlug }} className="mt-7 inline-flex rounded-sm border border-amber-ink/40 px-5 py-2.5 text-sm text-amber-ink">{t("Về trang truyện", "Back to story")}</Link></div></main></PublicReaderShell>;
  }

  const story = storyQuery.data;
  const chapter = chapterQuery.data;

  return (
    <PublicReaderShell>
      <main>
        <header className="border-b border-border/70 bg-card">
          <div className="mx-auto max-w-4xl px-4 py-10 text-center sm:px-6 sm:py-14">
            <Link to="/stories/$slug" params={{ slug: story.slug }} className="font-mono text-[10px] uppercase tracking-[0.18em] text-amber-ink hover:text-amber-ink">{story.title}</Link>
            <div className="mt-5 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t("Chương", "Chapter")} {chapter.number}</div>
            <h1 className="mx-auto mt-2 max-w-3xl font-serif text-3xl font-medium leading-tight text-foreground sm:text-4xl">{chapter.title}</h1>
          </div>
        </header>

        {chapter.content ? (
          <article className="mx-auto max-w-[760px] px-5 py-14 font-serif text-[17px] leading-[1.95] text-foreground sm:px-8 sm:py-20 sm:text-[18px]">
            {toParagraphs(chapter.content).map((paragraph, indexValue) => <p key={indexValue} className="mb-7 text-pretty">{paragraph}</p>)}
          </article>
        ) : (
          <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6"><div className="rounded-sm border border-amber-ink/30 bg-card px-6 py-12"><h2 className="font-serif text-2xl text-foreground">{t("Chương đang khóa", "Chapter locked")}</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">{t("Nội dung chỉ hiển thị khi tài khoản độc giả có quyền đọc hợp lệ.", "Content is shown only when the reader account has valid access.")}</p></div></section>
        )}

        <nav className="mx-auto grid max-w-4xl grid-cols-2 gap-3 border-t border-border/70 px-4 py-10 sm:px-6">
          {previous ? <Link to="/stories/$storySlug/chapters/$chapterSlug" params={{ storySlug, chapterSlug: previous.slug }} className="rounded-sm border border-border/70 bg-card px-4 py-4 text-left text-sm text-foreground hover:border-amber-ink/40"><span className="block text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{t("← Chương trước", "← Previous chapter")}</span><span className="mt-1 block font-serif">{previous.title}</span></Link> : <span />}
          {next ? <Link to="/stories/$storySlug/chapters/$chapterSlug" params={{ storySlug, chapterSlug: next.slug }} className="rounded-sm border border-border/70 bg-card px-4 py-4 text-right text-sm text-foreground hover:border-jade/40"><span className="block text-[9px] uppercase tracking-[0.14em] text-muted-foreground">{t("Chương sau →", "Next chapter →")}</span><span className="mt-1 block font-serif">{next.title}</span></Link> : <span />}
        </nav>
      </main>
    </PublicReaderShell>
  );
}

function toParagraphs(content: string) {
  return content.replace(/\r\n/g, "\n").trim().split(/\n{2,}/u).map((paragraph) => paragraph.replace(/^#{1,6}\s+/u, "").trim()).filter(Boolean);
}
