import { buildChapterRefundRpcParams } from '@server/root/modules/admin/admin-chapter-refund';

describe('admin chapter refund helpers', () => {
  it('builds stable RPC params for chapter refunds', () => {
    const request = {
      chapterId: 'fe02f3b7-1b7d-52cf-bfa8-58c26d9315b4',
      note: '  Chương gỡ vì lỗi nội dung  ',
    };

    expect(buildChapterRefundRpcParams('admin-id', request)).toEqual({
      p_actor_id: 'admin-id',
      p_chapter_id: 'fe02f3b7-1b7d-52cf-bfa8-58c26d9315b4',
      p_note: 'Chương gỡ vì lỗi nội dung',
    });
  });
});
