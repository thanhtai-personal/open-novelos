/**
 * Seed canon for a project created from a workspace idea, so the AI can read the idea's
 * fields as active canon right away (the idea itself only lives in story_ideas).
 */

/** Default constraints written by the idea forms; they describe the idea record, not the story. */
const PLACEHOLDER_CONSTRAINTS = new Set([
  'Ý tưởng toàn cục không phải canon của bất kỳ project nào.',
  'Ý tưởng cá nhân chưa được gắn vào project và chưa phải canon.',
]);

export const WORKSPACE_IDEA_CANON_SOURCE_PATH = 'canon/story-foundation.md';
export const WORKSPACE_IDEA_CANON_SLUG = 'story-foundation';

export interface WorkspaceIdeaCanonFields {
  title: string;
  summary: string | null;
  story_value: string | null;
  constraints: string | null;
  notes: string | null;
}

export function buildWorkspaceIdeaCanon(idea: WorkspaceIdeaCanonFields) {
  const title = idea.title.trim();
  const constraints = (idea.constraints ?? '').trim();
  const sections: Array<[string, string | null]> = [
    ['Tóm tắt', idea.summary],
    ['Giá trị truyện', idea.story_value],
    ['Ràng buộc', PLACEHOLDER_CONSTRAINTS.has(constraints) ? '' : constraints],
    ['Ghi chú', idea.notes],
  ];
  const body = sections
    .map(([heading, value]) => [heading, (value ?? '').trim()] as const)
    .filter(([, value]) => value.length > 0)
    .map(([heading, value]) => `## ${heading}\n\n${value}`);
  if (!body.length) return null;
  return {
    title: `Nền tảng ý tưởng — ${title}`,
    contentMd: `# ${title} — Nền tảng ý tưởng\n\n${body.join('\n\n')}\n`,
  };
}
