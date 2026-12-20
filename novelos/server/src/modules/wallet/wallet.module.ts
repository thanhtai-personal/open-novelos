import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { LibraryController } from '@server/root/modules/wallet/library.controller';
import { WalletController } from '@server/root/modules/wallet/wallet.controller';
import { WalletService } from '@server/root/modules/wallet/wallet.service';

@Module({
  imports: [AuthModule],
  controllers: [WalletController, LibraryController],
  providers: [WalletService],
})
export class WalletModule {}
