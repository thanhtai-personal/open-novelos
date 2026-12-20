import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";
import { buildAgentSkillAdapters } from "./build-agent-skill-adapters.mjs";

const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
// Packaging overrides (NOVELOS_MCP_URL) may live in
// web/.env.local or web/.env. Already-exported variables win; .env.local wins over .env.
for (const envFile of [".env.local", ".env"]) {
  const envPath = path.join(webRoot, envFile);
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}
const novelOsRoot = path.resolve(webRoot, "..");
const repositoryRoot = path.resolve(novelOsRoot, "..");
const privateArtifactsPath = path.join(
  novelOsRoot,
  "server",
  "src",
  "modules",
  "admin",
  "private-artifacts",
);
const legacySkillsOutputPath = path.join(
  privateArtifactsPath,
  "novelos-author-skills.zip",
);
const openAiOutputPath = path.join(
  webRoot,
  "public",
  "novelos-author-openai-plugin.zip",
);
const claudeOutputPath = path.join(
  privateArtifactsPath,
  "novelos-author-claude-plugin.zip",
);
const grokOutputPath = path.join(
  privateArtifactsPath,
  "novelos-author-grok-skill.zip",
);
const submissionSourcePath = path.join(
  repositoryRoot,
  "chatgpt-app-submission.json",
);
const submissionOutputPath = path.join(
  webRoot,
  "public",
  "chatgpt-app-submission.json",
);
const authorPluginManifestPath = path.join(
  webRoot,
  "src",
  "modules",
  "auth",
  "presentation",
  "assets",
  "novelos-author-plugin.json",
);
const authorPluginIconPath = path.join(
  webRoot,
  "src",
  "assets",
  "brand",
  "novelos-mark.png",
);
// Review-candidate reuploads retain the first public plugin version.
const OPENAI_PLUGIN_VERSION = "1.0.0";
// Production remote MCP. Never bundle developer-mode .app.json registrations.
// NOVELOS_MCP_URL overrides this SelfHosted production default for other environments.
const LEGACY_PRODUCTION_MCP_URL = "https://example.com/api/v1/mcp";
const DEFAULT_PRODUCTION_MCP_URL = "https://example.com/api/v1/mcp";
const OPENAI_PRODUCTION_MCP_URL =
  process.env.NOVELOS_MCP_URL?.trim() || DEFAULT_PRODUCTION_MCP_URL;

/** Reads a bundled file, pointing skill adapter YAML at the configured MCP URL. */
async function readBundleFile(sourcePath) {
  const content = await readFile(sourcePath);
  if (!sourcePath.endsWith(".yaml")) return content;
  return Buffer.from(
    content
      .toString("utf8")
      .replaceAll(LEGACY_PRODUCTION_MCP_URL, OPENAI_PRODUCTION_MCP_URL)
      .replaceAll(DEFAULT_PRODUCTION_MCP_URL, OPENAI_PRODUCTION_MCP_URL),
    "utf8",
  );
}
const openAiSkillAliases = new Map([
  ["novelos-vietnamese-author-conversation", "novelos-vietnamese-chat"],
]);
const archiveDate = new Date("1980-01-01T00:00:00.000Z");

// Only ChatGPT-specific API/workflow adapters belong in the GPT plugin ZIP.
// Universal NovelOS craft/graph skills are resolved through the GLOBAL catalog.
const gptPluginSkillRoot = path.join(novelOsRoot, "plugins", "gpt-plus", "skills");
const gptPluginSkillNames = [
  "novelos-author-workflow",
  "novelos-outline-workflow",
  "novelos-chapter-continuity",
  "novelos-review-actions",
  "novelos-vietnamese-author-conversation",
];
const claudePluginSkillRoot = path.join(novelOsRoot, "plugins", "claude", "skills");
const grokSkillPath = path.join(novelOsRoot, "plugins", "grok", "SKILL.md");
const grokReferenceRoot = path.join(novelOsRoot, "plugins", "grok", "references");

// Render every agent adapter from the shared source before packaging.
await buildAgentSkillAdapters();

// Each guide ships its on-demand references next to SKILL.md.
function skillReferenceFiles(skillRoot, name) {
  const dir = path.join(skillRoot, name, "references");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .map((file) => [
      `skills/${name}/references/${file}`,
      path.join(dir, file),
    ]);
}

const bundleFiles = new Map(gptPluginSkillNames.flatMap((name) => [
  [
    `skills/${name}/SKILL.md`,
    path.join(gptPluginSkillRoot, name, "SKILL.md"),
  ],
  [
    `skills/${name}/agents/openai.yaml`,
    path.join(gptPluginSkillRoot, name, "agents", "openai.yaml"),
  ],
  ...skillReferenceFiles(gptPluginSkillRoot, name),
]));

// Claude gets its own MCP workflow adapters. Universal craft skills remain
// in the NovelOS GLOBAL catalog and are loaded through NovelOS MCP.
const claudeBundleFiles = new Map(gptPluginSkillNames.flatMap((name) => [
  [`skills/${name}/SKILL.md`, path.join(claudePluginSkillRoot, name, "SKILL.md")],
  ...skillReferenceFiles(claudePluginSkillRoot, name),
]));

