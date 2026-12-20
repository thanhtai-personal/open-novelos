import { buildAuthorHubDocument } from '@server/root/modules/author-mcp/author-mcp-author-hub-document';
import { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';

// Keep the Author Hub URI versioned. Refresh the plugin connection when validating
// UI changes because hosts (ChatGPT, Claude) may cache an already-loaded resource version.
export const AUTHOR_HUB_RESOURCE_URI = AUTHOR_WORKSPACE_RESOURCE_URIS.home;

export const AUTHOR_HUB_DATA_SECTIONS = [
  { id: 'canon', label: 'Canon', keys: ['canonLocks'] },
  { id: 'characters', label: 'Nhân vật', keys: ['characters'] },
  { id: 'locations', label: 'Địa điểm', keys: ['locations'] },
  { id: 'timeline', label: 'Timeline', keys: ['timeline'] },
  {
    id: 'outline',
    label: 'Dàn ý',
    keys: ['activeOutline', 'outlineSufficiency'],
  },
  {
    id: 'manuscript',
    label: 'Bản thảo gần đây',
    keys: ['recentApprovedManuscript'],
  },
  { id: 'threads', label: 'Tuyến mở', keys: ['openThreads'] },
  { id: 'knowledge', label: 'Tri thức liên quan', keys: ['relevantKnowledge'] },
] as const;

export type AuthorHubDataSection =
  (typeof AUTHOR_HUB_DATA_SECTIONS)[number]['id'];

export const AUTHOR_HUB_VIETNAMESE_PROSE_SKILL_NAME =
  'novelos-vietnamese-native-prose';

const AUTHOR_HUB_DATA_SECTION_IDS = new Set<AuthorHubDataSection>(
  AUTHOR_HUB_DATA_SECTIONS.map((section) => section.id),
);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function buildAuthorHubProjectData(
  context: unknown,
  requestedSections: readonly AuthorHubDataSection[],
  supplemental?: {
    storyProgress?: unknown;
    pendingReviews?: unknown;
    chapters?: unknown;
    currentChapter?: unknown;
  },
) {
  const packet = asRecord(context);
  const enabledSections = requestedSections.filter(
    (section, index, sections) =>
      AUTHOR_HUB_DATA_SECTION_IDS.has(section) &&
      sections.indexOf(section) === index,
  );
  const data: Record<string, unknown> = {};

  for (const section of AUTHOR_HUB_DATA_SECTIONS) {
    if (!enabledSections.includes(section.id)) continue;
    for (const key of section.keys) {
      data[key] = packet[key];
    }
  }

  if (supplemental) {
    for (const key of [
      'storyProgress',
      'pendingReviews',
      'chapters',
      'currentChapter',
    ] as const) {
      if (
        Object.prototype.hasOwnProperty.call(supplemental, key) &&
        supplemental[key] !== undefined
      ) {
        data[key] = supplemental[key];
      }
    }
  }

  return {
    knowledgeVersion: packet.knowledgeVersion,
    project: packet.project,
    enabledSections,
    data,
    warnings: Array.isArray(packet.warnings) ? packet.warnings : [],
    responseBudget: packet.responseBudget,
  };
}

export function buildAuthorHubVietnameseProseSkills(
  projectId: string,
  resources: unknown,
) {
  const packet = asRecord(resources);
  const skills = Array.isArray(packet.skills) ? packet.skills : [];
  return {
    projectId,
    skills: skills
      .map((skill) => asRecord(skill))
      .filter(
        (skill) =>
          skill.name === AUTHOR_HUB_VIETNAMESE_PROSE_SKILL_NAME &&
          skill.status === 'ACTIVE',
      )
      .map((skill) => ({
        id: typeof skill.id === 'string' ? skill.id : '',
        name: AUTHOR_HUB_VIETNAMESE_PROSE_SKILL_NAME,
        version: typeof skill.version === 'number' ? skill.version : null,
        description:
          typeof skill.description === 'string' ? skill.description : '',
      }))
      .filter((skill) => Boolean(skill.id)),
  };
}

export const AUTHOR_HUB_HTML = buildAuthorHubDocument();
