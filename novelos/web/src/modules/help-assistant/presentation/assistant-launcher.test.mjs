import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const componentSource = fs.readFileSync(
  new URL("./components/AssistantLauncherButton.tsx", import.meta.url),
  "utf8",
);
const styleSource = fs.readFileSync(
  new URL("../../../shared/presentation/cultivation-spirit.css", import.meta.url),
  "utf8",
);

test("assistant launcher reads its visible and accessible copy from the central catalog", () => {
  assert.match(componentSource, /translate\("assistant\.launcherLabel"\)/u);
  assert.match(componentSource, /translate\("assistant\.launcherAria"\)/u);
  assert.doesNotMatch(componentSource, />\s*AI Assistant\s*</u);
});

test("assistant launcher label uses a readable high-contrast badge", () => {
  const labelRule = styleSource.match(
    /\.novelos-support-launcher__label\s*\{(?<body>[\s\S]*?)\n\}/u,
  )?.groups?.body;

  assert.ok(labelRule, "missing assistant launcher label rule");
  assert.match(labelRule, /font-size:\s*12px;/u);
  assert.match(labelRule, /background:\s*#[0-9a-f]{6};/iu);
  assert.match(labelRule, /border:\s*1px solid/u);
  assert.match(labelRule, /white-space:\s*nowrap;/u);
});
