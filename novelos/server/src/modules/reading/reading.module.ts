import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { ReadingController } from '@server/root/modules/reading/reading.controller';
import { ReadingService } from '@server/root/modules/reading/reading.service';

@Module({
  imports: [AuthModule],
  controllers: [ReadingController],
  providers: [ReadingService],
})
export class ReadingModule {}
