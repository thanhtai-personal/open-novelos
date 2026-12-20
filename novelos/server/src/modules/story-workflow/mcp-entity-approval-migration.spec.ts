import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('MCP entity review approval migration', () => {
  const sql = readFileSync(
    resolve(
      process.cwd(),
      'database/migrations/166_author_mcp_entity_approval.sql',
    ),
    'utf8',
  );

  it('keeps owner, session grant, pending status, and existing version guards', () => {
    expect(sql).toContain(
      'approve_story_review_with_mcp_session_before_ai_guards',
    );
    expect(sql).toContain("v_review.target_type not in ('DOCUMENT', 'ENTITY')");
    expect(sql).toContain("v_review.status <> 'PENDING_REVIEW'");
    expect(sql).toContain('v_review.target_version_id is null');
    expect(sql).toContain("permission_row.permission = 'review.approve'");
    expect(sql).toContain('permission_row.expires_at > now()');
    expect(sql).toContain('public.submit_story_review_decision(');
    expect(sql).not.toContain(
      'create or replace function public.approve_story_review_with_mcp_session(',
    );
  });
});
