import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveAuthorConversation } from '@server/root/modules/story-workflow/author-conversation.policy';
import { VIETNAMESE_NATIVE_PROSE_SKILL } from '@server/root/modules/story-workflow/outline-language-routing.policy';

const skillBody = readFileSync(
  join(
    __dirname,
    '../../../../plugins/gpt-plus/skills/novelos-vietnamese-author-conversation/SKILL.md',
  ),
  'utf8',
);
const skillIndex = JSON.parse(
  readFileSync(
    join(
      __dirname,
      '../../../../plugins/gpt-plus/skills/novelos-vietnamese-author-conversation/skill.index.json',
    ),
    'utf8',
  ),
) as {
  version: number;
  indexing: { canModifyProse: boolean; runtimeStages: string[] };
};

describe('Vietnamese author conversation capability', () => {
  it('A: routes Vietnamese worldbuilding talk and explains story decisions concretely', () => {
    const route = resolveAuthorConversation({
      authorConversationConsent: true,
      latestAuthorMessage: 'Hư Tướng là gì?',
    });
    expect(route).not.toHaveProperty('skill');
    expect(route?.language).toBe('vi');
    expect(skillBody).toContain(
      'what a character wants, what blocks them, what changes, and what the reader can picture',
    );
  });

  it('B: explains a stale outline through its consequence before a code', () => {
    const route = resolveAuthorConversation({
      authorConversationConsent: true,
      latestAuthorMessage: 'L3 đang bám bản L2 cũ, giờ xử lý sao?',
    });
    expect(route?.instruction).toContain(
      'tác động thực tế trước thuật ngữ kỹ thuật',
    );
    expect(skillBody).toContain(
      'Start with the useful answer or practical effect',
    );
  });

  it('C: keeps creative suggestions distinct from approved project truth', () => {
    expect(skillBody).toContain(
      'Never present a creative suggestion as already approved project truth',
    );
  });

  it('D: Vietnamese xianxia project still uses natural modern conversation', () => {
    const route = resolveAuthorConversation({
      authorConversationConsent: true,
      projectDefaultLanguage: 'vi',
      latestAuthorMessage: 'Hệ này khó hiểu quá',
    });
    expect(route?.language).toBe('vi');
    expect(skillBody).toContain(
      'Do not force archaic or decorative language merely because the story uses a historical or fantasy setting',
    );
  });

  it('E: technical questions retain exact fields when needed', () => {
    const route = resolveAuthorConversation({
      authorConversationConsent: true,
      latestAuthorMessage: 'sourceVersionId đang trỏ đâu?',
    });
    expect(route?.instruction).toContain('đúng field/mã');
    expect(skillBody).toContain('when accuracy or diagnosis requires them');
  });

  it('F: conversation capability remains distinct from prose DIAGNOSE/REWRITE', () => {
    expect(VIETNAMESE_NATIVE_PROSE_SKILL.name).toBe(
      'novelos-vietnamese-native-prose',
    );
    expect(skillIndex.indexing.canModifyProse).toBe(false);
    expect(skillIndex.indexing.runtimeStages).toEqual([]);
    expect(skillBody).toContain(
      'does not replace the GLOBAL `novelos-vietnamese-native-prose` craft capability',
    );
  });
  it('F2: creative author talk avoids unnecessary planning jargon and announces routed skills', () => {
    const route = resolveAuthorConversation({
      authorConversationConsent: true,
      latestAuthorMessage: 'Làm tiếp dàn ý level 2 bằng tiếng Việt nhé',
    });
    expect(route).not.toHaveProperty('skill');
    expect(skillIndex.version).toBe(2);
    expect(route?.instruction).toContain('tránh chồng jargon');
    expect(route?.instruction).toContain('skill/capability đang dùng');
    expect(skillBody).toContain(
      'Prefer familiar Vietnamese story terms when they are clearer than planning jargon',
    );
    expect(skillBody).toContain(
      'Use the active NovelOS workflow for project authority',
    );
  });

  it('G: an English author or explicit English switch does not route Vietnamese conversation', () => {
    expect(
      resolveAuthorConversation({
        authorConversationConsent: true,
        latestAuthorMessage: 'Please explain this chapter',
        projectDefaultLanguage: 'vi',
      }),
    ).toBeNull();
    expect(
      resolveAuthorConversation({
        authorConversationConsent: true,
        latestAuthorMessage: 'Trả lời bằng tiếng Anh nhé',
        authorLanguage: 'vi',
      }),
    ).toBeNull();
    expect(
      resolveAuthorConversation({
        authorConversationConsent: true,
        conversationLanguage: 'en',
      }),
    ).toBeNull();
  });

  it('requires a saved yes before enabling the skill', () => {
    expect(
      resolveAuthorConversation({ latestAuthorMessage: 'Hư Tướng là gì?' }),
    ).toBeNull();
    expect(
      resolveAuthorConversation({
        authorConversationConsent: false,
        latestAuthorMessage: 'Hư Tướng là gì?',
      }),
    ).toBeNull();
  });
});
