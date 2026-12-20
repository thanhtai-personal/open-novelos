import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import JSZip from "jszip";

const page = await readFile(
  new URL("./AdminGptSettingsPage.tsx", import.meta.url),
  "utf8",
);
const buildScript = await readFile(
  new URL(
    "../../../../../scripts/build-author-plugin-skills-zip.mjs",
    import.meta.url,
  ),
  "utf8",
);
const authorPluginManifest = JSON.parse(
  await readFile(
    new URL("../assets/novelos-author-plugin.json", import.meta.url),
    "utf8",
  ),
);

test("admin GPT page exports the Claude Code plugin beside the existing author artifacts", () => {
  assert.match(page, /downloadPrivateArtifact\(\s*"author-claude-plugin"/u);
  assert.match(page, /authorClaudePluginFilename/u);
  assert.match(page, /Claude Code plugin/u);
  assert.match(page, /\.claude-plugin\/plugin\.json/u);
  assert.match(page, /\.mcp\.json/u);
  assert.match(page, /Download Claude ZIP/u);
  assert.match(page, /five Claude workflow and API adapter skills/u);
  assert.match(page, /Shared NovelOS craft skills are loaded through MCP/u);
});

test("GPT and Claude archives package separate adapters and use the GLOBAL NovelOS catalog", () => {
  assert.ok(buildScript.includes('gptPluginSkillRoot'));
  assert.ok(buildScript.includes('"plugins", "gpt-plus", "skills"'));
  assert.ok(buildScript.includes('claudePluginSkillRoot'));
  assert.ok(buildScript.includes('"plugins", "claude", "skills"'));
  assert.ok(!buildScript.includes('globalSkillFilesForClaude'));
  for (const graph of ['node-modeling', 'edge-modeling', 'integrity-audit']) {
    assert.ok(!buildScript.includes('"skills/novelos-graph-' + graph + '/SKILL.md"'));
  }
});

test("prebuild creates a Claude Code plugin with production MCP and exactly the SKILL.md sources", () => {
  assert.match(buildScript, /novelos-author-claude-plugin\.zip/u);
  assert.match(
    buildScript,
    /archive\.file\(\s*"\.claude-plugin\/plugin\.json"/u,
  );
  assert.match(buildScript, /archive\.file\("\.mcp\.json"/u);
  assert.match(
    buildScript,
    /const claudeMcpConfig = \{\s*mcpServers: \{\s*"novelos-author": \{/u,
  );
  assert.match(buildScript, /type: "http"/u);
  assert.match(
    buildScript,
    /https:\/\/novelos-api\.vercel\.app\/api\/v1\/mcp/u,
  );
  assert.match(buildScript, /of claudeBundleFiles/u);
  assert.doesNotMatch(buildScript, /claudeMcpConfig[\s\S]*Authorization/u);
  assert.doesNotMatch(buildScript, /claudeMcpConfig[\s\S]*apiKey/u);
  assert.equal(authorPluginManifest.name, "novelos-author");
  assert.equal(authorPluginManifest.version, "1.0.0");
});

test("Claude ZIP contains only its five workflow adapters and MCP configuration", async () => {
  const archive = await JSZip.loadAsync(await readFile(new URL(
    "../../../../../../server/src/modules/admin/private-artifacts/novelos-author-claude-plugin.zip",
    import.meta.url,
  )));
  const claudeSkillRoot = new URL("../../../../../../plugins/claude/skills/", import.meta.url);
  const claudeSkillFolders = (await readdir(claudeSkillRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const expectedSkills = claudeSkillFolders.map((folder) => `skills/${folder}/SKILL.md`);
  const bundledSkills = Object.keys(archive.files)
    .filter((name) => /^skills\/[^/]+\/SKILL\.md$/u.test(name))
    .sort();
  assert.deepEqual(bundledSkills, expectedSkills.sort());
  assert.equal(bundledSkills.length, 5);
  assert.ok(archive.file(".claude-plugin/plugin.json"));
  assert.ok(archive.file(".mcp.json"));
  assert.ok(archive.file("assets/novelos-mark.png"));
  const manifest = JSON.parse(await archive.file(".claude-plugin/plugin.json").async("string"));
  assert.equal(manifest.name, "novelos-author");
  assert.equal(manifest.icon, "./assets/novelos-mark.png");
  assert.equal(manifest.author.name, "NovelOS");
  assert.equal(manifest.extensions, undefined);
  assert.deepEqual(JSON.parse(await archive.file(".mcp.json").async("string")), {
    mcpServers: {
      "novelos-author": {
        type: "http",
        url: "https://example.com/api/v1/mcp",
      },
    },
  });
  assert.equal(Object.keys(archive.files).filter((name) => !archive.files[name].dir).length, 8);
  assert.equal(archive.file("skills/novelos-graph-node-modeling/SKILL.md"), null);
  for (const folder of claudeSkillFolders) {
    const source = await readFile(new URL(`${folder}/SKILL.md`, claudeSkillRoot), "utf8");
    assert.equal(await archive.file(`skills/${folder}/SKILL.md`).async("string"), source);
    assert.match(source, /Claude Code plugin adapter/u);
    assert.doesNotMatch(source, /GPT plugin adapter|ChatGPT-specific adapter/u);
    // Claude adapters track the latest GPT adapter workflow sections.
    const gptSource = await readFile(
      new URL(`../../../../../../plugins/gpt-plus/skills/${folder}/SKILL.md`, import.meta.url),
      "utf8",
    );
    const headings = (text) => [...text.matchAll(/^##+ .+$/gmu)]
      .map(([heading]) => heading.replace(/^(##+ )(GPT plugin |GPT )/u, "$1").toLowerCase())
      .filter((heading) => !heading.startsWith("## author hub"));
    assert.deepEqual(headings(source), headings(gptSource));
  }
});
