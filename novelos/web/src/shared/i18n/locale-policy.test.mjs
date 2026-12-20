import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_UI_LANGUAGE,
  SUPPORTED_UI_LANGUAGES,
  UI_INTL_LOCALES,
  detectSystemUiLanguage,
  isUiLanguage,
  normalizeUiLanguage,
  toIntlLocale,
} from "./locale-policy.mjs";

test("supports the five NovelOS interface languages", () => {
  assert.deepEqual(SUPPORTED_UI_LANGUAGES, ["vi", "en", "zh", "ko", "ja"]);
});

test("normalizes regional browser locales to a supported base language", () => {
  assert.equal(normalizeUiLanguage("zh-CN"), "zh");
  assert.equal(normalizeUiLanguage("ko-KR"), "ko");
  assert.equal(normalizeUiLanguage("ja-JP"), "ja");
  assert.equal(normalizeUiLanguage("en-US"), "en");
});

test("falls back to Vietnamese for missing or unsupported locales", () => {
  assert.equal(normalizeUiLanguage(null), DEFAULT_UI_LANGUAGE);
  assert.equal(normalizeUiLanguage("fr-FR"), DEFAULT_UI_LANGUAGE);
  assert.equal(detectSystemUiLanguage([]), DEFAULT_UI_LANGUAGE);
  assert.equal(detectSystemUiLanguage(["fr-FR", "vi-VN"]), "vi");
});

test("uses the first supported system locale in preference order", () => {
  assert.equal(detectSystemUiLanguage(["fr-FR", "ja-JP", "en-US"]), "ja");
});

test("rejects arbitrary stored locale values", () => {
  assert.equal(isUiLanguage("zh"), true);
  assert.equal(isUiLanguage("zh-CN"), false);
  assert.equal(isUiLanguage("fr"), false);
});

test("maps every supported UI language to an explicit Intl locale", () => {
  assert.deepEqual(UI_INTL_LOCALES, {
    vi: "vi-VN",
    en: "en-US",
    zh: "zh-CN",
    ko: "ko-KR",
    ja: "ja-JP",
  });
  for (const language of SUPPORTED_UI_LANGUAGES) {
    assert.equal(toIntlLocale(language), UI_INTL_LOCALES[language]);
  }
});
