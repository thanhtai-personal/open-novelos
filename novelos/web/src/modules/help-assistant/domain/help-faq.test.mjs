import test from "node:test";
import assert from "node:assert/strict";
import { HELP_FAQS, filterHelpFaqsForRoute, searchHelpFaqs } from "./help-faq.mjs";

test("starts with the first action a new user should take", () => {
  assert.equal(HELP_FAQS[0]?.id, "getting-started");
});

test("covers the main app journeys without low-level implementation FAQs", () => {
  const ids = new Set(HELP_FAQS.map((faq) => faq.id));

  for (const id of [
    "choose-project-mode",
    "story-workflow",
    "chapter-list-and-editor",
    "raw-draft-ready",
    "canon-and-knowledge",
    "configure-ai",
    "local-to-cloud-sync",
    "cloud-to-local-sync",
    "resolve-sync-problems",
    "publish-chapter",
    "studio-access",
  ]) {
    assert.equal(ids.has(id), true, `missing ${id}`);
  }
  for (const id of ["delta-json", "patch-file", "large-records"]) {
    assert.equal(ids.has(id), false, `low-level FAQ should be removed: ${id}`);
  }
});

test("Vietnamese search ignores accents and finds task-oriented guidance", () => {
  assert.equal(
    searchHelpFaqs(HELP_FAQS, "viet chuong", "vi")[0]?.id,
    "chapter-list-and-editor",
  );
  assert.equal(
    searchHelpFaqs(HELP_FAQS, "dong bo len cloud", "vi")[0]?.id,
    "local-to-cloud-sync",
  );
});

test("an empty search returns the full curated FAQ", () => {
  assert.equal(searchHelpFaqs(HELP_FAQS, "", "en").length, HELP_FAQS.length);
});

test("guidance follows the current Home, project navigation, and admin ownership layout", () => {
  const gettingStarted = HELP_FAQS.find((faq) => faq.id === "getting-started");
  const configureAi = HELP_FAQS.find((faq) => faq.id === "configure-ai");
  const assignOwner = HELP_FAQS.find((faq) => faq.id === "assign-owner");

  assert.match(gettingStarted.answer.vi, /Trang chủ/u);
  assert.match(configureAi.answer.vi, /Cấu hình AI.*project/u);
  assert.doesNotMatch(configureAi.answer.vi, /màn hình Dự án/u);
  assert.match(configureAi.answer.vi, /NovelOS.*ChatGPT Apps/u);
  assert.match(configureAi.answer.vi, /không còn.*cấu hình GPT/u);
  assert.match(assignOwner.answer.vi, /Quản trị/u);
  assert.doesNotMatch(assignOwner.answer.vi, /Local \/ Cloud Sync/u);
});

test("assistant suggests only questions related to the active workspace screen", () => {
  const syncIds = filterHelpFaqsForRoute(HELP_FAQS, "/projects/abc/source-sync").map((faq) => faq.id);
  const ideaIds = filterHelpFaqsForRoute(HELP_FAQS, "/ideas").map((faq) => faq.id);
  const userIds = filterHelpFaqsForRoute(HELP_FAQS, "/admin/users").map((faq) => faq.id);

  assert.deepEqual(syncIds, ["connect-local-cloud", "local-to-cloud-sync", "cloud-to-local-sync", "resolve-sync-problems"]);
  assert.ok(ideaIds.includes("story-workflow"));
  assert.ok(!ideaIds.includes("resolve-sync-problems"));
  assert.deepEqual(userIds, ["studio-access"]);
});

test("Cloud project tabs select the same relevant questions as Local destinations", () => {
  assert.deepEqual(
    filterHelpFaqsForRoute(HELP_FAQS, "/projects/cloud-id?tab=sync").map((faq) => faq.id),
    filterHelpFaqsForRoute(HELP_FAQS, "/projects/local-id/source-sync").map((faq) => faq.id),
  );
  assert.ok(
    filterHelpFaqsForRoute(HELP_FAQS, "/projects/cloud-id?tab=plans")
      .some((faq) => faq.id === "chapter-list-and-editor"),
  );
});
