import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import {
  buildAnalyticsDashboard,
  type AnalyticsEventRow,
} from '@server/root/modules/analytics/analytics-dashboard';
import { normalizeAnalyticsEvent } from '@server/root/modules/analytics/analytics-event-policy';
import type { AnalyticsDashboardQueryDto } from '@server/root/modules/analytics/dto/analytics-dashboard-query.dto';
import type { TrackAnalyticsEventDto } from '@server/root/modules/analytics/dto/track-analytics-event.dto';

const ANALYTICS_FIELDS =
  'event_name,user_id,anonymous_id,session_id,project_id,chapter_id,properties,occurred_at';
const PAGE_SIZE = 1000;
const MAX_DASHBOARD_EVENTS = 50_000;

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly supabase: SupabaseService,
    private readonly authRepository: AuthRepository,
  ) {}

  async track(request: Request, dto: TrackAnalyticsEventDto) {
    if (!this.config.analyticsEnabled) {
      return { accepted: false, reason: 'ANALYTICS_DISABLED' } as const;
    }

    const user = await this.auth.maybeUser(request);
    let event;
    try {
      event = normalizeAnalyticsEvent(dto, {
        now: new Date(),
        userId: user?.id ?? null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'ANALYTICS_INVALID';
      if (message === 'ANALYTICS_AUTH_REQUIRED') {
        throw new UnauthorizedException(message);
      }
      throw new BadRequestException(message);
    }

    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('analytics_events').insert(event);
    if (error) {
      throw new ServiceUnavailableException('ANALYTICS_WRITE_FAILED');
    }
    return { accepted: true } as const;
  }

  async dashboard(request: Request, query: AnalyticsDashboardQueryDto) {
    await this.auth.requireAdmin(request);
    const range = resolveRange(query, new Date());
    const [rows, newUsers] = await Promise.all([
      this.listEvents(range),
      this.countNewUsers(range),
    ]);
    const dashboard = buildAnalyticsDashboard(rows, range);
    dashboard.overview.newUsers = newUsers;
    return dashboard;
  }

  private async countNewUsers(range: { from: Date; to: Date }) {
    try {
      return await this.authRepository.countUsersCreatedBetween(
        range.from,
        range.to,
      );
    } catch {
      throw new ServiceUnavailableException('ANALYTICS_READ_FAILED');
    }
  }

  private async listEvents(range: { from: Date; to: Date }) {
    const client = this.supabase.createServiceRoleClient();
    const rows: AnalyticsEventRow[] = [];
    for (let offset = 0; offset < MAX_DASHBOARD_EVENTS; offset += PAGE_SIZE) {
      const { data, error } = await client
        .from('analytics_events')
        .select(ANALYTICS_FIELDS)
        .gte('occurred_at', range.from.toISOString())
        .lte('occurred_at', range.to.toISOString())
        .order('occurred_at', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)
        .returns<AnalyticsEventRow[]>();
      if (error) throw new BadRequestException('ANALYTICS_READ_FAILED');
      const page = data ?? [];
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return rows;
  }
}

export function resolveRange(
  query: AnalyticsDashboardQueryDto,
  now: Date,
): { from: Date; to: Date } {
  if (query.from || query.to) {
    if (!query.from || !query.to) {
      throw new BadRequestException('ANALYTICS_CUSTOM_RANGE_INCOMPLETE');
    }
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (from >= to || to.getTime() - from.getTime() > 366 * 86_400_000) {
      throw new BadRequestException('ANALYTICS_RANGE_INVALID');
    }
    return { from, to };
  }

  const days = query.days ?? 30;
  const to = new Date(now);
  const from = new Date(to.getTime() - (days - 1) * 86_400_000);
  from.setUTCHours(0, 0, 0, 0);
  return { from, to };
}
