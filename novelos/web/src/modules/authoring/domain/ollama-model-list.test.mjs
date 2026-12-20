import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOllamaModelNames } from "./ollama-model-list.mjs";

test("returns unique installed Ollama model tags without altering their tags", () => {
  const models = normalizeOllamaModelNames({
    models: [
      { name: " hf.co/library/Qwen3.5:Q4_K_M " },
      { name: "llama3.2:latest" },
      { name: "hf.co/library/Qwen3.5:Q4_K_M" },
      { name: "" },
      {},
    ],
  });
  assert.deepEqual(models, ["hf.co/library/Qwen3.5:Q4_K_M", "llama3.2:latest"]);
});

test("returns an empty list for an invalid Ollama tags payload", () => {
  assert.deepEqual(normalizeOllamaModelNames({ models: null }), []);
  assert.deepEqual(normalizeOllamaModelNames(null), []);
});