async function buildReviewSkillsBundle() {
  const archive = new JSZip();

  for (const [archivePath, sourcePath] of bundleFiles) {
    archive.file(archivePath, await readBundleFile(sourcePath), {
      createFolders: false,
      date: archiveDate,
    });
  }

  return archive.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "UNIX",
  });
}

const REQUIRED_POSITIVE_TEST_CASES = 5;
const REQUIRED_NEGATIVE_TEST_CASES = 3;

/**
 * Builds extensions["com.openai"].review for the OpenAI submission ZIP.
 * Test cases come from chatgpt-app-submission.json (single source). Reviewer
 * credentials are entered in the OpenAI dashboard and must never be bundled.
 */
async function buildOpenAiReviewMetadata() {
  if (!existsSync(submissionSourcePath)) {
    return { test_cases: { positive: [], negative: [] } };
  }
  const submission = JSON.parse(await readFile(submissionSourcePath, "utf8"));
  const seenTools = new Set();
  const positive = [];
  for (const testCase of submission.test_cases ?? []) {
    // One scenario per distinct tool set keeps the required count meaningful.
    if (seenTools.has(testCase.tools_triggered)) continue;
    seenTools.add(testCase.tools_triggered);
    positive.push({
      description: testCase.description,
      prompt: testCase.user_prompt,
      tools_triggered: testCase.tools_triggered,
      expected_behavior: testCase.expected_output,
    });
  }
  const negative = (submission.negative_test_cases ?? []).map((testCase) => ({
    description: testCase.description,
    prompt: testCase.user_prompt,
    expected_behavior: testCase.expected_output,
  }));
  if (
    positive.length < REQUIRED_POSITIVE_TEST_CASES ||
    negative.length < REQUIRED_NEGATIVE_TEST_CASES
  ) {
    throw new Error(
      `OpenAI review needs ${REQUIRED_POSITIVE_TEST_CASES} positive and ${REQUIRED_NEGATIVE_TEST_CASES} negative test cases; found ${positive.length}/${negative.length}.`,
    );
  }
  const review = {
    test_cases: {
      positive: positive.slice(0, REQUIRED_POSITIVE_TEST_CASES),
      negative: negative.slice(0, REQUIRED_NEGATIVE_TEST_CASES),
    },
  };
  const demoRecordingUrl = process.env.NOVELOS_REVIEW_DEMO_URL?.trim();
  if (demoRecordingUrl) {
    review.demo_recording_url = demoRecordingUrl;
  } else {
    console.warn(
      "WARNING: NOVELOS_REVIEW_DEMO_URL is not set; review.demo_recording_url is required for MCP review.",
    );
  }
  return review;
}

async function buildOpenAiPluginBundle() {
  const archive = new JSZip();
  const authorPluginManifest = JSON.parse(
    await readFile(authorPluginManifestPath, "utf8"),
  );
  const submissionMetadata = existsSync(submissionSourcePath)
    ? JSON.parse(await readFile(submissionSourcePath, "utf8"))
    : { release_notes: "Initial source-available release." };
  const starterPrompts =
    authorPluginManifest.extensions?.["com.openai"]?.interface?.defaultPrompt ?? [];
  if (
    starterPrompts.length !== 3 ||
    starterPrompts.some(
      (prompt) =>
        typeof prompt !== "string" ||
        prompt.trim().length === 0 ||
        prompt.length > 128,
    )
  ) {
    throw new Error(
      "The public OpenAI plugin manifest must define exactly three non-empty starter prompts of at most 128 characters each.",
    );
  }
  const reviewMetadata = await buildOpenAiReviewMetadata();
  const openAiPluginManifest = {
    ...authorPluginManifest,
    version: OPENAI_PLUGIN_VERSION,
    extensions: {
      ...authorPluginManifest.extensions,
      "com.openai": {
        ...authorPluginManifest.extensions?.["com.openai"],
        review: {
          ...reviewMetadata,
          prompts: starterPrompts,
        },
        publication: { release_notes: submissionMetadata.release_notes },
      },
    },
  };

  archive.file(
    "plugin.json",
    `${JSON.stringify(openAiPluginManifest, null, 2)}\n`,
    {
      createFolders: false,
      date: archiveDate,
    },
  );
  // ChatGPT performs OAuth DCR + PKCE at connect time; never bundle credentials.
  const openAiMcpManifest = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      novelos: {
        type: "streamable-http",
        url: OPENAI_PRODUCTION_MCP_URL,
        // Never put secrets, tokens, or `headers` here: public submission
        // rejects nonempty server headers; any client secret is entered in the
        // OpenAI portal.
        extensions: {
          "com.openai": {
            auth: {
              type: "oauth",
              client: { mode: "dcr" },
              baseScopes: ["openid", "email", "profile"],
            },
          },
        },
      },
    },
  };
  archive.file("mcp.json", `${JSON.stringify(openAiMcpManifest, null, 2)}\n`, {
    createFolders: false,
    date: archiveDate,
  });
  archive.file(
    "assets/novelos-mark.png",
    await readFile(authorPluginIconPath),
    {
      createFolders: false,
      date: archiveDate,
    },
  );

  for (const [archivePath, sourcePath] of bundleFiles) {
    const sourceSkillName = archivePath.split("/")[1];
    const bundledSkillName = openAiSkillAliases.get(sourceSkillName) ?? sourceSkillName;
    const skillIdentity = `${openAiPluginManifest.name}:${bundledSkillName}`;
    if (skillIdentity.length > 64) {
      throw new Error(`OpenAI skill identity exceeds 64 characters: ${skillIdentity}`);
    }

    const bundledPath = archivePath.replace(
      `skills/${sourceSkillName}/`,
      `skills/${bundledSkillName}/`,
    );
    const sourceContent = await readBundleFile(sourcePath);
    let bundledContent = sourceContent;
    if (sourceSkillName !== bundledSkillName && archivePath.endsWith("/SKILL.md")) {
      const originalName = `name: ${sourceSkillName}`;
      const sourceText = sourceContent.toString("utf8");
      if (!sourceText.includes(originalName)) {
        throw new Error(`Missing expected skill frontmatter name: ${sourceSkillName}`);
      }
      bundledContent = Buffer.from(
        sourceText.replace(originalName, `name: ${bundledSkillName}`),
        "utf8",
      );
    }
    archive.file(bundledPath, bundledContent, {
      createFolders: false,
      date: archiveDate,
    });
  }

  return archive.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "UNIX",
  });
}

