import * as z from 'zod/v4';
import { AUTHOR_ACTIVITY_KINDS } from '@server/root/modules/author-mcp/author-mcp-activity.data-access';

export const authorHubDataSectionSchema = z.enum([
  'canon',
  'characters',
  'locations',
  'timeline',
  'outline',
  'manuscript',
  'threads',
  'knowledge',
]);

export const authorHubProjectSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  status: z.string(),
  knowledgeVersion: z.number(),
  revision: z.number(),
});

export const authorActivitySchema = z.object({
  id: z.string(),
  projectId: z.string(),
  authorUserId: z.string(),
  kind: z.enum(AUTHOR_ACTIVITY_KINDS),
  status: z.enum([
    'RUNNING',
    'COMPLETED',
    'FAILED',
    'CANCELLED',
    'INTERRUPTED',
  ]),
  storedStatus: z.enum(['RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED']),
  title: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  resultType: z.string().nullable(),
  resultId: z.string().nullable(),
  errorCode: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
});

export const authorHomePresentationSchema = z.object({
  mode: z.enum([
    'chapter',
    'running',
    'interrupted',
    'review',
    'new-project',
    'no-project',
    'switching-project',
  ]),
  primaryObject: z.record(z.string(), z.unknown()).nullable(),
  primaryAction: z.record(z.string(), z.unknown()).nullable(),
  recentItem: authorActivitySchema.nullable(),
  reviewBadge: z.number().int().nonnegative().nullable(),
});
