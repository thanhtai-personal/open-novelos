/** GPT-Plus adapters exist only in the plugin bundle, not the NovelOS skill API.
 * Filter legacy Cloud rows as well as newly synchronized catalog records so
 * non-GPT clients never receive a GPT-specific workflow instruction.
 */
export const GPT_PLUGIN_ONLY_SKILL_NAMES = new Set([
  'novelos-author-workflow',
  'novelos-outline-workflow',
  'novelos-chapter-continuity',
  'novelos-review-actions',
  'novelos-vietnamese-author-conversation',
]);

export function isGptPluginOnlySkillName(name: string): boolean {
  return GPT_PLUGIN_ONLY_SKILL_NAMES.has(name.toLocaleLowerCase('en-US'));
}
