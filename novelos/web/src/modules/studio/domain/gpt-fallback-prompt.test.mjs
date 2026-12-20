import test from "node:test";
import assert from "node:assert/strict";
import { buildGptFallbackPrompt } from "./gpt-fallback-prompt.mjs";

test("fallback prompt keeps project, user task, and author-controlled rules", () => {
  const prompt = buildGptFallbackPrompt({
    projectId: "project-1",
    task: "Write the opening scene of Chapter 1",
    instruction: "Start in the rain.",
    context: "The protagonist has just arrived.",
  });
  assert.match(prompt, /Project ID: project-1/);
  assert.match(prompt, /outline is optional guidance/);
  assert.match(prompt, /author's 49% creative partner/);
  assert.match(prompt, /Do not reflexively agree or praise/);
  assert.match(prompt, /the final decision/);
  assert.match(prompt, /Write the opening scene of Chapter 1/);
  assert.match(prompt, /Start in the rain\./);
  assert.match(prompt, /The protagonist has just arrived\./);
});
