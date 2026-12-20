import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AdminSkillQueryDto } from '@server/root/modules/admin/dto/admin-skill-query.dto';
import { AdminSkillsDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-skills.data-access';
import { mapAdminSkill } from '@server/root/modules/admin/admin-skills.service';

@Injectable()
export class SkillLibraryService {
  constructor(
    private readonly auth: AuthService,
    private readonly data: AdminSkillsDataAccess,
  ) {}

  async list(request: Request, filters: AdminSkillQueryDto) {
    const actor = await this.auth.requireAuthor(request);
    const scopedOwnerId = actor.role === 'admin' ? undefined : actor.id;
    return (await this.data.list(filters, scopedOwnerId)).map(mapAdminSkill);
  }

  async detail(request: Request, skillId: string) {
    const actor = await this.auth.requireAuthor(request);
    const scopedOwnerId = actor.role === 'admin' ? undefined : actor.id;
    const detail = await this.data.getDetail(skillId, scopedOwnerId);
    return {
      skill: mapAdminSkill(detail.skill),
      versions: detail.versions.map(mapAdminSkill),
      credential: detail.credential
        ? {
            id: detail.credential.id,
            label: detail.credential.label,
            openId: detail.credential.open_id,
            tokenPrefix: detail.credential.token_prefix,
          }
        : null,
      promotionNotes: detail.promotionNotes ?? [],
      systemCollision: detail.systemCollision
        ? {
            id: detail.systemCollision.id,
            version: detail.systemCollision.version,
            sourceRef: detail.systemCollision.source_ref,
          }
        : null,
    };
  }

  async archive(request: Request, skillId: string) {
    const actor = await this.auth.requireAuthor(request);
    const scopedOwnerId = actor.role === 'admin' ? undefined : actor.id;
    await this.data.getDetail(skillId, scopedOwnerId);
    const row = await this.data.archive(skillId);
    await this.data.audit(actor.id, 'author_project_skill.archive', row, {});
    return mapAdminSkill(row);
  }
}
