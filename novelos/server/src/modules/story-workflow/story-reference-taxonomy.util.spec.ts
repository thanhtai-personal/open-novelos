import {
  buildMotifIndexHints,
  buildReferenceIndexHints,
  taxonomyAncestors,
} from '@server/root/modules/story-workflow/story-reference-taxonomy.util';

describe('story reference taxonomy', () => {
  it('routes combat down to a fine duel/sword subtree', () => {
    const hints = buildReferenceIndexHints({
      taskType: 'write_scene',
      query: 'cảnh đánh nhau đơn đấu bằng kiếm ở cự ly cận chiến',
    });

    expect(hints.taxonomyKeys).toEqual(
      expect.arrayContaining([
        'scene.combat',
        'scene.combat.duel',
        'scene.combat.duel.sword',
        'scene.combat.close-quarters',
      ]),
    );
    expect(hints.facetKeys).toEqual(
      expect.arrayContaining(['scene:combat', 'scale:duel', 'weapon:sword']),
    );
  });

  it('separates transaction patterns from generic social scenes', () => {
    const hints = buildReferenceIndexHints({
      taskType: 'scene_plan',
      query: 'giao dịch mặc cả trong phường thị',
    });

    expect(hints.taxonomyKeys).toEqual(
      expect.arrayContaining([
        'scene.interaction.transaction',
        'scene.interaction.transaction.bargain',
        'scene.setting.market',
      ]),
    );
    expect(hints.facetKeys).toEqual(
      expect.arrayContaining([
        'interaction:transaction',
        'interaction:bargain',
        'setting:market',
      ]),
    );
  });

  it('routes scenic sect descriptions to a narrow setting leaf', () => {
    const hints = buildReferenceIndexHints({
      taskType: 'write_scene',
      query: 'cảnh đẹp toàn cảnh tông môn trên núi',
    });

    expect(hints.taxonomyKeys).toContain('scene.setting.sect.vista.mountain');
    expect(hints.facetKeys).toEqual(
      expect.arrayContaining([
        'setting:sect',
        'description:vista',
        'terrain:mountain',
      ]),
    );
  });

  it('keeps an explicit taxonomy key and facet supplied by runtime', () => {
    const hints = buildReferenceIndexHints({
      taskType: 'write_scene',
      query: 'custom scene',
      taxonomyKeys: ['scene.ritual.initiation.oath.private'],
      facetKeys: ['ritual:oath'],
      indexTerms: ['initiation'],
    });

    expect(hints.taxonomyKeys).toContain(
      'scene.ritual.initiation.oath.private',
    );
    expect(hints.facetKeys).toContain('ritual:oath');
    expect(hints.indexTerms).toContain('initiation');
  });

  it('builds all ancestor keys for subtree indexing', () => {
    expect(taxonomyAncestors('scene.combat.duel.sword.close-quarters')).toEqual(
      [
        'scene',
        'scene.combat',
        'scene.combat.duel',
        'scene.combat.duel.sword',
        'scene.combat.duel.sword.close-quarters',
      ],
    );
  });

  it('routes small-community norm enforcement to the community motif subtree', () => {
    const hints = buildMotifIndexHints(
      'cộng đồng nhỏ xử lý người ích kỷ phá chuẩn mực bị cô lập',
      ['FACTION'],
    );

    expect(hints.taxonomyKeys).toContain('motif.faction.community');
    expect(hints.taxonomyKeys).not.toContain('motif.faction');
    expect(hints.facetKeys).toEqual(
      expect.arrayContaining([
        'faction:community',
        'governance:informal',
        'social:norm-enforcement',
      ]),
    );
  });

  it.each([
    ['chiến tranh thủ thành', 'motif.war'],
    ['khám phá bí cảnh', 'motif.secret-realm'],
    ['crafting pháp bảo', 'motif.craft'],
    ['thị trường phường thị', 'motif.market'],
  ])('derives the expected motif branch for %s', (query, taxonomyKey) => {
    const hints = buildMotifIndexHints(query);
    expect(hints.taxonomyKeys).toContain(taxonomyKey);
  });

  it('does not use the root motif key as a narrowing hint', () => {
    const hints = buildMotifIndexHints('một yêu cầu rất chung chung');
    expect(hints.taxonomyKeys).not.toContain('motif');
  });
});
