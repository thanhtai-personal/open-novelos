import {
  boldField,
  commaList,
  frontmatter,
  headingTitle,
  mapIdeaStatus,
  slugify,
  stripFrontmatter,
} from "@novelos/root/shared/story-markdown/markdown-utils.mjs";

const MOTIF_CATEGORY_BY_SECTION = {
  "reader-pull-motif-library.md": {
    A: "FORESHADOWING",
    B: "PLOT_ENGINE",
    C: "RELATIONSHIP",
    D: "WORLDBUILDING",
    E: "TRAGEDY",
    F: "PROGRESSION",
    G: "HUMOR",
    H: "PAYOFF",
  },
  "xianxia-lived-history-motif-bank.md": {
    T: "TOURNAMENT",
    B: "SECRET_REALM",
    W: "WAR",
    X: "SACRIFICE",
    G: "RESOURCE_CONFLICT",
    F: "FACTION",
    M: "MARKET",
    H: "PURSUIT",
    I: "INHERITANCE",
    Q: "MYSTERY",
    D: "DISASTER",
    C: "CRAFT",
  },
};

export function parseIdeaResource(content, sourceRef) {
  const id =
    boldField(content, "Idea ID") ||
    sourceRef.match(/IDEA-\d+/iu)?.[0] ||
    slugify(sourceRef);
  const ownerLinks = splitReferences(boldField(content, "Owner links"));
  const storyFunctions = commaList(boldField(content, "Story functions"));
  const sourceStatus = String(
    boldField(content, "Status") || "NEW",
  ).toUpperCase();
  const workflowStatus = mapIdeaStatus(sourceStatus);
  const type = String(boldField(content, "Type") || "OTHER").toUpperCase();
  const role = String(boldField(content, "Role") || "PROJECT").toUpperCase();
  const creativeScope = normalizeCreativeScope(
    boldField(content, "Creative scope") || boldField(content, "Idea scope"),
    type,
    role,
  );
  return {
    canonicalId: id,
    sourceKey: id,
    title: headingTitle(content, id).replace(/^IDEA-\d+\s*[—-]\s*/iu, ""),
    summary: markdownSection(content, "Tóm tắt"),
    contentMd: content,
    sourceStatus,
    status: workflowStatus,
    creativeScope,
    priority: normalizePriority(boldField(content, "Priority")),
    tags: commaList(boldField(content, "Tags")),
    characters: referencesByKind(ownerLinks, /characters?\//iu),
    locations: referencesByKind(ownerLinks, /worlds?|location|địa/iu),
    arcRefs: referencesByKind(ownerLinks, /outline|canon\/05|arc|p\d/i),
    themeRefs: storyFunctions,
    origin: boldField(content, "Origin") || "SOURCE",
    metadata: compactObject({
      canonicalId: id,
      sourceStatus,
      workflowStatus,
      type,
      role,
      scope: boldField(content, "Scope") || null,
      creativeScope,
      ownerLinks,
      patternId: boldField(content, "Pattern ID") || null,
      motifFamilies: commaList(boldField(content, "Motif families")),
      storyFunctions,
      pressureAxes: commaList(boldField(content, "Pressure axes")),
      retrievalKeys: splitReferences(boldField(content, "Retrieval keys")),
      sourceWorks: splitReferences(boldField(content, "Source works")),
      useWhen: boldField(content, "Use when") || null,
      avoidWhen: boldField(content, "Avoid when") || null,
    }),
  };
}

export function parseStyleResource(content, sourceRef, resourceKind) {
  const metadata = frontmatter(content);
  const explicitKind = String(
    resourceKind || boldField(content, "Resource kind") || "STYLE_PROFILE",
  ).toUpperCase();
  const kind = explicitKind === "SCENE_DESCRIPTION"
    ? "SCENE_DESCRIPTION"
    : "STYLE_PROFILE";
  const status = String(metadata.status || boldField(content, "Status") || "ACTIVE").toUpperCase();
  const frontmatterTags = parseInlineList(metadata.tags);
  const frontmatterFacets = parseInlineList(metadata.facets);
  const frontmatterSearchTerms = parseInlineList(metadata.search_terms);
  const indexTerms = uniqueValues([
    ...frontmatterSearchTerms,
    metadata.scene_class,
    metadata.scene_type,
  ]);
  const facetKeys = uniqueValues([
    ...frontmatterFacets,
    ...parseInlineList(metadata.facet_keys),
  ]);
  const taxonomyKey = styleTaxonomyKey(metadata);
  return {
    sourceKey: sourceRef,
    name: headingTitle(stripFrontmatter(content), basenameFromRef(sourceRef) || "Style resource"),
    summary:
      markdownSection(content, "Tóm tắt") ||
      metadata.summary ||
      boldField(content, "Summary") ||
      firstParagraph(stripFrontmatter(content)),
    instructionMd: content,
    resourceKind: kind,
    status: ["ACTIVE", "DRAFT", "DEPRECATED", "ARCHIVED"].includes(status)
      ? status
      : "ACTIVE",
    tags: uniqueValues([
      ...commaList(boldField(content, "Tags")),
      ...frontmatterTags,
      ...frontmatterFacets,
    ]),
    applicableContexts: uniqueValues([
      ...commaList(boldField(content, "Applicable contexts")),
      ...parseInlineList(metadata.use_when),
    ]),
    avoidContexts: uniqueValues([
      ...commaList(boldField(content, "Avoid contexts")),
      ...parseInlineList(metadata.avoid_when),
    ]),
    genreRefs: uniqueValues([
      ...commaList(boldField(content, "Genres")),
      ...parseInlineList(metadata.genres),
    ]),
    ...(taxonomyKey ? { taxonomyKey } : {}),
    indexTerms,
    facetKeys,
    priority: Number.parseInt(metadata.priority || boldField(content, "Priority"), 10) || 0,
  };
}

function parseInlineList(value) {
  if (value === undefined || value === null || value === "") return [];
  const source = String(value).trim();
  if (!source) return [];
  const body = source.startsWith("[") && source.endsWith("]")
    ? source.slice(1, -1)
    : source;
  return body
    .split(",")
    .map((item) => item.trim().replace(/^['"]|['"]$/gu, ""))
    .filter(Boolean);
}

function uniqueValues(values) {
  return Array.from(new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean)));
}

function styleTaxonomyKey(metadata) {
  const explicit = String(metadata.taxonomy_key || metadata.taxonomy || "").trim();
  if (explicit) return explicit.toLowerCase();
  const sceneClass = String(metadata.scene_class || "").toLowerCase();
  const family = {
    combat: "scene.combat.general",
    war: "scene.combat.general",
    scenery: "scene.setting.general",
    formation: "scene.craft.formation.general",
    breakthrough: "scene.description.general",
    power: "scene.description.general",
    relationship: "scene.interaction.dialogue.general",
    character: "scene.expression.emotion.general",
  }[sceneClass];
  return family;
}

export function parseMotifResources(content, sourceRef) {
  const sourceName = sourceRef.split("/").pop()?.toLowerCase() || "";
  const lines = content.split(/\r?\n/u);
  const entries = [];
  let parent = "";

  for (let index = 0; index < lines.length; index += 1) {
    const parentMatch = /^##\s+(.+)$/u.exec(lines[index]);
    if (parentMatch) {
      parent = parentMatch[1].trim();
      continue;
    }
    const motifMatch = /^###\s+(.+)$/u.exec(lines[index]);
    if (!motifMatch) continue;

    const body = [];
    let cursor = index + 1;
    while (cursor < lines.length && !/^#{2,3}\s+/u.test(lines[cursor])) {
      body.push(lines[cursor]);
      cursor += 1;
    }
    index = cursor - 1;

    const heading = motifMatch[1].trim();
    const descriptionMd = body.join("\n").trim();
    if (descriptionMd.length < 20) continue;
    const category = motifCategory(sourceName, parent);
    const indexMetadata = motifIndexMetadata(descriptionMd);
    entries.push({
      sourceKey: `${sourceRef}#${slugify(heading)}`,
      name: heading.replace(/^[A-Z]?\d+(?:\.\d+)?[.)]?\s*/iu, "").trim(),
      summary:
        boldField(descriptionMd, "Pull") || firstParagraph(descriptionMd),
      descriptionMd,
      category,
      ...indexMetadata,
      tags: motifTags(heading, parent, category, descriptionMd),
      applicableContexts: bulletsAfterLabel(descriptionMd, "Dùng tốt khi"),
      avoidContexts: [
        ...bulletsAfterLabel(descriptionMd, "Tránh khi"),
        ...guardValues(descriptionMd),
      ],
      compatibleMotifs: motifReferences(
        descriptionMd,
        "Compatible motifs",
        "Tương thích",
      ),
      conflictingMotifs: motifReferences(
        descriptionMd,
        "Conflicting motifs",
        "Xung đột",
      ),
      repetitionFamily:
        boldField(descriptionMd, "Repetition family") ||
        boldField(descriptionMd, "Họ lặp") ||
        slugify(parent) ||
        null,
    });
  }

  return entries;
}

export function parseSingleMotifResource(content, sourceRef) {
  const title = headingTitle(content, basenameFromRef(sourceRef) || "Motif");
  const category = (
    boldField(content, "Category") ||
    boldField(content, "Loại") ||
    "GENERAL"
  )
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/gu, "_");
  const status = String(boldField(content, "Status") || "ACTIVE").toUpperCase();
  const indexMetadata = motifIndexMetadata(content);
  return {
    sourceKey:
      boldField(content, "Motif ID") || `${sourceRef}#${slugify(title)}`,
    name: title,
    summary:
      markdownSection(content, "Tóm tắt") ||
      boldField(content, "Summary") ||
      firstParagraph(content),
    descriptionMd: content,
    category: category || "GENERAL",
    ...indexMetadata,
    status: ["ACTIVE", "DRAFT", "DEPRECATED", "ARCHIVED"].includes(status)
      ? status
      : "ACTIVE",
    tags: commaList(boldField(content, "Tags")),
    applicableContexts: bulletsAfterLabel(content, "Dùng tốt khi"),
    avoidContexts: bulletsAfterLabel(content, "Tránh khi"),
    compatibleMotifs: motifReferences(
      content,
      "Compatible motifs",
      "Tương thích",
    ),
    conflictingMotifs: motifReferences(
      content,
      "Conflicting motifs",
      "Xung đột",
    ),
    repetitionFamily:
      boldField(content, "Repetition family") ||
      boldField(content, "Họ lặp") ||
      null,
  };
}

