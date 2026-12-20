import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LivingStoryEmblem } from "@/shared/presentation/LivingStoryEmblem";
import "@/shared/presentation/living-story-emblem.css";

export function LoadingScreen() {
  const { translate } = useUiLanguage();
  return (
    <main className="novelos-loading-screen fixed inset-0 z-[100] flex min-h-dvh flex-col overflow-auto bg-background text-foreground">
      <header className="border-b border-border px-4 py-4 sm:px-8">
        <span className="font-serif text-lg font-semibold">NovelOS</span>
      </header>
      <div className="grid flex-1 place-items-center px-5 py-10 text-center">
        <section className="w-full max-w-md" role="status" aria-live="polite" aria-busy="true">
          <LivingStoryEmblem size={120} />
          <h1 className="mt-5 font-serif text-4xl leading-tight sm:text-[42px]">NovelOS</h1>
          <p className="mt-2 text-sm text-muted-foreground">{translate("loading.subtitle")}</p>
          <div className="novelos-loading-progress-track mx-auto mt-8 h-1 w-full max-w-xs overflow-hidden rounded-full" aria-hidden="true">
            <div className="novelos-loading-progress-fill h-full rounded-full" />
          </div>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-jade" aria-hidden="true" />
            {translate("loading.system")}
          </p>
        </section>
      </div>
    </main>
  );
}
