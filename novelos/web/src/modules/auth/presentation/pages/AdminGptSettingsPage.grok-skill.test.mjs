import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { load as loadYaml } from "js-yaml";
import JSZip from "jszip";

const page = await readFile(new URL("./AdminGptSettingsPage.tsx", import.meta.url), "utf8");
const service = await readFile(new URL("../../../../../../server/src/modules/admin/admin-private-artifacts.service.ts", import.meta.url), "utf8");
const archiveUrl = new URL("../../../../../../server/src/modules/admin/private-artifacts/novelos-author-grok-skill.zip", import.meta.url);

test("admin page offers the Grok web skill as a private ZIP", () => {
  assert.match(page, /downloadPrivateArtifact\(\s*"author-grok-skill"/u);
  assert.match(page, /Download Grok ZIP/u);
  assert.match(page, /SKILL\.md/u);
  assert.match(service, /'author-grok-skill':\s*\{\s*fileName: 'novelos-author-grok-skill\.zip'/u);
});

test("Grok ZIP has one root SKILL.md and five vendor-neutral workflow references", async () => {
  const archive = await JSZip.loadAsync(await readFile(archiveUrl));
  const files = Object.values(archive.files).filter((entry) => !entry.dir).map((entry) => entry.name).sort();
  assert.deepEqual(files, [
    "SKILL.md",
    "references/novelos-author-workflow.md",
    "references/novelos-chapter-continuity.md",
    "references/novelos-outline-workflow.md",
    "references/novelos-review-actions.md",
    "references/novelos-vietnamese-author-conversation.md",
  ].sort());
  const skill = await archive.file("SKILL.md").async("string");
  assert.equal(skill, await readFile(new URL("../../../../../../plugins/grok/SKILL.md", import.meta.url), "utf8"));
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/u)?.[1];
  assert.ok(frontmatter);
  assert.deepEqual(Object.keys(loadYaml(frontmatter)).sort(), ["description", "name"]);
  assert.equal(loadYaml(frontmatter).name, "novelos-author");
  assert.ok(loadYaml(frontmatter).description);
  assert.match(skill, /NovelOS MCP/u);
  for (const name of files.filter((file) => file.startsWith("references/"))) {
    const reference = await archive.file(name).async("string");
    const sourceName = name.split("/")[1].replace(/\.md$/u, "");
    const source = await readFile(new URL(`../../../../../../plugins/claude/skills/${sourceName}/SKILL.md`, import.meta.url), "utf8");
    const expected = source
      .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, "")
      .replace(/## Distribution boundary\r?\n[\s\S]*?(?=## )/u, "");
    assert.equal(reference, expected);
    assert.match(skill, new RegExp(name.replaceAll("/", "\\/"), "u"));
    assert.doesNotMatch(reference, /Claude|ChatGPT|GPT plugin/u);
  }
  assert.ok(!files.some((file) => file === ".mcp.json" || file === "plugin.json"));
});
