import { ChevronLeft, ChevronRight } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ListPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  disabled = false,
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  const { t } = useUiLanguage();
  if (totalItems <= pageSize) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems);

  return (
    <footer className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        {t("Hiển thị", "Showing")} {from}–{to} {t("trong", "of")} {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t("Trang trước", "Previous page")}
          onClick={() => onPageChange(currentPage - 1)}
          disabled={disabled || currentPage <= 1}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> {t("Trước", "Previous")}
        </button>
        <span aria-current="page" className="min-w-20 text-center font-mono text-foreground">
          {t("Trang", "Page")} {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          aria-label={t("Trang sau", "Next page")}
          onClick={() => onPageChange(currentPage + 1)}
          disabled={disabled || currentPage >= totalPages}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t("Tiếp", "Next")} <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </footer>
  );
}
