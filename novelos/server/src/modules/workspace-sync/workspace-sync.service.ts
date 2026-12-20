import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import {
  selectAiCurrentChapterMapRows,
  selectCurrentChapterMapRows,
} from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import type { CommitWorkspaceSyncDto } from '@server/root/modules/workspace-sync/dto/commit-workspace-sync.dto';
import type { CreateCloudWorkspaceDto } from '@server/root/modules/workspace-sync/dto/create-cloud-workspace.dto';
import type { DeleteSyncRecordDto } from '@server/root/modules/workspace-sync/dto/delete-sync-record.dto';
import { UpsertSyncRecordDto } from '@server/root/modules/workspace-sync/dto/upsert-sync-record.dto';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';
import { WorkspaceSyncManifestDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-sync-manifest.data-access';
import { WorkspaceRecordsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-records.data-access';
import { WorkspaceResourcesDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-resources.data-access';
import { WorkspaceSkillsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-skills.data-access';
import { hashWorkspaceSyncRecord } from '@server/root/modules/workspace-sync/workspace-sync-hash.util';
import { validateOutlineUnits } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { workspaceProjectMapper } from '@server/root/modules/workspace-sync/mappers/WorkspaceProject.mapper';
import {
  assertProjectDataSource,
  fallbackSourceRef,
  metadataString,
  numberValue,
  optionalNumberValue,
  optionalStringValue,
  serializeSkillMarkdown,
  stringValue,
  withHash,
  type CloudRecord,
  type JsonObject,
} from '@server/root/modules/workspace-sync/workspace-sync-record.util';

import {
  projectTimelinePoint,
  selectTimelineOwner,
  timelineCheckpointByChapter,
} from '@server/root/modules/workspace-sync/cloud-chapter-timeline-window.util';

export type { CloudRecord } from '@server/root/modules/workspace-sync/workspace-sync-record.util';

@Injectable()
export class WorkspaceSyncService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
    private readonly records: WorkspaceRecordsDataAccess,
    private readonly resources: WorkspaceResourcesDataAccess,
    private readonly skills: WorkspaceSkillsDataAccess,
    private readonly graph: StoryGraphProjectionDataAccess,
    @Optional()
    private readonly manifestCache?: WorkspaceSyncManifestDataAccess,
    @Optional() private readonly currentMapRecords?: StoryRecordsDataAccess,
  ) {}

  async listCloudProjects(request: Request) {
    const user = await this.auth.requireAuthor(request);
    return this.listCloudProjectsForUser(user.id);
  }

  async projectForUser(
    userId: string,
    projectRef: string,
    canAccessAll = false,
  ) {
    const project = await this.projects.resolveAccessible(
      userId,
      projectRef,
      canAccessAll,
    );
    return workspaceProjectMapper.map(project);
  }

  async listCloudProjectsForUser(userId: string) {
    const rows = await this.projects.listAccessible(userId, false);
    return workspaceProjectMapper.maps(rows);
  }

  async listAdminCloudProjects(request: Request) {
    await this.auth.requireAdmin(request);
    const rows = await this.projects.listAccessible('', true);
    return workspaceProjectMapper.maps(rows);
  }

  async createCloudProject(request: Request, dto: CreateCloudWorkspaceDto) {
    const user = await this.auth.requireAuthor(request);
    const row = await this.projects.createOwned({
      ownerUserId: user.id,
      name: dto.name.trim(),
      slug: dto.slug,
      syncId: dto.syncId,
    });
    return workspaceProjectMapper.map(row);
  }

  private async timelineContext(
    projectId: string,
    chapters: number[],
    selectedChapter: number | null = null,
  ) {
    const [
      rawCheckpoint,
      provisionalCheckpoint,
      corrections,
      firstInvalidChapter,
    ] = await Promise.all([
      this.records.timelineCheckpoint(
        projectId,
        selectedChapter,
        selectedChapter === null ? chapters : null,
      ),
      this.records.timelineProjectData(
        projectId,
        'PROVISIONAL_CHAPTER_STATE_TIMELINE',
      ),
      this.records.timelineProjectData(
        projectId,
        'CHAPTER_PROJECTION_CORRECTIONS',
      ),
      this.records.timelineFirstInvalidChapter(projectId),
    ]);
    return {
      checkpoint: timelineCheckpointByChapter(rawCheckpoint),
      provisionalCheckpoint: timelineCheckpointByChapter(provisionalCheckpoint),
      corrections,
      firstInvalidChapter,
    };
  }

  private selectProjectionSource(
    owners: Parameters<typeof selectTimelineOwner>[0],
    versions: Parameters<typeof selectTimelineOwner>[1],
    context: Awaited<ReturnType<WorkspaceSyncService['timelineContext']>>,
  ) {
    // The chapter Timeline is an author-confirmed checkpoint. RAW/EDIT
    // changes remain provisional and must not replace or hide that checkpoint.
    // Provisional projections are available through their separate workflow.
    void owners;
    void versions;
    return {
      checkpoint: context.checkpoint,
      corrections: context.corrections,
      firstInvalidChapter: context.firstInvalidChapter,
    };
  }

  // Only approved maps that still refine a live ARC may supply planned chapter points.
  // Manuscript owners remain independently valid for author-directed RAW writing.
  private async currentTimelinePlanOwnerIds(
    projectId: string,
  ): Promise<string[]> {
    if (!this.currentMapRecords) return [];
    const rows = await this.currentMapRecords.listActiveDocuments(projectId, {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    return [
      ...new Set(
        [
          ...selectCurrentChapterMapRows(rows),
          ...selectAiCurrentChapterMapRows(rows),
        ].map(({ document }) => document.id),
      ),
    ];
  }

  async chapterTimelinePage(
    request: Request,
    projectRef: string,
    rawBefore?: string,
    rawLimit?: string,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const before = rawBefore === undefined ? null : Number(rawBefore);
    const limit = rawLimit === undefined ? 40 : Number(rawLimit);
    if (
      (before !== null && (!Number.isSafeInteger(before) || before < 1)) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 80
    ) {
      throw new BadRequestException('CHAPTER_TIMELINE_PAGE_INVALID');
    }
    const [currentPlanOwnerIds, latestChapter] = await Promise.all([
      this.currentTimelinePlanOwnerIds(project.id),
      this.records.latestTimelineWrittenChapter(project.id),
    ]);
    const window = await this.records.listTimelineChapterPage(
      project.id,
      before,
      limit,
      currentPlanOwnerIds,
    );
    if (!window.chapters.length) {
      return {
        latestChapter,
        points: [],
        nextBeforeChapter: window.nextBeforeChapter,
      };
    }
    const [versions, context] = await Promise.all([
      this.records.timelineVersions(
        window.chapters.flatMap((row) => row.owners),
      ),
      this.timelineContext(
        project.id,
        window.chapters.map((row) => row.chapter),
      ),
    ]);
    const points = window.chapters.flatMap(({ chapter, owners }) => {
      const source = this.selectProjectionSource(owners, versions, context);
      const point = projectTimelinePoint({
        chapter,
        owners,
        versions,
        latestChapter,
        checkpoint: source.checkpoint,
        corrections: source.corrections,
        firstInvalidChapter: source.firstInvalidChapter,
        includeProjections: false,
      });
      return point ? [point] : [];
    });
    return {
      latestChapter,
      points,
      nextBeforeChapter: window.nextBeforeChapter,
    };
  }

  async chapterTimelineDetail(
    request: Request,
    projectRef: string,
    chapter: number,
  ) {
    const user = await this.auth.requireAuthor(request);
    return this.chapterTimelineDetailForUser(user.id, projectRef, chapter);
  }

  async chapterTimelineDetailForUser(
    userId: string,
    projectRef: string,
    chapter: number,
  ) {
    if (!Number.isSafeInteger(chapter) || chapter < 1) {
      throw new BadRequestException('CHAPTER_TIMELINE_CHAPTER_INVALID');
    }
    const project = await this.projects.resolveAccessible(
      userId,
      projectRef,
      canAccessAllProjects(),
    );
    const currentPlanOwnerIds = await this.currentTimelinePlanOwnerIds(
      project.id,
    );
    const owners = await this.records.timelineChapterOwners(
      project.id,
      chapter,
      currentPlanOwnerIds,
    );
    if (!owners.length) return { point: null, profiles: [] };
    const versions = await this.records.timelineVersions(owners);
    const selected = selectTimelineOwner(owners, versions);
    if (!selected) return { point: null, profiles: [] };
    const [latestChapter, context] = await Promise.all([
      this.records.latestTimelineWrittenChapter(project.id),
      this.timelineContext(project.id, [chapter], chapter),
    ]);
    const source = this.selectProjectionSource(owners, versions, context);
    const stored = source.checkpoint.get(chapter);
    const projections = Array.isArray(stored?.projections)
      ? stored.projections
      : [];
    const ids = [
      ...new Set(
        projections
          .map((row) =>
            row && typeof row === 'object'
              ? (row as { characterId?: unknown }).characterId
              : null,
          )
          .filter(
            (id): id is string =>
              typeof id === 'string' &&
              /^[0-9a-f]{8}-[0-9a-f-]{27,36}$/iu.test(id),
          ),
      ),
    ];
    const paths = [
      ...new Set(
        projections
          .map((row) =>
            row && typeof row === 'object'
              ? (row as { characterSourcePath?: unknown }).characterSourcePath
              : null,
          )
          .filter(
            (path): path is string =>
              typeof path === 'string' && path.length > 0,
          ),
      ),
    ];
    const [profiles, sourceHash] = await Promise.all([
      this.records.timelineCharacterProfiles(project.id, ids, paths),
      this.records.timelineChapterSourceHash(selected.version.id),
    ]);
    const point = projectTimelinePoint({
      chapter,
      owners,
      versions,
      latestChapter,
      checkpoint: source.checkpoint,
      corrections: source.corrections,
      firstInvalidChapter: source.firstInvalidChapter,
      includeProjections: true,
      profiles,
      sourceHash,
    });
    return { point, profiles };
  }

  async snapshot(request: Request, projectRef: string, includeDeleted = false) {
    const user = await this.auth.requireAuthor(request);
    return this.snapshotForUser(
      user.id,
      projectRef,
      canAccessAllProjects(),
      includeDeleted,
    );
  }

  /**
   * PERF-03B: authorized, canonically hashed Manifest cache. A cache hit reads
   * no version Markdown. Cache misses use the original authoritative snapshot
   * and store only metadata if its mutation generation stayed unchanged.
   */
  async manifest(request: Request, projectRef: string, includeDeleted = false) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const cache =
      !includeDeleted && this.manifestCache
        ? await this.manifestCache.read(project.id)
        : null;
    const projectSummary = workspaceProjectMapper.map(project);
    if (cache?.records) {
      return {
        project: projectSummary,
        records: cache.records.filter((record) => !record.deleted),
      };
    }
    const snapshot = await this.snapshotForUser(
      user.id,
      project.id,
      canAccessAllProjects(),
      includeDeleted,
    );
    const records = snapshot.records.map((record) => ({
      ...record,
      contentMd: '',
      contentJson: null,
    }));
    if (cache) {
      const stored = await this.manifestCache!.storeIfCurrent(
        project.id,
        cache.generation,
        records,
      );
      if (!stored) {
        // Never return a mixed-generation manifest; force fresh Preview.
        throw new ConflictException('WORKSPACE_SYNC_MANIFEST_CHANGED_RETRY');
      }
    }
    return { project: snapshot.project, records };
  }

  async listOutlineRecordsForUser(userId: string, projectRef: string) {
    const project = await this.projects.resolveAccessible(
      userId,
      projectRef,
      false,
    );
    const documents = await this.records.listDocuments(
      project.id,
      'ARC_OUTLINE',
    );
    const records: CloudRecord[] = documents
      .filter(({ record }) => !record.sync_deleted_at)
      .map(({ record, version }) =>
        withHash({
          syncId: record.sync_id,
          cloudId: record.id,
          recordType: 'DOCUMENT',
          subtype: record.document_type,
          title: record.title,
          sourceRef:
            metadataString(record.metadata_json, 'sourcePath') ??
            fallbackSourceRef('DOCUMENT', record.document_type, record.slug),
          status:
            metadataString(record.metadata_json, 'sourceLifecycle') ??
            version?.status ??
            'DELETED',
          contentMd: version?.content_md ?? '',
          contentJson: version?.content_json ?? null,
          revision: record.sync_revision,
          versionId: version?.id,
          skillProvenanceSourceVersionId:
            version?.skill_provenance_source_version_id ?? null,
          versionNumber: version?.version_number,
          versionKind: version?.version_kind,
          deleted: Boolean(record.sync_deleted_at),
        }),
      );
    return {
      project: workspaceProjectMapper.map(project),
      records,
    };
  }

  async snapshotForUser(
    userId: string,
    projectRef: string,
    canAccessAll = false,
    includeDeleted = false,
  ) {
    const project = await this.projects.resolveAccessible(
      userId,
      projectRef,
      canAccessAll,
    );
    const [documents, entities, ideas, motifs, skills] = await Promise.all([
      this.records.listDocuments(project.id),
      this.records.listEntities(project.id),
      this.resources.listIdeas(project.id),
      this.resources.listMotifs(project.id),
      this.skills.list(project.id),
    ]);

    const chapterRawRecords: CloudRecord[] = documents.flatMap(
      ({ record, rawVersion }) =>
        record.document_type === 'CHAPTER' &&
        rawVersion &&
        !record.sync_deleted_at
          ? [
              withHash({
                syncId: record.sync_id,
                cloudId: record.id,
                recordType: 'DOCUMENT',
                subtype: 'CHAPTER',
                title: record.title,
                sourceRef:
                  metadataString(record.metadata_json, 'sourcePath') ??
                  fallbackSourceRef('DOCUMENT', 'CHAPTER', record.slug),
                status: 'RAW',
                contentMd: rawVersion.content_md,
                contentJson: rawVersion.content_json,
                revision: record.sync_revision,
                versionId: rawVersion.id,
                versionNumber: rawVersion.version_number,
                versionKind: rawVersion.version_kind,
                chapterNumber: chapterNumberMetadata(record.metadata_json),
                deleted: false,
              }),
            ]
          : [],
    );

    const chapterApprovedRecords: CloudRecord[] = documents.flatMap(
      ({ record, approvedVersion }) =>
        record.document_type === 'CHAPTER' &&
        approvedVersion &&
        !record.sync_deleted_at
          ? [
              withHash({
                syncId: record.sync_id,
                cloudId: record.id,
                recordType: 'DOCUMENT',
                subtype: 'CHAPTER',
                title: record.title,
                sourceRef:
                  metadataString(record.metadata_json, 'sourcePath') ??
                  fallbackSourceRef('DOCUMENT', 'CHAPTER', record.slug),
                status: 'APPROVED',
                contentMd: approvedVersion.content_md,
                contentJson: approvedVersion.content_json,
                revision: record.sync_revision,
                versionId: approvedVersion.id,
                versionNumber: approvedVersion.version_number,
                versionKind: approvedVersion.version_kind,
                chapterNumber: chapterNumberMetadata(record.metadata_json),
                deleted: false,
              }),
            ]
          : [],
    );

    const cloudRecords: CloudRecord[] = [
      ...documents.map(({ record, version }) => {
        const isProjectData = record.document_type.startsWith('NOVEL_OS_DATA:');
        const subtype = isProjectData
          ? record.document_type.slice('NOVEL_OS_DATA:'.length)
          : record.document_type;
        return withHash({
          syncId: record.sync_id,
          cloudId: record.id,
          recordType: isProjectData ? 'PROJECT_DATA' : 'DOCUMENT',
          subtype,
          title: record.title,
          sourceRef:
            metadataString(record.metadata_json, 'sourcePath') ??
            fallbackSourceRef('DOCUMENT', record.document_type, record.slug),
          status:
            record.document_type === 'CHAPTER' &&
            version?.version_kind === 'RAW'
              ? 'RAW'
              : (metadataString(record.metadata_json, 'sourceLifecycle') ??
                version?.status ??
                'DELETED'),
          contentMd: version?.content_md ?? '',
          contentJson: version?.content_json ?? null,
          revision: record.sync_revision,
          versionId: version?.id,
          skillProvenanceSourceVersionId:
            version?.skill_provenance_source_version_id ?? null,
          versionNumber: version?.version_number,
          versionKind: version?.version_kind,
          chapterNumber:
            record.document_type === 'CHAPTER'
              ? chapterNumberMetadata(record.metadata_json)
              : undefined,
          deleted: Boolean(record.sync_deleted_at),
        });
      }),
      ...entities.map(({ record, version }) =>
        withHash({
          syncId: record.sync_id,
          cloudId: record.id,
          recordType: 'ENTITY',
          subtype: record.entity_type,
          title: record.canonical_name,
          sourceRef:
            metadataString(record.metadata_json, 'sourcePath') ??
            fallbackSourceRef('ENTITY', record.entity_type, record.slug),
          status:
            metadataString(record.metadata_json, 'sourceLifecycle') ??
            version?.status ??
            'DELETED',
          contentMd: version?.content_md ?? '',
          contentJson: version?.data_json ?? null,
          revision: record.sync_revision,
          versionId: version?.id,
          versionNumber: version?.version_number,
          versionKind: version?.version_kind,
          deleted: Boolean(record.sync_deleted_at),
        }),
      ),
      ...ideas.map((row) =>
        withHash({
          syncId: row.sync_id,
          cloudId: row.id,
          recordType: 'IDEA',
          subtype: 'IDEA',
          title: row.title,
          sourceRef:
            row.source_ref ??
            fallbackSourceRef('IDEA', 'IDEA', row.source_key ?? row.id),
          status: row.status,
          contentMd: row.content_md,
          contentJson: {
            ...row.metadata_json,
            creativeScope: row.creative_scope,
          },
          revision: row.sync_revision,
          deleted: Boolean(row.sync_deleted_at),
        }),
      ),
      ...motifs
        .filter((row) => row.project_id !== null)
        .map((row) =>
          withHash({
            syncId: row.sync_id,
            cloudId: row.id,
            recordType: 'MOTIF',
            subtype: row.category,
            title: row.name,
            sourceRef:
              row.source_ref ??
              fallbackSourceRef(
                'MOTIF',
                row.category,
                row.source_key ?? row.id,
              ),
            status: row.status,
            contentMd: row.description_md,
            contentJson: { category: row.category },
            revision: row.sync_revision,
            deleted: Boolean(row.sync_deleted_at),
          }),
        ),
      ...skills.map((row) =>
        withHash({
          syncId: row.sync_id,
          cloudId: row.id,
          recordType: 'SKILL',
          subtype: row.category,
          title: row.name,
          sourceRef: row.source_ref ?? `skills/${row.slug}/SKILL.md`,
          status: row.status,
          contentMd: row.sync_content_md ?? serializeSkillMarkdown(row),
          contentJson: row.retrieval_json,
          revision: row.sync_revision,
          versionId: row.id,
          versionNumber: row.version,
          deleted: Boolean(row.sync_deleted_at) || row.status === 'ARCHIVED',
        }),
      ),
    ];

    return {
      project: workspaceProjectMapper.map(project),
      records: cloudRecords
        .filter((record) => includeDeleted || !record.deleted)
        .sort((left, right) => left.sourceRef.localeCompare(right.sourceRef)),
      chapterRawRecords,
      chapterApprovedRecords,
    };
  }

  async upsert(request: Request, projectRef: string, dto: UpsertSyncRecordDto) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.upsertResolved(user.id, project.id, dto);
  }

  async upsertResolved(
    authorId: string,
    projectId: string,
    dto: UpsertSyncRecordDto,
  ) {
    if (dto.recordType === 'DOCUMENT' && dto.subtype === 'ARC_OUTLINE') {
      const issue = validateOutlineUnits(dto.contentJson?.outlineUnits);
      if (issue) {
        throw new BadRequestException({
          code: 'CLOUD_OUTLINE_STRUCTURE_INVALID',
          message: issue,
          details: { field: 'contentJson.outlineUnits' },
        });
      }
    }
    const common = {
      projectId,
      authorId,
      syncId: dto.syncId,
      title: dto.title.trim(),
      sourceRef: dto.sourceRef,
      status: dto.status ?? 'APPROVED',
      contentMd: dto.contentMd,
      contentJson: dto.contentJson ?? null,
      expectedRevision: dto.expectedRevision,
      upgradeVersion: dto.upgradeVersion ?? false,
    };

    let result: JsonObject;
    if (dto.recordType === 'PROJECT_DATA') {
      assertProjectDataSource(dto.sourceRef, dto.subtype, dto.contentJson);
      result = await this.records.syncDocument({
        ...common,
        subtype: `NOVEL_OS_DATA:${dto.subtype}`,
        sourceStatus: common.status,
        upgradeVersion: common.upgradeVersion,
      });
    } else if (dto.recordType === 'DOCUMENT') {
      result = await this.records.syncDocument({
        ...common,
        subtype: dto.subtype,
        sourceStatus: common.status,
      });
    } else if (dto.recordType === 'ENTITY') {
      result = await this.records.syncEntity({
        ...common,
        subtype: dto.subtype,
        sourceStatus: common.status,
        upgradeVersion: common.upgradeVersion,
      });
    } else if (dto.recordType === 'IDEA') {
      result = await this.resources.syncIdea(common);
    } else if (dto.recordType === 'MOTIF') {
      result = await this.resources.syncMotif(common);
    } else {
      result = await this.skills.sync(common);
    }

    const saved = {
      syncId: dto.syncId,
      cloudId: stringValue(result, 'id'),
      revision: numberValue(result, 'revision', 'sync_revision'),
      versionId: optionalStringValue(result, 'versionId'),
      versionNumber: optionalNumberValue(result, 'versionNumber'),
      contentHash: hashWorkspaceSyncRecord({
        recordType: dto.recordType,
        subtype: dto.subtype,
        title: dto.title,
        status: common.status,
        sourceRef: dto.sourceRef,
        contentMd: dto.contentMd,
        contentJson: dto.contentJson ?? null,
      }),
    };
    if (
      dto.recordType !== 'DOCUMENT' ||
      !['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(dto.subtype) ||
      !['ACTIVE', 'APPROVED', 'CURRENT', 'PUBLISHED'].includes(
        common.status.toUpperCase(),
      )
    ) {
      return saved;
    }
    try {
      await this.graph.rebuildFromCloud(projectId, authorId);
      return { ...saved, outlineGraphSync: { synced: true } };
    } catch (error) {
      return {
        ...saved,
        outlineGraphSync: {
          synced: false,
          code: 'OUTLINE_GRAPH_SYNC_PENDING',
          warning: error instanceof Error ? error.message : String(error),
          nextAction: 'Retry the Story Graph Cloud rebuild.',
        },
      };
    }
  }

  async markDeleted(
    request: Request,
    projectRef: string,
    dto: DeleteSyncRecordDto,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.markDeletedResolved(user.id, project.id, dto);
  }

  async markDeletedResolved(
    authorId: string,
    projectId: string,
    dto: DeleteSyncRecordDto,
  ) {
    if (dto.recordType === 'SKILL') {
      return this.skills.archive(projectId, dto.syncId, dto.expectedRevision);
    }
    return this.records.markDeleted({
      projectId,
      authorId,
      recordType:
        dto.recordType === 'PROJECT_DATA' ? 'DOCUMENT' : dto.recordType,
      syncId: dto.syncId,
      expectedRevision: dto.expectedRevision,
    });
  }

  async commit(
    request: Request,
    projectRef: string,
    dto: CommitWorkspaceSyncDto,
  ) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.commitResolved(project.id, dto.changedCount ?? null);
  }

  async commitResolved(projectId: string, changedCount: number | null) {
    const project = await this.projects.resolveAccessible('', projectId, true);
    if ((changedCount ?? 0) === 0) {
      return {
        projectId: project.id,
        knowledgeVersion: project.active_knowledge_version,
        changedCount: 0,
      };
    }
    const version = await this.projects.issueKnowledgeVersion(
      project.id,
      `workspace-sync:${changedCount ?? 'manual'}`,
    );
    return {
      projectId: project.id,
      knowledgeVersion: version,
      changedCount,
    };
  }
}

function chapterNumberMetadata(
  metadata: JsonObject | null,
): number | undefined {
  const value = metadata?.chapterNumber;
  if (value === null || value === undefined || value === '') return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}
