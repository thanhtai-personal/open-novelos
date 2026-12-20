import { Module } from '@nestjs/common';
import { CopyrightController } from '@server/root/modules/copyright/copyright.controller';
import { CopyrightService } from '@server/root/modules/copyright/copyright.service';

@Module({
  controllers: [CopyrightController],
  providers: [CopyrightService],
})
export class CopyrightModule {}
