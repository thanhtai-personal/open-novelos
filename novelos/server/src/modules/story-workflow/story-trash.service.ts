import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { PurgeStoryTrashDto } from '@server/root/modules/story-workflow/dto/purge-story-trash.dto';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryTrashDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-trash.data-access';
import { resolveTrashRetentionDays } from '@server/root/modules/story-workflow/story-trash.policy';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StoryTrashService {
  private readonly retentionDays = resolveTrashRetentionDays();

  constructor(
    private readonly auth: AuthService,
    private readonly projects: StoryProjectDataAccess,
    private readonly trash: StoryTrashDataAccess,
  ) {}

  async scan(request: Request, projectId: string) {
    const actor = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      actor.id,
      projectId,
      actor.role === 'admin',
    );
    const entries = await this.trash.list(project.id);
    const now = Date.now();
    return {
      retentionDays: this.retentionDays,
      total: entries.length,
      eligible: entries.filter((entry) => this.isEligible(entry.deletedAt, now))
        .length,
      entries: entries.map((entry) => ({
        ...entry,
        purgeEligibleAt: this.purgeEligibleAt(entry.deletedAt),
        eligible: this.isEligible(entry.deletedAt, now),
      })),
    };
  }

  async purge(request: Request, projectId: string, dto: PurgeStoryTrashDto) {
    const actor = await this.auth.requireAdmin(request);
    const project = await this.projects.resolveForUser(
      actor.id,
      projectId,
      true,
    );
    if (!dto.confirm) {
      throw new ForbiddenException('Trash purge requires confirm=true');
    }
    const entries = await this.trash.list(project.id);
    const now = Date.now();
    const eligible = entries
      .filter((entry) => this.isEligible(entry.deletedAt, now))
      .slice(0, dto.limit ?? 100);
    const purged = await this.trash.purge(project.id, eligible);
    const eligibleCount = entries.filter((entry) =>
      this.isEligible(entry.deletedAt, now),
    ).length;
    return {
      purged,
      requested: eligible.length,
      retentionDays: this.retentionDays,
      remainingEligible: Math.max(0, eligibleCount - purged),
    };
  }

  private purgeEligibleAt(deletedAt: string) {
    return new Date(
      new Date(deletedAt).getTime() + this.retentionDays * DAY_MS,
    ).toISOString();
  }

  private isEligible(deletedAt: string, now: number) {
    return now - new Date(deletedAt).getTime() >= this.retentionDays * DAY_MS;
  }
}
