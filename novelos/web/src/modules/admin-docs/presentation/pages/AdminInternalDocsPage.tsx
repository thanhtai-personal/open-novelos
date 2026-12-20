import { useState } from 'react';
import { ArrowLeft, BookOpenText, FileLock2, Search } from 'lucide-react';
import { useWorkspaceAccount } from '@/modules/auth/presentation/hooks/useWorkspaceAccount';
import { WorkspaceShell } from '@/modules/studio/presentation/components/WorkspaceShell';
import { useAdminInternalDocuments } from '@/modules/admin-docs/presentation/hooks/useAdminInternalDocuments';
import { EditorialPageHeader } from '@/shared/presentation/EditorialPageHeader';
import { InlineNotice } from '@/shared/presentation/InlineNotice';
import { LoadingView } from '@/shared/presentation/LoadingView';
import { useUiLanguage } from '@/shared/i18n/ui-language';
import { useAdminInternalDocumentSelection } from '@/modules/admin-docs/presentation/hooks/useAdminInternalDocumentSelection';

export function AdminInternalDocsPage() {
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  const query = useAdminInternalDocuments(account.user.role === 'admin');
  const documents = query.data?.documents ?? [];
  const selection = useAdminInternalDocumentSelection(documents);
  const [search, setSearch] = useState('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const term = search.trim().toLocaleLowerCase();
  const filteredDocuments = documents.filter((document) =>
    !term || [document.title, document.titleEn, document.id]
      .some((value) => String(value ?? '').toLocaleLowerCase().includes(term)),
  );
  const selected = filteredDocuments.find((document) => document.id === selection.selected?.id)
    ?? filteredDocuments[0];

  return (
    <WorkspaceShell
      active="admin-docs"
      title={t('Tài liệu nội bộ', 'Internal docs')}
      description={t('Tài liệu kiến trúc và quy trình chỉ dành cho quản trị viên.', 'Architecture and workflow documents for administrators only.')}
    >
      <EditorialPageHeader
        eyebrow={t('Quản trị · Nội bộ', 'Admin · Internal')}
        title={t('Tài liệu nội bộ NovelOS', 'NovelOS internal docs')}
        description={t(
          'Tài liệu lấy từ API chỉ dành cho quản trị viên. Đây là nội dung tham khảo chỉ đọc, không đưa tài liệu nguồn vào bundle trình duyệt.',
          'Documents come from the admin-only API. They are read-only and are not bundled into the browser.',
        )}
      />

      <InlineNotice show={Boolean(query.error)} tone="error" visibleClassName="mt-5">
        {query.error instanceof Error ? query.error.message : t('Không tải được tài liệu.', 'Unable to load documents.')}
      </InlineNotice>

      {query.isLoading ? (
        <LoadingView className="mt-6 min-h-72 rounded-xl border border-border bg-card/70" message={t('Đang tải tài liệu…', 'Loading documents…')} />
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-[minmax(13rem,17rem)_minmax(0,1fr)]">
          <nav className={`min-w-0 content-start ${mobileDetailOpen ? 'hidden md:grid' : 'grid'}`}
            aria-label={t('Danh sách tài liệu', 'Document list')}>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.12em] text-muted-foreground">
              <FileLock2 className="h-4 w-4 text-jade" aria-hidden="true" />
              {t('Tài liệu · chỉ quản trị viên', 'Internal · admin only')}
            </div>
            <label className="relative mb-3 block">
              <span className="sr-only">{t('Tìm theo tiêu đề tài liệu', 'Search document titles')}</span>
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <input type="search" value={search} onChange={(event) => {
                setSearch(event.target.value);
                setMobileDetailOpen(false);
              }} placeholder={t('Tìm tên tài liệu…', 'Search titles…')}
                className="min-h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary" />
            </label>
            <p role="status" className="mb-3 text-xs text-muted-foreground">
              {t(`Hiển thị ${filteredDocuments.length}/${documents.length} tài liệu`, `Showing ${filteredDocuments.length}/${documents.length} documents`)}
            </p>
            <div className="grid gap-1">
              {filteredDocuments.length ? filteredDocuments.map((document) => {
                const active = document.id === selected?.id;
                return (
                  <button key={document.id} type="button"
                    onClick={() => { selection.select(document.id); setMobileDetailOpen(true); }}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-11 border-l-2 px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? 'border-jade bg-jade/10 text-foreground' : 'border-border text-muted-foreground hover:border-jade/40 hover:bg-card hover:text-foreground'}`}>
                    {t(document.title, document.titleEn)}
                  </button>
                );
              }) : (
                <div className="rounded-md border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
                  {t('Không có tài liệu khớp bộ lọc.', 'No documents match your search.')}
                </div>
              )}
            </div>
          </nav>
          {selected ? (
            <article className={`min-w-0 rounded-xl border border-border bg-card/70 ${mobileDetailOpen ? 'block' : 'hidden md:block'}`}>
              <header className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-5">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-jade/10 text-jade">
                  <BookOpenText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-base font-semibold text-foreground">{t(selected.title, selected.titleEn)}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{t('Markdown gốc · chỉ đọc', 'Canonical Markdown · read-only')}</p>
                </div>
              </header>
              <button type="button" onClick={() => setMobileDetailOpen(false)}
                className="mx-4 mt-4 inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-primary md:hidden">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t('Quay lại danh sách tài liệu', 'Back to documents')}
              </button>
              <div className="min-w-0 px-4 py-5 sm:px-6">
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-foreground/90">
                  {selected.content}
                </pre>
              </div>
            </article>
          ) : null}
        </div>
      )}
    </WorkspaceShell>
  );
}
