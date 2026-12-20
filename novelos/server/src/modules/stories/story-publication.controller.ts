import {
  Body,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { ActivateChapterPublicDto } from '@server/root/modules/stories/dto/activate-chapter-public.dto';
import { ActivateChapterAuthorViewDto } from '@server/root/modules/stories/dto/activate-chapter-author-view.dto';
import { CreateChapterEditDto } from '@server/root/modules/stories/dto/create-chapter-edit.dto';
import { UpdateChapterTitleDto } from '@server/root/modules/stories/dto/update-chapter-title.dto';
import { PublishChapterEditDto } from '@server/root/modules/stories/dto/publish-chapter-edit.dto';
import { SaveChapterEditDto } from '@server/root/modules/stories/dto/save-chapter-edit.dto';
import { PublishStoryChaptersDto } from '@server/root/modules/stories/dto/publish-story-chapters.dto';
import { PublishStoryMetadataDto } from '@server/root/modules/stories/dto/publish-story-metadata.dto';
import { UpdateStoryPublicationDto } from '@server/root/modules/stories/dto/update-story-publication.dto';
import { StoryPublicationService } from '@server/root/modules/stories/story-publication.service';

type StoryCoverUpload = { buffer: Buffer; mimetype: string; size: number };

@V1Controller('story-publication')
export class StoryPublicationController {
  constructor(private readonly publication: StoryPublicationService) {}

  @Get(':projectKey')
  getSettings(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
  ) {
    return this.publication.getSettings(request, projectKey);
  }

  @Patch(':projectKey')
  updateSettings(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Body() dto: UpdateStoryPublicationDto,
  ) {
    return this.publication.updateSettings(request, projectKey, dto);
  }

  @Post(':projectKey/publish')
  publishMetadata(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Body() dto: PublishStoryMetadataDto,
  ) {
    return this.publication.publishMetadata(request, projectKey, dto);
  }

  @Post(':projectKey/chapters/publish')
  publishChapters(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Body() dto: PublishStoryChaptersDto,
  ) {
    return this.publication.publishChapters(request, projectKey, dto);
  }

  @Get(':projectKey/approved-chapters')
  listApprovedChapterPage(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Query('page') page?: string,
  ) {
    return this.publication.listApprovedChapterPage(request, projectKey, page);
  }

  @Get(':projectKey/chapter-content')
  listCloudChapterOwners(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Query('page') page?: string,
    @Query('sort') sort?: string,
  ) {
    return this.publication.listCloudChapterOwners(
      request,
      projectKey,
      page,
      sort,
    );
  }

  @Patch(':projectKey/chapters/:documentId/title')
  updateChapterTitle(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Body() dto: UpdateChapterTitleDto,
  ) {
    return this.publication.updateChapterTitle(
      request,
      projectKey,
      documentId,
      dto,
    );
  }

  @Get(':projectKey/chapters/:documentId/content-versions')
  listChapterContentVersions(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
  ) {
    return this.publication.listChapterContentVersions(
      request,
      projectKey,
      documentId,
    );
  }

  @Get(':projectKey/chapters/:documentId/content-versions/:versionId')
  getChapterContentVersion(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Param('versionId') versionId: string,
  ) {
    return this.publication.getChapterContentVersion(
      request,
      projectKey,
      documentId,
      versionId,
    );
  }

  @Post(':projectKey/chapters/:documentId/edits')
  createChapterEdit(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Body() dto: CreateChapterEditDto,
  ) {
    return this.publication.createChapterEdit(
      request,
      projectKey,
      documentId,
      dto,
    );
  }

  @Patch(':projectKey/edits/:versionId')
  saveChapterEdit(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('versionId') versionId: string,
    @Body() dto: SaveChapterEditDto,
  ) {
    return this.publication.saveChapterEdit(
      request,
      projectKey,
      versionId,
      dto,
    );
  }

  @Post(':projectKey/chapters/:documentId/publish-edit')
  publishChapterEdit(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Body() dto: PublishChapterEditDto,
  ) {
    return this.publication.publishChapterEdit(
      request,
      projectKey,
      documentId,
      dto,
    );
  }

  @Post(':projectKey/chapters/:documentId/activate-content')
  activateChapterAuthorView(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Body() dto: ActivateChapterAuthorViewDto,
  ) {
    return this.publication.activateChapterAuthorView(
      request,
      projectKey,
      documentId,
      dto,
    );
  }

  @Post(':projectKey/chapters/:documentId/activate-public')
  activateChapterPublic(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('documentId') documentId: string,
    @Body() dto: ActivateChapterPublicDto,
  ) {
    return this.publication.activateChapterPublic(
      request,
      projectKey,
      documentId,
      dto,
    );
  }

  @Post(':projectKey/chapters/:chapterNumber/unpublish')
  unpublishChapter(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @Param('chapterNumber') chapterNumber: string,
  ) {
    return this.publication.unpublishChapter(
      request,
      projectKey,
      Number(chapterNumber),
    );
  }

  @Post(':projectKey/cover')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5_242_880 } }))
  uploadCover(
    @ApiRequest() request: Request,
    @Param('projectKey') projectKey: string,
    @UploadedFile() file: StoryCoverUpload | undefined,
  ) {
    return this.publication.uploadCover(request, projectKey, file);
  }
}
