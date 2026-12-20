export const VIETNAMESE_NATIVE_PROSE_SKILL = {
  id: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
  name: 'novelos-vietnamese-native-prose',
  version: 4,
} as const;

export const OUTLINE_ENGINEERING_SKILL = {
  skillName: 'novelos-outline-engineering',
  name: 'novelos-outline-engineering',
  sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
} as const;

export type OutlineLanguageRoutingInput = {
  taskType: string;
  query?: string;
  outputLanguage?: string;
  projectSlug?: string;
  projectName?: string;
  projectStyleProfile?: string;
  targetDocumentType?: string;
};

export function isOutlineRelatedTask(
  input: OutlineLanguageRoutingInput,
): boolean {
  const task = normalize(input.taskType);
  if (
    task.includes('outline') ||
    /(?:^|_)(?:outline|chapter_list|chapter_map)(?:_|$)/u.test(task) ||
    /(?:^|_)l[1-7](?:_|$)/u.test(task) ||
    /^(?:generate|regenerate|rewrite)_l[1-7](?:_|$)/u.test(task) ||
    /^(?:l[1-7])_(?:generate|edit|rewrite)$/u.test(task)
  ) {
    return true;
  }
  return ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(
    (input.targetDocumentType ?? '').trim().toUpperCase(),
  );
}

export function resolveOutlineLanguageRouting(
  input: OutlineLanguageRoutingInput,
) {
  if (!isOutlineRelatedTask(input)) return null;

  const language = resolveLanguage(input);
  const projectProfile = input.projectStyleProfile?.trim();
  const styleProfile =
    projectProfile ||
    (isDemoStory(input.projectSlug, input.projectName)
      ? 'VI_CLASSICAL_XIANXIA'
      : 'VI_MODERN_LITERARY');

  return {
    outputLanguage:
      language === 'vi'
        ? ('vi' as const)
        : input.outputLanguage?.trim().toLowerCase() || 'undetermined',
    outlineEngineering: {
      ...OUTLINE_ENGINEERING_SKILL,
      required: true as const,
      responsibility: 'STRUCTURE_AND_CONTINUITY' as const,
    },
    vietnameseNativeProse:
      language === 'vi'
        ? {
            skillId: VIETNAMESE_NATIVE_PROSE_SKILL.id,
            skillName: VIETNAMESE_NATIVE_PROSE_SKILL.name,
            version: VIETNAMESE_NATIVE_PROSE_SKILL.version,
            mode: 'POLISH' as const,
            stage: 'VIETNAMESE_FINAL' as const,
            styleProfile,
            styleIntensity:
              styleProfile === 'VI_CLASSICAL_XIANXIA' ? 0.48 : null,
            responsibility: 'HUMAN_FACING_OUTLINE_PROSE' as const,
            composedWith: ['VIETNAMESE_FINAL'] as const,
            independentWorkflowStage: true as const,
            pendingCloudSkillUpdate: true as const,
            projectStyleOverridesSkillDefaults: true as const,
            preservesMachineMetadata: true as const,
          }
        : null,
  };
}

function resolveLanguage(
  input: OutlineLanguageRoutingInput,
): 'vi' | 'other' | null {
  const explicitLanguage = input.outputLanguage?.trim().toLowerCase();
  if (explicitLanguage) {
    return /^(?:vi|vietnamese|vi[-_].*)$/u.test(explicitLanguage)
      ? 'vi'
      : 'other';
  }

  const profile = input.projectStyleProfile?.trim().toUpperCase();
  if (profile) return profile.startsWith('VI_') ? 'vi' : 'other';
  if (isDemoStory(input.projectSlug, input.projectName)) return 'vi';

  const rawRequest = `${input.taskType} ${input.query ?? ''}`;
  const request = normalize(rawRequest);
  return /[\u00c0-\u024f\u1e00-\u1eff]/u.test(rawRequest) ||
    /\b(?:vietnamese|tieng_viet|viet|lam|dan_y|de_cuong|truyen|chuong|sua|tiep)\b/u.test(
      request,
    )
    ? 'vi'
    : null;
}

function isDemoStory(...values: Array<string | undefined>): boolean {
  return values.some((value) => {
    const normalized = normalize(value ?? '');
    return normalized.includes('demo_story');
  });
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/giu, 'd')
    .replace(/([a-z0-9])([A-Z])/gu, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '_')
    .replace(/^_|_$/gu, '');
}
