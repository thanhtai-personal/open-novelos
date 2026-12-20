import { IsIn } from 'class-validator';

export const NOTION_SYNC_DIRECTIONS = [
  'CLOUD_TO_NOTION',
  'NOTION_TO_CLOUD',
] as const;

export type NotionSyncDirection = (typeof NOTION_SYNC_DIRECTIONS)[number];

export class RunNotionSyncDto {
  @IsIn(NOTION_SYNC_DIRECTIONS)
  direction!: NotionSyncDirection;
}
