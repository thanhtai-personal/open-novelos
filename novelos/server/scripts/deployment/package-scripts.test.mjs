import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const packageJson = JSON.parse(
  await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
);

test('the default deploy command starts the prebuilt server without the Nest CLI', () => {
  assert.equal(packageJson.scripts.start, 'node dist/main.js');
  assert.equal(packageJson.scripts['start:prod'], packageJson.scripts.start);
});
