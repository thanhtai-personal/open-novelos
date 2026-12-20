import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One shared source for the NovelOS AI agent guide skills. Agent-specific
// text lives only in plugins/<agent>/slots/<skill>/<slot>.md and replaces the
// matching <!-- slot:name -->default<!-- /slot --> block of the shared skill.
const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const pluginsRoot = path.resolve(webRoot, "..", "plugins");
const sharedSkillsRoot = path.join(pluginsRoot, "shared", "skills");
const sharedReferencesRoot = path.join(pluginsRoot, "shared", "references");
const REFERENCE_LINK = /\]\(references\/([a-z0-9-]+\.md)\)/gu;
// Guides are loaded into the agent's context: keep the always-loaded core
// small and move detail into on-demand references.
const MAX_SKILL_CHARS = 9000;
const MAX_REFERENCE_CHARS = 9000;
const SLOT_PATTERN =
  /<!-- slot:([a-z0-9-]+) -->\r?\n([\s\S]*?)<!-- \/slot -->\r?\n/gu;

// Grok imports one root SKILL.md, so its guides are written as plain
// references without frontmatter.
const agents = [
  { name: "gpt-plus", output: "skills", format: "skill" },
  { name: "claude", output: "skills", format: "skill" },
  { name: "grok", output: "references", format: "reference" },
];

async function readSlot(agent, skill, slot) {
  try {
    return await readFile(
      path.join(pluginsRoot, agent, "slots", skill, `${slot}.md`),
      "utf8",
    );
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function renderSkill(agent, skill, source) {
  const slots = [...source.matchAll(SLOT_PATTERN)];
  const replacements = await Promise.all(
    slots.map(async ([, slot, fallback]) => {
      const override = await readSlot(agent.name, skill, slot);
      return override ?? fallback;
    }),
  );
  let index = 0;
  let rendered = source.replace(SLOT_PATTERN, () => replacements[index++]);
  if (rendered.includes("<!-- slot:")) {
    throw new Error(`Unclosed slot in shared skill: ${skill}`);
  }
  if (agent.format === "reference") {
    rendered = rendered.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n\r?\n?/u, "");
  }
  return rendered;
}

async function readReference(skill, file) {
  for (const dir of [path.join(sharedSkillsRoot, skill, "references"), sharedReferencesRoot]) {
    try {
      return await readFile(path.join(dir, file), "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  throw new Error(`Missing reference ${file} linked from ${skill}`);
}

function assertBudget(label, text, max) {
  if (text.length > max) {
    throw new Error(`${label} is ${text.length} chars; budget is ${max}`);
  }
}

export async function buildAgentSkillAdapters() {
  const skills = (await readdir(sharedSkillsRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const written = [];
  for (const skill of skills) {
    const source = await readFile(
      path.join(sharedSkillsRoot, skill, "SKILL.md"),
      "utf8",
    );
    const references = [...new Set([...source.matchAll(REFERENCE_LINK)].map(([, file]) => file))];
    for (const agent of agents) {
      let rendered = await renderSkill(agent, skill, source);
      assertBudget(`${agent.name}/${skill}`, rendered, MAX_SKILL_CHARS);
      const skillDir = path.join(pluginsRoot, agent.name, agent.output, skill);
      // Skill-format agents keep references next to SKILL.md; Grok flattens
      // every guide and reference into its single references/ folder.
      const referenceDir =
        agent.format === "skill"
          ? path.join(skillDir, "references")
          : path.join(pluginsRoot, agent.name, agent.output);
      if (agent.format === "reference") {
        rendered = rendered.replace(REFERENCE_LINK, "]($1)");
      }
      const target =
        agent.format === "skill"
          ? path.join(skillDir, "SKILL.md")
          : path.join(referenceDir, `${skill}.md`);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, rendered);
      written.push(path.relative(pluginsRoot, target));
      for (const file of references) {
        const reference = await readReference(skill, file);
        assertBudget(`${skill}/references/${file}`, reference, MAX_REFERENCE_CHARS);
        await mkdir(referenceDir, { recursive: true });
        const referenceTarget = path.join(referenceDir, file);
        await writeFile(referenceTarget, reference);
        written.push(path.relative(pluginsRoot, referenceTarget));
      }
    }
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const file of await buildAgentSkillAdapters()) console.log(file);
}
