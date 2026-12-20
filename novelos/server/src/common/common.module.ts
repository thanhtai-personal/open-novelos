import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';

@Global()
@Module({
  providers: [AppConfigService, SupabaseService, PostgresService],
  exports: [AppConfigService, SupabaseService, PostgresService],
})
export class CommonModule {}
