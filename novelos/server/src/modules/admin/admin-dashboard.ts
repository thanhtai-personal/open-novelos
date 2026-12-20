// Aggregates admin dashboard metrics required by the MVP: revenue today/month,
// payment/transaction state, new content, upcoming releases, and top selling chapters.
export type AdminDashboardPaymentRow = {
  amount_money: number | string | null;
  created_at: string | null;
  status: string | null;
};

export type AdminDashboardUserRow = {
  created_at: string | null;
  id: string;
};

export type AdminDashboardChapterRow = {
  id: string;
  paid_publish_at: string | null;
  published_at: string | null;
  status: string | null;
  title: string | null;
};

export type AdminDashboardTransactionRow = {
  amount: number | string | null;
  chapter_id: string | null;
  status: string | null;
  type: string | null;
};

export type TopSellingChapter = {
  chapterId: string;
  purchases: number;
  creditSpent: number;
};

export function buildAdminDashboard(
  input: {
    chapters: AdminDashboardChapterRow[];
    payments: AdminDashboardPaymentRow[];
    transactions: AdminDashboardTransactionRow[];
    users: AdminDashboardUserRow[];
  },
  now = new Date(),
) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const nextWeek = new Date(now);
  nextWeek.setDate(now.getDate() + 7);

  const paidPayments = input.payments.filter((row) => row.status === 'paid');
  const paidRevenue = sumMoney(paidPayments);
  const paidRevenueToday = sumMoney(
    paidPayments.filter((row) => isAtOrAfter(row.created_at, startOfToday)),
  );
  const paidRevenueThisMonth = sumMoney(
    paidPayments.filter((row) => isAtOrAfter(row.created_at, startOfMonth)),
  );
  const newUsersToday = input.users.filter((row) =>
    isAtOrAfter(row.created_at, startOfToday),
  ).length;
  const newUsersThisMonth = input.users.filter((row) =>
    isAtOrAfter(row.created_at, startOfMonth),
  ).length;

  return {
    chapters: input.chapters.length,
    failedPayments: input.payments.filter((row) => row.status === 'failed')
      .length,
    failedTransactions: input.transactions.filter(
      (row) => row.status === 'failed',
    ).length,
    newChaptersThisWeek: input.chapters.filter((row) =>
      isBetween(row.published_at, startOfToday, nextWeek),
    ).length,
    newUsersThisMonth,
    newUsersToday,
    paidRevenue,
    paidRevenueThisMonth,
    paidRevenueToday,
    pendingPayments: input.payments.filter((row) =>
      ['pending', 'submitted'].includes(row.status ?? ''),
    ).length,
    publishedChapters: input.chapters.filter(
      (row) => row.status === 'published',
    ).length,
    topSellingChapters: buildTopSellingChapters(input.transactions),
    upcomingSchedule: input.chapters
      .filter((row) => isBetween(row.paid_publish_at, now, nextWeek))
      .sort((a, b) => sortIso(a.paid_publish_at, b.paid_publish_at))
      .slice(0, 10)
      .map((row) => ({
        chapterId: row.id,
        paidPublishAt: row.paid_publish_at,
        title: row.title,
      })),
    users: input.users.length,
  };
}

function buildTopSellingChapters(rows: AdminDashboardTransactionRow[]) {
  const grouped = new Map<string, TopSellingChapter>();
  for (const row of rows) {
    if (
      row.type !== 'unlock_chapter' ||
      row.status !== 'completed' ||
      !row.chapter_id
    ) {
      continue;
    }
    const current = grouped.get(row.chapter_id) ?? {
      chapterId: row.chapter_id,
      creditSpent: 0,
      purchases: 0,
    };
    current.purchases += 1;
    current.creditSpent += Math.abs(Number(row.amount ?? 0));
    grouped.set(row.chapter_id, current);
  }
  return [...grouped.values()]
    .sort((a, b) => b.purchases - a.purchases || b.creditSpent - a.creditSpent)
    .slice(0, 5);
}

function isAtOrAfter(value: string | null, boundary: Date) {
  return Boolean(value && new Date(value).getTime() >= boundary.getTime());
}

function isBetween(value: string | null, start: Date, end: Date) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return time >= start.getTime() && time <= end.getTime();
}

function sortIso(left: string | null, right: string | null) {
  return new Date(left ?? 0).getTime() - new Date(right ?? 0).getTime();
}

function sumMoney(rows: AdminDashboardPaymentRow[]) {
  return rows.reduce((sum, row) => sum + Number(row.amount_money ?? 0), 0);
}
