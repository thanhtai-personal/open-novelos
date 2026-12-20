import type { PrepareWritingToolsetDto } from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';

export type StoryReferenceIndexHints = {
  taxonomyKeys: string[];
  indexTerms: string[];
  facetKeys: string[];
};

type TaxonomyRule = {
  pattern: RegExp;
  taxonomyKeys: string[];
  facets?: string[];
};

function termPattern(alternatives: string): RegExp {
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`,
    'iu',
  );
}

const RULES: TaxonomyRule[] = [
  {
    pattern: termPattern('đánh nhau|chiến đấu|combat|fight|battle'),
    taxonomyKeys: ['scene.combat', 'motif.combat'],
    facets: ['scene:combat'],
  },
  {
    pattern: termPattern('đấu tay đôi|đơn đấu|duel|one[- ]on[- ]one'),
    taxonomyKeys: ['scene.combat.duel', 'motif.combat.duel'],
    facets: ['scale:duel'],
  },
  {
    pattern: termPattern('kiếm|sword|kiếm pháp'),
    taxonomyKeys: ['scene.combat.duel.sword', 'motif.combat.weapon.sword'],
    facets: ['weapon:sword'],
  },
  {
    pattern: termPattern('cận chiến|close quarters|melee'),
    taxonomyKeys: ['scene.combat.close-quarters'],
    facets: ['range:close'],
  },
  {
    pattern: termPattern('phục kích|ambush'),
    taxonomyKeys: ['scene.combat.ambush', 'motif.combat.ambush'],
    facets: ['combat:ambush'],
  },
  {
    pattern: termPattern('truy đuổi|chase|pursuit'),
    taxonomyKeys: ['scene.action.pursuit', 'motif.pursuit'],
    facets: ['action:pursuit'],
  },
  {
    pattern: termPattern('giao dịch|transaction|deal|trade'),
    taxonomyKeys: ['scene.interaction.transaction', 'motif.transaction'],
    facets: ['interaction:transaction'],
  },
  {
    pattern: termPattern('mặc cả|trả giá|bargain|haggling|negotiate'),
    taxonomyKeys: [
      'scene.interaction.transaction.bargain',
      'motif.transaction.bargain',
    ],
    facets: ['interaction:bargain'],
  },
  {
    pattern: termPattern('đấu giá|auction'),
    taxonomyKeys: [
      'scene.interaction.transaction.auction',
      'motif.transaction.auction',
    ],
    facets: ['interaction:auction'],
  },
  {
    pattern: termPattern('chợ|phường thị|thị trường|market|bazaar'),
    taxonomyKeys: ['scene.setting.market', 'motif.market'],
    facets: ['setting:market'],
  },
  {
    pattern: termPattern(
      'cộng đồng nhỏ|small communit(?:y|ies)|bộ lạc|tribe|nhóm săn|hunting group|phá chuẩn mực|chuẩn mực|norm enforcement|social sanction|hắt hủi|ostraci(?:sm|ze|zed)|bất chia|cô lập|ích kỷ',
    ),
    taxonomyKeys: ['motif.faction.community'],
    facets: [
      'faction:community',
      'governance:informal',
      'social:norm-enforcement',
    ],
  },
  {
    pattern: termPattern('chiến tranh|đại chiến|war|campaign|siege|thủ thành'),
    taxonomyKeys: ['motif.war'],
    facets: ['conflict:war'],
  },
  {
    pattern: termPattern('bí cảnh|secret realm'),
    taxonomyKeys: ['motif.secret-realm'],
    facets: ['setting:secret-realm'],
  },
  {
    pattern: termPattern('crafting|chế tác|chế tạo|thủ công'),
    taxonomyKeys: ['motif.craft'],
    facets: ['craft:general'],
  },
  {
    pattern: termPattern('tông môn|tông phái|sect|school'),
    taxonomyKeys: ['scene.setting.sect', 'motif.faction.sect'],
    facets: ['setting:sect'],
  },
  {
    pattern: termPattern('cảnh đẹp|toàn cảnh|vista|panorama|scenic|phong cảnh'),
    taxonomyKeys: ['scene.setting.vista'],
    facets: ['description:vista'],
  },
  {
    pattern: termPattern('núi|sơn môn|mountain|peak'),
    taxonomyKeys: ['scene.setting.sect.vista.mountain'],
    facets: ['terrain:mountain'],
  },
  {
    pattern: termPattern('đối thoại|dialogue|conversation'),
    taxonomyKeys: ['scene.interaction.dialogue'],
    facets: ['interaction:dialogue'],
  },
  {
    pattern: termPattern('xã giao|social interaction|banquet|yến tiệc|tiệc'),
    taxonomyKeys: ['scene.interaction.social'],
    facets: ['interaction:social'],
  },
  {
    pattern: termPattern('căng thẳng|standoff|đối đầu|confrontation'),
    taxonomyKeys: ['scene.interaction.confrontation', 'motif.confrontation'],
    facets: ['interaction:confrontation'],
  },
  {
    pattern: termPattern('cảm xúc|emotional|emotion'),
    taxonomyKeys: ['scene.expression.emotion'],
    facets: ['expression:emotion'],
  },
  {
    pattern: termPattern('tâm lý|psychological|internal conflict|nội tâm'),
    taxonomyKeys: ['scene.expression.psychological'],
    facets: ['expression:psychological'],
  },
  {
    pattern: termPattern('luyện đan|alchemy|pill refining'),
    taxonomyKeys: ['scene.craft.alchemy', 'motif.craft.alchemy'],
    facets: ['craft:alchemy'],
  },
  {
    pattern: termPattern('luyện khí|forging|artifact crafting|rèn'),
    taxonomyKeys: ['scene.craft.forging', 'motif.craft.forging'],
    facets: ['craft:forging'],
  },
  {
    pattern: termPattern('trận pháp|formation|array'),
    taxonomyKeys: ['scene.craft.formation', 'motif.craft.formation'],
    facets: ['craft:formation'],
  },
];

export function buildReferenceIndexHints(
  input: PrepareWritingToolsetDto,
): StoryReferenceIndexHints {
  const text = [
    input.taskType,
    input.query,
    input.sceneIntent,
    input.setting,
    input.requestReason,
    ...(input.writingFacets ?? []),
    ...(input.issueTypes ?? []),
  ]
    .filter(Boolean)
    .join(' ');

  const taxonomyKeys = new Set(input.taxonomyKeys ?? []);
  const facetKeys = new Set(input.facetKeys ?? []);
  for (const rule of RULES) {
    if (!rule.pattern.test(text)) continue;
    rule.taxonomyKeys.forEach((key) => taxonomyKeys.add(key));
    rule.facets?.forEach((key) => facetKeys.add(key));
  }

  if (
    facetKeys.has('scene:combat') &&
    facetKeys.has('scale:duel') &&
    facetKeys.has('weapon:sword') &&
    facetKeys.has('range:close')
  ) {
    taxonomyKeys.add('scene.combat.duel.sword.close-quarters');
  }

  const indexTerms = new Set([
    ...(input.indexTerms ?? []),
    ...(input.writingFacets ?? []),
    ...tokenizeIndexTerms(text),
  ]);

  return {
    taxonomyKeys: Array.from(
      new Set(Array.from(taxonomyKeys).flatMap(taxonomyAncestors)),
    ).slice(0, 12),
    indexTerms: Array.from(indexTerms).slice(0, 24),
    facetKeys: Array.from(facetKeys).slice(0, 24),
  };
}

export function mostSpecificTaxonomyKeys(keys: string[]): string[] {
  const normalized = Array.from(
    new Set(keys.map((key) => key.trim().toLowerCase()).filter(Boolean)),
  );
  return normalized.filter(
    (key) =>
      !normalized.some(
        (candidate) => candidate !== key && candidate.startsWith(`${key}.`),
      ),
  );
}

export function taxonomyAncestors(key: string): string[] {
  const segments = key
    .trim()
    .toLowerCase()
    .split('.')
    .map((segment) => segment.trim())
    .filter(Boolean);
  return segments.map((_, index) => segments.slice(0, index + 1).join('.'));
}

function tokenizeIndexTerms(value: string): string[] {
  return Array.from(
    new Set(
      value
        .normalize('NFC')
        .toLocaleLowerCase('vi')
        .match(/[\p{L}\p{N}-]{3,}/gu) ?? [],
    ),
  );
}

const MOTIF_CATEGORY_TAXONOMY: Record<string, string> = {
  FACTION: 'motif.faction',
  WAR: 'motif.war',
  SECRET_REALM: 'motif.secret-realm',
  CRAFT: 'motif.craft',
  MARKET: 'motif.market',
  TOURNAMENT: 'motif.tournament',
  RESOURCE_CONFLICT: 'motif.resource-conflict',
  SACRIFICE: 'motif.sacrifice',
  PURSUIT: 'motif.pursuit',
  INHERITANCE: 'motif.inheritance',
  MYSTERY: 'motif.mystery',
  DISASTER: 'motif.disaster',
};

export function buildMotifIndexHints(
  query: string,
  categories: string[] = [],
  context = '',
): StoryReferenceIndexHints {
  const base = buildReferenceIndexHints({
    taskType: 'motif_search',
    query: [query, context].filter(Boolean).join(' '),
  });
  const categoryKeys = categories
    .map((category) => MOTIF_CATEGORY_TAXONOMY[category.trim().toUpperCase()])
    .filter((key): key is string => Boolean(key));
  const motifTaxonomy = mostSpecificTaxonomyKeys(
    [...base.taxonomyKeys, ...categoryKeys].filter(
      (key) => key.startsWith('motif.') && key !== 'motif',
    ),
  );

  return {
    taxonomyKeys: motifTaxonomy.slice(0, 8),
    indexTerms: base.indexTerms.slice(0, 24),
    facetKeys: base.facetKeys
      .filter((key) => !key.startsWith('scene:'))
      .slice(0, 24),
  };
}
