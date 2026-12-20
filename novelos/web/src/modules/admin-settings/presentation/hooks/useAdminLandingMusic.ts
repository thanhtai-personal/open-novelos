import { useEffect, useState } from "react";
import { normalizeLandingMusicUrl } from "@/modules/auth/domain/landing-audio-policy.mjs";
import { siteSettingsService } from "@/modules/site-settings/services/site-settings.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAdminLandingMusic() {
  const { t } = useUiLanguage();
  const [musicUrl, setMusicUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void siteSettingsService
      .getAdminLandingSettings()
      .then((settings) => {
        if (active) setMusicUrl(settings.musicUrl ?? "");
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : t(
                  "Không tải được cấu hình nhạc nền.",
                  "Could not load music settings.",
                ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [t]);

  async function save() {
    const normalizedUrl = normalizeLandingMusicUrl(musicUrl);
    if (musicUrl.trim() && !normalizedUrl) {
      setError(
        t(
          "URL nhạc phải bắt đầu bằng https:// và không chứa thông tin đăng nhập.",
          "The music URL must use https:// and contain no credentials.",
        ),
      );
      setSaved(false);
      return;
    }

    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const settings =
        await siteSettingsService.updateAdminLandingSettings(normalizedUrl);
      setMusicUrl(settings.musicUrl ?? "");
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Không thể lưu nhạc nền.", "Could not save background music."),
      );
    } finally {
      setSaving(false);
    }
  }

  function updateMusicUrl(value: string) {
    setMusicUrl(value);
    setError("");
    setSaved(false);
  }

  return { musicUrl, updateMusicUrl, loading, saving, error, saved, save };
}
