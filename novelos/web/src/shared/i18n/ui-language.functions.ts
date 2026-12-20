import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import {
  DEFAULT_UI_LANGUAGE,
  detectSystemUiLanguage,
  isUiLanguage,
} from "@/shared/i18n/locale-policy.mjs";

const UI_LANGUAGE_COOKIE = "novelos.ui.language";

function readCookie(cookieHeader: string, name: string) {
  for (const item of cookieHeader.split(";")) {
    const separator = item.indexOf("=");
    if (separator < 0) continue;
    const key = item.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(item.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

export const getInitialUiLanguage = createServerFn({ method: "GET" }).handler(
  () => {
    const cookieLanguage = readCookie(
      getRequestHeader("cookie") ?? "",
      UI_LANGUAGE_COOKIE,
    );
    if (cookieLanguage && isUiLanguage(cookieLanguage)) {
      return cookieLanguage;
    }

    const acceptedLanguages = (getRequestHeader("accept-language") ?? "")
      .split(",")
      .map((value) => value.split(";", 1)[0]?.trim())
      .filter((value): value is string => Boolean(value));

    return acceptedLanguages.length
      ? detectSystemUiLanguage(acceptedLanguages)
      : DEFAULT_UI_LANGUAGE;
  },
);
