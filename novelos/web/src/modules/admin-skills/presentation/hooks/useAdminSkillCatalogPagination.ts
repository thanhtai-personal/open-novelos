import { useEffect, useState } from "react";

export const SKILLS_PAGE_SIZE = 10;

export function useAdminSkillCatalogPagination<Row>(rows: Row[], filterKey = "") {
  const [page, setPage] = useState(1);

  // New result arrays from refreshes must not send the user back to page 1.
  // Only explicit filter changes reset the selected page.
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / SKILLS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);
  const visibleRows = rows.slice(
    (currentPage - 1) * SKILLS_PAGE_SIZE,
    currentPage * SKILLS_PAGE_SIZE,
  );

  return { currentPage, setPage, visibleRows };
}
