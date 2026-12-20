import { Get, Header, Param, StreamableFile } from '@nestjs/common';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { ProtectedInternals } from '@server/root/common/decorators/admin-gpt-access.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminPrivateArtifactsService } from '@server/root/modules/admin/admin-private-artifacts.service';

@ApiRoles('admin')
@ProtectedInternals()
@V1Controller('admin/private-artifacts')
export class AdminPrivateArtifactsController {
  constructor(private readonly artifacts: AdminPrivateArtifactsService) {}

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@Param('id') id: string) {
    const artifact = await this.artifacts.get(id);
    return new StreamableFile(artifact.bytes, {
      type: artifact.contentType,
      disposition: `attachment; filename="${artifact.fileName}"`,
      length: artifact.bytes.length,
    });
  }
}
