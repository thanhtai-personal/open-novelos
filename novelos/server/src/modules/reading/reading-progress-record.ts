import type { UpsertReadingProgressDto } from '@server/root/modules/reading/dto/upsert-reading-progress.dto';

export type ReadingProgressRow = {
  id: string;
  story_slug: string;
  chapter_slug: string;
  chapter_number: number;
  chapter_title: string;
  chapter_id: string | null;
  scroll_position: number | string | null;
  completed: boolean | null;
  read_seconds: number | null;
  read_at: string | null;
  device_label: string | null;
  updated_at: string;
};

export const READING_PROGRESS_SELECT =
  'id,story_slug,chapter_slug,chapter_number,chapter_title,chapter_id,scroll_position,completed,read_seconds,read_at,device_label,updated_at';

export function buildReadingProgressPayload(
  dto: UpsertReadingProgressDto,
  userId: string,
  updatedAt: string,
) {
  return {
    user_id: userId,
    story_slug: dto.storySlug,
    chapter_slug: dto.chapterSlug,
    chapter_number: dto.chapterNumber,
    chapter_title: dto.chapterTitle,
    chapter_id: dto.chapterId ?? null,
    scroll_position: dto.scrollPosition ?? 0,
    completed: dto.completed ?? false,
    read_seconds: dto.readSeconds ?? 0,
    read_at: dto.readAt ?? updatedAt,
    device_label: dto.deviceLabel?.trim() || null,
    updated_at: updatedAt,
  };
}

export function mapReadingProgressRow(row: ReadingProgressRow) {
  return {
    id: row.id,
    storySlug: row.story_slug,
    chapterSlug: row.chapter_slug,
    chapterNumber: row.chapter_number,
    chapterTitle: row.chapter_title,
    chapterId: row.chapter_id,
    scrollPosition: Number(row.scroll_position ?? 0),
    completed: Boolean(row.completed),
    readSeconds: Number(row.read_seconds ?? 0),
    readAt: row.read_at,
    deviceLabel: row.device_label,
    updatedAt: row.updated_at,
  };
}
