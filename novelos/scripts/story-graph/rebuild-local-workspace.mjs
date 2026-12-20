#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseWorkspaceRecord } from "../../web/src/modules/workspace-sync/domain/workspace-record-parser.mjs";
import {
  applyOutlineGraphSidecar,
  buildLocalWorkspaceStoryGraph,
  validateLocalWorkspaceStoryGraph,
} from "../../web/src/modules/workspace-sync/domain/local-story-graph-rebuild.mjs";

const SUPPORTED_ROOTS = [
  "canon", "characters", "worlds", "outlines", "timelines",
  "manuscript", "ideas", "motifs", "skills", "writing-profile",
];

export async function rebuildLocalWorkspace({ workspaceRoot, promote = false } = {}) {
  const root = path.resolve(workspaceRoot ?? "");
  await assertWorkspace(root);
  const registry = await readJson(path.join(root, ".novelos", "sync.json"), { mappings: {} });
  const scan = await scanWorkspace(root, registry);
  const generatedAt = new Date(scan.latestMtimeMs || 0).toISOString();
  const graph = buildLocalWorkspaceStoryGraph({ records: scan.records, generatedAt });
  appendScanIssues(graph, scan.issues);

  const repeat = buildLocalWorkspaceStoryGraph({ records: scan.records, generatedAt });
  appendScanIssues(repeat, scan.issues);
  const deterministic = stableJson(repeat) === stableJson(graph);
  if (!deterministic) throw new Error("STORY_GRAPH_REBUILD_NOT_DETERMINISTIC");

  const validation = validateLocalWorkspaceStoryGraph(graph);
  graph.status = validation.valid ? "VALIDATED" : "INVALID";
  const contentHash = sha256(stableJson(graph));
  graph.contentHash = contentHash;

  const graphRoot = path.join(root, ".novelos", "state", "graph");
  const candidatePath = path.join(graphRoot, "candidates", `story-graph.${contentHash.slice(0, 16)}.json`);
  await writeJsonAtomic(candidatePath, graph);

  const activePath = path.join(graphRoot, "story-graph.json");
  const previous = await readJson(activePath, null);
  let backupPath = null;
  let promoted = false;
  if (promote) {
    if (!validation.valid) throw new Error("STORY_GRAPH_CANDIDATE_INVALID");
    if (previous && stableJson(previous) !== stableJson(graph)) {
      const oldHash = sha256(stableJson(previous)).slice(0, 16);
      backupPath = path.join(graphRoot, "backups", `story-graph.${oldHash}.json`);
      await writeJsonAtomic(backupPath, previous);
    }
    await writeJsonAtomic(activePath, graph);
    promoted = true;
  }

  const report = buildReport({
    root, graph, previous, validation, scan, deterministic,
    candidatePath, activePath, backupPath, promoted,
  });
  const reportRoot = path.join(root, ".novelos", "reports");
  const reportJsonPath = path.join(reportRoot, `story-graph-rebuild.${contentHash.slice(0, 16)}.json`);
  const reportMarkdownPath = path.join(reportRoot, `story-graph-rebuild.${contentHash.slice(0, 16)}.md`);
  await writeJsonAtomic(reportJsonPath, report);
  await writeTextAtomic(reportMarkdownPath, markdownReport(report));
  return { graph, report, candidatePath, activePath, reportJsonPath, reportMarkdownPath };
}

