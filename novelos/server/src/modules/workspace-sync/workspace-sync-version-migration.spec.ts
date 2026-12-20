import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const migration = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/064_unified_story_working_release_versions.sql',
  ),
  'utf8',
);

describe('unified Cloud version migration proposal concurrency', () => {
  it('captures the mutable owner revision for document and entity proposals', () => {
    expect(migration).toMatch(
      /story_document_versions[\s\S]*?add column if not exists base_owner_revision bigint/u,
    );
    expect(migration).toMatch(
      /story_entity_versions[\s\S]*?add column if not exists base_owner_revision bigint/u,
    );
    expect(migration).toMatch(
      /proposal_metadata_json, base_owner_revision[\s\S]*?v_document\.sync_revision/u,
    );
    expect(migration).toMatch(
      /proposal_metadata_json, base_owner_revision[\s\S]*?v_entity\.sync_revision/u,
    );
  });

  it('rejects approval after an in-place WORKING edit, even when the version UUID is unchanged', () => {
    expect(migration).toMatch(
      /v_doc_version\.base_owner_revision is distinct from v_document\.sync_revision then raise exception 'STALE_PROPOSAL'/u,
    );
    expect(migration).toMatch(
      /v_entity_version\.base_owner_revision is distinct from v_entity\.sync_revision then raise exception 'STALE_PROPOSAL'/u,
    );
    expect(migration).toMatch(
      /after update of sync_revision, current_active_version_id on public\.story_documents/u,
    );
    expect(migration).toMatch(
      /after update of sync_revision, active_version_id on public\.story_entities/u,
    );
  });

  it('compares the caller-read owner revision atomically when creating a proposal', () => {
    expect(migration).toMatch(/p_base_owner_revision bigint default null/u);
    expect(migration).toMatch(
      /p_base_owner_revision is distinct from v_document\.sync_revision then\s+raise exception 'STALE_PROPOSAL'/u,
    );
    expect(migration).toMatch(
      /p_base_owner_revision is distinct from v_entity\.sync_revision then\s+raise exception 'STALE_PROPOSAL'/u,
    );
    expect(migration).toMatch(
      /base_owner_revision\n {2}\) values[\s\S]*?coalesce\(p_base_owner_revision, v_document\.sync_revision\)/u,
    );
    expect(migration).toMatch(
      /base_owner_revision\n {2}\) values[\s\S]*?coalesce\(p_base_owner_revision, v_entity\.sync_revision\)/u,
    );
    expect(migration).toMatch(
      /revoke execute on function public\.create_story_document_proposal\([\s\S]*?\) from public, anon, authenticated/u,
    );
  });

  it('marks legacy pending proposals stale because their creation revision cannot be recovered', () => {
    expect(migration).toMatch(
      /Legacy proposals cannot be safely matched[\s\S]*?version_kind = 'PROPOSAL' and status = 'PENDING_REVIEW'/u,
    );
    expect(migration).toMatch(
      /review_row\.target_type = 'DOCUMENT'[\s\S]*?review_row\.status = 'PENDING_REVIEW'/u,
    );
    expect(migration).toMatch(
      /review_row\.target_type = 'ENTITY'[\s\S]*?review_row\.status = 'PENDING_REVIEW'/u,
    );
  });
});

describe('unified Cloud WORKING / RELEASE lifecycle', () => {
  const functionBody = (name: string, nextName: string) => {
    const start = migration.indexOf(`function public.${name}(`);
    const end = migration.indexOf(`function public.${nextName}(`, start + 1);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    return migration.slice(start, end);
  };

  it('ordinary document/entity sync updates an existing WORKING row in place', () => {
    const documentSync = functionBody(
      'sync_story_document_from_author',
      'sync_story_entity_from_author',
    );
    const entitySync = functionBody(
      'sync_story_entity_from_author',
      'create_story_document_proposal',
    );

    for (const body of [documentSync, entitySync]) {
      expect(body).toMatch(
        /version_kind <> 'WORKING'[\s\S]*?select \* into v_version/u,
      );
      expect(body).toMatch(
        /update public\.story_(?:document|entity)_versions set[\s\S]*?where id = v_version\.id/u,
      );
      expect(body).toMatch(/version_kind = 'WORKING'/u);
      expect(body).not.toMatch(/set version_number\s*=/u);
    }
  });

  it('an explicit document/entity release freezes the current data and clones the next WORKING', () => {
    const documentRelease = functionBody(
      'create_story_document_version_from_author',
      'create_story_entity_version_from_author',
    );
    const entityRelease = functionBody(
      'create_story_entity_version_from_author',
      'activate_story_document_version_from_author',
    );

    for (const body of [documentRelease, entityRelease]) {
      expect(body).toMatch(
        /version_kind <> 'WORKING'[\s\S]*?WORKING_VERSION_NOT_FOUND/u,
      );
      expect(body).toMatch(/set version_kind = 'RELEASE'/u);
      expect(body).toMatch(
        /version_number, version_kind[\s\S]*?v_current\.version_number \+ 1, 'WORKING'/u,
      );
      expect(body).toMatch(
        /base_version_id, knowledge_version[\s\S]*?v_current\.id/u,
      );
    }
  });

  it('restoring a release always forks a new WORKING instead of activating history in place', () => {
    const documentRestore = functionBody(
      'activate_story_document_version_from_author',
      'activate_story_entity_version_from_author',
    );
    const entityRestore = migration.slice(
      migration.indexOf(
        'function public.activate_story_entity_version_from_author(',
      ),
    );

    for (const body of [documentRestore, entityRestore]) {
      expect(body).toMatch(
        /version_kind <> 'RELEASE'[\s\S]*?RELEASE_VERSION_NOT_FOUND/u,
      );
      expect(body).toMatch(
        /update public\.story_(?:document|entity)_versions set version_kind = 'RELEASE'/u,
      );
      expect(body).toMatch(/version_number, version_kind[\s\S]*?'WORKING'/u);
      expect(body).toMatch(
        /update public\.story_(?:documents|entities) set[\s\S]*?(?:current_active_version_id|active_version_id) = v_new\.id/u,
      );
    }
  });
});
