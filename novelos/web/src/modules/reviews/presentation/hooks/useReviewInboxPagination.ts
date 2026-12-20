import { useEffect, useMemo, useState } from "react";
import type { StoryReviewListItem } from "@/modules/reviews/domain/review.types";
import { pagedItems } from "@/shared/domain/paged-list.mjs";

export function useReviewInboxPagination(rows: StoryReviewListItem[], projectId: string | null) {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const pagination = useMemo(() => pagedItems(rows, page, pageSize), [page, pageSize, rows]);

  useEffect(() => { if (page !== pagination.page) setPage(pagination.page); }, [page, pagination.page]);
  useEffect(() => { setPage(1); }, [pageSize, projectId]);

  return { pageSize, setPageSize, setPage, pagination };
}
