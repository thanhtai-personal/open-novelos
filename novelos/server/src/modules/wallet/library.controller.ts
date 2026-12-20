import { Delete, Get, Param, Put } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { WalletService } from '@server/root/modules/wallet/wallet.service';

@V1Controller('library')
export class LibraryController {
  constructor(private readonly walletService: WalletService) {}

  @Get('chapters')
  listPurchasedChapters(@ApiRequest() request: Request) {
    return this.walletService.listPurchasedChapters(request);
  }

  @Get('favorites')
  listFavoriteStories(@ApiRequest() request: Request) {
    return this.walletService.listFavoriteStories(request);
  }

  @Get('stories')
  listLibraryStories(@ApiRequest() request: Request) {
    return this.walletService.listFavoriteStories(request);
  }

  @Put('favorites/:storySlug')
  favoriteStory(
    @ApiRequest() request: Request,
    @Param('storySlug') storySlug: string,
  ) {
    return this.walletService.favoriteStory(request, storySlug);
  }

  @Delete('favorites/:storySlug')
  unfavoriteStory(
    @ApiRequest() request: Request,
    @Param('storySlug') storySlug: string,
  ) {
    return this.walletService.unfavoriteStory(request, storySlug);
  }
}
