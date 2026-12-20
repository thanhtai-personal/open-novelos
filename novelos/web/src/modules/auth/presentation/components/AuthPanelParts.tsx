import type { AuthErrorCode } from "@/modules/auth/domain/auth-form-policy.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Translate = (vi: string, en: string) => string;

export function UserAvatar({
  name,
  image,
}: {
  name: string;
  image: string | null;
}) {
  return image ? (
    <img
      src={image}
      alt=""
      loading="lazy"
      className="h-12 w-12 rounded-full border border-white/10 object-cover"
    />
  ) : (
    <div className="grid h-12 w-12 place-items-center rounded-full border border-indigo-300/30 bg-indigo-400/10 font-semibold text-indigo-100">
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function authErrorMessage(code: AuthErrorCode, t: Translate) {
  const messages: Record<AuthErrorCode, [string, string]> = {
    INVALID_CREDENTIALS: [
      "Tên đăng nhập hoặc mật khẩu không đúng.",
      "Username or password is incorrect.",
    ],
    AUTH_RATE_LIMITED: [
      "Đã thử đăng nhập quá nhiều lần. Vui lòng chờ rồi thử lại.",
      "Too many sign-in attempts. Please wait before trying again.",
    ],
    ACCOUNT_LOCKED: [
      "Tài khoản đang bị khóa. Hãy liên hệ quản trị viên.",
      "This account is locked. Contact an administrator.",
    ],
    NETWORK_ERROR: [
      "Không thể kết nối NovelOS Server. Hãy kiểm tra mạng và thử lại.",
      "Could not reach NovelOS Server. Check your connection and try again.",
    ],
    ACCOUNT_EXISTS: [
      "Email này đã có tài khoản.",
      "An account already exists for this email.",
    ],
    GOOGLE_NOT_CONFIGURED: [
      "Google login chưa được cấu hình cho môi trường này.",
      "Google login is not configured for this environment.",
    ],
    OAUTH_FAILED: [
      "Google login không hoàn tất. Hãy thử lại.",
      "Google login could not be completed. Try again.",
    ],
    AUTHOR_ACCESS_REQUIRED: [
      "Tài khoản độc giả chưa được vào Studio. Yêu cầu cấp quyền tác giả đã được gửi tới quản trị viên.",
      "Reader accounts cannot enter Studio. An author access request was sent to an administrator.",
    ],
    AUTH_FAILED: [
      "Không thể hoàn tất đăng nhập. Hãy thử lại.",
      "Authentication could not be completed. Try again.",
    ],
  };
  return t(...messages[code]);
}
