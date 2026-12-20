import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const novelosRoot = path.resolve(here, "../..");
const srcRoot = path.join(novelosRoot, "web", "src");
const modulesRoot = path.join(srcRoot, "modules");
const routesRoot = path.join(srcRoot, "routes");
const errors = [];

const legacySrcRoot = path.join(novelosRoot, "src");
if (fs.existsSync(legacySrcRoot)) {
  errors.push("src/: frontend NovelOS phải nằm trong web/src; không đặt source web trực tiếp ở novelos/src.");
}

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);
const MODULE_LAYERS = [
  "domain", "infrastructure", "api", "services", "queries", "state", "presentation", "server",
];

function relative(file) {
  return path.relative(novelosRoot, file).split(path.sep).join("/");
}

function walk(root) {
  if (!fs.existsSync(root)) return [];
  const output = [];
  const stack = [root];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (
        SOURCE_EXTENSIONS.has(path.extname(entry.name)) &&
        !entry.name.endsWith(".gen.ts")
      )
        output.push(full);
    }
  }
  return output;
}

function contentOf(file) {
  return fs.readFileSync(file, "utf8");
}

function importsOf(file) {
  const content = contentOf(file);
  return [...content.matchAll(/(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g)]
    .map((match) => match[1]);
}

function layerOf(rel) {
  return MODULE_LAYERS.find((layer) => rel.includes(`/${layer}/`)) ?? null;
}

function hasLayerImport(imports, layer) {
  return imports.some((value) => value.includes(`/${layer}/`) || value.startsWith(`../${layer}/`) || value.startsWith(`../../${layer}/`));
}

function fail(file, message) {
  errors.push(`${relative(file)}: ${message}`);
}

if (fs.existsSync(modulesRoot)) {
  for (const moduleEntry of fs.readdirSync(modulesRoot, { withFileTypes: true })) {
    if (!moduleEntry.isDirectory()) continue;
    const moduleRoot = path.join(modulesRoot, moduleEntry.name);
    const directFiles = fs.readdirSync(moduleRoot, { withFileTypes: true })
      .filter((entry) => entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(entry.name)));
    for (const entry of directFiles) {
      fail(
        path.join(moduleRoot, entry.name),
        `không đặt source trực tiếp ở module root; dùng ${MODULE_LAYERS.join("/")}.`,
      );
    }
  }
}

for (const file of walk(modulesRoot)) {
  const rel = relative(file);
  const imports = importsOf(file);
  const layer = layerOf(rel);

  if (!layer) {
    fail(file, `source module phải nằm trong ${MODULE_LAYERS.join("/")}.`);
    continue;
  }

  if (layer === "domain") {
    if (MODULE_LAYERS.filter((value) => value !== "domain").some((value) => hasLayerImport(imports, value))) {
      fail(file, "domain không được phụ thuộc infrastructure/api/services/queries/state/presentation/server.");
    }
  }

  if (layer === "infrastructure") {
    if (["api", "services", "queries", "state", "presentation"].some((value) => hasLayerImport(imports, value))) {
      fail(file, "infrastructure chỉ triển khai adapter/gateway; không phụ thuộc các layer phía trên.");
    }
    if (file.endsWith(".tsx")) fail(file, "infrastructure không chứa JSX/TSX.");
  }

  if (layer === "api") {
    if (["services", "queries", "state", "presentation"].some((value) => hasLayerImport(imports, value))) {
      fail(file, "api chỉ định nghĩa/đăng ký API và có thể gọi infrastructure; không phụ thuộc service/query/state/presentation.");
    }
    if (file.endsWith(".tsx")) fail(file, "api không chứa JSX/TSX.");
  }

  if (layer === "services") {
    if (["infrastructure", "queries", "state", "presentation"].some((value) => hasLayerImport(imports, value))) {
      fail(file, "service phải đi qua api; không gọi infrastructure/query/state/presentation trực tiếp.");
    }
    if (file.endsWith(".tsx")) fail(file, "services không chứa JSX/TSX.");
  }

  if (layer === "queries") {
    if (["infrastructure", "api", "state", "presentation"].some((value) => hasLayerImport(imports, value))) {
      fail(file, "queries chỉ định nghĩa server/query state qua services; không phụ thuộc infrastructure/api/state/presentation.");
    }
    if (!imports.some((value) => value === "@tanstack/react-query")) {
      fail(file, "queries layer phải định nghĩa query state bằng TanStack Query.");
    }
    if (file.endsWith(".tsx")) fail(file, "queries không chứa JSX/TSX.");
  }

  if (layer === "state") {
    if (["infrastructure", "api", "services", "queries", "presentation"].some((value) => hasLayerImport(imports, value))) {
      fail(file, "global state không chứa server/query logic; chỉ giữ cross-screen client state.");
    }
    if (imports.some((value) => value === "@tanstack/react-query")) {
      fail(file, "React Query là query state, không đặt trong global MobX state.");
    }
    if (!imports.some((value) => value === "mobx")) {
      fail(file, "global state layer phải dùng MobX; query/local state thuộc queries hoặc presentation hook.");
    }
    if (file.endsWith(".tsx")) fail(file, "state layer không chứa JSX/TSX.");
  }

  if (layer === "presentation") {
    if (
      imports.some((value) => value.startsWith("node:") || value.endsWith(".server") || value.includes(".server.")) ||
      hasLayerImport(imports, "server")
    ) {
      fail(file, "presentation không được import Node built-in hoặc server-only module.");
    }
  }
}

for (const file of walk(routesRoot)) {
  const imports = importsOf(file);
  if (imports.some((value) => value.includes("/infrastructure/") || value.includes("/domain/") || value.includes(".server"))) {
    fail(file, "route không được import domain/infrastructure/server; chỉ import presentation page/shared UI.");
  }
}

if (errors.length) {
  console.error("NovelOS architecture check thất bại:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("NovelOS architecture check: PASS");
}
