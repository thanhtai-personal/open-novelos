import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { CommitWorkspaceSyncDto } from '@server/root/modules/workspace-sync/dto/commit-workspace-sync.dto';
import { AssignWorkspaceOwnerDto } from '@server/root/modules/workspace-sync/dto/assign-workspace-owner.dto';
import { DecideWorkspaceOwnerTransferDto } from '@server/root/modules/workspace-sync/dto/decide-workspace-owner-transfer.dto';
import { CreateCloudWorkspaceDto } from '@server/root/modules/workspace-sync/dto/create-cloud-workspace.dto';
import { DeleteSyncRecordDto } from '@server/root/modules/workspace-sync/dto/delete-sync-record.dto';
import { FinalizeSyncRecordUploadDto } from '@server/root/modules/workspace-sync/dto/finalize-sync-record-upload.dto';
import { UploadSyncRecordChunkDto } from '@server/root/modules/workspace-sync/dto/upload-sync-record-chunk.dto';
import { UpsertSyncRecordDto } from '@server/root/modules/workspace-sync/dto/upsert-sync-record.dto';
import { RequestWorkspaceOwnerTransferDto } from '@server/root/modules/workspace-sync/dto/request-workspace-owner-transfer.dto';
import { BeginStoryGraphSnapshotDto } from '@server/root/modules/workspace-sync/dto/begin-story-graph-snapshot.dto';
import { FinalizeStoryGraphSnapshotDto } from '@server/root/modules/workspace-sync/dto/finalize-story-graph-snapshot.dto';
import { UploadStoryGraphEdgesDto } from '@server/root/modules/workspace-sync/dto/upload-story-graph-edges.dto';
import { UploadStoryGraphNodesDto } from '@server/root/modules/workspace-sync/dto/upload-story-graph-nodes.dto';
import { StoryGraphSyncService } from '@server/root/modules/workspace-sync/story-graph-sync.service';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { WorkspaceSyncUploadService } from '@server/root/modules/workspace-sync/workspace-sync-upload.service';
import { WorkspaceOwnershipService } from '@server/root/modules/workspace-sync/workspace-ownership.service';
import { WorkspaceRecordHistoryService } from '@server/root/modules/workspace-sync/workspace-record-history.service';
import { WorkspaceRecordBrowseService } from '@server/root/modules/workspace-sync/workspace-record-browse.service';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';

@ApiRoles('editor', 'admin')
@V1Controller('workspaces/cloud')
export class WorkspaceSyncController {
  constructor(
    private readonly workspaceSync: WorkspaceSyncService,
    private readonly syncUpload: WorkspaceSyncUploadService,
    private readonly ownership: WorkspaceOwnershipService,
    private readonly storyGraph: StoryGraphSyncService,
    private readonly recordHistory: WorkspaceRecordHistoryService,
    private readonly recordBrowse: WorkspaceRecordBrowseService,
  ) {}

  @Get()
  list(@ApiRequest() request: Request) {
    return this.workspaceSync.listCloudProjects(request);
  }

  @Get('admin-registry')
  @ApiRoles('admin')
  listAdminRegistry(@ApiRequest() request: Request) {
    return this.workspaceSync.listAdminCloudProjects(request);
  }

  @Post()
  create(@ApiRequest() request: Request, @Body() dto: CreateCloudWorkspaceDto) {
    return this.workspaceSync.createCloudProject(request, dto);
  }

  @Post(':projectRef/claim')
  @ApiRoles('admin')
  claim(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: AssignWorkspaceOwnerDto,
  ) {
    return this.ownership.assignLegacyOwner(request, projectRef, dto);
  }

  @Get('assignable-authors')
  @ApiRoles('admin')
  listAssignableAuthors(@ApiRequest() request: Request) {
    return this.ownership.listAssignableAuthors(request);
  }

  @Get('owner-transfer-requests')
  listOwnerTransferRequests(@ApiRequest() request: Request) {
    return this.ownership.listOwnerTransferRequests(request);
  }

