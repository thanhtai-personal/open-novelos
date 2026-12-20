import type {
  DocumentRow,
  DocumentVersionRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';

export type { DocumentRow, DocumentVersionRow };

export function documentRowFixture(
  overrides: Partial<DocumentRow> = {},
): DocumentRow {
  return {
    id: 'document-1',
    sync_revision: 1,
    approved_revision: 1,
    document_type: 'CHAPTER',
    slug: 'document-1',
    title: 'Document 1',
    current_active_version_id: null,
    current_author_view_version_id: null,
    current_approved_version_id: null,
    current_raw_version_id: null,
    current_edit_version_id: null,
    current_public_version_id: null,
    metadata_json: {},
    ...overrides,
  };
}

export function documentVersionRowFixture(
  overrides: Partial<DocumentVersionRow> = {},
): DocumentVersionRow {
  return {
    id: 'document-1-v1',
    document_id: 'document-1',
    version_number: 1,
    version_kind: 'WORKING',
    status: 'APPROVED',
    content_md: '',
    content_json: {},
    base_version_id: null,
    knowledge_version: 1,
    created_by_type: 'AUTHOR',
    created_by_id: 'author-1',
    change_summary: null,
    created_at: '2026-09-07T00:00:00.000Z',
    updated_at: null,
    reviewed_by: null,
    reviewed_at: null,
    ...overrides,
  };
}

/** Checked accessors for fixtures whose JSON columns are known non-null. */
export function contentJsonOf(row: {
  version: DocumentVersionRow;
}): Record<string, unknown> {
  if (!row.version.content_json) {
    throw new Error('fixture version content_json is null');
  }
  return row.version.content_json;
}

export function metadataJsonOf(row: {
  document: DocumentRow;
}): Record<string, unknown> {
  if (!row.document.metadata_json) {
    throw new Error('fixture document metadata_json is null');
  }
  return row.document.metadata_json;
}
