import { Injectable } from '@nestjs/common';
import {
  createClient,
  type PostgrestError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { PostgresService } from '@server/root/common/postgres/postgres.service';
import {
  PostgrestCompatClient,
  withCompatTables,
} from '@server/root/common/postgres/postgrest-compat.client';

type GenericSupabaseClient = SupabaseClient;

@Injectable()
export class SupabaseService {
  private compatClient: PostgrestCompatClient | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly postgres: PostgresService,
  ) {}

  private assertRequiredSupabaseEnv(): void {
    this.config.assertRequiredSupabaseEnv();
  }

  createAnonClient(): GenericSupabaseClient {
    this.assertRequiredSupabaseEnv();
    return createClient(
      this.config.supabaseUrl!,
      this.config.supabaseAnonKey!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    ) as GenericSupabaseClient;
  }

  /**
   * Application data (from/rpc) is always served from SelfHosted PostgreSQL; every other
   * member (auth admin, storage) is lazily delegated to the real Supabase client.
   */
  createServiceRoleClient(): GenericSupabaseClient {
    this.compatClient ??= new PostgrestCompatClient(this.postgres.compatPool);
    return withCompatTables(this.compatClient, () =>
      this.createSupabaseServiceRoleClient(),
    ) as unknown as GenericSupabaseClient;
  }

  private createSupabaseServiceRoleClient(): GenericSupabaseClient {
    this.assertRequiredSupabaseEnv();
    return createClient(
      this.config.supabaseUrl!,
      this.config.supabaseServiceRoleKey!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    ) as GenericSupabaseClient;
  }

  createClientWithToken(token: string): GenericSupabaseClient {
    this.assertRequiredSupabaseEnv();
    return createClient(
      this.config.supabaseUrl!,
      this.config.supabaseAnonKey!,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    ) as GenericSupabaseClient;
  }

  isSkippableProfileQueryError(error: PostgrestError | null): boolean {
    if (!error) return false;
    const code = (error.code ?? '').toUpperCase();
    return code === '42P01' || code === '42703' || code.startsWith('PGRST2');
  }
}