  @Get('admin-owner-transfer-requests')
  @ApiRoles('admin')
  listAdminOwnerTransferRequests(@ApiRequest() request: Request) {
    return this.ownership.listAdminOwnerTransferRequests(request);
  }

  @Post(':projectRef/owner-transfer-requests')
  @ApiRoles('admin')
  requestOwnerTransfer(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: RequestWorkspaceOwnerTransferDto,
  ) {
    return this.ownership.requestOwnerTransfer(request, projectRef, dto);
  }

  @Post('owner-transfer-requests/:requestId/decision')
  decideOwnerTransfer(
    @ApiRequest() request: Request,
    @Param('requestId') requestId: string,
    @Body() dto: DecideWorkspaceOwnerTransferDto,
  ) {
    return this.ownership.decideOwnerTransfer(request, requestId, dto);
  }

  @Get(':projectRef/chapter-timeline')
  chapterTimelinePage(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.workspaceSync.chapterTimelinePage(
      request,
      projectRef,
      before,
      limit,
    );
  }

  @Get(':projectRef/chapter-timeline/:chapter')
  chapterTimelineDetail(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('chapter') chapter: string,
  ) {
    return this.workspaceSync.chapterTimelineDetail(
      request,
      projectRef,
      Number(chapter),
    );
  }

  @Get(':projectRef/manifest')
  manifest(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return this.workspaceSync.manifest(
      request,
      projectRef,
      includeDeleted === 'true',
    );
  }

  @Get(':projectRef/snapshot')
  snapshot(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('includeDeleted') includeDeleted?: string,
  ) {
    return this.workspaceSync.snapshot(
      request,
      projectRef,
      includeDeleted === 'true',
    );
  }

  @Post(':projectRef/story-graph/reconcile')
  @ApiRoles('admin')
  reconcileStoryGraph(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
  ) {
    return this.storyGraph.reconcileActive(request, projectRef);
  }

  @Get(':projectRef/story-graph/metadata')
  readStoryGraphMetadata(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
  ) {
    return this.storyGraph.readActiveMetadata(request, projectRef);
  }

  @Get(':projectRef/story-graph/page')
  readStoryGraphPage(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('kind') kind: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('snapshotId') snapshotId?: string,
  ) {
    return this.storyGraph.readActivePage(
      request,
      projectRef,
      kind,
      cursor,
      limit,
      snapshotId,
    );
  }

  @Get(':projectRef/story-graph')
  readStoryGraph(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
  ) {
    return this.storyGraph.readActive(request, projectRef);
  }

  @Post(':projectRef/story-graph/snapshots')
  beginStoryGraphSnapshot(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: BeginStoryGraphSnapshotDto,
  ) {
    return this.storyGraph.begin(request, projectRef, dto);
  }

  @Post(':projectRef/story-graph/snapshots/:snapshotId/nodes')
  uploadStoryGraphNodes(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('snapshotId') snapshotId: string,
    @Body() dto: UploadStoryGraphNodesDto,
  ) {
    return this.storyGraph.uploadNodes(request, projectRef, snapshotId, dto);
  }

  @Post(':projectRef/story-graph/snapshots/:snapshotId/edges')
  uploadStoryGraphEdges(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('snapshotId') snapshotId: string,
    @Body() dto: UploadStoryGraphEdgesDto,
  ) {
    return this.storyGraph.uploadEdges(request, projectRef, snapshotId, dto);
  }

  @Post(':projectRef/story-graph/snapshots/:snapshotId/finalize')
  finalizeStoryGraphSnapshot(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('snapshotId') snapshotId: string,
    @Body() dto: FinalizeStoryGraphSnapshotDto,
  ) {
    return this.storyGraph.finalize(request, projectRef, snapshotId, dto);
  }

  @Get(':projectRef/record-index')
  recordIndex(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
  ) {
    return this.recordBrowse.activeRecordIndex(request, projectRef);
  }

