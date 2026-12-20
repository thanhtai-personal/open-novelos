import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  PROJECT_SKILL_CATEGORIES,
  PROJECT_SKILL_TASK_TYPES,
} from '@server/root/modules/story-workflow/dto/project-skill-indexing.dto';
import type { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SECRET_PATTERN =
  /(?:BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|(?:API|SECRET|SERVICE_ROLE|ACCESS)[_-]?KEY\s*[:=]|(?:PASSWORD|TOKEN)\s*[:=]\s*[^\s]{8,})/iu;

function fail(message: string): never {
  throw new BadRequestException({
    code: 'INVALID_SKILL_BUNDLE',
    message,
    details: {},
  });
}

function boundedList(
  value: unknown,
  label: string,
  limit: number,
  maxLength: number,
): string[] {
  if (!Array.isArray(value) || value.length > limit)
    fail(`${label} must contain at most ${limit} items`);
  const result = [
    ...new Set(
      value
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean),
    ),
  ];
  if (result.some((item) => item.length > maxLength))
    fail(`${label} contains an oversized item`);
  return result;
}

export function validateProjectSkillBundle(input: CreateProjectSkillDto) {
  const slug = String(input.name ?? '').trim();
  const description = String(input.description ?? '').trim();
  const instructionMd = String(input.instructionMd ?? '').trim();
  if (!SLUG_PATTERN.test(slug) || slug.length > 120)
    fail('Skill name must be lowercase kebab-case');
  if (!description || description.length > 1024)
    fail('Skill description is required and must not exceed 1024 characters');
  if (!instructionMd || Buffer.byteLength(instructionMd, 'utf8') > 32768)
    fail('Skill instruction must be 1-32768 UTF-8 bytes');
  if (SECRET_PATTERN.test(instructionMd))
    fail('Skill instruction appears to contain a secret');

  const indexing = input.indexing;
  if (
    !indexing ||
    !PROJECT_SKILL_CATEGORIES.includes(indexing.category as never)
  )
    fail('Unsupported project skill category');
  const taskTypes = boundedList(indexing.taskTypes, 'taskTypes', 20, 80);
  if (
    taskTypes.some((task) => !PROJECT_SKILL_TASK_TYPES.includes(task as never))
  )
    fail('Unsupported project skill task type');
  const normalizedIndexing = {
    category: indexing.category,
    keywords: boundedList(indexing.keywords, 'keywords', 50, 80),
    triggerPhrases: boundedList(
      indexing.triggerPhrases,
      'triggerPhrases',
      30,
      160,
    ),
    negativeTriggers: boundedList(
      indexing.negativeTriggers,
      'negativeTriggers',
      30,
      160,
    ),
    taskTypes,
    writingFacets: boundedList(indexing.writingFacets, 'writingFacets', 30, 80),
  };
  const retrieval = {
    schemaVersion: '1.0',
    name: slug,
    indexing: normalizedIndexing,
  };
  return {
    slug,
    name: slug,
    description,
    instructionMd,
    category: normalizedIndexing.category,
    tags: [
      ...new Set([
        ...normalizedIndexing.keywords,
        ...normalizedIndexing.writingFacets,
      ]),
    ],
    retrieval,
    sourceRef: `skills/${slug}/SKILL.md`,
    sourceHash: createHash('sha256')
      .update(`${instructionMd}\n${JSON.stringify(retrieval)}`)
      .digest('hex'),
  };
}
