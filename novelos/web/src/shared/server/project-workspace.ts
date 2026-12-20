import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

export type WorkspaceProject = {
  id: string;
  name: string;
  root: string;
  language?: string;
  defaultLanguage?: string;
  runtimeRoot?: string;
  manuscriptRoot?: string;
  websiteRoot?: string;
};

export function novelOsAppRoot() {
  return path.resolve(process.env.NOVEL_OS_APP_ROOT || process.cwd());
}

export async function readJsonFile<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fsp.readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export async function writeJsonAtomic(file: string, value: unknown) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fsp.rename(temp, file);
}

export async function writeTextAtomic(file: string, value: string) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, value, "utf8");
  await fsp.rename(temp, file);
}

export async function resolveWorkspaceProject(projectId: string) {
  const registry = await readJsonFile<{ projects: WorkspaceProject[] }>(
    path.join(novelOsAppRoot(), "config", "projects.json"),
    { projects: [] },
  );
  const project = registry.projects.find((row) => row.id === projectId);
  if (!project) throw new Error(`PROJECT_NOT_FOUND: ${projectId}`);
  const root = path.resolve(novelOsAppRoot(), project.root);
  if (!fs.existsSync(root)) throw new Error(`PROJECT_ROOT_NOT_FOUND: ${root}`);
  return { project, root };
}

export function safeWorkspacePath(root: string, relativePath: string) {
  const normalized = String(relativePath || "").replaceAll("\\", "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) throw new Error("INVALID_PATH");
  const target = path.resolve(root, normalized);
  const prefix = `${root}${path.sep}`;
  if (target !== root && !target.startsWith(prefix)) throw new Error("PATH_OUTSIDE_PROJECT");
  return target;
}

export function relativeWorkspacePath(root: string, file: string) {
  return path.relative(root, file).split(path.sep).join("/");
}
