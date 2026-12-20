import { Body, Get, Post, Put } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { UpsertReadingProgressDto } from '@server/root/modules/reading/dto/upsert-reading-progress.dto';
import { ReadingService } from '@server/root/modules/reading/reading.service';

@V1Controller('reading-progress')
export class ReadingController {
  constructor(private readonly readingService: ReadingService) {}

  @Get()
  listProgress(@ApiRequest() request: Request) {
    return this.readingService.listProgress(request);
  }

  @Put()
  upsertProgress(
    @ApiRequest() request: Request,
    @Body() dto: UpsertReadingProgressDto,
  ) {
    return this.readingService.upsertProgress(request, dto);
  }

  @Post()
  upsertProgressByPost(
    @ApiRequest() request: Request,
    @Body() dto: UpsertReadingProgressDto,
  ) {
    return this.readingService.upsertProgress(request, dto);
  }
}
