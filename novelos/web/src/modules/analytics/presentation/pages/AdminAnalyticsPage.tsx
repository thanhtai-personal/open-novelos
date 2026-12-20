import { Activity, BarChart3, Bot, FolderKanban, RefreshCw, ScrollText, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAdminAnalytics } from '@/modules/analytics/presentation/hooks/useAdminAnalytics';
import { useWorkspaceAccount } from '@/modules/auth/presentation/hooks/useWorkspaceAccount';
import { WorkspaceShell } from '@/modules/studio/presentation/components/WorkspaceShell';
import { EditorialPageHeader } from '@/shared/presentation/EditorialPageHeader';
import { InlineNotice } from '@/shared/presentation/InlineNotice';
import { useUiLanguage } from '@/shared/i18n/ui-language';
import { LoadingView } from '@/shared/presentation/LoadingView';

const FUNNEL_LABELS: Record<string, [string, string]> = {
  landing: ['Trang giới thiệu', 'Landing'],
  sign_in: ['Đăng nhập', 'Sign in'],
  project: ['Mở / tạo dự án', 'Open / create project'],
  idea_outline: ['Ý tưởng / dàn ý', 'Idea / outline'],
  authoring: ['Mở sáng tác', 'Open authoring'],
  first_draft: ['Bản nháp đầu', 'First draft'],
  ready_settled: ['Sẵn sàng / Đã chốt', 'Ready / Settled'],
};

const FEATURE_LABELS: Record<string, [string, string]> = {
  timeline: ['Dòng thời gian', 'Timeline'],
  character_projection: ['Hình chiếu nhân vật', 'Character projections'],
  ai: ['AI', 'AI'],
  context_preparation: ['Chuẩn bị ngữ cảnh', 'Context preparation'],
  scene_planning: ['Lập cảnh / nhịp', 'Scene / beat planning'],
  rewrite: ['Viết lại', 'Rewrite'],
  semantic_audit: ['Kiểm tra ngữ nghĩa', 'Semantic audit'],
  style_audit: ['Kiểm tra phong cách', 'Style audit'],
};

