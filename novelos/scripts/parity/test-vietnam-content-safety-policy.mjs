import assert from "node:assert/strict";
import fsp from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { requiresStudioAuthorization } from "../../web/src/modules/auth/domain/studio-access-policy.mjs";
import {
  NATIONAL_SOVEREIGNTY_STATEMENT_VI,
  NOVEL_OS_RULE_SECTIONS,
  NOVEL_OS_RULE_SOURCES,
} from "../../web/src/modules/legal/domain/novelos-rules.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDir, "../..");

test("Vietnam content-safety rule is present in the global writing skill", async () => {
  const skill = await fsp.readFile(
    path.join(appRoot, "skills", "novel-writing", "SKILL.md"),
    "utf8",
  );
  const reference = await fsp.readFile(
    path.join(
      appRoot,
      "skills",
      "novel-writing",
      "references",
      "vietnamese-history-and-sovereignty-safety.md",
    ),
    "utf8",
  );

  assert.match(skill, /An toàn nội dung Việt Nam/u);
  assert.match(skill, /Hoàng Sa và Trường Sa thuộc chủ quyền Việt Nam/u);
  assert.match(skill, /vietnamese-history-and-sovereignty-safety\.md/u);
  assert.match(reference, /Luật Xuất bản số 19\/2012\/QH13/u);
  assert.match(reference, /từ chối/u);
});

test("public NovelOS rules state sovereignty and author responsibility", () => {
  const rulesText = NOVEL_OS_RULE_SECTIONS.flatMap((section) => [
    section.titleVi,
    ...section.bodyVi,
  ]).join("\n");

  assert.equal(
    NATIONAL_SOVEREIGNTY_STATEMENT_VI,
    "Hai quần đảo Hoàng Sa và Trường Sa thuộc chủ quyền Việt Nam.",
  );
  assert.match(rulesText, /không chịu trách nhiệm thay cho tác giả/u);
  assert.match(rulesText, /không loại trừ nghĩa vụ bắt buộc/u);
  assert.ok(NOVEL_OS_RULE_SOURCES.some((source) => source.authority === "Quốc hội"));
  assert.ok(NOVEL_OS_RULE_SOURCES.some((source) => source.authority === "Bộ Ngoại giao"));
  assert.equal(requiresStudioAuthorization("/rules"), false);
});
