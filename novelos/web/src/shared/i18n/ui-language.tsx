import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_UI_LANGUAGE } from "@/shared/i18n/locale-policy.mjs";
import {
  translateLegacyMessage,
  translateMessage,
  type UiMessageKey,
} from "@/shared/i18n/catalog";

export type UiLanguage = "vi" | "en" | "zh" | "ko" | "ja";

const STORAGE_KEY = "novelos.ui.language";

type UiLanguageContextValue = {
  language: UiLanguage;
  setLanguage: (language: UiLanguage) => void;
  t: (viOrKey: string, en?: string) => string;
  translate: (key: UiMessageKey) => string;
};

const UiLanguageContext = createContext<UiLanguageContextValue | null>(null);

export function UiLanguageProvider({
  children,
  initialLanguage = DEFAULT_UI_LANGUAGE,
}: {
  children: ReactNode;
  initialLanguage?: UiLanguage;
}) {
  const [language, setLanguageState] = useState<UiLanguage>(initialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: UiLanguage) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Blocked storage should not prevent changing the interface language.
    }
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${STORAGE_KEY}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  }, []);

  const t = useCallback(
    (viOrKey: string, en?: string) =>
      en === undefined
        ? translateMessage(language, viOrKey as UiMessageKey)
        : translateLegacyMessage(language, viOrKey, en),
    [language],
  );
  const translate = useCallback(
    (key: UiMessageKey) => translateMessage(language, key),
    [language],
  );

  const value = useMemo(
    () => ({ language, setLanguage, t, translate }),
    [language, setLanguage, t, translate],
  );

  return (
    <UiLanguageContext.Provider value={value}>
      {children}
    </UiLanguageContext.Provider>
  );
}

export function useUiLanguage() {
  const value = useContext(UiLanguageContext);
  if (!value) throw new Error("useUiLanguage must be used inside UiLanguageProvider.");
  return value;
}
