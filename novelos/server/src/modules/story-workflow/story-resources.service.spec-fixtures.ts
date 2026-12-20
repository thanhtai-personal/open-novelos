export function skillRow(overrides: Record<string, unknown>) {
  const row = {
    id: 'skill',
    project_id: null,
    slug: 'skill',
    name: 'skill',
    description: 'Outline engineering skill',
    domain: 'STORY',
    category: 'CHAPTER_OUTLINE',
    status: 'ACTIVE',
    version: 1,
    instruction_md: '# Skill',
    input_schema_json: {},
    output_schema_json: {},
    tags: ['outline'],
    priority: 10,
    source_ref: null,
    source_hash: null,
    ...overrides,
  };
  return {
    ...row,
    resource_scope:
      overrides.resource_scope ??
      (row.project_id
        ? 'PROJECT'
        : overrides.owner_user_id
          ? 'AUTHOR'
          : 'GLOBAL'),
  };
}

export function ideaRow(overrides: Record<string, unknown>) {
  return {
    id: 'idea',
    source_key: 'IDEA-0000',
    sync_id: 'sync-idea',
    title: 'Idea',
    summary: 'Arc pressure',
    content_md: 'Arc pressure',
    status: 'CONSIDERED',
    creative_scope: 'GENERAL',
    priority: 'MEDIUM',
    tags: [],
    characters: [],
    locations: [],
    arc_refs: [],
    theme_refs: [],
    source: 'MARKDOWN_LIBRARY',
    origin: 'SOURCE',
    source_ref: 'ideas/items/IDEA-0000.md',
    metadata_json: {},
    updated_at: '2026-09-08T00:00:00.000Z',
    ...overrides,
  };
}

export function usageRow(overrides: Record<string, unknown>) {
  return {
    artifact_type: 'DOCUMENT_VERSION',
    artifact_id: 'artifact',
    resource_type: 'IDEA',
    resource_id: 'idea',
    resource_version: null,
    usage_json: {},
    review_outcome: null,
    reviewed_at: null,
    approved_at: null,
    created_at: '2026-09-08T00:00:00.000Z',
    ...overrides,
  };
}

export function motifRow(overrides: Record<string, unknown>) {
  return {
    id: 'motif',
    project_id: null,
    source_key: 'MOTIF-000',
    sync_id: 'sync-motif',
    name: 'Giấu giá phải trả',
    summary: 'Giấu giá phải trả',
    description_md: 'Giấu giá phải trả',
    category: 'FORESHADOWING',
    status: 'ACTIVE',
    tags: [],
    applicable_contexts: [],
    avoid_contexts: [],
    compatible_motifs: [],
    conflicting_motifs: [],
    repetition_family: null,
    usage_count: 0,
    last_used_at: null,
    overuse_warning_threshold: 3,
    source_ref: 'motifs/MOTIF-000.md',
    updated_at: '2026-09-08T00:00:00.000Z',
    ...overrides,
  };
}
