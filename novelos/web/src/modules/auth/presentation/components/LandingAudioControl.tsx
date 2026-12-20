import { Volume1, Volume2, VolumeX } from "lucide-react";
import type { LandingAudioController } from "@/modules/auth/presentation/hooks/useLandingAudio";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function LandingAudioControl({
  audio,
}: {
  audio: LandingAudioController;
}) {
  const { t } = useUiLanguage();
  const label = !audio.available
    ? t("Nhạc nền chưa được cấu hình", "Background music is not configured")
    : audio.enabled
      ? t("Tắt nhạc nền", "Mute background music")
      : t("Bật nhạc nền", "Enable background music");
  const Icon = !audio.available
    ? VolumeX
    : !audio.enabled
      ? VolumeX
      : audio.volume < 0.2
        ? Volume1
        : Volume2;

  return (
    <div className="landing-audio-control">
      <button
        type="button"
        className="landing-header-icon"
        aria-label={label}
        aria-pressed={audio.available && audio.enabled}
        disabled={!audio.available || audio.loading}
        onClick={audio.toggle}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
      {audio.available ? (
        <div className="landing-audio-control__popover" role="group">
          <div className="flex items-center justify-between gap-3">
            <span>{t("Âm lượng nhạc", "Music volume")}</span>
            <output htmlFor="landing-music-volume">
              {Math.round(audio.volume * 100)}%
            </output>
          </div>
          <input
            id="landing-music-volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={audio.volume}
            aria-label={t("Âm lượng nhạc nền", "Background music volume")}
            onChange={(event) => audio.setVolume(Number(event.target.value))}
          />
        </div>
      ) : null}
    </div>
  );
}
