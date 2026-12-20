import { Get } from '@nestjs/common';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { PaymentsService } from '@server/root/modules/payments/payments.service';
import { PublicApi } from '@server/root/common/decorators/api-access.decorator';

@PublicApi()
@V1Controller('credit-packages')
export class CreditPackagesController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  listCreditPackages() {
    return this.paymentsService.listCreditPackages();
  }
}
