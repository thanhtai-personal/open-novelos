import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { NovelProject, WorkspaceIdeaRecord } from "@/modules/studio/domain/studio.types";
import { appRoot, readJson, writeJsonAtomic } from "@/modules/studio/infrastructure/studio-server.utils";

type ProjectRegistry = {
  schemaVersion: string;
  defaultProjectId: string;
  projects: NovelProject[];
};

function slugifyProject(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/giu, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56) || "novel-project";
}

async function availableProjectId(title: string, registry: ProjectRegistry) {
  const base = slugifyProject(title);
  let id = base;
  let suffix = 2;
  while (registry.projects.some((row) => row.id === id) || fs.existsSync(path.join(appRoot(), "projects", id))) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  return id;
}

function projectConfig(projectId: string, projectName: string) {
  return {
    schemaVersion: "3.0",
    projectName,
    defaultLanguage: "vi",
    chapterIdPattern: "^chapter-\\d{4,}$",
    chapterPadding: 4,
    authorityRoots: ["canon", "characters", "writing-profile", "ideas", "README.md", "AGENTS.md"],
    chapterRoots: ["manuscript/raw", "manuscript/drafts", "manuscript/ready", "publishing"],
    runtimeRoot: ".novelos",
    limits: { maxFileBytes: 2097152, maxSearchResults: 100, maxSnippetLength: 500 },
    storyRuntime: {
      sectionMaxChars: 5200,
      sectionOverlapChars: 450,
      excludedSourceRoots: ["ideas/archive"],
    },
    writingRuntime: {
      // Planning and evaluation are author-controlled aids. They may add
      // warnings, but never become a permission gate for writing prose.
      requireScenePlan: false,
      requireWritingEval: false,
      blockOnCriticalFail: false,
      criticalDimensions: ["continuity", "scenePurpose", "characterAgency", "genreFit"],
      goldCorpusRoots: ["writing-profile/examples/gold"],
      contrastCorpusRoots: ["writing-profile/examples/bad-to-good"],
      preferenceMemoryRoot: ".novelos/state/writing",
      rawChapterRoot: "manuscript/raw",
      draftChapterRoot: "manuscript/drafts",
      readyChapterRoot: "manuscript/ready",
    },
    writingProfile: {
      language: "vi",
      primaryGenre: "xianxia",
      secondaryGenres: [],
      styleProfile: ["cinematic", "restrained"],
      register: "neutral",
      classicalLevel: 0,
      hanVietLevel: "medium",
      englishUsage: "technical-only",
      dialogue: "natural",
      description: "medium",
      proseDensity: "medium",
      projectGlossary: {
        preferred: [],
        protectedTerms: [],
        forbidden: [],
        allowedEnglish: ["AI", "GPS"],
      },
    },
    projectId,
    ai: {
      defaultProvider: "ollama",
      providers: {
        ollama: {
          baseUrl: "http://127.0.0.1:11434",
          model: "qwen3.5:9b",
          temperature: 0.35,
          numCtx: 8192,
          timeoutMs: 900000,
          autoCritique: true,
          maxRevisionPasses: 1,
        },
      },
    },
    storyGraph: {
      sourceRoots: ["canon", "characters", "ideas", "writing-profile", "research", "README.md", "AGENTS.md"],
      relationAuthority: "node-edge",
      sourceFileRole: "provenance",
    },
  };
}

function projectIdea(idea: WorkspaceIdeaRecord) {
  const now = new Date().toISOString();
  return `# IDEA-0001 — ${idea.title}

**Idea ID:** \`IDEA-0001\`
**Status:** \`CANDIDATE\`
**Type:** \`${idea.type}\`
**Scope:** \`${idea.scope || "OPEN"}\`
**Priority:** \`${idea.priority}\`
**Origin:** \`WORKSPACE:${idea.id}\`
**Tags:** \`${idea.tags || ""}\`
**Owner links:** \`\`
**Created:** \`${now}\`
**Updated:** \`${now}\`

## Tóm tắt

${idea.summary || idea.title}

## Giá trị truyện

${idea.storyValue || "Chưa khóa; phát triển trong project."}

## Ràng buộc / guard

${idea.constraints || "Ý tưởng bootstrap chưa phải canon. Phải adopt vào owner/outline của project trước khi coi là CURRENT."}

## Ghi chú triển khai

Nguồn: NovelOS workspace idea \`${idea.id}\`.

${idea.notes || ""}
`;
}

