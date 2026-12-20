import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./admin-skill.gateway.ts", import.meta.url),
  "utf8",
);

test("skill list endpoints normalize nullable list responses to an empty array", () => {
  assert.match(source, /function normalizeSkillList\(rows: AdminSkill\[\] \| null\): AdminSkill\[\]/u);
  assert.match(source, /return rows \?\? \[\];/u);
  assert.match(source, /authenticatedApiRequest<AdminSkill\[\] \| null>/u);
  assert.match(source, /return normalizeSkillList\(rows\);/u);
});
