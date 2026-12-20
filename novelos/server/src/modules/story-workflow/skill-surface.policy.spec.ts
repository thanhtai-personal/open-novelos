import {
  GPT_PLUGIN_ONLY_SKILL_NAMES,
  isGptPluginOnlySkillName,
} from '@server/root/modules/story-workflow/skill-surface.policy';

describe('NovelOS skill surfaces', () => {
  it('never exposes GPT plugin adapters as universal skills', () => {
    expect(GPT_PLUGIN_ONLY_SKILL_NAMES.size).toBe(5);
    for (const name of GPT_PLUGIN_ONLY_SKILL_NAMES) {
      expect(isGptPluginOnlySkillName(name)).toBe(true);
      expect(isGptPluginOnlySkillName(name.toUpperCase())).toBe(true);
    }
  });

  it('retains graph, writing, Vietnamese prose, and outline crafts globally', () => {
    for (const name of [
      'novelos-graph-node-modeling',
      'novelos-graph-edge-modeling',
      'novelos-graph-integrity-audit',
      'novelos-outline-engineering',
      'novelos-vietnamese-native-prose',
      'novelos-novel-writing',
    ])
      expect(isGptPluginOnlySkillName(name)).toBe(false);
  });
});