export function markdownSection(content, heading) {
  const lines = content.split(/\r?\n/u);
  const target = heading.trim().toLowerCase();
  let start = -1;
  let level = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(#{2,6})\s+(.+)$/u.exec(lines[index]);
    if (!match || match[2].trim().toLowerCase() !== target) continue;
    start = index + 1;
    level = match[1].length;
    break;
  }
  if (start < 0) return "";

  const body = [];
  for (let index = start; index < lines.length; index += 1) {
    const next = /^(#{2,6})\s+/u.exec(lines[index]);
    if (next && next[1].length <= level) break;
    body.push(lines[index]);
  }
  return body.join("\n").trim();
}

function motifIndexMetadata(content) {
  return {
    taxonomyKey:
      boldField(content, "Taxonomy") ||
      boldField(content, "Taxonomy key") ||
      null,
    indexTerms: commaList(
      boldField(content, "Index terms") ||
      boldField(content, "Retrieval terms"),
    ),
    facetKeys: commaList(
      boldField(content, "Facets") ||
      boldField(content, "Facet keys"),
    ),
  };
}

function motifCategory(sourceName, parent) {
  const code = /^([A-Z])(?:\.|\d|\s)/u.exec(parent)?.[1] || "";
  return MOTIF_CATEGORY_BY_SECTION[sourceName]?.[code] || "GENERAL";
}

function bulletsAfterLabel(content, label) {
  const lines = content.split(/\r?\n/u);
  const pattern = new RegExp(
    `^\\*\\*${escapeRegExp(label)}:\\*\\*\\s*(.*)$`,
    "iu",
  );
  for (let index = 0; index < lines.length; index += 1) {
    const match = pattern.exec(lines[index]);
    if (!match) continue;
    const values = match[1].trim() ? [match[1].trim()] : [];
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const bullet = /^\s*[-*]\s+(.+)$/u.exec(lines[cursor]);
      if (bullet) {
        values.push(bullet[1].trim());
        continue;
      }
      if (lines[cursor].trim()) break;
    }
    return values;
  }
  return [];
}

