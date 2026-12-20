/**
 * LEGACY ALIAS — do not add logic here.
 *
 * The chapter-span policy was renamed to the line-span policy
 * (`./outline-line-span.policy`): grain evidence is now line developments,
 * not chapter premises. This file only re-exports the renamed implementation
 * under the old names so existing importers keep compiling:
 * `story-proposals.service.ts` still imports from this path, and that file
 * (103 KB) is above the gateway's ~100 KB push limit, so its import cannot
 * be moved in the same change. A follow-up commit should point the service
 * at `./outline-line-span.policy`, switch its inheritable-manifest key from
 * `chapterSpanEvidence` to `lineSpanEvidence`, and delete this file.
 * The renamed policy still reads the legacy `chapterSpanEvidence` /
 * `distinctChapterPremises` key as a fallback when `lineSpanEvidence` is
 * absent, so already-submitted L2 proposals keep validating.
 */

export {
  MIN_DISTINCT_LINE_DEVELOPMENTS as MIN_DISTINCT_CHAPTER_PREMISES,
  validateOutlineLineSpan as validateOutlineChapterSpan,
  type OutlineLineSpanIssue as OutlineChapterSpanIssue,
} from '@server/root/modules/story-workflow/outline-line-span.policy';
