import fs from 'node:fs';
import path from 'node:path';
import { RUNTIME, ensureDir, nowIso, readJson, writeJson } from '@novelos/root/engine/lib/core.mjs';

const SCENE_PLAN_ROOT = path.join(RUNTIME, 'plans', 'scenes');

function chapterNumber(value) {
  const number = Number(String(value ?? '').match(/\d+/)?.[0] ?? value);
  if (!Number.isInteger(number) || number < 1) throw new Error(`Số chương không hợp lệ: ${value}`);
  return number;
}

function scenePlanPath(chapter) {
  return path.join(SCENE_PLAN_ROOT, `chapter-${String(chapterNumber(chapter)).padStart(4, '0')}.json`);
}

function sceneDone(scene) {
  if (['written', 'approved'].includes(String(scene?.status ?? ''))) return true;
  const beats = Array.isArray(scene?.beats) ? scene.beats : [];
  return beats.length > 0 && beats.every((beat) => String(beat?.status ?? '') === 'satisfied');
}

export function narrativeCursorForScenePlan(plan) {
  const completedSceneIds = [];
  const completedBeatIds = [];
  for (const scene of Array.isArray(plan?.scenes) ? plan.scenes : []) {
    if (sceneDone(scene)) {
      completedSceneIds.push(String(scene.id));
      completedBeatIds.push(...(scene.beats ?? []).filter((beat) => beat.status === 'satisfied').map((beat) => String(beat.id)));
      continue;
    }
    for (const beat of Array.isArray(scene.beats) ? scene.beats : []) {
      if (beat.status === 'satisfied') {
        completedBeatIds.push(String(beat.id));
        continue;
      }
      return {
        sceneId: String(scene.id),
        beatId: String(beat.id),
        sceneOrder: Number(scene.order ?? 0) || null,
        beatOrder: Number(beat.order ?? 0) || null,
        completedSceneIds,
        completedBeatIds,
      };
    }
    return {
      sceneId: String(scene.id),
      beatId: null,
      sceneOrder: Number(scene.order ?? 0) || null,
      beatOrder: null,
      completedSceneIds,
      completedBeatIds,
    };
  }
  return { sceneId: null, beatId: null, sceneOrder: null, beatOrder: null, completedSceneIds, completedBeatIds };
}

export async function readChapterScenePlan(chapter) {
  const file = scenePlanPath(chapter);
  if (!fs.existsSync(file)) return null;
  const plan = await readJson(file);
  return {
    ...plan,
    cursor: narrativeCursorForScenePlan(plan),
  };
}

export async function saveChapterScenePlan(chapter, plan) {
  const number = chapterNumber(chapter);
  await ensureDir(SCENE_PLAN_ROOT);
  const payload = {
    ...plan,
    schemaVersion: '1.0',
    kind: 'chapter-scene-plan',
    chapter: number,
    cursor: narrativeCursorForScenePlan(plan),
    updatedAt: nowIso(),
  };
  await writeJson(scenePlanPath(number), payload);
  return payload;
}

export function sceneCursorEnvelope(plan) {
  if (!plan) return null;
  const cursor = narrativeCursorForScenePlan(plan);
  const scene = (plan.scenes ?? []).find((row) => String(row.id) === cursor.sceneId) ?? null;
  const beat = scene?.beats?.find((row) => String(row.id) === cursor.beatId) ?? null;
  const nextBeat = scene && beat
    ? scene.beats.find((row) => Number(row.order ?? 0) > Number(beat.order ?? 0) && row.status !== 'satisfied') ?? null
    : null;
  return {
    chapter: plan.chapter,
    cursor,
    scene,
    currentBeat: beat,
    nextBeat,
  };
}
