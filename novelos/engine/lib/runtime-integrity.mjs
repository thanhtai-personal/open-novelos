import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  RUNTIME, ensureDir, nowIso, rel, safeResolve, writeJson
} from '@novelos/root/engine/lib/core.mjs';

const LOCK_ROOT = path.join(RUNTIME, 'runtime', 'locks');
const TX_ROOT = path.join(RUNTIME, 'runtime', 'transactions');
const TX_HISTORY = path.join(TX_ROOT, 'history');

function safeName(value) {
  return String(value ?? 'runtime')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96) || 'runtime';
}

async function processAlive(pid) {
  const value = Number(pid);
  if (!Number.isInteger(value) || value <= 0) return false;
  try {
    process.kill(value, 0);
    return true;
  } catch {
    return false;
  }
}

async function readJsonLoose(file, fallback = null) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); }
  catch { return fallback; }
}

async function acquireLock(name) {
  await ensureDir(LOCK_ROOT);
  const lockFile = path.join(LOCK_ROOT, `${safeName(name)}.lock.json`);
  const payload = {
    schemaVersion: '1.0',
    name: safeName(name),
    pid: process.pid,
    startedAt: nowIso(),
    cwd: process.cwd(),
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const handle = await fsp.open(lockFile, 'wx');
      await handle.writeFile(`${JSON.stringify(payload, null, 2)}\n`, 'utf8');
      await handle.close();
      return { lockFile, payload };
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      const existing = await readJsonLoose(lockFile, {});
      const alive = await processAlive(existing?.pid);
      if (!alive) {
        await fsp.rm(lockFile, { force: true });
        continue;
      }
      const busy = new Error(`NovelOS đang có mutation khác (${existing?.name ?? name}, pid=${existing?.pid ?? '?'}). Hãy đợi tác vụ đó kết thúc rồi thử lại.`);
      busy.code = 'NOVEL_OS_BUSY';
      busy.details = { lock: rel(lockFile), existing };
      throw busy;
    }
  }
  throw new Error(`Không thể lấy lock ${name}.`);
}

async function releaseLock(lockFile) {
  await fsp.rm(lockFile, { force: true });
}

export async function withRuntimeLock(name, fn, options = {}) {
  const { lockFile } = await acquireLock(name);
  try {
    return await fn();
  } finally {
    await releaseLock(lockFile);
  }
}

function snapshotName(index) {
  return `${String(index).padStart(3, '0')}.bin`;
}

async function beginTransaction(name, files) {
  await ensureDir(TX_ROOT);
  await ensureDir(TX_HISTORY);
  const id = `${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}-${safeName(name)}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const dir = path.join(TX_ROOT, id);
  const beforeDir = path.join(dir, 'before');
  await ensureDir(beforeDir);
  const unique = [...new Set((files ?? []).map((file) => path.resolve(file)))];
  const rows = [];
  for (let i = 0; i < unique.length; i += 1) {
    const file = unique[i];
    const exists = fs.existsSync(file);
    const row = {
      path: rel(file),
      existed: exists,
      snapshot: exists ? `before/${snapshotName(i)}` : null,
    };
    if (exists) {
      const stat = await fsp.stat(file);
      if (!stat.isFile()) throw new Error(`Transaction chỉ hỗ trợ file: ${row.path}`);
      await fsp.copyFile(file, path.join(beforeDir, snapshotName(i)));
      row.bytes = stat.size;
    }
    rows.push(row);
  }
  const manifest = {
    schemaVersion: '1.0',
    id,
    name: safeName(name),
    status: 'pending',
    pid: process.pid,
    startedAt: nowIso(),
    files: rows,
  };
  await writeJson(path.join(dir, 'manifest.json'), manifest);
  return { id, dir, manifest };
}

async function restoreTransaction(tx, reason = 'rollback') {
  const manifestFile = path.join(tx.dir, 'manifest.json');
  const manifest = tx.manifest ?? await readJsonLoose(manifestFile, null);
  if (!manifest) return { restored: 0, missingManifest: true };
  let restored = 0;
  for (const row of manifest.files ?? []) {
    const target = safeResolve(row.path);
    if (row.existed) {
      const snapshot = path.join(tx.dir, row.snapshot);
      if (!fs.existsSync(snapshot)) throw new Error(`Thiếu snapshot transaction: ${row.snapshot}`);
      await ensureDir(path.dirname(target));
      const tmp = `${target}.${process.pid}.${Date.now()}.restore.tmp`;
      await fsp.copyFile(snapshot, tmp);
      await fsp.rename(tmp, target);
    } else {
      await fsp.rm(target, { force: true });
    }
    restored += 1;
  }
  const receipt = {
    ...manifest,
    status: 'rolled-back',
    rolledBackAt: nowIso(),
    rollbackReason: reason,
    restoredFiles: restored,
  };
  await writeJson(path.join(TX_HISTORY, `${manifest.id}.json`), receipt);
  await fsp.rm(tx.dir, { recursive: true, force: true });
  return { restored, receipt };
}

async function commitTransaction(tx) {
  const receipt = {
    ...tx.manifest,
    status: 'committed',
    committedAt: nowIso(),
  };
  await writeJson(path.join(TX_HISTORY, `${tx.manifest.id}.json`), receipt);
  await fsp.rm(tx.dir, { recursive: true, force: true });
  return receipt;
}

async function trimTransactionHistory(keep = 80) {
  await ensureDir(TX_HISTORY);
  const entries = [];
  for (const entry of await fsp.readdir(TX_HISTORY, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const file = path.join(TX_HISTORY, entry.name);
    entries.push({ file, stat: await fsp.stat(file) });
  }
  entries.sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs);
  await Promise.all(entries.slice(keep).map((row) => fsp.rm(row.file, { force: true })));
}

export async function withRuntimeTransaction(name, files, fn) {
  const tx = await beginTransaction(name, files);
  try {
    const result = await fn({ transactionId: tx.id });
    await commitTransaction(tx);
    await trimTransactionHistory();
    return result;
  } catch (error) {
    try {
      await restoreTransaction(tx, error?.message ?? 'runtime transaction failed');
    } catch (rollbackError) {
      const wrapped = new Error(`Settlement thất bại và rollback cũng thất bại: ${error?.message ?? error}; rollback=${rollbackError?.message ?? rollbackError}`);
      wrapped.code = 'NOVEL_OS_ROLLBACK_FAILED';
      wrapped.cause = error;
      throw wrapped;
    }
    throw error;
  }
}

export async function recoverPendingRuntimeTransactions() {
  await ensureDir(TX_ROOT);
  const recovered = [];
  for (const entry of await fsp.readdir(TX_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'history') continue;
    const dir = path.join(TX_ROOT, entry.name);
    const manifest = await readJsonLoose(path.join(dir, 'manifest.json'), null);
    if (!manifest || manifest.status !== 'pending') continue;
    const result = await restoreTransaction({ dir, manifest }, 'recovered_after_interrupted_process');
    recovered.push({ id: manifest.id, name: manifest.name, restoredFiles: result.restored });
  }
  return recovered;
}

export async function runtimeTransactionStatus() {
  await ensureDir(TX_ROOT);
  const pending = [];
  for (const entry of await fsp.readdir(TX_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'history') continue;
    const dir = path.join(TX_ROOT, entry.name);
    const manifest = await readJsonLoose(path.join(dir, 'manifest.json'), null);
    if (manifest?.status === 'pending') pending.push(manifest);
  }
  return { pending };
}
