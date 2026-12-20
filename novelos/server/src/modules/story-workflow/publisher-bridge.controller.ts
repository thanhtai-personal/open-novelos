import { Get, Headers, Query } from '@nestjs/common';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { GetPublisherChapterDto } from '@server/root/modules/story-workflow/dto/get-publisher-chapter.dto';
import { PublisherBridgeService } from '@server/root/modules/story-workflow/publisher-bridge.service';

@PublicApi()
@V1Controller('gpt/publisher')
export class PublisherBridgeController {
  constructor(private readonly publisher: PublisherBridgeService) {}

  @Get('session')
  session(@Headers('authorization') authorization?: string) {
    return this.publisher.session(authorization);
  }

  @Get('chapter')
  chapter(
    @Headers('authorization') authorization: string | undefined,
    @Query() query: GetPublisherChapterDto,
  ) {
    return this.publisher.chapter(authorization, query);
  }
}
