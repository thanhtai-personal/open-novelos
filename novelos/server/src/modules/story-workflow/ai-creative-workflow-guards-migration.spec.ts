import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('AI creative workflow database guards', () => {
  it('rechecks AI prose review and world delta after an author edits Raw before delegated approval', () => {
    const finalProseGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/102_delegated_ai_chapter_final_prose_guard.sql',
      ),
      'utf8',
    );
    expect(finalProseGuard).toMatch(
      /create or replace function public\.guard_delegated_ai_chapter_final_prose/iu,
    );
    expect(finalProseGuard).toMatch(/aiProseReview/iu);
    expect(finalProseGuard).toMatch(/aiWorldDelta/iu);
    expect(finalProseGuard).toMatch(
      /proseMd5[\s\S]*?md5\(v_raw\.content_md\)/iu,
    );
    const proseShapeGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/103_delegated_ai_chapter_final_prose_shape.sql',
      ),
      'utf8',
    );
    expect(proseShapeGuard).toMatch(
      /jsonb_typeof\(v_review->'criticalIssuesRemaining'\)\s+is\s+distinct\s+from\s+'array'/iu,
    );
    expect(proseShapeGuard).toMatch(
      /jsonb_typeof\(v_review->'publicationReady'\)\s+is\s+distinct\s+from\s+'boolean'/iu,
    );
    for (const field of [
      'timelineEvents',
      'characters',
      'worldChanges',
      'threads',
    ]) {
      expect(proseShapeGuard).toContain(
        `jsonb_typeof(v_delta->'${field}') is distinct from 'array'`,
      );
    }
    expect(finalProseGuard).toMatch(/created_by_type\s*<>\s*'GPT'/iu);
    expect(finalProseGuard).toMatch(/novelos\.approval_actor/iu);
    const snapshotGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/112_ai_prose_review_snapshots.sql',
      ),
      'utf8',
    );
    expect(snapshotGuard).toMatch(
      /v_count\s*<>\s*jsonb_array_length\(v_review->'cycles'\)\s*\+\s*1/iu,
    );
    expect(snapshotGuard).toMatch(
      /v_versions->>\(v_count - 1\) is distinct from v_content_md/iu,
    );
    expect(snapshotGuard).toMatch(/novelos\.approval_actor/iu);
  });

  it('validates chapter-end state without requiring a separate timeline event array', () => {
    const stateOnlyGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/174_world_timeline_chapter_state_only.sql',
      ),
      'utf8',
    );
    expect(stateOnlyGuard).toMatch(
      /guard_delegated_ai_chapter_final_prose_shape/iu,
    );
    for (const field of ['characters', 'worldChanges', 'threads']) {
      expect(stateOnlyGuard).toContain(
        `jsonb_typeof(v_delta->'${field}') is distinct from 'array'`,
      );
    }
    expect(stateOnlyGuard).not.toContain("v_delta->'timelineEvents'");
  });

  const migration = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/077_ai_creative_workflow_guards.sql',
    ),
    'utf8',
  );
  const hardening = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/078_harden_ai_creative_workflow_guards.sql',
    ),
    'utf8',
  );
  const roleHardening = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/079_ai_outline_document_role_guard.sql',
    ),
    'utf8',
  );
  const branchRawHardening = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/080_chapter_raw_approved_branch_base.sql',
    ),
    'utf8',
  );
  const mapSourceHardening = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/081_ai_chapter_map_source_guard.sql',
    ),
    'utf8',
  );
  const chapterGraphReconciliation = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/082_ai_chapter_draft_graph_reconciliation.sql',
    ),
    'utf8',
  );
  const authorChapterSync = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/083_author_chapter_branch_workspace_sync.sql',
    ),
    'utf8',
  );
  const authorRawAdoption = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/084_adopt_ai_raw_chapter_for_author_sync.sql',
    ),
    'utf8',
  );
  const rawFreshness = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/085_ai_chapter_raw_source_freshness.sql',
    ),
    'utf8',
  );
  const authorWorkingContinuation = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/086_ai_chapter_author_working_continuation.sql',
    ),
    'utf8',
  );
  const chapterMapArcRoleGuard = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/087_ai_chapter_map_arc_source_role_guard.sql',
    ),
    'utf8',
  );
  const chapterKnowledgeFreshness = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/088_ai_chapter_knowledge_freshness.sql',
    ),
    'utf8',
  );
  const authorChapterDraftGate = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/089_ai_author_chapter_requires_synced_draft.sql',
    ),
    'utf8',
  );
  const authorWorkingPreservation = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/090_ai_author_working_prose_preservation.sql',
    ),
    'utf8',
  );
  const chapterLineageGuard = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/091_ai_delegated_chapter_lineage_guard.sql',
    ),
    'utf8',
  );

  it('keeps author Working independent when AI revises the Approved chapter branch', () => {
    const approvedBranchRevision = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/101_ai_approved_chapter_revision_over_author_working.sql',
      ),
      'utf8',
    );
    expect(approvedBranchRevision).toMatch(
      /create or replace function public\.create_ai_approved_chapter_revision/iu,
    );
    expect(approvedBranchRevision).toMatch(
      /current_approved_version_id is distinct from p_base_version_id/iu,
    );
    expect(approvedBranchRevision).toMatch(/approvedWorkingVersionId/iu);
    expect(approvedBranchRevision).toMatch(
      /current_active_version_id = v_result_active_version_id/iu,
    );
    expect(approvedBranchRevision).toMatch(
      /current_setting\('novelos\.approval_actor', true\) = 'AI_DELEGATED'/iu,
    );
    expect(approvedBranchRevision).not.toMatch(
      /CHAPTER_GRAPH_DRAFT_REQUIRED/iu,
    );
  });

  it('requires every delegated chapter-map refinement to reach its declared current arc', () => {
    const ancestryGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/097_ai_chapter_map_source_ancestry_guard.sql',
      ),
      'utf8',
    );
    expect(ancestryGuard).toMatch(
      /create or replace function public\.ai_chapter_map_unit_reaches_source/iu,
    );
    expect(ancestryGuard).toMatch(
      /current_active_version_id\s*=\s*p_version_id/iu,
    );
    expect(ancestryGuard).toMatch(/sourceOutlineVersionId/iu);
    expect(ancestryGuard).toMatch(/CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH/iu);
    expect(ancestryGuard).toMatch(
      /perform public\.assert_ai_chapter_map_source_ancestry/giu,
    );
    expect(ancestryGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('revalidates internal outline structure when delegated AI approves an author-edited proposal', () => {
    const structureGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/098_ai_outline_structure_approval_guard.sql',
      ),
      'utf8',
    );
    expect(structureGuard).toMatch(
      /create or replace function public\.assert_ai_outline_structure/iu,
    );
    expect(structureGuard).toMatch(/CHAPTER_OUTLINE/iu);
    expect(structureGuard).toMatch(/ARC_OUTLINE/iu);
    expect(structureGuard).toMatch(/OUTLINE_UNITS_INVALID/iu);
    expect(structureGuard).toMatch(/parentId/iu);
    expect(structureGuard).toMatch(/order/iu);
    expect(structureGuard).toMatch(/novelos\.approval_actor/iu);
    expect(structureGuard).toMatch(
      /before update of status on public\.review_items/iu,
    );
    expect(structureGuard).toMatch(
      /revoke execute on function public\.assert_ai_outline_structure/iu,
    );
    expect(structureGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('requires every declared refinement reference to have an exact approved graph edge', () => {
    const completenessGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/099_ai_outline_refinement_completeness_guard.sql',
      ),
      'utf8',
    );
    expect(completenessGuard).toMatch(
      /create or replace function public\.assert_ai_outline_refinements_complete/iu,
    );
    expect(completenessGuard).toMatch(/jsonb_array_length\(v_references\)/iu);
    expect(completenessGuard).toMatch(/parent_version_id/iu);
    expect(completenessGuard).toMatch(/REFINEMENT_REFERENCES_INCOMPLETE/iu);
    expect(completenessGuard).toMatch(/novelos\.approval_actor/iu);
    expect(completenessGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('keeps newer author Working active when the author approves an older chapter Raw', () => {
    const preservation = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/094_preserve_author_working_on_chapter_approval.sql',
      ),
      'utf8',
    );
    expect(preservation).toMatch(
      /create or replace function public\.approve_story_review/iu,
    );
    expect(preservation).toMatch(
      /current_setting\('novelos\.approval_actor', true\) is distinct from 'AI_DELEGATED'/iu,
    );
    expect(preservation).toMatch(/v_active\.version_kind\s*=\s*'WORKING'/iu);
    expect(preservation).toMatch(/v_active\.created_by_type\s*=\s*'AUTHOR'/iu);
    expect(preservation).toMatch(
      /v_document\.current_active_version_id\s+is\s+distinct\s+from\s+v_raw\.base_version_id/iu,
    );
    expect(preservation).toMatch(
      /v_document\.sync_revision\s+is\s+distinct\s+from\s+v_raw\.base_owner_revision/iu,
    );
    expect(preservation).toMatch(
      /current_approved_version_id\s*=\s*v_approved\.id/iu,
    );
    expect(preservation).toMatch(
      /current_active_version_id\s*=\s*v_result_active_version_id/iu,
    );
    expect(preservation).toMatch(
      /'activeVersionId',\s*v_result_active_version_id/iu,
    );
    expect(preservation).not.toMatch(
      /update\s+public\.story_document_versions\s+set\s+content_md/iu,
    );
  });

  it('keeps author-edited AI Raw bound to Working and rechecks it for delegated approval', () => {
    const revisionGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/095_author_edited_ai_raw_working_lineage.sql',
      ),
      'utf8',
    );
    expect(revisionGuard).toMatch(
      /create or replace function public\.create_author_review_revision/iu,
    );
    expect(revisionGuard).toMatch(/v_source\.base_version_id/iu);
    expect(revisionGuard).toMatch(
      /v_source\.proposal_metadata_json->>'aiChapterSource'/iu,
    );
    expect(revisionGuard).toMatch(
      /base_owner_revision = v_document\.sync_revision/iu,
    );
    expect(revisionGuard).toMatch(
      /create or replace function public\.approve_story_review/iu,
    );
    expect(revisionGuard).toMatch(
      /v_raw\.proposal_metadata_json->>'aiChapterSource' = 'AUTHOR_WORKING'/iu,
    );
    expect(revisionGuard).toMatch(
      /v_document\.current_active_version_id is distinct from v_raw\.base_version_id/iu,
    );
    expect(revisionGuard).toMatch(
      /v_document\.sync_revision is distinct from v_raw\.base_owner_revision/iu,
    );
    expect(revisionGuard).toMatch(
      /v_active\.version_kind = 'WORKING'[\s\S]*v_active\.created_by_type = 'AUTHOR'/iu,
    );
    expect(revisionGuard).toMatch(
      /v_raw\.base_version_id is distinct from v_active\.id/iu,
    );
    expect(revisionGuard).toMatch(
      /current_setting\('novelos\.approval_actor', true\) is distinct from 'AI_DELEGATED'/iu,
    );
    expect(revisionGuard).toMatch(
      /create or replace function public\.guard_delegated_ai_author_working_prose/iu,
    );
    expect(revisionGuard).toMatch(/AUTHOR_WORKING_CONTENT_NOT_PRESERVED/iu);
    expect(revisionGuard).not.toMatch(
      /update\s+public\.story_document_versions\s+set\s+content_md/iu,
    );
  });

  it('rechecks every chapter-map lineage unit at delegated Raw approval without blocking author approval', () => {
    expect(chapterLineageGuard).toMatch(
      /create or replace function public\.guard_delegated_ai_chapter_lineage/iu,
    );
    expect(chapterLineageGuard).toMatch(
      /current_setting\('novelos\.approval_actor', true\) is distinct from 'AI_DELEGATED'/iu,
    );
    expect(chapterLineageGuard).toMatch(
      /v_raw\.content_json->'outlineLineage'/iu,
    );
    expect(chapterLineageGuard).toMatch(
      /current_active_version_id = outline_version\.id/iu,
    );
    expect(chapterLineageGuard).toMatch(
      /outline_version\.status = 'APPROVED'/iu,
    );
    expect(chapterLineageGuard).toMatch(
      /outline_document\.metadata_json->>'deprecated' is distinct from 'true'/iu,
    );
    expect([
      ...chapterLineageGuard.matchAll(
        /outline_document\.metadata_json->>'deprecated' is distinct from 'true'/giu,
      ),
    ]).toHaveLength(2);
    expect(chapterLineageGuard).toMatch(
      /ai_chapter_map_unit_bound_to_chapter/iu,
    );
    expect(chapterLineageGuard).toMatch(/sourceOutlineVersionId/iu);
    expect(chapterLineageGuard).toMatch(/v_current_arc_version_id/iu);
    expect(chapterLineageGuard).toMatch(
      /v_map_source_version_id\s+is\s+distinct\s+from\s+v_current_arc_version_id/iu,
    );
    expect(chapterLineageGuard).toMatch(/OUTLINE_DOCUMENT_ROLE_MISMATCH/iu);
    expect(chapterLineageGuard).toMatch(/sourcePath/iu);
    expect(chapterLineageGuard).toMatch(/v_header_cells/iu);
    expect(chapterLineageGuard).toMatch(/unit_bindings|row_bindings/iu);
    expect(chapterLineageGuard).toMatch(/v_matches\s*<>\s*1/iu);
    expect(chapterLineageGuard).toMatch(/not v_has_chapter_map/iu);
    expect(chapterLineageGuard).toMatch(/INVALID_CHAPTER_OUTLINE_LINEAGE/iu);
    expect(chapterLineageGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('preserves author Working prose for every AI Raw route and rechecks delegated approval', () => {
    expect(authorWorkingPreservation).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /AUTHOR_WORKING_CONTENT_NOT_PRESERVED/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /left\(coalesce\(p_content_md, ''\), char_length\(coalesce\(v_working\.content_md, ''\)\)\)/iu,
    );
    expect(authorWorkingPreservation).not.toMatch(
      /p_review_type\s*=\s*'CHAPTER_DRAFT'/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /create or replace function public\.guard_delegated_ai_author_working_prose/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /current_setting\('novelos\.approval_actor', true\)/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /v_raw\.created_by_type\s*<>\s*'GPT'/iu,
    );
    expect(authorWorkingPreservation).toMatch(
      /left\(v_raw\.content_md, char_length\(coalesce\(v_working\.content_md, ''\)\)\)/iu,
    );
    expect(authorWorkingPreservation).not.toMatch(
      /update\s+public\.story_document_versions\s+set/iu,
    );
  });

  it('requires the synced Draft for author Working continuation before restoring the full graph', () => {
    expect(authorChapterDraftGate).toMatch(
      /create or replace function public\.reconcile_ai_author_chapter_graph_from_draft/iu,
    );
    expect(authorChapterDraftGate).toMatch(
      /NOVEL_OS_DATA:CHAPTER_LIST_DRAFT/iu,
    );
    expect(authorChapterDraftGate).toMatch(/CHAPTER_GRAPH_DRAFT_REQUIRED/iu);
    expect(authorChapterDraftGate).toMatch(
      /return public\.reconcile_ai_chapter_graph_from_draft\(p_project_id, p_target_chapter\)/iu,
    );
    expect(authorChapterDraftGate).toMatch(
      /revoke execute on function public\.reconcile_ai_author_chapter_graph_from_draft/iu,
    );
  });

  it('rechecks AI chapter knowledge at Raw creation and delegated approval', () => {
    expect(chapterKnowledgeFreshness).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(chapterKnowledgeFreshness).toMatch(
      /p_knowledge_version\s+is distinct from v_knowledge_version/iu,
    );
    expect(chapterKnowledgeFreshness).toMatch(
      /create or replace function public\.guard_delegated_ai_chapter_knowledge/iu,
    );
    expect(chapterKnowledgeFreshness).toMatch(
      /current_setting\('novelos\.approval_actor', true\)/iu,
    );
    expect(chapterKnowledgeFreshness).toMatch(
      /v_raw\.knowledge_version\s+is distinct from v_knowledge_version/iu,
    );
    expect(chapterKnowledgeFreshness).toMatch(/KNOWLEDGE_VERSION_MISMATCH/iu);
  });

  it('rejects delegated chapter-map approval from a legacy chapter-shaped CURRENT arc', () => {
    expect(chapterMapArcRoleGuard).toMatch(
      /create or replace function public\.assert_ai_chapter_map_source/iu,
    );
    expect(chapterMapArcRoleGuard).toMatch(
      /assert_ai_chapter_map_source_before_arc_role_guard/iu,
    );
    expect(chapterMapArcRoleGuard).toMatch(/v_content->'outlineUnits'/iu);
    expect(chapterMapArcRoleGuard).toMatch(/OUTLINE_DOCUMENT_ROLE_MISMATCH/iu);
    expect(chapterMapArcRoleGuard).toMatch(
      /revoke execute on function public\.assert_ai_chapter_map_source_before_arc_role_guard/iu,
    );
  });

  it('lets AI base a Raw on current author Working while retaining the Approved snapshot', () => {
    expect(authorWorkingContinuation).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /v_working\.version_kind\s*<>\s*'WORKING'/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /v_working\.created_by_type\s*<>\s*'AUTHOR'/iu,
    );
    expect(authorWorkingContinuation).toMatch(/'approvedBaseVersionId'/iu);
    expect(authorWorkingContinuation).toMatch(/'approvedBaseRevision'/iu);
    expect(authorWorkingContinuation).toMatch(
      /create or replace function public\.approve_story_review/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /v_document\.current_active_version_id\s+is distinct from v_raw\.base_version_id/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /v_document\.current_approved_version_id\s+is distinct from/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /v_document\.sync_revision\s+is distinct from v_raw\.base_owner_revision/iu,
    );
    expect(authorWorkingContinuation).toMatch(
      /current_setting\('novelos\.approval_actor', true\)\s*=\s*'AI_DELEGATED'/iu,
    );
  });

  it('stops delegated AI approval when author Working changed after Raw creation', () => {
    expect(rawFreshness).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(rawFreshness).toMatch(
      /current_active_version_id is distinct from v_document\.current_approved_version_id/iu,
    );
    expect(rawFreshness).toMatch(/aiRawOwnerRevision/iu);
    expect(rawFreshness).toMatch(
      /current_setting\('novelos\.approval_actor',\s*true\)/iu,
    );
    expect(rawFreshness).toMatch(
      /v_document\.sync_revision\s*<>\s*v_raw_owner_revision\s*\+\s*1/iu,
    );
    expect(rawFreshness).toMatch(/STALE_PROPOSAL/iu);
  });

  it('adopts one exact Raw chapter owner before author Local sync without moving Raw or Approved', () => {
    expect(authorRawAdoption).toMatch(
      /create or replace function public\.adopt_ai_raw_chapter_for_author_sync/iu,
    );
    expect(authorRawAdoption).toMatch(
      /raw_version\.proposal_metadata_json->>'chapterNumber'/iu,
    );
    expect(authorRawAdoption).toMatch(/current_active_version_id is null/iu);
    expect(authorRawAdoption).toMatch(/current_approved_version_id is null/iu);
    expect(authorRawAdoption).toMatch(/CHAPTER_OWNER_AMBIGUOUS/iu);
    expect(authorRawAdoption).toMatch(/set sync_id = p_sync_id/iu);
    expect(authorRawAdoption).toMatch(
      /other_document\.metadata_json->>'sourcePath'\s*~\*/iu,
    );
    expect(authorRawAdoption).toMatch(
      /v_chapter::text\s*\|\|\s*'\(\$\|\[-_\.\/\]\)'/iu,
    );
    expect(authorRawAdoption).not.toMatch(/current_raw_version_id\s*=/iu);
    expect(authorRawAdoption).not.toMatch(/current_approved_version_id\s*=/iu);
  });

  it('lets author workspace saves start a separate Working copy beside chapter Raw and Approved', () => {
    expect(authorChapterSync).toMatch(
      /create or replace function public\.ensure_author_chapter_working/iu,
    );
    expect(authorChapterSync).toMatch(
      /current_raw_version_id[\s\S]*current_approved_version_id/iu,
    );
    expect(authorChapterSync).toMatch(
      /select\s+coalesce\(max\(version_number\),\s*0\)\s*\+\s*1/iu,
    );
    expect(authorChapterSync).toMatch(/'WORKING',\s*'APPROVED'/iu);
    expect(authorChapterSync).toMatch(
      /create or replace function public\.sync_story_document_from_author/iu,
    );
    expect(authorChapterSync).toMatch(
      /create or replace function public\.create_story_document_version_from_author/iu,
    );
    expect(authorChapterSync).not.toMatch(/current_raw_version_id\s*=/iu);
    expect(authorChapterSync).not.toMatch(/current_approved_version_id\s*=/iu);
  });

  it('revokes the exact legacy author-version signature during fresh database bootstrap', () => {
    expect(authorChapterSync).toMatch(
      /revoke execute on function public\.create_story_document_version_from_author_before_chapter_branches\(\s*uuid,\s*uuid,\s*uuid,\s*text,\s*text,\s*text,\s*text,\s*text,\s*text,\s*jsonb,\s*bigint\s*\) from service_role/iu,
    );
  });

  it('repairs Cloud chapter graph from the synced Draft before AI prose without touching author versions', () => {
    expect(chapterGraphReconciliation).toMatch(
      /reconcile_ai_chapter_graph_from_draft/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /NOVEL_OS_DATA:CHAPTER_LIST_DRAFT/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /CHAPTER_GRAPH_TARGET_NOT_IN_DRAFT/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /CHAPTER_GRAPH_DRAFT_REQUIRED/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /CHAPTER_GRAPH_TARGET_OUTLINE_REQUIRED/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /CHAPTER_GRAPH_OUTLINE_NODE_MISSING/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE/iu,
    );
    expect(chapterGraphReconciliation).toMatch(/chapter_candidate_outline/iu);
    expect(chapterGraphReconciliation).toMatch(/sequence_next/iu);
    expect(chapterGraphReconciliation).toMatch(
      /select\s+coalesce\(max\(version_number\),\s*0\)\s*\+\s*1[\s\S]*?from public\.story_graph_snapshots\s+where project_id = p_project_id/iu,
    );
    expect(chapterGraphReconciliation).not.toMatch(
      /v_active\.version_number\s*\+\s*1/iu,
    );
    expect(chapterGraphReconciliation).toMatch(
      /revoke execute on function public\.reconcile_ai_chapter_graph_from_draft/iu,
    );
    expect(chapterGraphReconciliation).not.toMatch(
      /update\s+public\.story_documents/iu,
    );
    expect(chapterGraphReconciliation).not.toMatch(
      /update\s+public\.story_document_versions/iu,
    );
  });

  it('models chapter RAW, APPROVED, and PUBLIC as independent branch pointers', () => {
    expect(migration).toMatch(/current_raw_version_id/iu);
    expect(migration).toMatch(/current_approved_version_id/iu);
    expect(migration).toMatch(/current_public_version_id/iu);
    expect(migration).toMatch(/'RAW',\s*'APPROVED',\s*'PUBLIC'/u);
    expect(migration).toMatch(/guard_chapter_branch_pointers/iu);
    expect(migration).toMatch(/version_row\.document_id\s*=\s*new\.id/iu);
  });

  it('creates an AI raw version and clones approval instead of converting raw', () => {
    expect(migration).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(migration).toMatch(
      /v_document\.id,\s*v_next,\s*'APPROVED',\s*'APPROVED'/isu,
    );
    expect(migration).not.toMatch(
      /where id = v_raw\.id[\s\S]{0,160}version_kind\s*=\s*'APPROVED'/iu,
    );
  });

  it('creates chapter Raw against the Approved branch without invoking the legacy active/sync proposal gate', () => {
    expect(branchRawHardening).toMatch(
      /create or replace function public\.create_ai_chapter_raw/iu,
    );
    expect(branchRawHardening).not.toMatch(
      /public\.create_story_document_proposal\s*\(/iu,
    );
    expect(branchRawHardening).toMatch(
      /current_approved_version_id[^;]*current_active_version_id/iu,
    );
    expect(branchRawHardening).toMatch(
      /then\s+v_document\.approved_revision\s+else\s+v_document\.sync_revision/iu,
    );
    expect(branchRawHardening).toMatch(
      /p_base_owner_revision\s+is\s+distinct\s+from\s+v_base_owner_revision/iu,
    );
    expect(branchRawHardening).toMatch(/'RAW',\s*'RAW'/iu);
    expect(branchRawHardening).toMatch(
      /current_raw_version_id\s*=\s*v_raw\.id/iu,
    );
  });

  it('checks approved current outline ancestry before an AI outline review can approve', () => {
    expect(migration).toMatch(
      /set_config\('novelos\.approval_actor',\s*'AI_DELEGATED'/iu,
    );
    expect(migration).toMatch(
      /current_setting\('novelos\.approval_actor',\s*true\)/iu,
    );
    expect(migration).toMatch(/REFINEMENT_PARENT_NOT_APPROVED/iu);
    expect(migration).toMatch(
      /edge\.parent_resolution_level\s*<>\s*edge\.child_resolution_level\s*-\s*1/iu,
    );
    expect(migration).toMatch(
      /current_active_version_id\s*=\s*edge\.parent_version_id/iu,
    );
  });

  it('rechecks the AI outline level and every lineage edge before delegated approval mutates data', () => {
    expect(hardening).toMatch(
      /create or replace function public\.assert_ai_outline_approval/iu,
    );
    expect(hardening).toMatch(/OUTLINE_LEVEL_REQUIRES_NEW_NODE/iu);
    expect(hardening).toMatch(
      /jsonb_array_elements\(v_child\.content_json->'outlineUnits'\)/iu,
    );
    expect(hardening).toMatch(
      /parent_document\.current_active_version_id\s*=\s*edge\.parent_version_id/iu,
    );
    expect(hardening).toMatch(/parent_version\.status\s*=\s*'APPROVED'/iu);

    const mcpWrapper =
      hardening.match(
        /create or replace function public\.approve_story_review_with_mcp_session[\s\S]*?end;\s*\$\$;/iu,
      )?.[0] ?? '';
    expect(mcpWrapper.indexOf('assert_ai_outline_approval')).toBeGreaterThan(
      -1,
    );
    expect(mcpWrapper.indexOf('assert_ai_outline_approval')).toBeLessThan(
      mcpWrapper.indexOf(
        'approve_story_review_with_mcp_session_before_ai_guards',
      ),
    );
  });

  it('rejects delegated AI chapter approval when multiple current maps own the chapter', () => {
    const ambiguityGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/092_ai_chapter_map_owner_ambiguity_guard.sql',
      ),
      'utf8',
    );
    expect(ambiguityGuard).toMatch(
      /current_setting\('novelos\.approval_actor',\s*true\)/iu,
    );
    expect(ambiguityGuard).toMatch(/AI_CHAPTER_MAP_OWNER_AMBIGUOUS/iu);
    expect(ambiguityGuard).toMatch(/current_active_version_id/iu);
    expect(ambiguityGuard).toMatch(/sourceOutlineVersionId/iu);
    expect(ambiguityGuard).toMatch(/v_map_count\s*>\s*1/iu);
    expect(ambiguityGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('rechecks each delegated chapter map against its exact current arc source, not a project-wide priority winner', () => {
    const sourceScopedGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/096_ai_chapter_lineage_source_scoped_guard.sql',
      ),
      'utf8',
    );
    expect(sourceScopedGuard).toMatch(
      /create or replace function public\.guard_delegated_ai_chapter_lineage/iu,
    );
    expect(sourceScopedGuard).toMatch(/v_map_source_version_id/iu);
    expect(sourceScopedGuard).toMatch(
      /source_document\.current_active_version_id\s*=\s*source_version\.id/iu,
    );
    expect(sourceScopedGuard).toMatch(
      /source_version\.id::text\s*=\s*v_map_source_version_id/iu,
    );
    expect(sourceScopedGuard).toMatch(
      /source_version\.status\s*=\s*'APPROVED'/iu,
    );
    expect(sourceScopedGuard).toMatch(
      /for share of source_document, source_version/iu,
    );
    expect(sourceScopedGuard).toMatch(/ai_arc_outline_role_is_valid/iu);
    expect(sourceScopedGuard).not.toMatch(
      /order by[\s\S]{0,500}outlinePriority/iu,
    );
    expect(sourceScopedGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('requires a unique synced Draft owner before AI repairs the chapter graph', () => {
    const draftOwnerGuard = readFileSync(
      resolve(
        process.cwd(),
        'database/migrations/093_ai_chapter_draft_owner_ambiguity_guard.sql',
      ),
      'utf8',
    );
    expect(draftOwnerGuard).toMatch(/reconcile_ai_chapter_graph_from_draft/iu);
    expect(draftOwnerGuard).toMatch(/CHAPTER_GRAPH_DRAFT_AMBIGUOUS/iu);
    expect(draftOwnerGuard).toMatch(/count\(\*\)/iu);
    expect(draftOwnerGuard).toMatch(/sourcePath/iu);
    expect(draftOwnerGuard).toMatch(/sync_deleted_at\s+is\s+null/iu);
    expect(draftOwnerGuard).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
  });

  it('rejects chapter-shaped ARC_OUTLINE proposals again at delegated AI approval', () => {
    expect(roleHardening).toMatch(
      /create or replace function public\.assert_ai_outline_document_role/iu,
    );
    expect(roleHardening).toMatch(/OUTLINE_DOCUMENT_ROLE_MISMATCH/iu);
    expect(roleHardening).toMatch(
      /jsonb_array_elements\(v_version\.content_json->'outlineUnits'\)/iu,
    );
    expect(roleHardening).toMatch(/unit\.value->>'title'/iu);
    expect(roleHardening).toMatch(/v_version\.content_md\s+~\*/iu);
    expect(roleHardening).toMatch(/chapter|chapternumber/iu);
    const wrappers =
      roleHardening.match(
        /create or replace function public\.approve_(?:story_review_with_mcp_session|gpt_outline_proposal)[\s\S]*?end;\s*\$\$;/giu,
      ) ?? [];
    expect(wrappers).toHaveLength(2);
    for (const wrapper of wrappers) {
      expect(
        wrapper.indexOf('assert_ai_outline_document_role'),
      ).toBeGreaterThan(-1);
      expect(wrapper.indexOf('assert_ai_outline_document_role')).toBeLessThan(
        wrapper.indexOf('_before_ai_guards'),
      );
    }
    expect(roleHardening).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
    expect(roleHardening).not.toMatch(
      /update\s+public\.story_document_versions\s+set/iu,
    );
  });

  it('rechecks that a delegated AI chapter map belongs below a current approved arc source', () => {
    expect(mapSourceHardening).toMatch(
      /create or replace function public\.assert_ai_chapter_map_source/iu,
    );
    expect(mapSourceHardening).toMatch(/sourceOutlineVersionId/iu);
    expect(mapSourceHardening).toMatch(
      /parent_document\.document_type\s*=\s*'ARC_OUTLINE'/iu,
    );
    expect(mapSourceHardening).toMatch(
      /parent_document\.current_active_version_id\s*=\s*parent_version\.id/iu,
    );
    expect(mapSourceHardening).toMatch(
      /parent_version\.status\s*=\s*'APPROVED'/iu,
    );
    expect(mapSourceHardening).toMatch(/source_level\s*>=\s*child_level/iu);
    const wrappers =
      mapSourceHardening.match(
        /create or replace function public\.approve_(?:story_review_with_mcp_session|gpt_outline_proposal)[\s\S]*?end;\s*\$\$;/giu,
      ) ?? [];
    expect(wrappers).toHaveLength(2);
    for (const wrapper of wrappers) {
      expect(wrapper.indexOf('assert_ai_chapter_map_source')).toBeGreaterThan(
        -1,
      );
      expect(wrapper.indexOf('assert_ai_chapter_map_source')).toBeLessThan(
        wrapper.indexOf('_before_ai_guards'),
      );
    }
    expect(mapSourceHardening).not.toMatch(
      /update\s+public\.story_documents\s+set/iu,
    );
    expect(mapSourceHardening).not.toMatch(
      /update\s+public\.story_document_versions\s+set/iu,
    );
  });

  it('rejects approval of a stale chapter Raw that is no longer the current Raw branch', () => {
    expect(hardening).toMatch(/guard_current_chapter_raw_approval/iu);
    expect(hardening).toMatch(
      /current_raw_version_id\s+is\s+distinct\s+from\s+new\.target_version_id/iu,
    );
    expect(hardening).toMatch(/CHAPTER_RAW_NOT_CURRENT/iu);
  });

  it('does not rewrite or backfill existing story data while hardening future approvals', () => {
    expect(hardening).not.toMatch(/update\s+public\.story_documents\s+set/iu);
    expect(hardening).not.toMatch(
      /update\s+public\.story_document_versions\s+set/iu,
    );
    expect(hardening).not.toMatch(/insert\s+into\s+public\.story_documents/iu);
  });

  it('publishes only an approved chapter version by cloning a public branch', () => {
    expect(migration).toMatch(
      /create or replace function public\.publish_story_chapter_versions/iu,
    );
    expect(migration).toMatch(
      /v_approved\.version_kind\s*(?:<>|!=)\s*'APPROVED'/iu,
    );
    expect(migration).toMatch(/'PUBLIC',\s*'PUBLISHED'/u);
  });
});