async function buildClaudePluginBundle() {
  const archive = new JSZip();
  const authorPluginManifest = JSON.parse(
    await readFile(authorPluginManifestPath, "utf8"),
  );
  const openAiInterface =
    authorPluginManifest.extensions?.["com.openai"]?.interface ?? {};
  // Claude Code plugin manifest: https://code.claude.com/docs/en/plugins-reference
  const claudePluginManifest = {
    name: authorPluginManifest.name,
    displayName: openAiInterface.displayName,
    description: authorPluginManifest.description,
    version: authorPluginManifest.version,
    author: authorPluginManifest.author,
    homepage: authorPluginManifest.homepage,
    keywords: ["novelos", "fiction", "writing", "mcp"],
    icon: "./assets/novelos-mark.png",
    supportUrl: openAiInterface.supportURL,
    privacyPolicyUrl: openAiInterface.privacyPolicyURL,
    termsOfServiceUrl: openAiInterface.termsOfServiceURL,
  };
  // Plugin-root .mcp.json wraps servers in "mcpServers". OAuth is negotiated
  // by the client at connect time; never bundle credentials.
  const claudeMcpConfig = {
    mcpServers: {
      "novelos-author": {
        type: "http",
        url: OPENAI_PRODUCTION_MCP_URL,
      },
    },
  };

  archive.file(
    ".claude-plugin/plugin.json",
    `${JSON.stringify(claudePluginManifest, null, 2)}\n`,
    {
      createFolders: false,
      date: archiveDate,
    },
  );
  archive.file(".mcp.json", `${JSON.stringify(claudeMcpConfig, null, 2)}\n`, {
    createFolders: false,
    date: archiveDate,
  });
  archive.file(
    "assets/novelos-mark.png",
    await readFile(authorPluginIconPath),
    {
      createFolders: false,
      date: archiveDate,
    },
  );

  for (const [archivePath, sourcePath] of claudeBundleFiles) {
    archive.file(archivePath, await readFile(sourcePath), {
      createFolders: false,
      date: archiveDate,
    });
  }

  return archive.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "UNIX",
  });
}

async function buildGrokSkillBundle() {
  const archive = new JSZip();
  archive.file("SKILL.md", await readFile(grokSkillPath), {
    createFolders: false,
    date: archiveDate,
  });

  // References are rendered from plugins/shared by build-agent-skill-adapters.
  for (const file of readdirSync(grokReferenceRoot).filter((name) => name.endsWith(".md")).sort()) {
    const reference = await readFile(path.join(grokReferenceRoot, file), "utf8");
    if (/Claude|ChatGPT|GPT plugin|Distribution boundary/u.test(reference)) {
      throw new Error(`Grok reference contains another agent's adapter text: ${file}`);
    }
    archive.file(`references/${file}`, reference, {
      createFolders: false,
      date: archiveDate,
    });
  }

  return archive.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
    platform: "UNIX",
  });
}

await mkdir(path.dirname(openAiOutputPath), { recursive: true });
await writeFile(openAiOutputPath, await buildOpenAiPluginBundle());
console.log(openAiOutputPath);
if (!process.argv.includes("--openai-only")) {
  await mkdir(privateArtifactsPath, { recursive: true });
  await writeFile(legacySkillsOutputPath, await buildReviewSkillsBundle());
  await writeFile(claudeOutputPath, await buildClaudePluginBundle());
  await writeFile(grokOutputPath, await buildGrokSkillBundle());
  console.log(legacySkillsOutputPath);
  console.log(claudeOutputPath);
  console.log(grokOutputPath);
  if (existsSync(submissionSourcePath)) {
    await writeFile(submissionOutputPath, await readFile(submissionSourcePath));
    console.log(submissionOutputPath);
  }
}
