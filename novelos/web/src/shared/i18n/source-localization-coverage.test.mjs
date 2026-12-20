import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const sourceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const fullyLocalizedLandingComponents = [
  "modules/auth/presentation/components/IdeaToWorldPromise.tsx",
  "modules/auth/presentation/components/LandingOriginStory.tsx",
  "modules/auth/presentation/components/ProductStorySections.tsx",
];

function filesBelow(root) {
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const absolute = path.join(root, entry.name);
    if (entry.isDirectory()) files.push(...filesBelow(absolute));
    else if (entry.name.endsWith(".tsx")) files.push(absolute);
  }
  return files;
}

const localizedOperationalSurfaces = filesBelow(sourceRoot)
  .map((filename) => path.relative(sourceRoot, filename).replaceAll("\\", "/"))
  .filter(
    (filename) =>
      filename.includes("/presentation/") ||
      filename.startsWith("shared/presentation/") ||
      filename === "router.tsx",
  );

function normalizedText(value) {
  return value.replace(/\s+/gu, " ").trim();
}

function isProtectedLiteral(value) {
  if (!/[A-Za-zÀ-ỹ]{2}/u.test(value)) return true;
  if (
    /^(?:NovelOS|NovelOS ·|Novel|NovelOS GPT Plugin|GPT Plugin|NovelOS MCP|GitHub|Notion|OpenAI|Anthropic|VietQR|SKILL\.md|Markdown|Canon|Local|Local ↔ Cloud|Xianxia v1|Xianxia Studio)$/u.test(
      value,
    )
  )
    return true;
  if (/^(?:story-seed\.world|[a-z][a-z0-9_.-]*\d|\.?[\w/-]+\.[a-z0-9]+)(?:\s|$)/iu.test(value)) return true;
  if (/^[a-z0-9][a-z0-9_./-]*[_./-][a-z0-9_./-]*$/iu.test(value)) return true;
  if (/^(?:https?:\/\/|\.?\/|[\w-]+:)/u.test(value)) return true;
  if (/^[A-Z][A-Z0-9_.\/-]*$/u.test(value)) return true;
  return false;
}

function parse(filename) {
  const source = fs.readFileSync(filename, "utf8");
  return {
    source,
    sourceFile: ts.createSourceFile(
      filename,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    ),
  };
}

test("landing copy follows every supported UI language instead of a vi/en branch", () => {
  const violations = [];

  for (const relativeFilename of fullyLocalizedLandingComponents) {
    const filename = path.join(sourceRoot, relativeFilename);
    const { source, sourceFile } = parse(filename);

    if (/language\s*===\s*["']vi["']/u.test(source)) {
      violations.push(`${relativeFilename}: binary language === \"vi\" branch`);
    }

    function visit(node) {
      if (
        ts.isPropertySignature(node) &&
        ts.isIdentifier(node.name) &&
        (node.name.text === "vi" || node.name.text === "en")
      ) {
        const position = sourceFile.getLineAndCharacterOfPosition(node.getStart());
        violations.push(
          `${relativeFilename}:${position.line + 1}: locale-specific content object`,
        );
      }
      ts.forEachChild(node, visit);
    }

    visit(sourceFile);
  }

  assert.deepEqual(violations, [], violations.join("\n"));
});

test("Vietnamese landing copy does not reintroduce avoidable English workflow jargon", () => {
  const forbidden = [
    "project",
    "workflow",
    "source",
    "skill",
    "version",
    "landing page",
    "hard delete",
    "server",
    "file",
    "sync",
    "node",
    "edge",
    "job",
    "output",
    "warning",
    "freeform",
    "review",
    "proposal",
  ];
  const violations = [];

  for (const relativeFilename of fullyLocalizedLandingComponents) {
    const filename = path.join(sourceRoot, relativeFilename);
    const { sourceFile } = parse(filename);

    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "t" &&
        node.arguments.length >= 2 &&
        (ts.isStringLiteral(node.arguments[0]) ||
          ts.isNoSubstitutionTemplateLiteral(node.arguments[0]))
      ) {
        const vietnamese = node.arguments[0].text.toLocaleLowerCase("vi");
        const found = forbidden.find((term) =>
          new RegExp(`(^|[^a-z])${term.replace(" ", "\\s+")}([^a-z]|$)`, "u").test(
            vietnamese,
          ),
        );
        if (found) {
          const position = sourceFile.getLineAndCharacterOfPosition(node.getStart());
          violations.push(
            `${relativeFilename}:${position.line + 1}: ${JSON.stringify(found)}`,
          );
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(sourceFile);
  }

  assert.deepEqual(violations, [], violations.join("\n"));
});

test("operational surfaces do not bypass localization with visible JSX literals", () => {
  const violations = [];

  for (const relativeFilename of localizedOperationalSurfaces) {
    const filename = path.join(sourceRoot, relativeFilename);
    const { sourceFile } = parse(filename);

    function report(node, rawValue) {
      const value = normalizedText(rawValue);
      if (isProtectedLiteral(value)) return;
      const position = sourceFile.getLineAndCharacterOfPosition(node.getStart());
      violations.push(
        `${relativeFilename}:${position.line + 1}: ${JSON.stringify(value)}`,
      );
    }

    function visit(node) {
      if (ts.isJsxText(node)) report(node, node.text);
      if (
        ts.isJsxAttribute(node) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer) &&
        ["alt", "aria-label", "placeholder", "title"].includes(
          node.name.getText(sourceFile),
        )
      ) {
        report(node, node.initializer.text);
      }
      ts.forEachChild(node, visit);
    }

    visit(sourceFile);
  }

  assert.deepEqual(violations, [], violations.join("\n"));
});
