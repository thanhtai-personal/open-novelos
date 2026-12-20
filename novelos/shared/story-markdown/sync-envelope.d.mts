export type NovelOsSyncEnvelope = {
  syncId: string;
  title: string;
  status: string;
  subtype: string;
  naturalHash: string;
};
export function readNovelOsSyncEnvelope(content: string): Omit<NovelOsSyncEnvelope, 'syncId'> | null;
export function upsertNovelOsSyncEnvelope(content: string, envelope: NovelOsSyncEnvelope): string;
export function stripNovelOsSyncEnvelope(content: string): string;
