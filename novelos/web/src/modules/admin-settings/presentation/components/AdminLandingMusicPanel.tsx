import { Loader2, Music2, Save } from "lucide-react";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useAdminLandingMusic } from "@/modules/admin-settings/presentation/hooks/useAdminLandingMusic";

export function AdminLandingMusicPanel() {
  const { t } = useUiLanguage();
  const { musicUrl, updateMusicUrl, loading, saving, error, saved, save } =
    useAdminLandingMusic();

  return (
    <section className="account-profile-panel">
      <div className="flex items-start gap-3">
        <span className="account-boundary-card__icon text-primary">
          <Music2 className="h-5 w-5" />
        </span>
        <div>
          <div className="editorial-section-label">
            {t("Cấu hình landing", "Landing configuration")}
          </div>
          <h2 className="mt-2 text-lg font-semibold text-foreground">
            {t("Nhạc nền landing page", "Landing-page background music")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {t(
              "Nhập URL file nhạc HTTPS. Landing sẽ mặc định bật ở âm lượng nhỏ; trình duyệt có thể chờ tương tác đầu tiên trước khi phát.",
              "Enter an HTTPS audio-file URL. Landing starts enabled at a low volume; the browser may wait for the first interaction before playback.",
            )}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label
          className="grid gap-2 text-sm font-medium text-foreground"
          htmlFor="landing-music-url"
        >
          {t("URL tệp nhạc", "Music file URL")}
          <input
            id="landing-music-url"
            type="url"
            value={musicUrl}
            disabled={loading || saving}
            onChange={(event) => updateMusicUrl(event.target.value)}
            placeholder="https://cdn.example.com/landing-music.mp3"
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
          />
        </label>
        <button
          type="button"
          onClick={() => void save()}
          disabled={loading || saving}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-primary/50 bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? t("Đang lưu", "Saving") : t("Lưu nhạc nền", "Save music")}
        </button>
      </div>

      <InlineNotice show={Boolean(error)} tone="error" visibleClassName="mt-3">
        {error}
      </InlineNotice>
      <InlineNotice show={saved} tone="success" visibleClassName="mt-3">
        {t("Đã cập nhật nhạc nền landing page.", "Landing-page music updated.")}
      </InlineNotice>
    </section>
  );
}
