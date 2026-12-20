import { IsIn } from 'class-validator';

export const GITHUB_SYNC_DIRECTIONS = [
  'CLOUD_TO_GITHUB',
  'GITHUB_TO_CLOUD',
] as const;

export type GithubSyncDirection = (typeof GITHUB_SYNC_DIRECTIONS)[number];

export class RunGithubSyncDto {
  @IsIn(GITHUB_SYNC_DIRECTIONS)
  direction!: GithubSyncDirection;
}
