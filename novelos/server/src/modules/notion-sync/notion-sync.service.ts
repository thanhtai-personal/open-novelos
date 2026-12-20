import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { NotionSyncDirection } from '@server/root/modules/notion-sync/dto/run-notion-sync.dto';
import {
  NotionApiClientService,
  notionPageTitle,
} from '@server/root/modules/notion-sync/notion-api-client.service';
import { NotionConnectionService } from '@server/root/modules/notion-sync/notion-connection.service';
import {
  buildNotionPageChildren,
  hasOnlySupportedNotionBlocks,
  isNovelOsMetadataToggle,
  notionBlocksToMarkdown,
  parseNotionSyncMarker,
} from '@server/root/modules/notion-sync/notion-sync-content.util';
import { NotionSyncDataAccess } from '@server/root/modules/notion-sync/notion-sync.data-access';
import {
  actionFor,
  appendChildrenInBatches,
  countActions,
  manifestMap,
  objectField,
  publicBinding,
  stringField,
  withContentHash,
  type ManifestRecord,
} from '@server/root/modules/notion-sync/notion-sync-service.util';
import {
  buildNotionPullPlan,
  buildNotionPushPlan,
  type NotionRemoteRecord,
  type NotionSyncAction,
} from '@server/root/modules/notion-sync/notion-sync-plan.util';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

type SyncContext = Awaited<ReturnType<NotionSyncService['context']>>;

@Injectable()
export class NotionSyncService {
  constructor(
    private readonly auth: AuthService,
    private readonly connections: NotionConnectionService,
    private readonly data: NotionSyncDataAccess,
    private readonly notion: NotionApiClientService,
    private readonly workspace: WorkspaceSyncService,
  ) {}

  async listCloudProjects(request: Request) {
    const user = await this.auth.requireAuthor(request);
    return this.workspace.listCloudProjectsForUser(user.id);
  }

  async listPages(request: Request, query = '') {
    const user = await this.auth.requireAuthor(request);
    const pages = await this.notion.searchPages(
      await this.connections.getAccessToken(user.id),
      query,
    );
    return pages
      .map((page) => ({
        id: stringField(page, 'id'),
        title: notionPageTitle(page),
        url: stringField(page, 'url'),
        lastEditedAt: stringField(page, 'last_edited_time'),
      }))
      .filter((page) => page.id);
  }

  async getBinding(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.workspace.projectForUser(user.id, projectRef);
    return {
      project,
      binding: publicBinding(await this.data.getBinding(user.id, project.id)),
    };
  }

  async bind(
    request: Request,
    projectRef: string,
    input: { pageId: string; pageTitle: string },
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.workspace.projectForUser(user.id, projectRef);
    const page = await this.notion.getPage(
      await this.connections.getAccessToken(user.id),
      input.pageId,
    );
    if (page.object !== 'page' || stringField(page, 'id') !== input.pageId) {
      throw new BadRequestException('NOTION_ROOT_PAGE_INVALID');
    }
    const current = await this.data.getBinding(user.id, project.id);
    const binding = await this.data.saveBinding({
      userId: user.id,
      projectId: project.id,
      pageId: input.pageId,
      pageTitle: notionPageTitle(page) || input.pageTitle.trim(),
      pageUrl: stringField(page, 'url'),
      resetBase: Boolean(current && current.page_id !== input.pageId),
    });
    return { project, binding: publicBinding(binding) };
  }

  async preview(
    request: Request,
    projectRef: string,
    direction: NotionSyncDirection,
  ) {
    const user = await this.auth.requireAuthor(request);
    return this.previewForUser(user.id, projectRef, direction);
  }

  async previewForUser(
    userId: string,
    projectRef: string,
    direction: NotionSyncDirection,
  ) {
    const context = await this.context(userId, projectRef);
    const remote = await this.readRemote(context);
    const plan =
      direction === 'CLOUD_TO_NOTION'
        ? buildNotionPushPlan(
            context.records,
            remote,
            manifestMap(context.binding),
          )
        : buildNotionPullPlan(
            context.records,
            remote,
            manifestMap(context.binding),
          );
    return {
      direction,
      project: context.project,
      pageTitle: context.binding.page_title,
      pageUrl: context.binding.page_url,
      knowledgeVersion: context.project.knowledgeVersion,
      counts: countActions(plan.actions),
      actions: plan.actions,
      conflicts: plan.conflicts,
      unmanagedPages: remote.filter((entry) => !entry.managed).length,
    };
  }

