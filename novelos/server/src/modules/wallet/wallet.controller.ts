import { Body, Get, Post } from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { UnlockChapterDto } from '@server/root/modules/wallet/dto/unlock-chapter.dto';
import { WalletService } from '@server/root/modules/wallet/wallet.service';

@V1Controller('wallet')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get()
  getWallet(@ApiRequest() request: Request) {
    return this.walletService.getWallet(request);
  }

  @Get('transactions')
  listTransactions(@ApiRequest() request: Request) {
    return this.walletService.listTransactions(request);
  }

  @Post('unlock-chapter')
  unlockChapter(@ApiRequest() request: Request, @Body() dto: UnlockChapterDto) {
    return this.walletService.unlockChapter(request, dto);
  }
}
