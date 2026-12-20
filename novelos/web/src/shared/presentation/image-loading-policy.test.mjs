import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const sourceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

async function filesBelow(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) return filesBelow(absolutePath);
      return entry.name.endsWith(".tsx") ? [absolutePath] : [];
    }),
  );
  return nestedFiles.flat();
}

const sources = await Promise.all(
  (await filesBelow(sourceRoot)).map(async (filename) => ({
    path: path.relative(sourceRoot, filename).replaceAll("\\", "/"),
    source: await readFile(filename, "utf8"),
  })),
);

test("every rendered image declares an intentional loading strategy", () => {
  for (const { path, source } of sources) {
    const imageTags = source.match(/<img\b[\s\S]*?(?:\/>|>)/gu) ?? [];
    for (const imageTag of imageTags) {
      assert.match(
        imageTag,
        /\bloading=(?:"lazy"|"eager"|\{"lazy"\}|\{"eager"\})/u,
        `${path} has an image without an explicit loading strategy`,
      );
    }
  }
});