  async run(
    request: Request,
    projectRef: string,
    direction: NotionSyncDirection,
  ) {
    const user = await this.auth.requireAuthor(request);
    // Acquire the lock using authorized project metadata. Full content is
    // loaded only once, inside the lock, to avoid a stale pre-lock snapshot.
    const project = await this.workspace.projectForUser(user.id, projectRef);
    const binding = await this.data.getBinding(user.id, project.id);
    if (!binding)
      throw new NotFoundException('NOTION_PROJECT_BINDING_REQUIRED');
    const lockToken = randomUUID();
    const acquired = await this.data.acquireSyncLock({
      userId: user.id,
      projectId: project.id,
      pageId: binding.page_id,
      lockToken,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (!acquired) throw new ConflictException('NOTION_SYNC_ALREADY_RUNNING');
    try {
      const context = await this.context(user.id, projectRef);
      const remote = await this.readRemote(context);
      const plan =
        direction === 'CLOUD_TO_NOTION'
          ? buildNotionPushPlan(
              context.records,
              remote,
              manifestMap(context.binding),
            )
          : buildNotionPullPlan(
              context.records,
              remote,
              manifestMap(context.binding),
            );
      if (plan.conflicts.length) {
        throw new ConflictException({
          code: 'NOTION_SYNC_CONFLICT',
          conflicts: plan.conflicts,
        });
      }
      await this.data.assertBindingCurrent({
        userId: context.userId,
        projectId: context.project.id,
        pageId: context.binding.page_id,
      });
      return direction === 'CLOUD_TO_NOTION'
        ? await this.push(context, remote, plan.actions)
        : await this.pull(context, remote, plan.actions);
    } finally {
      await this.data.releaseSyncLock(user.id, project.id, lockToken);
    }
  }

  private async context(userId: string, projectRef: string) {
    const snapshot = await this.workspace.snapshotForUser(userId, projectRef);
    const binding = await this.data.getBinding(userId, snapshot.project.id);
    if (!binding)
      throw new NotFoundException('NOTION_PROJECT_BINDING_REQUIRED');
    const token = await this.connections.getAccessToken(userId);
    const rootPage = await this.notion.getPage(token, binding.page_id);
    if (rootPage.object !== 'page')
      throw new NotFoundException('NOTION_ROOT_PAGE_NOT_FOUND');
    return {
      userId,
      project: snapshot.project,
      records: snapshot.records,
      binding,
      token,
      rootPageId: binding.page_id,
    };
  }

  private async readRemote(
    context: SyncContext,
  ): Promise<NotionRemoteRecord[]> {
    const children = await this.notion.getBlockChildren(
      context.token,
      context.rootPageId,
    );
    const baseRecords = [...manifestMap(context.binding).values()];
    const baseByPageId = new Map(
      baseRecords.map((record) => [record.pageId, record]),
    );
    const pageIndex = await this.notion.searchPages(context.token);
    const pagesById = new Map(
      pageIndex.map((page) => [stringField(page, 'id'), page]),
    );
    const cloudById = new Map(
      context.records.map((record) => [record.syncId, record]),
    );
    const pageBlocks = children.filter((block) => block.type === 'child_page');
    const remote: NotionRemoteRecord[] = [];
    for (const block of pageBlocks) {
      const pageId = stringField(block, 'id');
      if (!pageId) continue;
      const page =
        pagesById.get(pageId) ??
        (await this.notion.getPage(context.token, pageId));
      const lastEditedAt =
        stringField(page, 'last_edited_time') ??
        stringField(block, 'last_edited_time');
      const baseRecord = baseByPageId.get(pageId);
      const unchangedRecord = baseRecord
        ? cloudById.get(baseRecord.syncId)
        : undefined;
      if (
        baseRecord &&
        unchangedRecord &&
        lastEditedAt &&
        lastEditedAt === baseRecord.lastEditedAt
      ) {
        remote.push({
          pageId,
          managed: baseRecord.managed ?? true,
          safeToSync: true,
          lastEditedAt,
          record: { ...unchangedRecord, contentHash: baseRecord.contentHash },
        });
        continue;
      }
      const blocks = await this.notion.getBlockChildren(context.token, pageId);
      const toggle = blocks.find((candidate) => candidate.type === 'toggle');
      if (toggle && stringField(toggle, 'id')) {
        const toggleChildren = await this.notion.getBlockChildren(
          context.token,
          stringField(toggle, 'id')!,
        );
        toggle.toggle = {
          ...objectField(toggle, 'toggle'),
          children: toggleChildren,
        };
      }
      const marker = parseNotionSyncMarker(blocks);
      if (marker && marker.projectSyncId !== context.project.syncId) continue;
      const malformedMarker =
        !marker && (isNovelOsMetadataToggle(blocks) || Boolean(baseRecord));
      const title = notionPageTitle(page);
      const contentMd = notionBlocksToMarkdown(blocks);
      const source = marker ?? {
        syncId: pageId,
        recordType: 'DOCUMENT' as const,
        subtype: 'NOTION_PAGE',
        title,
        sourceRef: `canon/notion-${pageId}.md`,
        status: 'DRAFT',
        contentJson: null,
        projectSyncId: context.project.syncId,
      };
      const record = withContentHash({
        syncId: source.syncId,
        recordType: source.recordType,
        subtype: source.subtype,
        title,
        sourceRef: source.sourceRef,
        status: source.status,
        contentMd,
        contentJson: source.contentJson ?? null,
        cloudId: undefined,
        revision: undefined,
      });
      remote.push({
        pageId,
        managed: Boolean(marker) || malformedMarker,
        safeToSync: !malformedMarker && hasOnlySupportedNotionBlocks(blocks),
        lastEditedAt,
        record,
      });
    }
    return remote;
  }

  private async push(
    context: SyncContext,
    remote: NotionRemoteRecord[],
    actions: NotionSyncAction[],
  ) {
    const remoteById = new Map(
      remote.map((entry) => [entry.record.syncId, entry]),
    );
    const baseById = manifestMap(context.binding);
    const nextManifest: ManifestRecord[] = [];
    const changed = actions.filter((item) => item.action !== 'NOOP');
    for (const record of context.records) {
      const target = remoteById.get(record.syncId);
      if (record.deleted) {
        if (target && baseById.has(record.syncId)) {
          await this.notion.archivePage(context.token, target.pageId);
        }
        continue;
      }
      if (target && actionFor(actions, record.syncId) === 'NOOP') {
        nextManifest.push({
          syncId: record.syncId,
          pageId: target.pageId,
          contentHash: record.contentHash,
          lastEditedAt: target.lastEditedAt,
          managed: target.managed,
        });
        continue;
      }
      const page = target
        ? await this.replacePage(context, target, record)
        : await this.createPage(context, record);
      nextManifest.push({
        syncId: record.syncId,
        pageId: page.pageId,
        contentHash: record.contentHash,
        lastEditedAt: page.lastEditedAt,
        managed: true,
      });
    }
    await this.data.updateSyncBase({
      userId: context.userId,
      projectId: context.project.id,
      pageId: context.binding.page_id,
      knowledgeVersion: context.project.knowledgeVersion,
      manifest: {
        formatVersion: 1,
        projectSyncId: context.project.syncId,
        records: nextManifest,
      },
    });
    return {
      status: changed.length ? 'SYNCED' : 'UP_TO_DATE',
      changedCount: changed.length,
      counts: countActions(actions),
    };
  }

  private async createPage(
    context: SyncContext,
    record: WorkspaceStorageRecord,
  ): Promise<{ pageId: string; lastEditedAt: string | null }> {
    const children = buildNotionPageChildren(record, context.project.syncId);
    const page = await this.notion.createPage(
      context.token,
      context.rootPageId,
      record.title,
      children.slice(0, 100),
    );
    const pageId = stringField(page, 'id');
    if (!pageId) throw new BadRequestException('NOTION_CREATED_PAGE_INVALID');
    await appendChildrenInBatches(
      this.notion,
      context.token,
      pageId,
      children.slice(100),
    );
    const latestPage = await this.notion.getPage(context.token, pageId);
    return {
      pageId,
      lastEditedAt: stringField(latestPage, 'last_edited_time'),
    };
  }

  private async replacePage(
    context: SyncContext,
    target: NotionRemoteRecord,
    record: WorkspaceStorageRecord,
  ): Promise<{ pageId: string; lastEditedAt: string | null }> {
    // Build and verify a complete replacement before archiving the old page. An
    // interrupted append must never erase the only complete copy of an author's
    // content. If archiving fails, both copies remain and the next preview will
    // report a duplicate sync id instead of silently picking one.
    const replacement = await this.createPage(context, record);
    await this.notion.archivePage(context.token, target.pageId);
    return replacement;
  }

  private async pull(
    context: SyncContext,
    remote: NotionRemoteRecord[],
    actions: NotionSyncAction[],
  ) {
    const currentById = new Map(
      context.records
        .filter((record) => !record.deleted)
        .map((record) => [record.syncId, record]),
    );
    // The input snapshot is already consistent under the sync lock. Keep
    // only hashes of active owners; successful writes provide their new hash.
    const currentHashes = new Map(
      context.records
        .filter((record) => !record.deleted)
        .map((record) => [record.syncId, record.contentHash]),
    );
    let changedCount = 0;
    let activeVersionNeedsReadback = false;
    for (const action of actions) {
      if (
        action.action !== 'CREATE' &&
        action.action !== 'UPDATE' &&
        action.action !== 'DELETE'
      )
        continue;
      if (action.action === 'DELETE') {
        const current = currentById.get(action.syncId);
        if (current) {
          await this.workspace.markDeletedResolved(
            context.userId,
            context.project.id,
            {
              syncId: current.syncId,
              recordType: current.recordType,
              expectedRevision: current.revision,
            },
          );
          currentHashes.delete(current.syncId);
          changedCount += 1;
        }
        continue;
      }
      const incoming = remote.find(
        (entry) => entry.record.syncId === action.syncId,
      )?.record;
      if (!incoming) continue;
      const current = currentById.get(action.syncId);
      const saved = await this.workspace.upsertResolved(
        context.userId,
        context.project.id,
        {
          syncId: incoming.syncId,
          recordType: incoming.recordType,
          subtype: incoming.subtype,
          title: incoming.title,
          sourceRef: incoming.sourceRef,
          status: incoming.status,
          contentMd: incoming.contentMd,
          contentJson: incoming.contentJson,
          expectedRevision: current?.revision,
        },
      );
      currentHashes.set(incoming.syncId, saved.contentHash);
      // Versioned owners can retain another active branch after the write.
      // Their manifest hash must reflect the actual active projection.
      if (!['IDEA', 'MOTIF'].includes(incoming.recordType)) {
        activeVersionNeedsReadback = true;
      }
      changedCount += 1;
    }
    // Reuse known hashes for unchanged and non-versioned records. For a
    // changed versioned owner, read back the active branch; a saved RAW or
    // Working version is not necessarily the projection served by snapshot.
    if (activeVersionNeedsReadback) {
      const fresh = await this.workspace.snapshotForUser(
        context.userId,
        context.project.id,
      );
      currentHashes.clear();
      for (const record of fresh.records) {
        if (!record.deleted)
          currentHashes.set(record.syncId, record.contentHash);
      }
    }
    const manifest = remote
      .filter((entry) => currentHashes.has(entry.record.syncId))
      .map((entry) => ({
        syncId: entry.record.syncId,
        pageId: entry.pageId,
        contentHash: currentHashes.get(entry.record.syncId)!,
        lastEditedAt: entry.lastEditedAt,
        managed: entry.managed,
      }));
    if (changedCount)
      await this.workspace.commitResolved(context.project.id, changedCount);
    await this.data.updateSyncBase({
      userId: context.userId,
      projectId: context.project.id,
      pageId: context.binding.page_id,
      knowledgeVersion:
        context.project.knowledgeVersion + (changedCount ? 1 : 0),
      manifest: {
        formatVersion: 1,
        projectSyncId: context.project.syncId,
        records: manifest,
      },
    });
    return {
      status: changedCount ? 'SYNCED' : 'UP_TO_DATE',
      changedCount,
      counts: countActions(actions),
    };
  }
}
