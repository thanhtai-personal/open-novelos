export type WorkspaceLocale = 'vi' | 'en';

const VI_WORKSPACE_COPY = {
  loading: 'NovelOS đang chuẩn bị không gian sáng tác…',
  working: 'NovelOS đang xử lý…',
  toolUnavailable: 'Host hiện tại không hỗ trợ thao tác workspace.',
  actionFailed: 'NovelOS chưa thể hoàn tất thao tác này. Hãy thử lại.',
  followUpUnavailable: 'Host hiện tại không hỗ trợ gửi yêu cầu tiếp theo.',
  systemLoadingTitle: 'Đang tải dữ liệu',
  systemLoadingMessage: 'NovelOS đang đọc trạng thái mới nhất.',
  systemEmptyTitle: 'Chưa có dữ liệu',
  systemEmptyMessage: 'Không có nội dung phù hợp trong ngữ cảnh hiện tại.',
  systemErrorTitle: 'Không tải được dữ liệu',
  systemErrorMessage: 'Hãy thử lại để đọc trạng thái mới nhất.',
  systemErrorAction: 'Thử lại',
  systemUnauthorizedTitle: 'Cần kết nối lại',
  systemUnauthorizedMessage:
    'Phiên kết nối đã hết hạn hoặc chưa có quyền truy cập.',
  systemUnauthorizedAction: 'Kết nối lại',
  systemUnsupportedTitle: 'Chưa được hỗ trợ',
  systemUnsupportedMessage:
    'Tác vụ này hiện cần thực hiện trong NovelOS Studio.',
  systemUnsupportedAction: 'Mở NovelOS Studio',
  statusRunning: 'Đang chạy',
  statusInterrupted: 'Có thể tiếp tục',
  statusCompleted: 'Hoàn tất',
  statusFailed: 'Chưa hoàn tất',
  statusCancelled: 'Đã dừng',
  statusUnknown: 'Chưa rõ trạng thái',
} as const;

export type WorkspaceCopyKey = keyof typeof VI_WORKSPACE_COPY;

const EN_WORKSPACE_COPY: Record<WorkspaceCopyKey, string> = {
  loading: 'NovelOS is preparing your writing workspace…',
  working: 'NovelOS is working…',
  toolUnavailable: 'This host does not support workspace actions.',
  actionFailed: 'NovelOS could not complete this action. Try again.',
  followUpUnavailable: 'This host does not support follow-up requests.',
  systemLoadingTitle: 'Loading data',
  systemLoadingMessage: 'NovelOS is reading the latest state.',
  systemEmptyTitle: 'No data yet',
  systemEmptyMessage: 'There is no matching content in the current context.',
  systemErrorTitle: 'Could not load data',
  systemErrorMessage: 'Try again to read the latest state.',
  systemErrorAction: 'Try again',
  systemUnauthorizedTitle: 'Reconnect required',
  systemUnauthorizedMessage: 'The connection expired or does not have access.',
  systemUnauthorizedAction: 'Reconnect',
  systemUnsupportedTitle: 'Not supported here',
  systemUnsupportedMessage: 'This action currently needs NovelOS Studio.',
  systemUnsupportedAction: 'Open NovelOS Studio',
  statusRunning: 'Running',
  statusInterrupted: 'Ready to resume',
  statusCompleted: 'Completed',
  statusFailed: 'Not completed',
  statusCancelled: 'Stopped',
  statusUnknown: 'Status unavailable',
};

export const AUTHOR_WORKSPACE_COPY = {
  vi: VI_WORKSPACE_COPY,
  en: EN_WORKSPACE_COPY,
} as const;

export function normalizeWorkspaceLocale(value: unknown): WorkspaceLocale {
  return typeof value === 'string' &&
    value.trim().toLowerCase().startsWith('en')
    ? 'en'
    : 'vi';
}

export function workspaceCopy(locale: unknown, key: WorkspaceCopyKey): string {
  return AUTHOR_WORKSPACE_COPY[normalizeWorkspaceLocale(locale)][key];
}
