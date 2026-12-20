import assert from "node:assert/strict";
import test from "node:test";
import { resolveWebSupabaseProject } from "./supabase-project.ts";

test("web auth and CSP use the selected secondary project", () => {
  assert.deepEqual(resolveWebSupabaseProject({
    buildTarget: "secondary",
    primaryUrl: "https://primary.supabase.co", primaryKey: "primary-public",
    secondaryUrl: "https://secondary.supabase.co", secondaryKey: "secondary-public",
  }), { target: "secondary", url: "https://secondary.supabase.co", key: "secondary-public" });
});

test("web refuses a partial secondary config or a build/runtime mismatch", () => {
  assert.throws(() => resolveWebSupabaseProject({
    buildTarget: "secondary", primaryUrl: "https://primary.supabase.co", primaryKey: "primary-public",
  }), /secondary/i);
  assert.throws(() => resolveWebSupabaseProject({
    buildTarget: "primary", runtimeTarget: "secondary",
    primaryUrl: "https://primary.supabase.co", primaryKey: "primary-public",
  }), /mismatch/i);
});
