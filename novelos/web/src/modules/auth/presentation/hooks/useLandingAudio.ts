import { useEffect, useRef, useState } from "react";
import {
  clampLandingAudioVolume,
  DEFAULT_LANDING_AUDIO_VOLUME,
  normalizeLandingMusicUrl,
} from "@/modules/auth/domain/landing-audio-policy.mjs";
import { siteSettingsService } from "@/modules/site-settings/services/site-settings.service";

const AUDIO_ENABLED_STORAGE_KEY = "novelos.landing.audio.enabled";

export type LandingAudioController = {
  available: boolean;
  enabled: boolean;
  loading: boolean;
  volume: number;
  toggle: () => void;
  setVolume: (value: number) => void;
};

export function useLandingAudio(): LandingAudioController {
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(readAudioEnabled);
  const [volume, setVolumeState] = useState<number>(
    DEFAULT_LANDING_AUDIO_VOLUME,
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    let active = true;
    const environmentUrl = normalizeLandingMusicUrl(
      import.meta.env.VITE_LANDING_MUSIC_URL,
    );

    void siteSettingsService
      .getPublicLandingSettings()
      .then((settings) => {
        if (active) setMusicUrl(normalizeLandingMusicUrl(settings.musicUrl));
      })
      .catch(() => {
        if (active) setMusicUrl(environmentUrl);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!musicUrl) return;

    const audio = new Audio(musicUrl);
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = volume;
    audioRef.current = audio;

    const unlock = () => void tryPlay();
    const tryPlay = async () => {
      if (!enabledRef.current) return;
      try {
        await audio.play();
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      } catch {
        // Browsers can block autoplay until the first user interaction.
      }
    };

    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    void tryPlay();

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, [musicUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
  }, [volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!enabled) {
      audio.pause();
      return;
    }
    void audio.play().catch(() => undefined);
  }, [enabled]);

  function toggle() {
    setEnabled((current) => {
      const next = !current;
      enabledRef.current = next;
      persistAudioEnabled(next);
      return next;
    });
  }

  function setVolume(value: number) {
    setVolumeState(clampLandingAudioVolume(value));
  }

  return {
    available: Boolean(musicUrl),
    enabled,
    loading,
    volume,
    toggle,
    setVolume,
  };
}

function readAudioEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(AUDIO_ENABLED_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

function persistAudioEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUDIO_ENABLED_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Audio preference is optional and must not affect the landing page.
  }
}