async function scanWorkspace(root, registry) {
  const mappings = registry?.mappings && typeof registry.mappings === "object"
    ? registry.mappings : {};
  const records = [];
  const issues = [];
  let latestMtimeMs = 0;
  let markdownFiles = 0;
  let ignoredFiles = 0;
  let missingMetadataFiles = 0;

  for (const folder of SUPPORTED_ROOTS) {
    const absolute = path.join(root, folder);
    for (const file of await walkMarkdownFiles(absolute)) {
      markdownFiles += 1;
      const sourceRef = slash(path.relative(root, file));
      const sourceContent = await readFile(file, "utf8");
      const fileStat = await stat(file);
      latestMtimeMs = Math.max(latestMtimeMs, fileStat.mtimeMs);
      const metadataPath = `${file}.metadata`;
      const metadata = await readJson(metadataPath, null);
      if (!metadata) missingMetadataFiles += 1;
      if (metadata) {
        const metadataStat = await stat(metadataPath);
        latestMtimeMs = Math.max(latestMtimeMs, metadataStat.mtimeMs);
      }
      let skillIndex;
      if (/^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u.test(sourceRef)) {
        skillIndex = await readJson(file.replace(/SKILL\.md$/u, "skill.index.json"), undefined);
      }
      try {
        const parsed = await parseWorkspaceRecord(
          sourceRef,
          sourceContent,
          typeof metadata?.syncId === "string" ? metadata.syncId : undefined,
          skillIndex,
          metadata ?? undefined,
        );
        if (!parsed) {
          ignoredFiles += 1;
          continue;
        }
        const mapping = parsed.syncId ? mappings[parsed.syncId] : null;
        let record = {
          ...parsed,
          ...(typeof mapping?.cloudId === "string" ? { cloudId: mapping.cloudId } : {}),
          ...(Number.isInteger(mapping?.cloudRevision) ? { revision: mapping.cloudRevision } : {}),
        };
        const graphSidecarPath = `${file}.story-graph.json`;
        const graphSidecar = await readJson(graphSidecarPath, null);
        if (graphSidecar) {
          const graphSidecarStat = await stat(graphSidecarPath);
          latestMtimeMs = Math.max(latestMtimeMs, graphSidecarStat.mtimeMs);
          record = applyOutlineGraphSidecar(record, graphSidecar);
        }
        records.push(record);
      } catch (error) {
        issues.push({
          code: "SOURCE_PARSE_FAILED",
          severity: "critical",
          sourcePath: sourceRef,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  return { records, issues, latestMtimeMs, markdownFiles, ignoredFiles, missingMetadataFiles };
}

function appendScanIssues(graph, issues) {
  graph.issues.push(...issues);
  graph.counts.criticalIssues = graph.issues.filter((row) => row.severity === "critical").length;
  graph.counts.warnings = graph.issues.filter((row) => row.severity === "warning").length;
}

function buildReport({ root, graph, previous, validation, scan, deterministic,
  candidatePath, activePath, backupPath, promoted }) {
  const previousCounts = previous?.counts ?? null;
  const l1Nodes = graph.nodes.filter((node) =>
    node.kind === "outline" && Number(node.data?.resolutionLevel) === 1);
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const canonLinksByOutline = new Map();
  for (const edge of graph.edges.filter((row) => row.kind === "outline_links_canon")) {
    const rows = canonLinksByOutline.get(edge.from) ?? [];
    const target = nodesById.get(edge.to);
    rows.push({
      edgeId: edge.id,
      graphNodeId: edge.to,
      ownerId: target?.data?.ownerId ?? null,
      sourcePath: target?.data?.ownerSource ?? null,
      label: target?.label ?? null,
    });
    canonLinksByOutline.set(edge.from, rows);
  }
  const afterCounts = graph.counts;
  return {
    reportVersion: 1,
    workspaceRoot: root,
    generatedAt: graph.generatedAt,
    contentHash: graph.contentHash,
    promoted,
    paths: {
      candidate: candidatePath,
      active: promoted ? activePath : null,
      backup: backupPath,
    },
    integrity: {
      valid: validation.valid,
      deterministic,
      duplicateNodeIds: duplicateValues(graph.nodes.map((node) => node.id)),
      duplicateEdgeIds: duplicateValues(graph.edges.map((edge) => edge.id)),
      danglingEdges: graph.edges.filter((edge) =>
        !nodesById.has(edge.from) || !nodesById.has(edge.to)).map((edge) => edge.id),
    },
    sourceInventory: {
      markdownFiles: scan.markdownFiles,
      parsedCurrentAndInactiveRecords: scan.records.length,
      ignoredFiles: scan.ignoredFiles,
      missingMetadataFiles: scan.missingMetadataFiles,
      excludedInactiveRecords: graph.coverage.excludedInactiveRecords,
    },
    before: previous ? { available: true, counts: previousCounts } : { available: false, counts: null },
    after: { counts: afterCounts },
    delta: previousCounts ? countDelta(previousCounts, afterCounts) : null,
    l1CanonLinks: l1Nodes.map((node) => ({
      outlineNodeId: node.id,
      stableId: node.data?.stableId ?? null,
      order: node.data?.order ?? null,
      title: node.label,
      ownerId: node.data?.ownerId ?? null,
      sourcePath: node.data?.ownerSource ?? null,
      canonLinks: canonLinksByOutline.get(node.id) ?? [],
    })),
    unresolvedIssues: graph.issues,
    missingData: l1Nodes
      .filter((node) => !(canonLinksByOutline.get(node.id)?.length))
      .map((node) => ({
        code: "L1_CANON_LINK_NOT_DECLARED",
        outlineNodeId: node.id,
        title: node.label,
        note: "Canon links are optional; no link was inferred from title or prose.",
      })),
    safeCloudSync: [
      "Review the candidate/report and keep integrity.valid=true.",
      "Apply the NovelOS database migrations in order before syncing graph references.",
      "Open this Local Workspace in NovelOS and run Local → Cloud sync manually.",
      "Confirm the remote project ID and expected active Story Graph snapshot before finalization.",
      "Do not upload if the active Cloud snapshot changed after this report was generated.",
      "This rebuild command never writes to Cloud.",
    ],
  };
}

function markdownReport(report) {
  const lines = [
    "# Local Story Graph rebuild report",
    "",
    `- Workspace: \`${report.workspaceRoot}\``,
    `- Content hash: \`${report.contentHash}\``,
    `- Integrity: **${report.integrity.valid ? "VALID" : "INVALID"}**`,
    `- Deterministic rebuild: **${report.integrity.deterministic ? "yes" : "no"}**`,
    `- Promoted locally: **${report.promoted ? "yes" : "no"}**`,
    "",
    "## Before / after",
    "",
    report.before.available
      ? `- Before: ${report.before.counts.nodes ?? 0} nodes, ${report.before.counts.edges ?? 0} edges.`
      : "- Before: no local Story Graph was present.",
    `- After: ${report.after.counts.nodes} nodes, ${report.after.counts.edges} edges, ${report.after.counts.owners} owners.`,
    `- Valid declared links: ${report.after.counts.validDeclaredLinks}; invalid declared links: ${report.after.counts.invalidDeclaredLinks}.`,
    `- Excluded inactive records: ${report.sourceInventory.excludedInactiveRecords}.`,
    "",
    "## L1 canon links",
    "",
  ];
  for (const row of report.l1CanonLinks) {
    lines.push(`- ${row.order}. **${row.title}** (\`${row.stableId}\`): ${row.canonLinks.length
      ? row.canonLinks.map((link) => `\`${link.ownerId}\` — ${link.sourcePath}`).join("; ")
      : "no canon link declared"}`);
  }
  lines.push("", "## Unresolved issues", "");
  if (!report.unresolvedIssues.length) lines.push("- None.");
  for (const row of report.unresolvedIssues) lines.push(`- [${row.severity}] ${row.code}: ${row.message}`);
  lines.push("", "## Safe Local → Cloud handoff", "");
  report.safeCloudSync.forEach((step, index) => lines.push(`${index + 1}. ${step}`));
  return `${lines.join("\n")}\n`;
}

async function assertWorkspace(root) {
  const manifest = await readJson(path.join(root, "novelos.json"), null);
  if (!manifest || manifest.storage !== "local-markdown") {
    throw new Error(`NOVELOS_LOCAL_WORKSPACE_INVALID: ${root}`);
  }
}

async function walkMarkdownFiles(root) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
  const output = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name, "vi", { numeric: true }))) {
    const absolute = path.join(root, entry.name);
    if (entry.isDirectory()) output.push(...await walkMarkdownFiles(absolute));
    else if (entry.isFile() && entry.name.endsWith(".md")) output.push(absolute);
  }
  return output;
}

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch (error) {
    if (error?.code === "ENOENT") return fallback;
    throw new Error(`JSON_INVALID: ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function writeJsonAtomic(file, value) {
  await writeTextAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeTextAtomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, value, "utf8");
  await rename(temporary, file);
}

function stableJson(value) {
  return JSON.stringify(sortObject(value));
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortObject(value[key])]));
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function slash(value) {
  return value.replaceAll("\\", "/");
}

function duplicateValues(values) {
  const seen = new Set();
  const duplicates = new Set();
  for (const value of values) seen.has(value) ? duplicates.add(value) : seen.add(value);
  return [...duplicates];
}

function countDelta(before, after) {
  return Object.fromEntries(["nodes", "edges", "owners", "validDeclaredLinks", "invalidDeclaredLinks"]
    .map((key) => [key, Number(after?.[key] ?? 0) - Number(before?.[key] ?? 0)]));
}

function parseArgs(argv) {
  const options = { workspaceRoot: null, promote: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--workspace" || token === "--project-root") options.workspaceRoot = argv[++index];
    else if (token.startsWith("--workspace=")) options.workspaceRoot = token.slice("--workspace=".length);
    else if (token.startsWith("--project-root=")) options.workspaceRoot = token.slice("--project-root=".length);
    else if (token === "--promote") options.promote = true;
    else throw new Error(`UNKNOWN_ARGUMENT: ${token}`);
  }
  if (!options.workspaceRoot) throw new Error("--workspace is required");
  return options;
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    const result = await rebuildLocalWorkspace(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify({
      status: result.graph.status,
      counts: result.graph.counts,
      candidatePath: result.candidatePath,
      activePath: result.report.paths.active,
      reportJsonPath: result.reportJsonPath,
      reportMarkdownPath: result.reportMarkdownPath,
    }, null, 2)}\n`);
    if (result.graph.status !== "VALIDATED") process.exitCode = 2;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  }
}
