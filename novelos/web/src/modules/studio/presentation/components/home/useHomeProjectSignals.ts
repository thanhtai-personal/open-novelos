import { useQuery } from "@tanstack/react-query";
import { getHomeStoryProgress } from "@/modules/studio/api/home-progress.api";
import { cloudWorkspaceRecordPageQuery, cloudWorkspaceRecordStatsQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { reviewListQuery } from "@/modules/reviews/queries/reviews.queries";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import type { ProjectListItem } from "@/modules/studio/presentation/hooks/useProjects";

export type HomeRecordCounts = { total: number; documents: number; entities: number; ideas: number; motifs: number };

/**
 * Real, read-only signals for the Home "next step": pending reviews and record counts of the featured Cloud project.
 * Local projects have no Cloud review queue here, so their signals stay `null` and the UI falls back to plain navigation.
 */
export function useHomeProjectSignals(featured: ProjectListItem | undefined) {
  const cloudId = featured?.source === "cloud" ? featured.id : null;
  const { session } = useBrowserSession(workspaceConnectionService.loadCloudSession);
  const reviews = useQuery({ ...reviewListQuery(cloudId), enabled: Boolean(cloudId && session) });
  const stats = useQuery(cloudWorkspaceRecordStatsQuery(session?.userId ?? null, cloudId ?? "", Boolean(cloudId)));
  const progress = useQuery({
    queryKey: ["studio-home", "story-progress", session?.userId ?? "signed-out", cloudId ?? "none"],
    queryFn: () => getHomeStoryProgress(cloudId!),
    enabled: Boolean(cloudId && session),
    staleTime: 30_000,
    retry: 1,
  });

  // Floor for the chapter count from the real chapter documents, so Home
  // never says "no chapters" while the chapter list has chapters (older
  // servers counted only the current chapter map).
  const chapterPage = useQuery(
    cloudWorkspaceRecordPageQuery(session?.userId ?? null, cloudId ?? "", "DOCUMENT", "CHAPTER", "", null, undefined, 1, Boolean(cloudId && session)),
  );
  const chapterTotal = chapterPage.data?.totalCount ?? 0;
  const progressData = progress.data
    ? { ...progress.data, chapterCount: Math.max(progress.data.chapterCount, progress.data.approvedChapterCount, chapterTotal) }
    : null;

  // Count every pending proposal the inbox shows, stale ones included —
  // filtering them out made Home say "0 waiting" while the inbox listed 1.
  const pending = (reviews.data ?? []).filter((row) => row.status === "PENDING_REVIEW");
  const groups = stats.data?.groups ?? [];
  const count = (type: string) => groups.find((group) => group.recordType === type)?.count ?? 0;
  const counts: HomeRecordCounts | null = stats.data
    ? { total: stats.data.totalRecords, documents: count("DOCUMENT"), entities: count("ENTITY"), ideas: count("IDEA"), motifs: count("MOTIF") }
    : null;

  return {
    pendingReviews: cloudId ? pending : null,
    reviewsLoading: Boolean(cloudId) && reviews.isPending,
    counts,
    countsLoading: Boolean(cloudId) && stats.isPending,
    progress: cloudId ? progressData : null,
  };
}
