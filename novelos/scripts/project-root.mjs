import fs from "node:fs";
import path from "node:path";

export function readProjectRegistry(appRoot) {
  const file = path.join(appRoot, "config", "projects.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function resolveRegisteredProjectRoot(appRoot, projectId = "demo-story") {
  const registry = readProjectRegistry(appRoot);
  const project = registry.projects?.find((row) => row.id === projectId);
  if (!project) throw new Error(`Không tìm thấy project ${projectId} trong config/projects.json.`);
  return path.resolve(appRoot, project.root);
}
