import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const instructionViewUrl = new URL('../../web/src/shared/presentation/InstructionView.tsx', import.meta.url);

test('drawer hướng dẫn phải portal ra document.body để phủ toàn viewport', async () => {
  const source = await readFile(instructionViewUrl, 'utf8');

  assert.match(
    source,
    /state\.presence\.mounted\s*&&\s*typeof document !== "undefined"\s*&&\s*createPortal\(/s,
    'Drawer của InstructionView phải dùng createPortal thay vì render bên trong container gọi nó.',
  );
  assert.doesNotMatch(
    source,
    /\{state\.presence\.mounted\s*&&\s*\(\s*<div className="fixed inset-0/s,
    'Không được render overlay fixed trực tiếp dưới container có thể có overflow/transform.',
  );
});
