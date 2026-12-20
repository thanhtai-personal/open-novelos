import { useEffect, useMemo, useState } from "react";
import type { AiChapterJob, AiRequestUsage } from "@/modules/studio/domain/ai-jobs.types";
import type { ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { PROJECT_DESTINATIONS } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { useAiJobs } from "@/modules/studio/presentation/context/AiJobsContext";
import { useStudioUiStore } from "@/modules/studio/presentation/context/StudioUiStoreContext";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useStudioShellState(destination: ProjectDestination) {
  const ui = useStudioUiStore();
  const { t } = useUiLanguage();
  const { jobs, activeJobs, refreshJobs } = useAiJobs();
  const [usageDetail, setUsageDetail] = useState<{ job: AiChapterJob; usage: AiRequestUsage } | null>(null);
  const [renderedUsageDetail, setRenderedUsageDetail] = useState<typeof usageDetail>(null);
  const navPresence = useOverlayPresence(ui.mobileNavigationOpen);
  const utilityPresence = useOverlayPresence(ui.utilityDrawerOpen);
  const syncPresence = useOverlayPresence(ui.syncDrawerOpen);
  const usagePresence = useOverlayPresence(Boolean(usageDetail));

  const activeLabel = useMemo(() => {
    const item = PROJECT_DESTINATIONS.find((candidate) => candidate.key === destination);
    if (!item) return "NovelOS";
    return t(item.label, item.labelEn);
  }, [destination, t]);

  const recentUsage = useMemo(
    () => jobs
      .flatMap((job) => (job.requests ?? []).map((usage) => ({ job, usage })))
      .sort((a, b) => b.usage.at.localeCompare(a.usage.at))
      .slice(0, 16),
    [jobs],
  );

  useEffect(() => {
    if (usageDetail) setRenderedUsageDetail(usageDetail);
  }, [usageDetail]);

  useEffect(() => {
    if (!usagePresence.mounted) setRenderedUsageDetail(null);
  }, [usagePresence.mounted]);

  useEffect(() => {
    if (!ui.mobileNavigationOpen && !ui.utilityDrawerOpen && !ui.syncDrawerOpen && !usagePresence.mounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (usageDetail) setUsageDetail(null);
      else if (ui.syncDrawerOpen) ui.setSyncDrawerOpen(false);
      else if (ui.utilityDrawerOpen) ui.setUtilityDrawerOpen(false);
      else ui.setMobileNavigationOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [ui, ui.mobileNavigationOpen, ui.syncDrawerOpen, ui.utilityDrawerOpen, usageDetail, usagePresence.mounted]);

  const openUtility = async () => {
    await refreshJobs();
    ui.setUtilityDrawerOpen(true);
  };

  return {
    ui,
    activeJobs,
    recentUsage,
    activeLabel,
    navPresence,
    utilityPresence,
    syncPresence,
    usagePresence,
    usageDetail,
    setUsageDetail,
    renderedUsageDetail,
    openUtility,
  };
}
