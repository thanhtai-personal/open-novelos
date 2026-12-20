import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';

type MotifRow = {
  id: string;
  project_id: string | null;
  owner_user_id: string | null;
  resource_scope: 'GLOBAL' | 'AUTHOR' | 'PROJECT';
  name: string;
  summary: string;
  description_md: string;
  category: string;
  status: string;
  tags: string[];
  usage_count: number;
  last_used_at: string | null;
  overuse_warning_threshold: number;
  source_ref: string | null;
  updated_at: string;
};

type StyleRow = {
  id: string;
  project_id: string | null;
  owner_user_id: string | null;
  resource_scope: 'GLOBAL' | 'AUTHOR' | 'PROJECT';
  name: string;
  summary: string;
  instruction_md: string;
  resource_kind: string;
  status: string;
  tags: string[];
  source_ref: string | null;
  updated_at: string;
};

type UsageRow = {
  resource_id: string;
  approved_at: string | null;
  created_at: string;
};
type UsageSummary = {
  usageCount: number;
  approvedUsageCount: number;
  lastUsedAt: string | null;
};

@Injectable()
export class AdminCreativeResourcesService {
  constructor(
    private readonly auth: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listMotifs(request: Request) {
    await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_motifs')
      .select(
        'id,project_id,owner_user_id,resource_scope,name,summary,description_md,category,status,tags,usage_count,last_used_at,overuse_warning_threshold,source_ref,updated_at',
      )
      .is('project_id', null)
      .is('owner_user_id', null)
      .is('sync_deleted_at', null)
      .neq('status', 'ARCHIVED')
      .order('updated_at', { ascending: false })
      .limit(500)
      .returns<MotifRow[]>();
    if (error) throw new BadRequestException(error.message);
    const rows = data ?? [];
    const usage = await this.usageSummary(
      'MOTIF',
      rows.map((row) => row.id),
    );
    return rows.map((row) =>
      this.mapMotif(
        row,
        usage.get(row.id) ?? {
          usageCount: 0,
          approvedUsageCount: row.usage_count,
          lastUsedAt: row.last_used_at,
        },
      ),
    );
  }

  async listStyles(request: Request) {
    await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_styles')
      .select(
        'id,project_id,owner_user_id,resource_scope,name,summary,instruction_md,resource_kind,status,tags,source_ref,updated_at',
      )
      .is('project_id', null)
      .is('owner_user_id', null)
      .is('sync_deleted_at', null)
      .neq('status', 'ARCHIVED')
      .order('updated_at', { ascending: false })
      .limit(500)
      .returns<StyleRow[]>();
    if (error) throw new BadRequestException(error.message);
    const rows = data ?? [];
    const usage = await this.usageSummary(
      'STYLE',
      rows.map((row) => row.id),
    );
    return rows.map((row) =>
      this.mapStyle(
        row,
        usage.get(row.id) ?? {
          usageCount: 0,
          approvedUsageCount: 0,
          lastUsedAt: null,
        },
      ),
    );
  }

  async archiveMotif(request: Request, id: string) {
    const actor = await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const now = new Date().toISOString();
    const { data, error } = await client
      .from('story_motifs')
      .update({ status: 'ARCHIVED', sync_deleted_at: now })
      .eq('id', id)
      .is('project_id', null)
      .is('owner_user_id', null)
      .neq('status', 'ARCHIVED')
      .select(
        'id,project_id,owner_user_id,resource_scope,name,summary,description_md,category,status,tags,usage_count,last_used_at,overuse_warning_threshold,source_ref,updated_at',
      )
      .maybeSingle<MotifRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Global motif was not found');
    await this.audit(actor.id, 'admin_story_motif.archive', data.id);
    return this.mapMotif(data, {
      usageCount: data.usage_count,
      approvedUsageCount: data.usage_count,
      lastUsedAt: data.last_used_at,
    });
  }

  async archiveStyle(request: Request, id: string) {
    const actor = await this.auth.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const now = new Date().toISOString();
    const { data, error } = await client
      .from('story_styles')
      .update({ status: 'ARCHIVED', sync_deleted_at: now })
      .eq('id', id)
      .is('project_id', null)
      .is('owner_user_id', null)
      .neq('status', 'ARCHIVED')
      .select(
        'id,project_id,owner_user_id,resource_scope,name,summary,instruction_md,resource_kind,status,tags,source_ref,updated_at',
      )
      .maybeSingle<StyleRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Global style was not found');
    await this.audit(actor.id, 'admin_story_style.archive', data.id);
    return this.mapStyle(data, {
      usageCount: 0,
      approvedUsageCount: 0,
      lastUsedAt: null,
    });
  }

  private async usageSummary(
    type: 'MOTIF' | 'STYLE',
    ids: string[],
  ): Promise<Map<string, UsageSummary>> {
    const summary = new Map<string, UsageSummary>();
    if (!ids.length) return summary;
    const client = this.supabase.createServiceRoleClient();
    const pageSize = 500;
    for (let idOffset = 0; idOffset < ids.length; idOffset += 100) {
      const idPage = ids.slice(idOffset, idOffset + 100);
      for (let rowOffset = 0; ; rowOffset += pageSize) {
        const { data, error } = await client
          .from('story_resource_usage')
          .select('resource_id,approved_at,created_at')
          .eq('resource_type', type)
          .in('resource_id', idPage)
          .order('id', { ascending: true })
          .range(rowOffset, rowOffset + pageSize - 1)
          .returns<UsageRow[]>();
        if (error) throw new BadRequestException(error.message);
        const rows = data ?? [];
        for (const row of rows) {
          const current = summary.get(row.resource_id) ?? {
            usageCount: 0,
            approvedUsageCount: 0,
            lastUsedAt: null,
          };
          current.usageCount += 1;
          if (row.approved_at) current.approvedUsageCount += 1;
          if (!current.lastUsedAt || row.created_at > current.lastUsedAt) {
            current.lastUsedAt = row.created_at;
          }
          summary.set(row.resource_id, current);
        }
        if (rows.length < pageSize) break;
      }
    }
    return summary;
  }

  private mapMotif(row: MotifRow, usage: UsageSummary) {
    return {
      id: row.id,
      type: 'MOTIF' as const,
      resourceScope: row.resource_scope,
      projectId: null,
      project: null,
      name: row.name,
      summary: row.summary,
      descriptionMd: row.description_md,
      category: row.category,
      status: row.status,
      tags: row.tags,
      usageCount: usage.usageCount,
      approvedUsageCount: usage.approvedUsageCount,
      lastUsedAt: usage.lastUsedAt,
      overuseUsageCount: row.usage_count,
      overuseWarningThreshold: row.overuse_warning_threshold,
      sourceRef: row.source_ref,
      updatedAt: row.updated_at,
    };
  }

  private mapStyle(row: StyleRow, usage: UsageSummary) {
    return {
      id: row.id,
      type: 'STYLE' as const,
      resourceScope: row.resource_scope,
      projectId: null,
      project: null,
      name: row.name,
      summary: row.summary,
      descriptionMd: row.instruction_md,
      category: row.resource_kind,
      status: row.status,
      tags: row.tags,
      usageCount: usage.usageCount,
      approvedUsageCount: usage.approvedUsageCount,
      lastUsedAt: usage.lastUsedAt,
      sourceRef: row.source_ref,
      updatedAt: row.updated_at,
    };
  }

  private async audit(actorId: string, action: string, entityId: string) {
    const metadata = { resourceScope: 'GLOBAL' };
    try {
      await this.authRepository.recordAuditLog(
        actorId,
        action,
        'story_resource',
        entityId,
        metadata,
        { projectId: null },
      );
    } catch {
      throw new BadRequestException(
        'Could not record creative resource audit event',
      );
    }
    return;
  }
}
