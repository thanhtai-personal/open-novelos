import type { Request } from 'express';
import type { AdminGptCommand } from '@server/root/modules/admin/admin-gpt.controller';

export type AdminGptReadAction =
  | 'dashboard'
  | 'stories'
  | 'chapters'
  | 'chapter-detail'
  | 'payments'
  | 'ai-credit-payments'
  | 'ai-credit-packages'
  | 'credit-packages'
  | 'subscription-plans'
  | 'transactions'
  | 'users'
  | 'author-access-requests'
  | 'landing-settings'
  | 'syndication'
  | 'syndication-progress'
  | 'workspace-ideas';

export type AdminGptContentAction =
  | 'create-story'
  | 'update-story'
  | 'create-chapter'
  | 'update-chapter'
  | 'duplicate-chapter'
  | 'restore-chapter-version'
  | 'publish-chapter'
  | 'schedule-chapter'
  | 'refund-chapter-purchases';

export type AdminGptFinanceAction =
  | 'confirm-payment'
  | 'reject-payment'
  | 'create-ai-credit-package'
  | 'update-ai-credit-package'
  | 'confirm-ai-credit-payment'
  | 'reject-ai-credit-payment'
  | 'create-credit-package'
  | 'update-credit-package'
  | 'create-subscription-plan'
  | 'update-subscription-plan'
  | 'adjust-wallet';

export type AdminGptAccessAction =
  | 'update-user-role'
  | 'update-user-status'
  | 'review-author-access';

export type AdminGptOperationsAction =
  | 'create-global-skill'
  | 'update-landing-settings'
  | 'upsert-syndication-progress'
  | 'generate-syndication-schedule'
  | 'upsert-syndication'
  | 'create-workspace-idea'
  | 'update-workspace-idea'
  | 'archive-workspace-idea';

export type AdminGptHandler = (
  request: Request,
  command: AdminGptCommand,
) => unknown;
