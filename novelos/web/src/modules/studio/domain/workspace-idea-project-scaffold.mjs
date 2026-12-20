const PROJECT_DIRECTORIES = [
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

export function localProjectIdForIdea(title) {
  return String(title ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/đ/giu, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, 56) || "novel-project";
}

export function buildWorkspaceIdeaProjectScaffold(
  idea,
  { projectId = localProjectIdForIdea(idea.title), now = new Date().toISOString() } = {},
) {
  const title = String(idea.title ?? "").trim();
  if (!title) throw new Error("WORKSPACE_IDEA_TITLE_REQUIRED");
  const sourceIdeaId = String(idea.id ?? "").trim();
  if (!sourceIdeaId) throw new Error("WORKSPACE_IDEA_ID_REQUIRED");

  return {
    projectId,
    directories: [...PROJECT_DIRECTORIES],
    files: {
      "README.md": projectReadme(idea),
      "AGENTS.md": projectSourceRules(),
      "canon/README.md": "# Canon\n\nChưa có owner canon. Tạo owner theo story design đã được duyệt.\n",
      "characters/README.md": "# Characters\n\nHồ sơ nhân vật CURRENT của project.\n",
      "writing-profile/README.md": "# Writing Profile\n\nKhóa phong cách và guard prose của project tại đây.\n",
      "ideas/000_IDEA_REGISTRY.md": ideaRegistry(idea),
      "ideas/.next-id": "2\n",
      "ideas/items/IDEA-0001_bootstrap.md": projectIdea(idea, now),
      ".novelos/config/novel-os.json": `${JSON.stringify(projectConfig(projectId, title), null, 2)}\n`,
    },
  };
}

function projectReadme(idea) {
  return `# ${idea.title}

Project được bootstrap từ NovelOS workspace idea \`${idea.id}\`.

## Premise ban đầu

${idea.summary || idea.title}

> Premise bootstrap là creative source ban đầu, chưa tự động là canon. Dùng \`ideas/items/IDEA-0001_bootstrap.md\` làm provenance rồi phát triển owner CURRENT.
`;
}

function projectSourceRules() {
  return `# Project Source Rules

- \`canon/\`, \`characters/\`, \`writing-profile/\` là source owner khi đã được tác giả khóa.
- \`ideas/\` là creative backlog/provenance; CANDIDATE không phải canon.
- Mọi thay đổi source cần NovelOS preflight/sync/health theo workflow repository.
`;
}

function projectIdea(idea, now) {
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

function ideaRegistry(idea) {
  const safeTitle = String(idea.title).replace(/\|/gu, "\\|");
  return `# IDEA REGISTRY

> Backlog ý tưởng **của project này**. Idea không phải canon cho tới khi được adopt vào owner/outline CURRENT.

| ID | Status | Type | Priority | Scope | Ý tưởng | Origin |
|---|---|---|---|---|---|---|
| [IDEA-0001](items/IDEA-0001_bootstrap.md) | CANDIDATE | ${idea.type} | ${idea.priority} | ${idea.scope || "OPEN"} | ${safeTitle} | WORKSPACE:${idea.id} |
`;
}

function projectConfig(projectId, projectName) {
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
    storyRuntime: { sectionMaxChars: 5200, sectionOverlapChars: 450, excludedSourceRoots: ["ideas/archive"] },
    writingRuntime: {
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
      projectGlossary: { preferred: [], protectedTerms: [], forbidden: [], allowedEnglish: ["AI", "GPS"] },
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
