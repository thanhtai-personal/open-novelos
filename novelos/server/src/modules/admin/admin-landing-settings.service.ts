import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { UpsertLandingSettingsDto } from '@server/root/modules/admin/dto/upsert-landing-settings.dto';

type LandingSettingsRow = {
  landing_music_url: string | null;
  setting_key: string;
  updated_at: string;
  updated_by: string | null;
};

export type LandingSettings = {
  musicUrl: string | null;
};

@Injectable()
export class AdminLandingSettingsService {
  constructor(
    private readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async getPublicLandingSettings(): Promise<LandingSettings> {
    const row = await this.readLandingSettings();
    return { musicUrl: row?.landing_music_url ?? null };
  }

  async getAdminLandingSettings(request: Request): Promise<LandingSettings> {
    await this.auth.requireAdmin(request);
    const row = await this.readLandingSettings();
    return { musicUrl: row?.landing_music_url ?? null };
  }

  async updateLandingSettings(
    request: Request,
    dto: UpsertLandingSettingsDto,
  ): Promise<LandingSettings> {
    const actor = await this.auth.requireAdmin(request);
    const musicUrl = normalizeLandingMusicUrl(dto.musicUrl);
    try {
      const row = await this.authRepository.updateLandingSettings(
        actor.id,
        musicUrl,
      );
      return { musicUrl: row.landing_music_url };
    } catch {
      throw new BadRequestException(
        'Could not update SelfHosted landing settings',
      );
    }
  }

  private async readLandingSettings(): Promise<LandingSettingsRow | null> {
    return this.authRepository.getLandingSettings();
  }
}

function normalizeLandingMusicUrl(
  value: string | null | undefined,
): string | null {
  if (value == null || !value.trim()) return null;
  const normalized = value.trim();
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('invalid landing music URL');
    }
    return url.toString();
  } catch {
    throw new BadRequestException('LANDING_MUSIC_URL_INVALID');
  }
}
