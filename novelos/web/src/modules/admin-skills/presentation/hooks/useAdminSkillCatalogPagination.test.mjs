import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function createHookHarness() {
  const source = readFileSync(new URL('./useAdminSkillCatalogPagination.ts', import.meta.url), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const states = [];
  const effects = [];
  let stateIndex = 0;
  let effectIndex = 0;
  const pending = [];
  const react = {
    useState(initial) {
      const index = stateIndex++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], (next) => {
        states[index] = typeof next === 'function' ? next(states[index]) : next;
      }];
    },
    useEffect(effect, deps) {
      const index = effectIndex++;
      const prev = effects[index];
      if (!prev || deps.some((item, i) => !Object.is(item, prev[i]))) {
        pending.push(effect);
        effects[index] = deps;
      }
    },
  };
  const exports = {};
  vm.runInNewContext(transpiled, {
    exports,
    require(moduleName) {
      assert.equal(moduleName, 'react');
      return react;
    },
  });
  return (rows, filterKey = '') => {
    stateIndex = 0;
    effectIndex = 0;
    const result = exports.useAdminSkillCatalogPagination(rows, filterKey);
    while (pending.length) pending.shift()();
    return result;
  };
}

test('refreshing the skill catalog preserves the selected page', () => {
  const render = createHookHarness();
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);
  let pager = render(rows, '{}');
  pager.setPage(2);
  pager = render(rows, '{}');
  assert.equal(pager.currentPage, 2);
  assert.deepEqual(Array.from(pager.visibleRows), [11,12,13,14,15,16,17,18,19,20]);
  pager = render([...rows], '{}');
  assert.equal(pager.currentPage, 2);
  assert.deepEqual(Array.from(pager.visibleRows), [11,12,13,14,15,16,17,18,19,20]);
});

test('changing the filters resets the catalog to page 1', () => {
  const render = createHookHarness();
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);
  let pager = render(rows, '{}');
  pager.setPage(2);
  pager = render(rows, '{}');
  assert.equal(pager.currentPage, 2);
  render(rows, '{"status":"ACTIVE"}');
  pager = render(rows, '{"status":"ACTIVE"}');
  assert.equal(pager.currentPage, 1);
});

test('shrinking the catalog clamps the current page to the final available page', () => {
  const render = createHookHarness();
  const rows = Array.from({ length: 25 }, (_, i) => i + 1);
  let pager = render(rows, '{}');
  pager.setPage(3);
  pager = render(rows, '{}');
  assert.equal(pager.currentPage, 3);
  pager = render(rows.slice(0, 12), '{}');
  assert.equal(pager.currentPage, 2);
  pager = render(rows.slice(0, 12), '{}');
  assert.equal(pager.currentPage, 2);
});

test('filter changes reset the page even when the result array identity is unchanged', () => {
  const render = createHookHarness();
  const rows = Array.from({ length: 30 }, (_, i) => i + 1);
  let pager = render(rows, '{"scope":"all"}');
  pager.setPage(3);
  pager = render(rows, '{"scope":"all"}');
  assert.equal(pager.currentPage, 3);

  // The hook effect executes after the first render with a new filter key.
  render(rows, '{"scope":"project"}');
  pager = render(rows, '{"scope":"project"}');
  assert.equal(pager.currentPage, 1);
  assert.deepEqual(Array.from(pager.visibleRows), rows.slice(0, 10));
});

test('when refreshed results become empty, pagination stays in range and can recover', () => {
  const render = createHookHarness();
  const rows = Array.from({ length: 24 }, (_, i) => i + 1);
  let pager = render(rows, '{}');
  pager.setPage(3);
  pager = render(rows, '{}');
  assert.equal(pager.currentPage, 3);

  pager = render([], '{}');
  assert.equal(pager.currentPage, 1);
  assert.deepEqual(Array.from(pager.visibleRows), []);
  pager = render([], '{}');
  assert.equal(pager.currentPage, 1);

  pager = render([...rows], '{}');
  assert.equal(pager.currentPage, 1);
  assert.deepEqual(Array.from(pager.visibleRows), rows.slice(0, 10));
});
