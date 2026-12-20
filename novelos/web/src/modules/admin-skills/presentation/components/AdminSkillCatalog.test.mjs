import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const catalogSource = await readFile(new URL("./AdminSkillCatalog.tsx", import.meta.url), "utf8");

test("Admin Skills page navigation does not recompute grouped rows on a page-only rerender", () => {
  // Regression: groupSkillVersions(rows) used to allocate a fresh array on every render.
  // Keep grouped rows stable when selecting a skill, changing the page, or expanding history.
  assert.match(catalogSource, /import\s*\{\s*useMemo,\s*useState\s*\}\s*from\s*"react"/u);
  assert.match(
    catalogSource,
    /const groups = useMemo\(\(\) => groupSkillVersions\(rows\), \[rows\]\)/u,
    "Grouped rows must remain stable while the input rows reference is unchanged.",
  );
  assert.doesNotMatch(catalogSource, /const groups = groupSkillVersions\(rows\);/u);
  assert.match(catalogSource, /<ListPagination page=\{currentPage\}[^>]*onPageChange=\{setPage\}/u);
});

test("Admin Skills forwards its filter identity to the pagination hook", () => {
  // Refreshing data should preserve the page. An explicit filter change should reset it.
  assert.match(catalogSource, /useAdminSkillCatalogPagination\(groups,\s*filterKey\)/u);
  // Actual pagination behavior is exercised by useAdminSkillCatalogPagination.test.mjs.
});
