import assert from "node:assert/strict";
import test from "node:test";
import { isAppManagedProjectDataPath, shouldIgnoreNovelOsWatchPath } from "../../web/config/vite-watch-policy.js";

test("ignores manuscript autosave paths on POSIX", () => {
  assert.equal(
    shouldIgnoreNovelOsWatchPath("/repo/novelos/projects/demo-story/manuscript"),
    true,
  );
  assert.equal(
    shouldIgnoreNovelOsWatchPath("/repo/novelos/projects/demo-story/manuscript/drafts/00001_Chuong-1.md"),
    true,
  );
  assert.equal(
    shouldIgnoreNovelOsWatchPath("projects/demo-story/manuscript/ready/v001.md"),
    true,
  );
});

test("ignores runtime/history writes on Windows paths", () => {
  assert.equal(
    shouldIgnoreNovelOsWatchPath("C:\\DATA\\truyen\\truyen-1\\novelos\\projects\\demo-story\\.novelos"),
    true,
  );
  assert.equal(
    shouldIgnoreNovelOsWatchPath("C:\\DATA\\truyen\\truyen-1\\novelos\\projects\\demo-story\\.novelos\\history\\chapters\\chapter-0001\\snapshot.md"),
    true,
  );
});

test("keeps NovelOS source and project web code watched", () => {
  assert.equal(isAppManagedProjectDataPath("/repo/novelos/web/src/modules/authoring/presentation/AuthorEditor.tsx"), false);
  assert.equal(isAppManagedProjectDataPath("/repo/novelos/projects/demo-story/web/src/routes/index.tsx"), false);
  assert.equal(isAppManagedProjectDataPath("/repo/novelos/projects/demo-story/canon/05-dan-y/002.md"), false);
});
