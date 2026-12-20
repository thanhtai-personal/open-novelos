import { useEffect, useMemo, useState } from "react";
import { buildPublicationManagerRows } from "@/modules/publishing/domain/publication-manager-rows.mjs";
import { sortPublicationChapters } from "@/modules/publishing/domain/publication-order.mjs";
import type { PublicChapterSnapshot, PublishedChapterSummary } from "@/modules/publishing/domain/public-story-publication.types";
import { pagedItems } from "@/shared/domain/paged-list.mjs";

export function useChapterPublicationManager(
  chapters: PublicChapterSnapshot[],
  publishedChapters: PublishedChapterSummary[],
) {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [ascending, setAscending] = useState(false);
  const managerRows = useMemo(() => buildPublicationManagerRows(chapters, publishedChapters), [chapters, publishedChapters]);
  const ordered = useMemo(() => sortPublicationChapters(managerRows, ascending ? "asc" : "desc"), [ascending, managerRows]);
  const pagination = useMemo(() => pagedItems(ordered, page, pageSize), [ordered, page, pageSize]);

  useEffect(() => { if (page !== pagination.page) setPage(pagination.page); }, [page, pagination.page]);

  function toggleOrder() {
    setAscending((value) => !value);
    setPage(1);
  }

  function changePageSize(value: number) {
    setPageSize(value);
    setPage(1);
  }

  return { ascending, managerRows, pagination, pageSize, setPage, toggleOrder, changePageSize };
}
