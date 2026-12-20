export type ChapterRefundRequest = {
  chapterId: string;
  note?: string;
};

export function buildChapterRefundRpcParams(
  actorId: string,
  request: ChapterRefundRequest,
) {
  return {
    p_actor_id: actorId,
    p_chapter_id: request.chapterId,
    p_note: request.note?.trim() || null,
  };
}
