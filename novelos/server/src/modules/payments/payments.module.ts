import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { CreditPackagesController } from '@server/root/modules/payments/credit-packages.controller';
import { PaymentsController } from '@server/root/modules/payments/payments.controller';
import { PaymentsService } from '@server/root/modules/payments/payments.service';

@Module({
  imports: [AuthModule],
  controllers: [CreditPackagesController, PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