export function AdminAnalyticsPage() {
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  const analytics = useAdminAnalytics(account.user.role === 'admin');
  const data = analytics.dashboard;

  return (
    <WorkspaceShell
      active="analytics"
      title={t('Thống kê NovelOS', 'NovelOS analytics')}
      description={t(
        'Dữ liệu hoạt động do NovelOS trực tiếp thu thập, chỉ dành cho quản trị viên.',
        'First-party product data available only to administrators.',
      )}
    >
      <EditorialPageHeader
        eyebrow={t('Quản trị · Thống kê', 'Admin · Analytics')}
        title={t('Thống kê NovelOS', 'NovelOS analytics')}
        description={t(
          'Đo hoạt động của thế giới truyện, hành trình sáng tác, AI và tỷ lệ quay lại mà không thu thập nội dung truyện hay API key.',
          'Measure story-world activity, authoring funnels, AI, and retention without collecting story content or API keys.',
        )}
        actions={<RangeControls analytics={analytics} />}
      />

      <InlineNotice show={Boolean(analytics.validationIssue)} tone="warning" visibleClassName="mt-5">
        {analytics.validationIssue === 'missing'
          ? t('Chọn đủ ngày bắt đầu và kết thúc để xem thống kê.', 'Select both start and end dates to load analytics.')
          : analytics.validationIssue === 'reverse'
            ? t('Ngày bắt đầu không được sau ngày kết thúc.', 'Start date must not be after end date.')
            : t('Khoảng ngày không hợp lệ.', 'The selected date range is invalid.')}
      </InlineNotice>
      <InlineNotice show={Boolean(analytics.error)} tone="error" visibleClassName="mt-5">{analytics.error}</InlineNotice>
      {analytics.showingPreviousRange ? (
        <div role="status" className="mt-4 rounded-lg border border-amber-400/25 bg-amber-400/5 p-4 text-sm text-amber-200">
          {t('Đang hiển thị số liệu từ khoảng thời gian đã tải trước đó. Khoảng mới chưa có dữ liệu được xác nhận.', 'Showing previously loaded analytics. The new date range has not returned verified data yet.')}
        </div>
      ) : null}
      {data ? (
        <p role="status" className="mt-4 text-xs leading-5 text-muted-foreground">
          {t('Khoảng dữ liệu được máy chủ trả về', 'Date range reported by server')}: <time>{data.range.from.slice(0, 10)}</time> — <time>{data.range.to.slice(0, 10)}</time>
          {analytics.loading ? <span className="ml-3">{t('Đang cập nhật…', 'Refreshing…')}</span> : null}
        </p>
      ) : null}

      {analytics.loading && !data ? (
        <LoadingView className="mt-6 min-h-72 rounded-xl border border-border bg-card/70" message={t('Đang tải thống kê…', 'Loading analytics…')} />
      ) : data ? (
        <div className="mt-6 grid gap-6">
          <section aria-label={t('Chỉ số tổng quan', 'Overview metrics')} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <MetricCard icon={<Users />} label={t('Người dùng hoạt động', 'Active users')} value={data.overview.activeUsers} />
            <MetricCard icon={<Users />} label={t('Người dùng mới', 'New users')} value={data.overview.newUsers} />
            <MetricCard icon={<FolderKanban />} label={t('Thế giới truyện hoạt động', 'Active story worlds')} value={data.overview.activeProjects} />
            <MetricCard icon={<FolderKanban />} label={t('Dự án mới', 'New projects')} value={data.overview.newProjects} />
            <MetricCard icon={<ScrollText />} label={t('Chương đã chốt', 'Settled chapters')} value={data.overview.chaptersSettled} />
            <MetricCard icon={<Bot />} label={t('Tác vụ AI hoàn tất', 'AI tasks completed')} value={data.overview.aiTasksCompleted} />
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.05fr_.95fr]">
            <DashboardPanel title={t('Hành trình kích hoạt · số lượt', 'Activation funnel · counts')}>
              <div className="grid gap-2">
                {data.activationFunnel.map((step, index) => {
                  const maximum = data.activationFunnel[0]?.value || 1;
                  const width = Math.max(4, (step.value / maximum) * 100);
                  const labels = FUNNEL_LABELS[step.key] ?? [step.key, step.key];
                  return (
                    <div key={step.key} className="grid grid-cols-[minmax(5rem,8rem)_minmax(0,1fr)_3rem] items-center gap-3 text-xs">
                      <span className="text-muted-foreground">{t(labels[0], labels[1])}</span>
                      <span className="h-7 overflow-hidden rounded bg-secondary/50">
                        <span className="block h-full rounded bg-jade/55" style={{ width: `${width}%` }} />
                      </span>
                      <strong className="text-right text-foreground">{step.value}</strong>
                      {index < data.activationFunnel.length - 1 ? <span className="col-start-2 h-2 w-px bg-border" /> : null}
                    </div>
                  );
                })}
              </div>
            </DashboardPanel>

            <DashboardPanel title={t('Chỉ số trọng tâm', 'North star')}>
              <div className="grid gap-3 sm:grid-cols-3">
                <CompactMetric label={t('Thế giới truyện hoạt động', 'Active story worlds')} value={data.northStar.weeklyActiveStoryWorlds} />
                <CompactMetric label={t('Chương đã chốt / thế giới', 'Settled / story world')} value={data.northStar.settledChaptersPerActiveStoryWorld} />
                <CompactMetric label={t('Giờ tới chương chốt đầu tiên', 'Hours to first settled')} value={data.northStar.medianHoursToFirstSettledChapter ?? '—'} />
              </div>
              <DailyBars rows={data.daily} />
            </DashboardPanel>
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <DashboardPanel title={t('Hoạt động của thế giới truyện', 'Story-world activity')}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Object.entries(data.storyWorldActivity).map(([key, value]) => (
                  <CompactMetric key={key} label={humanize(key)} value={value} />
                ))}
              </div>
            </DashboardPanel>
            <DashboardPanel title={t('Tỷ lệ quay lại có hoạt động ý nghĩa · %', 'Meaningful-activity retention · %')}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(['d1', 'd7', 'd30'] as const).map((key) => (
                  <CompactMetric key={key} label={key.toUpperCase()} value={`${data.retention[key].rate}%`} detail={`${data.retention[key].retainedUsers}/${data.retention[key].eligibleUsers}`} />
                ))}
              </div>
            </DashboardPanel>
          </section>

          <DashboardPanel title={t('Sử dụng AI · ms, token và %', 'AI usage · ms, tokens & %')}>
            <div className="max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" role="region" tabIndex={0} aria-label={t('Bảng thống kê AI', 'AI usage table')}>
              <table className="w-full min-w-[52rem] text-left text-xs">
                <thead className="text-muted-foreground"><tr><th className="px-3 py-2">{t('Nhà cung cấp', 'Provider')}</th><th className="px-3 py-2">{t('Dự án đã cấu hình', 'Configured projects')}</th><th className="px-3 py-2">{t('Đã bắt đầu', 'Started')}</th><th className="px-3 py-2">{t('Đã hoàn tất', 'Completed')}</th><th className="px-3 py-2">{t('Thất bại', 'Failed')}</th><th className="px-3 py-2">{t('Thành công', 'Success')}</th><th className="px-3 py-2">{t('Trung vị', 'Median')}</th><th className="px-3 py-2">{t('Token', 'Tokens')}</th><th className="px-3 py-2">{t('Đề xuất được chấp nhận', 'Proposal accepted')}</th></tr></thead>
                <tbody>{Object.entries(data.ai.providers).map(([provider, row]) => <tr key={provider} className="border-t border-border"><td className="px-3 py-3 font-medium text-foreground">{providerLabel(provider)}</td><td className="px-3 py-3">{row.configuredProjects}</td><td className="px-3 py-3">{row.tasksStarted}</td><td className="px-3 py-3">{row.tasksCompleted}</td><td className="px-3 py-3">{row.tasksFailed}</td><td className="px-3 py-3 text-jade">{row.completionRate}%</td><td className="px-3 py-3">{row.medianLatencyMs == null ? '—' : `${row.medianLatencyMs} ms`}</td><td className="px-3 py-3">{row.inputTokens + row.outputTokens}</td><td className="px-3 py-3">{row.proposalAcceptanceRate}%</td></tr>)}</tbody>
              </table>
            </div>
          </DashboardPanel>

          <DashboardPanel title={t('Mức độ dùng tính năng', 'Feature adoption')}>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {data.featureAdoption.map((row) => {
                const labels = FEATURE_LABELS[row.key] ?? [row.key, row.key];
                return <div key={row.key} className="rounded-lg border border-border bg-background/25 p-4"><div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{t(labels[0], labels[1])}</span><strong className="text-sm text-foreground">{row.adoptionRate}%</strong></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${row.adoptionRate}%` }} /></div><div className="mt-2 text-[11px] text-muted-foreground">{row.projectCount} {t('dự án', 'projects')}</div></div>;
              })}
            </div>
          </DashboardPanel>
        </div>
      ) : null}
    </WorkspaceShell>
  );
}

function RangeControls({ analytics }: { analytics: ReturnType<typeof useAdminAnalytics> }) {
  const { t } = useUiLanguage();
  const invalid = Boolean(analytics.validationIssue);
  return (
    <div className="flex max-w-full flex-wrap items-center justify-end gap-2" role="group" aria-label={t('Khoảng thời gian thống kê', 'Analytics date range')}>
      <label className="sr-only" htmlFor="analytics-range-preset">{t('Khoảng thời gian', 'Date range')}</label>
      <select id="analytics-range-preset" value={analytics.preset}
        onChange={(event) => analytics.setPreset(event.target.value === 'custom' ? 'custom' : Number(event.target.value) as 7 | 30 | 90)}
        className="xianxia-toolbar-control h-10 px-3 text-xs">
        <option value={7}>7 {t('ngày', 'days')}</option>
        <option value={30}>30 {t('ngày', 'days')}</option>
        <option value={90}>90 {t('ngày', 'days')}</option>
        <option value="custom">{t('Tùy chọn', 'Custom')}</option>
      </select>
      {analytics.preset === 'custom' ? (
        <>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t('Từ', 'From')}
            <input type="date" aria-label={t('Từ ngày', 'From date')}
              aria-invalid={invalid} max={analytics.to || undefined}
              value={analytics.from} onChange={(event) => analytics.setFrom(event.target.value)}
              className="xianxia-toolbar-control h-10 min-w-0 px-3 text-xs" />
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            {t('Đến', 'To')}
            <input type="date" aria-label={t('Đến ngày', 'To date')}
              aria-invalid={invalid} min={analytics.from || undefined}
              value={analytics.to} onChange={(event) => analytics.setTo(event.target.value)}
              className="xianxia-toolbar-control h-10 min-w-0 px-3 text-xs" />
          </label>
        </>
      ) : null}
      <button type="button" aria-label={t('Làm mới thống kê', 'Refresh analytics')}
        onClick={() => void analytics.load()}
        disabled={analytics.loading || Boolean(analytics.validationIssue)}
        className="xianxia-toolbar-control grid h-10 w-10 place-items-center disabled:cursor-not-allowed disabled:opacity-50">
        <RefreshCw className={`h-4 w-4 ${analytics.loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
      </button>
    </div>
  );
}

function MetricCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return <article className="rounded-xl border border-border bg-card/70 p-4"><div className="flex items-center justify-between text-muted-foreground"><span className="text-[11px] uppercase tracking-[.12em]">{label}</span><span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span></div><strong className="mt-4 block text-3xl font-semibold text-foreground">{value.toLocaleString()}</strong></article>;
}

function DashboardPanel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-border bg-card/70 p-5"><h2 className="mb-5 flex items-center gap-2 text-sm font-semibold text-foreground"><BarChart3 className="h-4 w-4 text-jade" />{title}</h2>{children}</section>;
}

function CompactMetric({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return <div className="rounded-lg border border-border bg-background/25 p-3"><div className="text-[11px] leading-4 text-muted-foreground">{label}</div><div className="mt-2 text-xl font-semibold text-foreground">{value}</div>{detail ? <div className="mt-1 text-[11px] text-muted-foreground">{detail}</div> : null}</div>;
}

function DailyBars({ rows }: { rows: Array<{ date: string; activeStoryWorlds: number; chaptersSettled: number; aiTasksCompleted: number }> }) {
  const { t } = useUiLanguage();
  const recent = rows.slice(-30);
  const maximum = Math.max(1, ...recent.map((row) => row.activeStoryWorlds));
  return <div className="mt-5"><div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[.1em] text-muted-foreground"><Activity className="h-3.5 w-3.5" />{t('Thế giới truyện hoạt động mỗi ngày', 'Active story worlds per day')}</div><div className="flex h-28 items-end gap-1 border-b border-border">{recent.map((row) => <div key={row.date} className="min-w-1 flex-1 rounded-t bg-jade/55" style={{ height: `${Math.max(3, (row.activeStoryWorlds / maximum) * 100)}%` }} title={`${row.date}: ${row.activeStoryWorlds}`} />)}</div></div>;
}

function providerLabel(value: string) { if (value === 'openai_api') return 'GPT API'; if (value === 'claude_api') return 'Claude API'; return 'GPTs'; }
function humanize(value: string) { return value.replace(/([A-Z])/g, ' $1').replace(/^./, (char) => char.toUpperCase()); }