function guardValues(content) {
  const guard = boldField(content, "Guard");
  return guard ? [guard] : [];
}

function motifReferences(content, primaryLabel, alternateLabel) {
  return commaList(
    boldField(content, primaryLabel) || boldField(content, alternateLabel),
  );
}

function firstParagraph(content) {
  return (
    content
      .split(/\n\s*\n/u)
      .map((part) => part.replace(/^#+\s+/gmu, "").trim())
      .find((part) => part && !part.startsWith("**")) || ""
  );
}

function normalizeCreativeScope(value, type, role) {
  const fallback = role === "SOURCE_PATTERN"
    ? "MOTIF"
    : type === "SCENE"
      ? "SCENE"
      : type === "WORLDBUILDING"
        ? "WORLD_INITIAL"
        : ["ARC", "FORESHADOW", "MYSTERY", "CHARACTER", "PAYOFF", "CRAFT"].includes(type)
          ? "MOTIF"
          : "GENERAL";
  const normalized = String(value || fallback)
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/gu, "_");
  if (["WORLD_INITIAL", "MOTIF", "SCENE", "GENERAL"].includes(normalized)) {
    return normalized;
  }
  return "GENERAL";
}

function motifTags(heading, parent, category, body) {
  const keywords =
    `${heading} ${parent} ${body}`
      .toLowerCase()
      .match(/[\p{L}\p{N}-]{4,}/gu)
      ?.slice(0, 10) || [];
  return Array.from(new Set([category.toLowerCase(), ...keywords]));
}

function splitReferences(value) {
  return String(value || "")
    .split(/[;,]/u)
    .map((entry) => entry.trim().replace(/^`|`$/gu, ""))
    .filter((entry) => entry && !/^none\b/iu.test(entry));
}

function referencesByKind(values, pattern) {
  return values.filter((value) => pattern.test(value));
}

function normalizePriority(value) {
  const normalized = String(value || "").toUpperCase();
  return ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(normalized)
    ? normalized
    : "MEDIUM";
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, child]) =>
        child !== null &&
        child !== "" &&
        !(Array.isArray(child) && child.length === 0),
    ),
  );
}

function basenameFromRef(sourceRef) {
  const normalized = String(sourceRef).replaceAll("\\", "/");
  const name = normalized.split("/").pop() || "";
  return name.replace(/\.md$/iu, "");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