function ideaRegistry(idea: WorkspaceIdeaRecord) {
  return `# IDEA REGISTRY

> Backlog ý tưởng **của project này**. Idea không phải canon cho tới khi được adopt vào owner/outline CURRENT.

| ID | Status | Type | Priority | Scope | Ý tưởng | Origin |
|---|---|---|---|---|---|---|
| [IDEA-0001](items/IDEA-0001_bootstrap.md) | CANDIDATE | ${idea.type} | ${idea.priority} | ${idea.scope || "OPEN"} | ${idea.title.replace(/\|/g, "\\|")} | WORKSPACE:${idea.id} |
`;
}

async function writeProjectScaffold(projectRoot: string, projectId: string, idea: WorkspaceIdeaRecord) {
  const dirs = [
    "canon",
    "characters",
    "ideas/items",
    "ideas/archive",
    "writing-profile",
    "manuscript/raw",
    "manuscript/drafts",
    "manuscript/ready",
    "publishing",
    "research",
    "web",
    ".novelos/config",
  ];
  for (const dir of dirs) await fsp.mkdir(path.join(projectRoot, dir), { recursive: true });

  await fsp.writeFile(path.join(projectRoot, "README.md"), `# ${idea.title}

Project được bootstrap từ NovelOS workspace idea \`${idea.id}\`.

## Premise ban đầu

${idea.summary || idea.title}

> Premise bootstrap là creative source ban đầu, chưa tự động là canon. Dùng \`ideas/items/IDEA-0001_bootstrap.md\` làm provenance rồi phát triển owner CURRENT.
`, "utf8");
  await fsp.writeFile(path.join(projectRoot, "AGENTS.md"), `# Project Source Rules

- \`canon/\`, \`characters/\`, \`writing-profile/\` là source owner khi đã được tác giả khóa.
- \`ideas/\` là creative backlog/provenance; CANDIDATE không phải canon.
- Mọi thay đổi source cần NovelOS preflight/sync/health theo workflow repository.
`, "utf8");
  await fsp.writeFile(path.join(projectRoot, "canon", "README.md"), "# Canon\n\nChưa có owner canon. Tạo owner theo story design đã được duyệt.\n", "utf8");
  await fsp.writeFile(path.join(projectRoot, "characters", "README.md"), "# Characters\n\nHồ sơ nhân vật CURRENT của project.\n", "utf8");
  await fsp.writeFile(path.join(projectRoot, "writing-profile", "README.md"), "# Writing Profile\n\nKhóa phong cách và guard prose của project tại đây.\n", "utf8");
  await fsp.writeFile(path.join(projectRoot, "ideas", "000_IDEA_REGISTRY.md"), ideaRegistry(idea), "utf8");
  await fsp.writeFile(path.join(projectRoot, "ideas", ".next-id"), "2\n", "utf8");
  await fsp.writeFile(path.join(projectRoot, "ideas", "items", "IDEA-0001_bootstrap.md"), projectIdea(idea), "utf8");
  await writeJsonAtomic(path.join(projectRoot, ".novelos", "config", "novel-os.json"), projectConfig(projectId, idea.title));
  await writeJsonAtomic(path.join(projectRoot, "package.json"), {
    name: projectId,
    private: true,
    scripts: {
      novel: `node ../../bin/novelos.mjs --project ${projectId}`,
      "novel:index": `node ../../bin/novelos.mjs --project ${projectId} index`,
      "novel:status": `node ../../bin/novelos.mjs --project ${projectId} status`,
      "novel:sync": `node ../../bin/novelos.mjs --project ${projectId} sync`,
      "novel:task": `node ../../bin/novelos.mjs --project ${projectId} task`,
      "novel:smoke": `node ../../bin/novelos.mjs --project ${projectId} smoke`,
    },
  });
}

export async function bootstrapProjectFromWorkspaceIdea(idea: WorkspaceIdeaRecord) {
  const registryFile = path.join(appRoot(), "config", "projects.json");
  const registry = await readJson<ProjectRegistry>(registryFile, {
    schemaVersion: "1.0",
    defaultProjectId: "",
    projects: [],
  });
  const id = await availableProjectId(idea.title, registry);
  const projectRoot = path.join(appRoot(), "projects", id);
  const project: NovelProject = {
    id,
    name: idea.title,
    language: "vi",
    status: "building",
    root: `projects/${id}`,
    runtimeRoot: ".novelos",
    manuscriptRoot: "manuscript",
    websiteRoot: "web",
    description: idea.summary || `Project tạo từ ${idea.id}.`,
  };

  try {
    await writeProjectScaffold(projectRoot, id, idea);
    await writeJsonAtomic(registryFile, {
      ...registry,
      defaultProjectId: registry.defaultProjectId || id,
      projects: [...registry.projects, project],
    });
    return { ...project, resolvedRoot: projectRoot, sourceIdeaId: idea.id };
  } catch (error) {
    await fsp.rm(projectRoot, { recursive: true, force: true });
    throw error;
  }
}