  @Get(':projectRef/resource-explorer')
  resourceExplorerPage(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('view') view?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('q') q?: string,
    @Query('recordType') recordType?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
    @Query('tag') tag?: string,
    @Query('format') format?: string,
    @Query('scope') scope?: string,
    @Query('group') group?: string,
    @Query('sort') sort?: string,
    @Query('selectedSyncId') selectedSyncId?: string,
  ) {
    return this.recordBrowse.resourceExplorerPage(request, projectRef, {
      view,
      page,
      pageSize,
      q,
      recordType,
      category,
      status,
      tag,
      format,
      scope,
      group,
      sort,
      selectedSyncId,
    });
  }

  @Get(':projectRef/record-stats')
  recordStats(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
  ) {
    return this.recordBrowse.stats(request, projectRef);
  }

  @Get(':projectRef/records')
  listRecords(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('recordType') recordType?: string,
    @Query('subtype') subtype?: string,
    @Query('status') status?: string,
    @Query('tag') tag?: string,
    @Query('sceneType') sceneType?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @Query('sort') sort?: string,
    @Query('branch') branch?: string,
  ) {
    return this.recordBrowse.list(request, projectRef, {
      recordType,
      subtype,
      status,
      tag,
      sceneType,
      q,
      limit,
      cursor,
      sort,
      branch,
    });
  }

  @Get(':projectRef/records/by-source')
  findRecordBySource(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Query('sourceRef') sourceRef: string,
  ) {
    return this.recordBrowse.findDocumentBySource(
      request,
      projectRef,
      sourceRef,
    );
  }

  @Get(':projectRef/records/:recordType/:syncId')
  readRecord(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('recordType') recordType: string,
    @Param('syncId', new ParseUUIDPipe({ version: '4' })) syncId: string,
    @Query('branch') branch?: string,
    @Query('versionId') versionId?: string,
  ) {
    return this.recordBrowse.read(
      request,
      projectRef,
      recordType,
      syncId,
      branch,
      versionId,
    );
  }

  @Post(':projectRef/records')
  upsert(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: UpsertSyncRecordDto,
  ) {
    return this.workspaceSync.upsert(request, projectRef, dto);
  }

  @Get(':projectRef/records/:recordType/:syncId/versions')
  versions(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('recordType') recordType: string,
    @Param('syncId', new ParseUUIDPipe({ version: '4' })) syncId: string,
  ) {
    return this.recordHistory.list(request, projectRef, recordType, syncId);
  }

  @Get(':projectRef/records/:recordType/:syncId/versions/:versionId')
  version(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('recordType') recordType: string,
    @Param('syncId', new ParseUUIDPipe({ version: '4' })) syncId: string,
    @Param('versionId', new ParseUUIDPipe({ version: '4' })) versionId: string,
  ) {
    return this.recordHistory.read(
      request,
      projectRef,
      recordType,
      syncId,
      versionId,
    );
  }

  @Post(':projectRef/records/:recordType/:syncId/versions/:versionId/activate')
  activateVersion(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Param('recordType') recordType: string,
    @Param('syncId', new ParseUUIDPipe({ version: '4' })) syncId: string,
    @Param('versionId', new ParseUUIDPipe({ version: '4' })) versionId: string,
  ) {
    return this.recordHistory.forkVersionAsWorking(
      request,
      projectRef,
      recordType,
      syncId,
      versionId,
    );
  }

  @Post(':projectRef/records/chunks')
  uploadChunk(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: UploadSyncRecordChunkDto,
  ) {
    return this.syncUpload.uploadChunk(request, projectRef, dto);
  }

  @Post(':projectRef/records/chunks/finalize')
  finalizeChunkUpload(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: FinalizeSyncRecordUploadDto,
  ) {
    return this.syncUpload.finalizeChunkUpload(request, projectRef, dto);
  }

  @Post(':projectRef/records/delete')
  markDeleted(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: DeleteSyncRecordDto,
  ) {
    return this.workspaceSync.markDeleted(request, projectRef, dto);
  }

  @Post(':projectRef/commit')
  commit(
    @ApiRequest() request: Request,
    @Param('projectRef') projectRef: string,
    @Body() dto: CommitWorkspaceSyncDto,
  ) {
    return this.workspaceSync.commit(request, projectRef, dto);
  }
}
