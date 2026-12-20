/* eslint-disable @typescript-eslint/unbound-method -- decorators are inspected, methods are never invoked */
import {
  API_PUBLIC_METADATA,
  API_ROLES_METADATA,
} from '@server/root/common/decorators/api-access.decorator';
import {
  ADMIN_GPT_HARD_DELETE_METADATA,
  ADMIN_GPT_PROTECTED_INTERNALS_METADATA,
} from '@server/root/common/decorators/admin-gpt-access.decorator';
import { AdminController } from '@server/root/modules/admin/admin.controller';
import { AdminInternalDocsController } from '@server/root/modules/admin/admin-internal-docs.controller';
import { AdminPrivateArtifactsController } from '@server/root/modules/admin/admin-private-artifacts.controller';
import { AdminSkillsController } from '@server/root/modules/admin/admin-skills.controller';
import { SkillLibraryController } from '@server/root/modules/admin/skill-library.controller';
import { AuthController } from '@server/root/modules/auth/auth.controller';
import { CopyrightController } from '@server/root/modules/copyright/copyright.controller';
import { HealthController } from '@server/root/modules/health/health.controller';
import { CreditPackagesController } from '@server/root/modules/payments/credit-packages.controller';
import { PaymentsController } from '@server/root/modules/payments/payments.controller';
import { SourceStoriesController } from '@server/root/modules/source-stories/source-stories.controller';
import { ChaptersController } from '@server/root/modules/stories/chapters.controller';
import { StoriesController } from '@server/root/modules/stories/stories.controller';
import { StoryHistoryController } from '@server/root/modules/story-workflow/story-history.controller';
import { StoryReviewsController } from '@server/root/modules/story-workflow/story-reviews.controller';
import { StoryTrashController } from '@server/root/modules/story-workflow/story-trash.controller';
import { SubscriptionPlansController } from '@server/root/modules/subscriptions/subscription-plans.controller';
import { WorkspaceSyncController } from '@server/root/modules/workspace-sync/workspace-sync.controller';
import { AdminAnalyticsController } from '@server/root/modules/analytics/admin-analytics.controller';
import { AnalyticsController } from '@server/root/modules/analytics/analytics.controller';

function metadata(target: object, key: string) {
  return Reflect.getMetadata(key, target) as unknown;
}

describe('controller API access policy', () => {
  it.each([
    HealthController,
    StoriesController,
    ChaptersController,
    SourceStoriesController,
    CreditPackagesController,
    SubscriptionPlansController,
    CopyrightController,
  ])('marks the intended public controller explicitly: %p', (controller) => {
    expect(metadata(controller, API_PUBLIC_METADATA)).toBe(true);
  });

  it('keeps only signed-webhook payment handling public', () => {
    expect(metadata(PaymentsController, API_PUBLIC_METADATA)).toBeUndefined();
    expect(
      metadata(PaymentsController.prototype.handleWebhook, API_PUBLIC_METADATA),
    ).toBe(true);
    expect(
      metadata(
        PaymentsController.prototype.createManualPayment,
        API_PUBLIC_METADATA,
      ),
    ).toBeUndefined();
  });

  it('requires admin for admin APIs and ownership reassignment', () => {
    expect(metadata(AdminController, API_ROLES_METADATA)).toEqual(['admin']);
    expect(metadata(AdminInternalDocsController, API_ROLES_METADATA)).toEqual([
      'admin',
    ]);
    expect(
      metadata(AdminPrivateArtifactsController, API_ROLES_METADATA),
    ).toEqual(['admin']);
    expect(metadata(WorkspaceSyncController, API_ROLES_METADATA)).toEqual([
      'editor',
      'admin',
    ]);
    expect(metadata(AdminAnalyticsController, API_ROLES_METADATA)).toEqual([
      'admin',
    ]);
    expect(
      metadata(WorkspaceSyncController.prototype.claim, API_ROLES_METADATA),
    ).toEqual(['admin']);
    expect(
      metadata(
        WorkspaceSyncController.prototype.listAssignableAuthors,
        API_ROLES_METADATA,
      ),
    ).toEqual(['admin']);
  });

  it('keeps analytics ingestion public for consented anonymous landing events', () => {
    expect(metadata(AnalyticsController, API_PUBLIC_METADATA)).toBe(true);
  });

  it('limits manuscript workflow endpoints to editor and admin roles', () => {
    expect(metadata(StoryReviewsController, API_ROLES_METADATA)).toEqual([
      'editor',
      'admin',
    ]);
    expect(metadata(StoryHistoryController, API_ROLES_METADATA)).toEqual([
      'editor',
      'admin',
    ]);
  });

  it('does not allow an admin GPT key to permanently purge story records', () => {
    expect(
      metadata(
        StoryTrashController.prototype.purge,
        ADMIN_GPT_HARD_DELETE_METADATA,
      ),
    ).toBe(true);
  });

  it.each([
    AdminInternalDocsController,
    AdminPrivateArtifactsController,
    AdminSkillsController,
    SkillLibraryController,
  ])(
    'keeps protected implementation resources human-admin only: %p',
    (controller) => {
      expect(metadata(controller, ADMIN_GPT_PROTECTED_INTERNALS_METADATA)).toBe(
        true,
      );
    },
  );

  it('keeps audit logs outside Admin GPT credentials', () => {
    expect(
      metadata(
        AdminController.prototype.listAuditLogs,
        ADMIN_GPT_PROTECTED_INTERNALS_METADATA,
      ),
    ).toBe(true);
  });

  it.each(['signUp', 'signIn', 'signInStudio', 'refresh', 'forgotPassword'])(
    'marks AuthController.%s public',
    (method) => {
      expect(
        metadata(
          AuthController.prototype[
            method as keyof AuthController
          ] as unknown as object,
          API_PUBLIC_METADATA,
        ),
      ).toBe(true);
    },
  );
});
