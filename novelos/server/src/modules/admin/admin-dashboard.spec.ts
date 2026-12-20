import { buildAdminDashboard } from '@server/root/modules/admin/admin-dashboard';

describe('buildAdminDashboard', () => {
  it('summarizes revenue, users, payment state, schedule, and top chapters', () => {
    const dashboard = buildAdminDashboard(
      {
        chapters: [
          {
            id: 'chapter-1',
            paid_publish_at: '2026-07-16T00:00:00.000Z',
            published_at: '2026-07-14T08:00:00.000Z',
            status: 'published',
            title: 'Chương 1',
          },
          {
            id: 'chapter-2',
            paid_publish_at: '2026-08-01T00:00:00.000Z',
            published_at: null,
            status: 'scheduled',
            title: 'Chương 2',
          },
        ],
        payments: [
          {
            amount_money: 10000,
            created_at: '2026-07-14T04:00:00.000Z',
            status: 'paid',
          },
          {
            amount_money: '30000',
            created_at: '2026-07-02T04:00:00.000Z',
            status: 'paid',
          },
          {
            amount_money: 50000,
            created_at: '2026-07-14T05:00:00.000Z',
            status: 'pending',
          },
          {
            amount_money: 70000,
            created_at: '2026-07-14T05:30:00.000Z',
            status: 'submitted',
          },
          {
            amount_money: 50000,
            created_at: '2026-07-14T06:00:00.000Z',
            status: 'failed',
          },
        ],
        transactions: [
          {
            amount: -12,
            chapter_id: 'chapter-1',
            status: 'completed',
            type: 'unlock_chapter',
          },
          {
            amount: -12,
            chapter_id: 'chapter-1',
            status: 'completed',
            type: 'unlock_chapter',
          },
          {
            amount: -20,
            chapter_id: 'chapter-2',
            status: 'completed',
            type: 'unlock_chapter',
          },
          {
            amount: 100,
            chapter_id: null,
            status: 'completed',
            type: 'top_up',
          },
          {
            amount: -12,
            chapter_id: 'chapter-3',
            status: 'failed',
            type: 'unlock_chapter',
          },
        ],
        users: [
          { created_at: '2026-07-14T01:00:00.000Z', id: 'user-1' },
          { created_at: '2026-07-01T01:00:00.000Z', id: 'user-2' },
        ],
      },
      new Date('2026-07-14T12:00:00.000Z'),
    );

    expect(dashboard).toMatchObject({
      chapters: 2,
      failedPayments: 1,
      failedTransactions: 1,
      newChaptersThisWeek: 1,
      newUsersThisMonth: 2,
      newUsersToday: 1,
      paidRevenue: 40000,
      paidRevenueThisMonth: 40000,
      paidRevenueToday: 10000,
      pendingPayments: 2,
      publishedChapters: 1,
      users: 2,
    });
    expect(dashboard.topSellingChapters).toEqual([
      { chapterId: 'chapter-1', creditSpent: 24, purchases: 2 },
      { chapterId: 'chapter-2', creditSpent: 20, purchases: 1 },
    ]);
    expect(dashboard.upcomingSchedule).toEqual([
      {
        chapterId: 'chapter-1',
        paidPublishAt: '2026-07-16T00:00:00.000Z',
        title: 'Chương 1',
      },
    ]);
  });
});
