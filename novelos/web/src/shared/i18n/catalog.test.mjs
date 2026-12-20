import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "typescript";

let source = fs.readFileSync(new URL("./catalog.ts", import.meta.url), "utf8");
for (const locale of ["en", "zh", "ko", "ja"]) {
  const importedName = {
    en: "legacyEnglish",
    zh: "legacyChinese",
    ko: "legacyKorean",
    ja: "legacyJapanese",
  }[locale];
  const messages = JSON.parse(
    fs.readFileSync(
      new URL(`./legacy-messages/${locale}.json`, import.meta.url),
      "utf8",
    ),
  );
  source = source.replace(
    new RegExp(
      `import ${importedName} from ["'](?:\\./legacy-messages/${locale}\\.json|@/shared/i18n/legacy-messages/${locale}\\.json)["'];`,
      "u",
    ),
    `const ${importedName} = ${JSON.stringify(messages)};`,
  );
}
const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const catalog = await import(
  `data:text/javascript,${encodeURIComponent(transpiled)}`
);

test("keeps the central catalog key-complete across all supported locales", () => {
  const locales = ["vi", "en", "zh", "ko", "ja"];
  const keys = Object.keys(catalog.UI_MESSAGES.vi).sort();

  for (const locale of locales) {
    assert.deepEqual(
      Object.keys(catalog.UI_MESSAGES[locale]).sort(),
      keys,
      locale,
    );
  }
});

test("translates the five primary Studio navigation labels", () => {
  for (const locale of ["zh", "ko", "ja"]) {
    assert.notEqual(
      catalog.LEGACY_UI_MESSAGES["Trang chủ"][locale],
      "Trang chủ",
    );
    assert.notEqual(catalog.LEGACY_UI_MESSAGES["Cài đặt"][locale], "Cài đặt");
    assert.notEqual(
      catalog.LEGACY_UI_MESSAGES["Dòng thời gian"][locale],
      "Dòng thời gian",
    );
  }
});

test("keeps the platform-credit risk warning translated for every supported locale", () => {
  for (const locale of ["en", "zh", "ko", "ja"]) {
    assert.notEqual(
      catalog.UI_MESSAGES[locale]["ai.unstableWarning"],
      catalog.UI_MESSAGES.vi["ai.unstableWarning"],
      locale,
    );
    assert.notEqual(
      catalog.UI_MESSAGES[locale]["ai.acceptRisk"],
      catalog.UI_MESSAGES.vi["ai.acceptRisk"],
      locale,
    );
  }
});

test("keeps the assistant launcher label and accessible name native in every locale", () => {
  for (const key of ["assistant.launcherLabel", "assistant.launcherAria"]) {
    assert.ok(catalog.UI_MESSAGES.vi[key], `${key}:vi`);
    for (const locale of ["en", "zh", "ko", "ja"]) {
      assert.ok(catalog.UI_MESSAGES[locale][key], `${key}:${locale}`);
      assert.notEqual(
        catalog.UI_MESSAGES[locale][key],
        catalog.UI_MESSAGES.vi[key],
        `${key}:${locale}`,
      );
    }
  }
});

test("keeps the landing and AI settings high-impact copy native for new locales", () => {
  for (const locale of ["zh", "ko", "ja"]) {
    assert.notEqual(
      catalog.UI_MESSAGES[locale]["landing.heroTitle"],
      catalog.UI_MESSAGES.vi["landing.heroTitle"],
      locale,
    );
    assert.notEqual(
      catalog.LEGACY_UI_MESSAGES["Địa chỉ Ollama"]?.[locale],
      "Địa chỉ Ollama",
    );
    assert.notEqual(
      catalog.LEGACY_UI_MESSAGES["Kết nối Local với Cloud"]?.[locale],
      "Kết nối Local với Cloud",
    );
  }
});

test("keeps the expanded landing, auth, and project controls native", () => {
  const keys = [
    "THƯ PHÒNG SÁNG TÁC",
    "KẾT CẤU TRUYỆN",
    "Đăng nhập",
    "Tạo tài khoản",
    "Quản lý phiên bản",
    "Chọn Local Workspace",
    "Cấu hình AI",
  ];
  for (const key of keys) {
    for (const locale of ["zh", "ko", "ja"]) {
      assert.notEqual(
        catalog.LEGACY_UI_MESSAGES[key]?.[locale],
        undefined,
        `${key}:${locale}`,
      );
      assert.notEqual(
        catalog.LEGACY_UI_MESSAGES[key]?.[locale],
        key,
        `${key}:${locale}`,
      );
    }
  }
});

test("legacy screens use English as an explicit bridge until native copy is cataloged", () => {
  assert.equal(
    catalog.translateLegacyMessage(
      "zh",
      "Một nhãn cũ",
      "An unmigrated legacy label",
    ),
    "An unmigrated legacy label",
  );
  assert.equal(
    catalog.translateLegacyMessage(
      "vi",
      "Một nhãn cũ",
      "An unmigrated legacy label",
    ),
    "Một nhãn cũ",
  );
});

test("unknown message keys never appear as raw technical strings", () => {
  for (const locale of ["vi", "en", "zh", "ko", "ja"]) {
    assert.equal(
      catalog.translateMessage(locale, "unknown.translation.key"),
      catalog.UI_MESSAGES[locale]["translation.unavailable"],
      locale,
    );
  }
});

test("the route loading message is available in every interface language", () => {
  for (const locale of ["vi", "en", "zh", "ko", "ja"]) {
    assert.ok(catalog.translateMessage(locale, "loading.system"));
    assert.notEqual(
      catalog.translateMessage(locale, "loading.system"),
      "loading.system",
      locale,
    );
  }
});
