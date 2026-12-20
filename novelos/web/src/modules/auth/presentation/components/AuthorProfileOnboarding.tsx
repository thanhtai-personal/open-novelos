import { Loader2, Sparkles } from "lucide-react";
import type {
  AuthUser,
  UpdateProfileInput,
} from "@/modules/auth/domain/auth.types";
import { useAuthorProfileOnboarding } from "@/modules/auth/presentation/hooks/useAuthorProfileOnboarding";
import { ProfileImagePicker } from "@/modules/auth/presentation/components/ProfileImagePicker";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AuthorProfileOnboarding({
  user,
  updateProfile,
  uploadProfileImage,
}: {
  user: AuthUser;
  updateProfile: (input: UpdateProfileInput) => Promise<AuthUser>;
  uploadProfileImage: (file: File) => Promise<AuthUser>;
}) {
  const { t } = useUiLanguage();
  const {
    daoName,
    setDaoName,
    selectedFile,
    setSelectedFile,
    saving,
    error,
    setError,
    finishOnboarding,
  } = useAuthorProfileOnboarding({ user, updateProfile, uploadProfileImage });

  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <section className="xianxia-panel w-full max-w-xl p-7 sm:p-9">
        <div className="flex items-center gap-3 text-amber-200">
          <span className="grid h-11 w-11 place-items-center rounded-full border border-amber-200/20 bg-amber-200/10">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-[.18em]">
            {t("Bước đầu nhập môn", "Author onboarding")}
          </span>
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-foreground">
          {t("Chọn danh xưng của tác giả", "Set up your author identity")}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {t(
            "Trước khi vào Studio, hãy đặt Đạo hiệu và chọn ảnh hồ sơ. Bạn có thể thay đổi cả hai sau này trong Tài khoản.",
            "Before entering Studio, choose your Dao title and profile image. You can change both later in Account settings.",
          )}
        </p>

        <div className="mt-7 grid gap-6">
          <ProfileImagePicker
            avatarUrl={user.avatarUrl}
            selectedFile={selectedFile}
            disabled={saving}
            onSelect={(file) => {
              setSelectedFile(file);
              setError("");
            }}
          />
          <label
            className="grid gap-2 text-sm font-medium text-foreground"
            htmlFor="onboarding-dao-title"
          >
            {t("Đạo hiệu", "Dao title")}
            <input
              id="onboarding-dao-title"
              value={daoName}
              maxLength={120}
              disabled={saving}
              onChange={(event) => {
                setDaoName(event.target.value);
                setError("");
              }}
              placeholder={t(
                "Ví dụ: Thanh Vân Tử",
                "Example: The Azure Cloud Adept",
              )}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
            />
          </label>
        </div>

        <InlineNotice
          show={Boolean(error)}
          tone="error"
          visibleClassName="mt-4"
        >
          {error}
        </InlineNotice>

        <button
          type="button"
          onClick={() => void finishOnboarding()}
          disabled={saving}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {saving
            ? t("Đang hoàn tất…", "Finishing…")
            : t("Hoàn tất và vào Studio", "Finish and enter Studio")}
        </button>
      </section>
    </main>
  );
}
