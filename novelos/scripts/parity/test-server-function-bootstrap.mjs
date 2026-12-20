import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const srcRoot = path.join(root, 'web', 'src');

function sourceFiles(dir) {
  const rows = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) rows.push(...sourceFiles(file));
    else if (entry.isFile() && entry.name.endsWith('.functions.ts')) rows.push(file);
  }
  return rows;
}

test('server preload đăng ký mọi module server function trước request đầu tiên', () => {
  const serverSource = fs.readFileSync(path.join(srcRoot, 'server.ts'), 'utf8');
  const discovered = sourceFiles(path.join(srcRoot, 'modules'))
    .map((file) => `./${path.relative(srcRoot, file).replaceAll(path.sep, '/').replace(/\.ts$/, '')}`)
    .sort();
  const preloaded = [...serverSource.matchAll(/import\("([^"']+\.functions)"\)/g)]
    .map((match) =>
      match[1].startsWith('@/') ? `./${match[1].slice(2)}` : match[1],
    )
    .sort();

  assert.deepEqual(preloaded, discovered);
});

test('TanStack Start bảo vệ serverFn bằng CSRF middleware', () => {
  const startSource = fs.readFileSync(path.join(srcRoot, 'start.ts'), 'utf8');
  assert.match(startSource, /createCsrfMiddleware/);
  assert.match(startSource, /handlerType\s*===\s*["']serverFn["']/);
  assert.match(startSource, /requestMiddleware:\s*\[csrfMiddleware\]/);
});
