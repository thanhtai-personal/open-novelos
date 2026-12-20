import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { resolveRegisteredProjectRoot } from "../project-root.mjs";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const projectRoot = resolveRegisteredProjectRoot(appRoot);
const applications = {
  novelos: {
    roots: [
      {
        sourceRoot: path.join(appRoot, "web", "src"),
        aliasRoot: path.join(appRoot, "web", "src"),
        alias: "@",
        externalRoots: [
          { root: path.join(appRoot, "engine"), alias: "@engine" },
          { root: path.join(appRoot, "shared", "story-markdown"), alias: "@story-markdown" },
        ],
      },
      {
        sourceRoot: path.join(appRoot, "engine"),
        aliasRoot: appRoot,
        alias: "@novelos/root",
        externalRoots: [],
      },
      {
        sourceRoot: path.join(appRoot, "shared", "story-markdown"),
        aliasRoot: appRoot,
        alias: "@novelos/root",
        externalRoots: [],
      },
    ],
  },
  web: {
    roots: [
      {
        sourceRoot: path.join(projectRoot, "web", "src"),
        aliasRoot: path.join(projectRoot, "web", "src"),
        alias: "@",
        externalRoots: [
          {
            root: path.join(projectRoot, "web", "data"),
            alias: "@data",
          },
        ],
      },
    ],
  },
};

const write = process.argv.includes("--write");
const appFlag = process.argv.indexOf("--app");
const selectedName = appFlag >= 0 ? process.argv[appFlag + 1] : null;
const selected = selectedName
  ? [[selectedName, applications[selectedName]]]
  : Object.entries(applications);

if (selected.some(([, config]) => !config)) {
  console.error(`App không hợp lệ: ${selectedName}. Dùng novelos hoặc web.`);
  process.exit(1);
}

let violationCount = 0;
let changedFileCount = 0;
const samples = [];

for (const [name, config] of selected) {
  for (const rootConfig of config.roots) {
    for (const file of sourceFiles(rootConfig.sourceRoot)) {
      const source = fs.readFileSync(file, "utf8");
      const replacements = relativeImportReplacements(source, file, rootConfig);
      if (!replacements.length) continue;

      violationCount += replacements.length;
      if (samples.length < 20) {
        for (const replacement of replacements.slice(0, 20 - samples.length)) {
          samples.push(
            `${name}: ${path.relative(appRoot, file)} · ${replacement.before} → ${replacement.after}`,
          );
        }
      }

      if (!write) continue;
      let next = source;
      for (const replacement of replacements.sort((left, right) => right.start - left.start)) {
        next =
          next.slice(0, replacement.start) +
          replacement.after +
          next.slice(replacement.end);
      }
      fs.writeFileSync(file, next, "utf8");
      changedFileCount += 1;
    }
  }
}

if (write) {
  console.log(`Alias migration: ${violationCount} import trong ${changedFileCount} file.`);
  process.exit(0);
}

if (violationCount) {
  console.error(`Alias import check thất bại: còn ${violationCount} relative import.`);
  for (const sample of samples) console.error(`- ${sample}`);
  console.error("Chạy script với --write để migrate cơ học, sau đó kiểm tra typecheck/build.");
  process.exit(1);
}

console.log(`Alias import check: PASS (${selected.map(([name]) => name).join(", ")}).`);

function sourceFiles(root) {
  const files = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(target);
      } else if (
        /\.(?:ts|tsx)$/.test(entry.name) &&
        !/\.(?:test|spec)\./.test(entry.name) &&
        entry.name !== "routeTree.gen.ts"
      ) {
        files.push(target);
      }
    }
  };
  visit(root);
  return files;
}

function relativeImportReplacements(source, file, config) {
  const sourceFile = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(file),
  );
  const specifiers = [];

  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteral(argument)) specifiers.push(argument);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return specifiers
    .filter((specifier) => specifier.text.startsWith("."))
    .map((specifier) => ({
      start: specifier.getStart(sourceFile) + 1,
      end: specifier.getEnd() - 1,
      before: specifier.text,
      after: aliasSpecifier(specifier.text, file, config),
    }));
}

function aliasSpecifier(specifier, file, config) {
  const queryIndex = specifier.indexOf("?");
  const pathname = queryIndex >= 0 ? specifier.slice(0, queryIndex) : specifier;
  const suffix = queryIndex >= 0 ? specifier.slice(queryIndex) : "";
  const target = path.resolve(path.dirname(file), pathname);

  if (inside(target, config.sourceRoot)) {
    return `${config.alias}/${slash(path.relative(config.aliasRoot, target))}${suffix}`;
  }

  for (const external of config.externalRoots) {
    if (inside(target, external.root)) {
      return `${external.alias}/${slash(path.relative(external.root, target))}${suffix}`;
    }
  }

  throw new Error(`Không có alias cho ${specifier} từ ${path.relative(appRoot, file)}.`);
}

function scriptKind(file) {
  if (file.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (/\.(?:js|jsx|mjs|cjs)$/.test(file)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function inside(target, root) {
  return target === root || target.startsWith(root + path.sep);
}

function slash(value) {
  return value.split(path.sep).join("/");
}
