import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';
import {
  WorkspaceRecordBrowseDataAccess,
  type BrowseRecordType,
  type BrowseRecordBranch,
  type ResourceExplorerPageInput,
} from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-browse.data-access';

const RECORD_TYPES: BrowseRecordType[] = [
  'DOCUMENT',
  'PROJECT_DATA',
  'ENTITY',
  'IDEA',
  'MOTIF',
  'SKILL',
];
const BRANCHES: BrowseRecordBranch[] = [
  'CURRENT',
  'WORKING',
  'RAW',
  'EDIT',
  'APPROVED',
  'PUBLIC',
];
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export type BrowseListQuery = {
  recordType?: string;
  subtype?: string;
  status?: string;
  tag?: string;
  sceneType?: string;
  q?: string;
  limit?: string;
  cursor?: string;
  sort?: string;
  branch?: string;
};

export type ResourceExplorerPageQuery = {
  view?: string;
  page?: string;
  pageSize?: string;
  q?: string;
  recordType?: string;
  category?: string;
  status?: string;
  tag?: string;
  format?: string;
  scope?: string;
  group?: string;
  sort?: string;
  selectedSyncId?: string;
};

@Injectable()
export class WorkspaceRecordBrowseService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
    private readonly browse: WorkspaceRecordBrowseDataAccess,
  ) {}

  async list(request: Request, projectRef: string, input: BrowseListQuery) {
    const recordType = parseRecordType(input.recordType);
    const limit = input.limit === undefined ? 20 : Number(input.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('RECORD_PAGE_LIMIT_INVALID');
    }
    const cursor = input.cursor ?? null;
    const sort = input.sort;
    const branch = input.branch;
    if (
      branch &&
      (branch !== 'RAW' ||
        recordType !== 'DOCUMENT' ||
        input.subtype !== 'CHAPTER')
    ) {
      throw new BadRequestException('RECORD_BRANCH_INVALID');
    }
    if (
      sort &&
      (!['chapter-asc', 'chapter-desc'].includes(sort) ||
        recordType !== 'DOCUMENT' ||
        input.subtype !== 'CHAPTER')
    ) {
      throw new BadRequestException('RECORD_SORT_INVALID');
    }
    if (cursor !== null) {
      const chapterCursor = /^(\d{1,8}|x):([0-9a-f-]{36})$/iu.exec(cursor);
      if (
        sort
          ? !chapterCursor ||
            !UUID.test(chapterCursor[2]) ||
            (chapterCursor[1] !== 'x' &&
              (!Number.isSafeInteger(Number(chapterCursor[1])) ||
                Number(chapterCursor[1]) < 1))
          : !UUID.test(cursor)
      ) {
        throw new BadRequestException('RECORD_PAGE_CURSOR_INVALID');
      }
    }
    const subtype = boundedFilter(input.subtype, 120, 'RECORD_SUBTYPE_INVALID');
    const status = boundedFilter(input.status, 80, 'RECORD_STATUS_INVALID');
    const tag = boundedFilter(input.tag, 120, 'RECORD_TAG_INVALID');
    const sceneType = boundedFilter(
      input.sceneType,
      120,
      'RECORD_SCENE_TYPE_INVALID',
    );
    if (sceneType && (recordType !== 'DOCUMENT' || subtype !== 'STYLE_GUIDE')) {
      throw new BadRequestException('RECORD_SCENE_TYPE_INVALID');
    }
    const query = boundedFilter(input.q, 160, 'RECORD_QUERY_INVALID');
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.browse.list({
      projectId: project.id,
      recordType,
      subtype,
      status,
      tag,
      sceneType,
      query,
      limit,
      cursor,
      sort: sort as 'chapter-asc' | 'chapter-desc' | undefined,
      branch: branch as 'RAW' | undefined,
      includeTotal: true,
    });
  }

  async activeRecordIndex(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.browse.activeRecordIndex(project.id, user.id);
  }

  async resourceExplorerPage(
    request: Request,
    projectRef: string,
    input: ResourceExplorerPageQuery,
  ) {
    const views: ResourceExplorerPageInput['view'][] = [
      'source',
      'style',
      'worldHistory',
      'library',
      'referencePicker',
    ];
    const view = views.find((value) => value === input.view);
    if (!view) throw new BadRequestException('RESOURCE_EXPLORER_VIEW_INVALID');
    const page = input.page === undefined ? 1 : Number(input.page);
    const pageSize = input.pageSize === undefined ? 20 : Number(input.pageSize);
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100_000 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 50
    ) {
      throw new BadRequestException('RESOURCE_EXPLORER_PAGE_INVALID');
    }
    const groups: ResourceExplorerPageInput['group'][] = [
      'none',
      'type',
      'category',
      'status',
    ];
    const sorts: ResourceExplorerPageInput['sort'][] = [
      'default',
      'title-asc',
      'title-desc',
      'updated-desc',
    ];
    const group = groups.find((value) => value === (input.group ?? 'none'));
    const sort = sorts.find((value) => value === (input.sort ?? 'default'));
    if (!group || !sort)
      throw new BadRequestException('RESOURCE_EXPLORER_ORDER_INVALID');
    const recordType = input.recordType
      ? parseRecordType(input.recordType)
      : undefined;
    const scope = input.scope;
    if (scope && !['GLOBAL', 'AUTHOR', 'PROJECT'].includes(scope)) {
      throw new BadRequestException('RESOURCE_EXPLORER_SCOPE_INVALID');
    }
    const format = boundedFilter(
      input.format,
      12,
      'RESOURCE_EXPLORER_FORMAT_INVALID',
    );
    if (format && !/^[a-z0-9]+$/iu.test(format)) {
      throw new BadRequestException('RESOURCE_EXPLORER_FORMAT_INVALID');
    }
    if (input.selectedSyncId && !UUID.test(input.selectedSyncId)) {
      throw new BadRequestException('RESOURCE_EXPLORER_SELECTION_INVALID');
    }
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.browse.resourceExplorerPage({
      projectId: project.id,
      ownerUserId: user.id,
      view,
      page,
      pageSize,
      query: boundedFilter(input.q, 160, 'RESOURCE_EXPLORER_QUERY_INVALID'),
      recordType,
      category: boundedFilter(
        input.category,
        120,
        'RESOURCE_EXPLORER_CATEGORY_INVALID',
      ),
      status: boundedFilter(
        input.status,
        80,
        'RESOURCE_EXPLORER_STATUS_INVALID',
      ),
      tag: boundedFilter(input.tag, 120, 'RESOURCE_EXPLORER_TAG_INVALID'),
      format,
      scope: scope as ResourceExplorerPageInput['scope'],
      selectedSyncId: input.selectedSyncId,
      group,
      sort,
    });
  }

  async stats(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.browse.countActiveByType(project.id);
  }

  async findDocumentBySource(
    request: Request,
    projectRef: string,
    sourceRef: string,
  ) {
    if (!sourceRef.trim() || sourceRef.length > 2000) {
      throw new BadRequestException('RECORD_SOURCE_REF_INVALID');
    }
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return this.browse.findDocumentBySource(project.id, sourceRef);
  }

  async read(
    request: Request,
    projectRef: string,
    recordTypeValue: string,
    syncId: string,
    branchValue?: string,
    versionId?: string,
  ) {
    const recordType = parseRecordType(recordTypeValue);
    if (!UUID.test(syncId))
      throw new BadRequestException('RECORD_SYNC_ID_INVALID');
    if (versionId !== undefined && !UUID.test(versionId)) {
      throw new BadRequestException('RECORD_VERSION_ID_INVALID');
    }
    if (
      branchValue !== undefined &&
      !BRANCHES.some((item) => item === branchValue)
    ) {
      throw new BadRequestException('RECORD_BRANCH_INVALID');
    }
    if (versionId && branchValue && branchValue !== 'CURRENT') {
      throw new BadRequestException('RECORD_BRANCH_VERSION_AMBIGUOUS');
    }
    // CURRENT is the default read for every record type; only explicit
    // version branches require a versioned record type.
    const versionBranch =
      branchValue !== undefined && branchValue !== 'CURRENT';
    if (
      (versionBranch &&
        !['DOCUMENT', 'PROJECT_DATA', 'ENTITY'].includes(recordType)) ||
      (versionId &&
        !['DOCUMENT', 'PROJECT_DATA', 'ENTITY', 'SKILL'].includes(recordType))
    ) {
      throw new BadRequestException('RECORD_BRANCH_NOT_VERSIONED');
    }
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    const record = await this.browse.read({
      projectId: project.id,
      ownerUserId: user.id,
      recordType,
      syncId,
      branch: (branchValue as BrowseRecordBranch | undefined) ?? 'CURRENT',
      versionId,
    });
    if (!record) throw new NotFoundException('Workspace record not found');
    return record;
  }
}

function parseRecordType(value?: string): BrowseRecordType {
  const type = RECORD_TYPES.find((recordType) => recordType === value);
  if (!type) throw new BadRequestException('RECORD_TYPE_INVALID');
  return type;
}

function boundedFilter(value: string | undefined, max: number, code: string) {
  if (value === undefined) return undefined;
  if (!value.trim() || value.length > max) throw new BadRequestException(code);
  return value.trim();
}
