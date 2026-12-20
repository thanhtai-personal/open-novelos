import path from "node:path";
import type {
  AuthorScene,
  AuthorSceneBeat,
  ChapterScenePlan,
  NarrativeCursor,
  SceneBeatStatus,
  SceneStatus,
} from "@/modules/authoring/domain/authoring.types";
import {
  readJsonFile,
  resolveWorkspaceProject,
  writeJsonAtomic,
} from "@/shared/server/project-workspace";
import { draftChapterRegistryRowServer } from "@/modules/studio/infrastructure/chapter-registry.server";
import { assertLocalMode } from "@/modules/authoring/infrastructure/authoring-local-mode.server";

const BEAT_TYPES = new Set<AuthorSceneBeat["type"]>([
  "action", "reaction", "dialogue", "revelation", "decision", "reversal", "escalation",
]);
const BEAT_STATUSES = new Set<SceneBeatStatus>(["planned", "partial", "satisfied", "deviated"]);
const SCENE_STATUSES = new Set<SceneStatus>(["planned", "writing", "written", "approved"]);

function cleanText(value: unknown) {
  return String(value ?? "").normalize("NFC").trim();
}

function cleanId(value: unknown, fallback: string) {
  const id = cleanText(value).replace(/[^A-Za-z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return id || fallback;
}

function uniqueStrings(value: unknown) {
  return [...new Set((Array.isArray(value) ? value : []).map(cleanText).filter(Boolean))];
}

function beatId(sceneOrder: number, beatOrder: number) {
  return `S${String(sceneOrder).padStart(2, "0")}-B${String(beatOrder).padStart(2, "0")}`;
}

function sceneId(order: number) {
  return `S${String(order).padStart(2, "0")}`;
}

function normalizeBeat(value: Partial<AuthorSceneBeat>, sceneOrder: number, order: number): AuthorSceneBeat {
  const type = BEAT_TYPES.has(value.type as AuthorSceneBeat["type"]) ? value.type as AuthorSceneBeat["type"] : "action";
  const status = BEAT_STATUSES.has(value.status as SceneBeatStatus) ? value.status as SceneBeatStatus : "planned";
  return {
    id: cleanId(value.id, beatId(sceneOrder, order)),
    order,
    type,
    intent: cleanText(value.intent),
    outcome: cleanText(value.outcome),
    characterIds: uniqueStrings(value.characterIds),
    canonNodeIds: uniqueStrings(value.canonNodeIds),
    status,
    locked: Boolean(value.locked),
  };
}

function normalizeScene(value: Partial<AuthorScene>, order: number): AuthorScene {
  const status = SCENE_STATUSES.has(value.status as SceneStatus) ? value.status as SceneStatus : "planned";
  const beats = (Array.isArray(value.beats) ? value.beats : [])
    .map((beat, index) => normalizeBeat(beat, order, index + 1));
  return {
    id: cleanId(value.id, sceneId(order)),
    order,
    title: cleanText(value.title) || `Cảnh ${order}`,
    pov: cleanText(value.pov),
    location: cleanText(value.location),
    timeAnchor: cleanText(value.timeAnchor),
    purpose: cleanText(value.purpose),
    entryState: cleanText(value.entryState),
    characterDesire: cleanText(value.characterDesire),
    resistance: cleanText(value.resistance),
    turn: cleanText(value.turn),
    exitState: cleanText(value.exitState),
    characterIds: uniqueStrings(value.characterIds),
    canonNodeIds: uniqueStrings(value.canonNodeIds),
    status,
    beats,
  };
}

export function narrativeCursorForScenes(scenes: AuthorScene[]): NarrativeCursor {
  const completedSceneIds: string[] = [];
  const completedBeatIds: string[] = [];
  let currentScene: AuthorScene | null = null;
  let currentBeat: AuthorSceneBeat | null = null;

  for (const scene of scenes) {
    const sceneDone = scene.status === "written" || scene.status === "approved"
      || (scene.beats.length > 0 && scene.beats.every((beat) => beat.status === "satisfied"));
    if (sceneDone) {
      completedSceneIds.push(scene.id);
      completedBeatIds.push(...scene.beats.filter((beat) => beat.status === "satisfied").map((beat) => beat.id));
      continue;
    }
    if (!currentScene) currentScene = scene;
    for (const beat of scene.beats) {
      if (beat.status === "satisfied") {
        completedBeatIds.push(beat.id);
        continue;
      }
      if (!currentBeat) currentBeat = beat;
    }
    if (currentScene) break;
  }

  return {
    sceneId: currentScene?.id ?? null,
    beatId: currentBeat?.id ?? null,
    sceneOrder: currentScene?.order ?? null,
    beatOrder: currentBeat?.order ?? null,
    completedSceneIds,
    completedBeatIds,
  };
}

function scenePlanPath(runtime: string, chapter: number) {
  return path.join(runtime, "plans", "scenes", `chapter-${String(chapter).padStart(4, "0")}.json`);
}

function seedFromChapterCard(
  chapter: number,
  title: string,
  summary: string,
  pov: string,
  source: ChapterScenePlan["source"] = "chapter-card",
): ChapterScenePlan {
  const beatTexts = cleanText(summary).split(/\s*(?:→|;|\n)\s*/u).map((row) => row.trim()).filter(Boolean);
  const beats = (beatTexts.length ? beatTexts : ["Xác định diễn biến chính của cảnh."]).map((intent, index) =>
    normalizeBeat({ intent, status: "planned" }, 1, index + 1));
  const scenes = [normalizeScene({
    id: "S01",
    title: title || "Cảnh 1",
    pov,
    purpose: summary,
    beats,
    status: "planned",
  }, 1)];
  return {
    schemaVersion: "1.0",
    kind: "chapter-scene-plan",
    chapter,
    title,
    source,
    scenes,
    cursor: narrativeCursorForScenes(scenes),
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeChapterScenePlan(input: Partial<ChapterScenePlan>, chapter: number, title = ""): ChapterScenePlan {
  const scenes = (Array.isArray(input.scenes) ? input.scenes : [])
    .map((scene, index) => normalizeScene(scene, index + 1))
    .filter((scene) => scene.title || scene.purpose || scene.beats.length);
  const normalizedScenes = scenes.length ? scenes : seedFromChapterCard(chapter, title, "", "").scenes;
  return {
    schemaVersion: "1.0",
    kind: "chapter-scene-plan",
    chapter,
    title: cleanText(input.title) || title || `Chương ${chapter}`,
    source: ["chapter-card", "author", "ai", "migration"].includes(String(input.source))
      ? input.source as ChapterScenePlan["source"]
      : "author",
    scenes: normalizedScenes,
    cursor: narrativeCursorForScenes(normalizedScenes),
    updatedAt: new Date().toISOString(),
  };
}

export async function getChapterScenePlanServer(projectId: string, chapter: number): Promise<ChapterScenePlan> {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const file = scenePlanPath(runtime, chapter);
  const existing = await readJsonFile<Partial<ChapterScenePlan> | null>(file, null);
  if (existing) return normalizeChapterScenePlan(existing, chapter, cleanText(existing.title));

  const card = await draftChapterRegistryRowServer(projectId, chapter);
  const seeded = card
    ? seedFromChapterCard(chapter, card.title, card.summary, card.pov)
    : seedFromChapterCard(chapter, `Chương ${chapter}`, "", "", "author");
  await writeJsonAtomic(file, seeded);
  return seeded;
}

export async function persistChapterScenePlanServer(
  projectId: string,
  chapter: number,
  plan: Partial<ChapterScenePlan>,
  source: ChapterScenePlan["source"],
): Promise<ChapterScenePlan> {
  assertLocalMode();
  const { project, root } = await resolveWorkspaceProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const current = await getChapterScenePlanServer(projectId, chapter);
  const normalized = normalizeChapterScenePlan({ ...plan, title: plan.title || current.title, source }, chapter, current.title);
  await writeJsonAtomic(scenePlanPath(runtime, chapter), normalized);
  return normalized;
}

export async function saveChapterScenePlanServer(
  projectId: string,
  chapter: number,
  plan: Partial<ChapterScenePlan>,
): Promise<ChapterScenePlan> {
  return persistChapterScenePlanServer(projectId, chapter, plan, "author");
}
