import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "../..");
const repoRoot = path.resolve(appRoot, "..");
const args = process.argv.slice(2);
function arg(name, fallback = null) {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
}
const registry = JSON.parse(fs.readFileSync(path.join(appRoot, "config", "projects.json"), "utf8"));
const projectId = arg("--project", registry.defaultProjectId);
const project = registry.projects.find((row) => row.id === projectId);
if (!project) throw new Error(`Không tìm thấy project ${projectId}.`);
const projectRoot = path.resolve(appRoot, project.root);
const chapterListOwner = path.join(projectRoot, "canon", "06-danh-sach-chuong", "README.md");
const chapterListWasReset = fs.existsSync(chapterListOwner)
  && /NO CURRENT CHAPTER LIST\s+[—-]\s+AUTHOR RESET/.test(fs.readFileSync(chapterListOwner, "utf8"));

function run(label, command, commandArgs, { json = false, cwd = repoRoot, env = process.env } = {}) {
  const result = spawnSync(command, commandArgs, { cwd, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    console.error(`FAIL ${label}`);
    if (result.stdout) console.error(result.stdout.trim());
    if (result.stderr) console.error(result.stderr.trim());
    process.exitCode = 1;
    return null;
  }
  let data = result.stdout.trim();
  if (json && data) {
    try { data = JSON.parse(data); }
    catch {
      console.error(`FAIL ${label}: output không phải JSON`);
      process.exitCode = 1;
      return null;
    }
  }
  console.log(`PASS ${label}`);
  return data;
}

const cli = path.join(appRoot, "bin", "novelos.mjs");
const architecture = run("architecture", process.execPath, [path.join(appRoot, "scripts", "architecture", "enforce-novelos-source-rules.mjs")]);
const sync = run("sync --force", process.execPath, [cli, "--project", projectId, "sync", "--force"], { json: true });
if (sync && sync.coverage?.fullyCovered !== true) {
  console.error(`FAIL source sync coverage: ${JSON.stringify(sync.coverage ?? null)}`);
  process.exitCode = 1;
}
run("story graph context contract", process.execPath, [path.join(appRoot, "scripts", "parity", "test-story-graph-context.mjs")], { cwd: appRoot });
run("authoring context safety", process.execPath, [path.join(appRoot, "scripts", "parity", "test-authoring-context-safety.mjs")], { cwd: appRoot });
run("prose-grounded narrative bootstrap", process.execPath, [path.join(appRoot, "scripts", "parity", "test-prose-grounded-bootstrap.mjs")], { cwd: appRoot });
run("character/faction graph contract", process.execPath, [path.join(appRoot, "scripts", "parity", "test-character-faction-graph-contract.mjs")], { cwd: appRoot });
run("character projection graph contract", process.execPath, [path.join(appRoot, "scripts", "parity", "test-character-projection-graph-contract.mjs")], { cwd: appRoot });
if (projectId === "demo-story") {
  run("thien-dao Hỗn Nguyên graph contract", process.execPath, [path.join(appRoot, "scripts", "parity", "test-thien-dao-hunyuan-graph-contract.mjs")], {
    cwd: appRoot,
  });
}
const doctor = run("doctor", process.execPath, [cli, "--project", projectId, "doctor"], { json: true });
const audit = run("audit", process.execPath, [cli, "--project", projectId, "audit"], { json: true });
const health = run("health --force", process.execPath, [cli, "--project", projectId, "health", "--force"], { json: true });

if (doctor && (!doctor.ok || doctor.counts?.critical)) {
  console.error(`FAIL doctor semantic gate: ${JSON.stringify(doctor.counts)}`);
  process.exitCode = 1;
}
if (audit && Array.isArray(audit.findings) && audit.findings.length) {
  console.error(`FAIL deterministic audit: ${audit.findings.length} finding(s)`);
  process.exitCode = 1;
}
if (health && (health.counts?.partial || health.counts?.quarantined || health.counts?.duplicateChapters || health.counts?.brokenReferences || health.counts?.duplicateDrafts)) {
  console.error(`FAIL source health: ${JSON.stringify(health.counts)}`);
  process.exitCode = 1;
}
if (health && Number(health.counts?.chapterCards ?? 0) <= 0 && !chapterListWasReset) {
  console.error("FAIL chapter registry: source CURRENT chưa có chapter card.");
  process.exitCode = 1;
}

const rollbackProgram = `
import fs from "node:fs/promises";
import path from "node:path";
import { withRuntimeTransaction, runtimeTransactionStatus } from ${JSON.stringify(pathToFileURL(path.join(appRoot, "engine", "lib", "runtime-integrity.mjs")).href)};
const root = process.env.NOVEL_OS_ROOT;
const a = path.join(root, ".novelos", "runtime", "parity-tx-a.json");
const b = path.join(root, ".novelos", "runtime", "parity-tx-b.json");
await fs.mkdir(path.dirname(a), { recursive: true });
await fs.writeFile(a, "{\\"value\\":\\"before\\"}\\n", "utf8");
await fs.rm(b, { force: true });
let caught = false;
try {
  await withRuntimeTransaction("parity-self-test", [a, b], async () => {
    await fs.writeFile(a, "{\\"value\\":\\"after\\"}\\n", "utf8");
    await fs.writeFile(b, "{\\"created\\":true}\\n", "utf8");
    throw new Error("EXPECTED_ROLLBACK");
  });
} catch (error) {
  if (error.message !== "EXPECTED_ROLLBACK") throw error;
  caught = true;
}
const restored = (await fs.readFile(a, "utf8")).includes("before");
let createdExists = true; try { await fs.access(b); } catch { createdExists = false; }
const tx = await runtimeTransactionStatus();
await fs.rm(a, { force: true });
await fs.rm(b, { force: true });
if (!caught || !restored || createdExists || tx.pending.length) process.exit(2);
`;
run("runtime transaction rollback", process.execPath, ["--input-type=module", "-e", rollbackProgram], {
  cwd: repoRoot,
  env: { ...process.env, NOVEL_OS_ROOT: projectRoot },
});

const storyMapFile = path.join(projectRoot, ".novelos", "state", "development", "story-map.json");
const storyMap = fs.existsSync(storyMapFile) ? JSON.parse(fs.readFileSync(storyMapFile, "utf8")) : {};
const firstTitle = storyMap.chapterCards?.[0]?.title || "";
if (firstTitle) {
  const search = run("story-search provenance", process.execPath, [cli, "--project", projectId, "story-search", "--query", firstTitle, "--limit", "5"], { json: true });
  if (!search?.results?.length || !search.results[0]?.path || !search.results[0]?.startLine) {
    console.error("FAIL retrieval provenance: không có kết quả có path/startLine.");
    process.exitCode = 1;
  }
}

if (!process.exitCode) {
  console.log(JSON.stringify({
    ok: true,
    projectId,
    knowledgeVersion: doctor?.knowledgeVersion ?? sync?.knowledgeVersion ?? null,
    chapterCards: health?.counts?.chapterCards ?? null,
    sourceFiles: health?.counts?.files ?? null,
    gates: ["architecture", "sync", "source-coverage", "doctor", "audit", "health", "transaction-rollback", "retrieval-provenance"],
  }, null, 2));
}
