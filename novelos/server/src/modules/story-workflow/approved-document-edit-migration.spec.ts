import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workingSave = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/064_unified_story_working_release_versions.sql',
  ),
  'utf8',
);
const chapterBranches = readFileSync(
  join(
    __dirname,
    '../../../database/migrations/083_author_chapter_branch_workspace_sync.sql',
  ),
  'utf8',
);

describe('direct author document editing', () => {
  it('lets an authorized author save the active Working copy without an AI review', () => {
    expect(workingSave).toMatch(
      /create or replace function public\.sync_story_document_from_author/iu,
    );
    expect(workingSave).toMatch(
      /can_manage_story_project\(p_project_id, p_author_id\)/iu,
    );
    expect(workingSave).toMatch(
      /v_document\.sync_revision <> p_expected_revision[\s\S]*?'SYNC_CONFLICT'/iu,
    );
    expect(workingSave).toMatch(
      /update public\.story_document_versions set[\s\S]*?content_md = coalesce\(p_content_md, ''\)[\s\S]*?where id = v_version\.id/iu,
    );
    expect(workingSave).toMatch(/current_active_version_id = v_version\.id/iu);
  });

  it('keeps chapter Raw and Approved branches intact when the author saves Working', () => {
    expect(chapterBranches).toMatch(
      /create or replace function public\.ensure_author_chapter_working/iu,
    );
    expect(chapterBranches).toMatch(
      /current_raw_version_id is null[\s\S]*?current_approved_version_id is null/iu,
    );
    expect(chapterBranches).toMatch(/v_active\.version_kind = 'WORKING'/iu);
    expect(chapterBranches).toMatch(/'WORKING', 'APPROVED'/iu);
    expect(chapterBranches).toMatch(
      /current_active_version_id = v_working\.id/iu,
    );
    expect(chapterBranches).not.toMatch(/set current_raw_version_id\s*=/iu);
    expect(chapterBranches).not.toMatch(
      /set current_approved_version_id\s*=/iu,
    );
  });
});
