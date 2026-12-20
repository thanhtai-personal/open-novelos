import { Loader2, Save } from "lucide-react";
import type { StudioAccountContextValue } from "@/modules/auth/presentation/context/StudioAccountContext";
import { ProfileImagePicker } from "@/modules/auth/presentation/components/ProfileImagePicker";
import { useAccountProfileEditor } from "@/modules/auth/presentation/hooks/useAccountProfileEditor";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AccountProfileEditor({
  account,
}: {
  account: StudioAccountContextValue;
}) {
  const { t } = useUiLanguage();
  const {
    daoName,
    setDaoName,
    selectedAvatar,
    setSelectedAvatar,
    profileError,
    setProfileError,
    profileSaveState,
    setProfileSaveState,
    saveProfile,
  } = useAccountProfileEditor(account);
  const saving = profileSaveState === "saving";

  return (
    <section className="account-profile-panel">
      <div>
        <div className="editorial-section-label">
          {t("Danh xưng tác giả", "Author identity")}
        </div>
        <h2 className="mt-2 text-lg font-semibold text-foreground">
          {t("Hồ sơ tác giả", "Author profile")}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          {t(
            "Đạo hiệu là tên NovelOS dùng để xưng hô với bạn trong Trung tâm sáng tác. Ảnh hồ sơ xuất hiện cùng danh tính tác giả.",
            "Your Dao title is the name NovelOS uses in the Author command desk. Your profile image appears with your author identity.",
          )}
        </p>
      </div>

      <div className="mt-5">
        <ProfileImagePicker
          avatarUrl={account.user.avatarUrl}
          selectedFile={selectedAvatar}
          disabled={saving}
          onSelect={(file) => {
            setSelectedAvatar(file);
            setProfileSaveState("idle");
            setProfileError("");
          }}
        />
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label
          className="grid gap-2 text-sm font-medium text-foreground"
          htmlFor="dao-title"
        >
          {t("Tên Đạo hiệu", "Dao title")}
          <input
            id="dao-title"
            value={daoName}
            maxLength={120}
            onChange={(event) => {
              setDaoName(event.target.value);
              setProfileSaveState("idle");
              setProfileError("");
            }}
            placeholder={t(
              "Ví dụ: Thanh Vân Tử",
              "Example: The Azure Cloud Adept",
            )}
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <button
          type="button"
          onClick={() => void saveProfile()}
          disabled={saving}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-primary/50 bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? t("Đang lưu", "Saving") : t("Lưu hồ sơ", "Save profile")}
        </button>
      </div>
      <InlineNotice
        show={Boolean(profileError)}
        tone="error"
        visibleClassName="mt-3"
      >
        {profileError}
      </InlineNotice>
      <InlineNotice
        show={profileSaveState === "saved"}
        tone="success"
        visibleClassName="mt-3"
      >
        {t("Đã cập nhật hồ sơ tác giả.", "Author profile updated.")}
      </InlineNotice>
    </section>
  );
}
