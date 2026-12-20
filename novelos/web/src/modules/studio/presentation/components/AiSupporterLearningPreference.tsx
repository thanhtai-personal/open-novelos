import { BookOpenText, Loader2 } from 'lucide-react';
import { useAiSupporterLearningPreference } from '@/modules/studio/presentation/hooks/useAiSupporterLearningPreference';
import { useUiLanguage } from '@/shared/i18n/ui-language';

export function AiSupporterLearningPreference({ projectId, localProjectId }: { projectId: string; localProjectId: string }) {
  const { t } = useUiLanguage();
  const preference = useAiSupporterLearningPreference(projectId, localProjectId);
  const { enabled, loading, saving, error, saved, outboxWarning } = preference;

  return (
    <section className="rounded-xl border border-border/80 bg-card/70 p-4 sm:p-5" aria-labelledby="ai-supporter-learning-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-300/15 bg-emerald-300/5 text-emerald-200"><BookOpenText className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h2 id="ai-supporter-learning-title" className="text-sm font-semibold text-slate-100">
              {t('Sử dụng dữ liệu truyện của bạn để tăng cường khả năng cho AI supporter', 'Use your story data to improve the AI supporter')}
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">
              {t('Khi bật, các lần bạn yêu cầu AI chỉnh sửa và dữ liệu phản hồi tương ứng của dự án cloud này có thể được đưa vào quy trình học hỏi hệ thống NovelOS. Admin có quyền truy cập dữ liệu đó để tổng hợp kỹ năng dùng chung; nội dung gửi cho AI tổng hợp tuân theo cấu hình nhà cung cấp của lần chạy.', 'When enabled, your AI revision requests and related feedback from this cloud project may enter NovelOS system-learning. Admins can access that evidence to synthesize shared skills; evidence sent to an AI provider follows the provider configured for that synthesis run.')}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-slate-500">
              {t('Tắt sẽ ngăn ghi nhận và sử dụng dữ liệu dự án này cho các lần học mới. Việc này không ảnh hưởng các yêu cầu AI thông thường trong dự án và không tự xóa skill đã phát hành hoặc dữ liệu học đã xử lý trước đó.', 'Turning this off prevents new captures and learning use for this project. It does not affect normal AI requests in the project or automatically remove previously published skills or already-processed learning data.')}
            </p>
          </div>
        </div>
        <label className={`inline-flex shrink-0 items-center gap-3 ${loading || saving ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
          <span className="text-xs font-medium text-slate-300">{loading ? t('Đang tải…', 'Loading…') : enabled ? t('Đang bật', 'On') : t('Đang tắt', 'Off')}</span>
          <input
            type="checkbox"
            role="switch"
            aria-label={t('Sử dụng dữ liệu truyện của bạn để tăng cường khả năng cho AI supporter', 'Use your story data to improve the AI supporter')}
            checked={enabled}
            disabled={loading || saving}
            onChange={(event) => void preference.toggle(event.currentTarget.checked)}
            className="peer sr-only"
          />
          <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-700 transition-colors peer-checked:bg-emerald-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-300 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
          {saving && <Loader2 className="h-4 w-4 animate-spin text-emerald-200" aria-hidden="true" />}
        </label>
      </div>
      {loading && <p className="mt-3 text-xs text-slate-500">{t('Đang tải tùy chọn…', 'Loading preference…')}</p>}
      {error && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}
      {saved && <p role="status" className="mt-3 text-xs text-emerald-200">{t('Đã lưu tùy chọn.', 'Preference saved.')}</p>}
      {outboxWarning && <p role="alert" className="mt-3 text-xs text-amber-300">{t('Tùy chọn cloud đã tắt nhưng không dọn được hàng đợi học cục bộ. Hãy thử lại trước khi bật lại.', 'Cloud learning is off, but the local learning queue could not be cleared. Retry before turning learning back on.')}</p>}
    </section>
  );
}
