import assert from "node:assert/strict";
import test from "node:test";
import { buildAiAssistantTabs } from "./ai-assistant-tabs.mjs";

test("assistant shows guide and API-backed AI tabs in a project", () => {
  assert.deepEqual(buildAiAssistantTabs(), [
    { key: "guide", label: "Trợ lý hướng dẫn", labelEn: "Guide" },
    { key: "openai", label: "OpenAI", labelEn: "OpenAI" },
    { key: "anthropic", label: "Anthropic", labelEn: "Anthropic" },
  ]);
});

test("outside a project the drawer only shows the guide tab", () => {
  assert.deepEqual(buildAiAssistantTabs({ inProject: false, openaiKey: "key" }).map(({ key }) => key), ["guide"]);
});

test("configured and unconfigured projects expose the same AI tabs", () => {
  assert.deepEqual(buildAiAssistantTabs({
    openaiKey: " openai-key ",
    anthropicKey: "anthropic-key",
    gptUrl: "https://chatgpt.com/g/g-custom",
  }).map(({ key }) => key), ["guide", "openai", "anthropic"]);
});

test("project tabs do not depend on configured keys", () => {
  assert.deepEqual(buildAiAssistantTabs({ openaiKey: " ", anthropicKey: "" }).map(({ key }) => key), ["guide", "openai", "anthropic"]);
});
