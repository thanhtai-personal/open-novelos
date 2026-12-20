import { Get } from '@nestjs/common';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ProtectedInternals } from '@server/root/common/decorators/admin-gpt-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminInternalDocsService } from '@server/root/modules/admin/admin-internal-docs.service';

@ApiRoles('admin')
@ProtectedInternals()
@V1Controller('admin/internal-docs')
export class AdminInternalDocsController {
  constructor(private readonly internalDocs: AdminInternalDocsService) {}

  @Get()
  listDocuments() {
    return this.internalDocs.listDocuments();
  }
}
