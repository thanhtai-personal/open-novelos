import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AuthorScene, AuthorSceneBeat, AuthoringProvider, ChapterScenePlan } from "@/modules/authoring/domain/authoring.types";
import { authoringQueryKeys, chapterScenePlanQuery } from "@/modules/authoring/queries/authoring.queries";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { syncLocalSaveToCloud, syncAiGeneratedLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

function nextSceneId(scenes: AuthorScene[]) {
  const used = new Set(scenes.map((scene) => scene.id));
  let index = scenes.length + 1;
  while (used.has(`S${String(index).padStart(2, "0")}`)) index += 1;
  return `S${String(index).padStart(2, "0")}`;
}

function nextBeatId(scene: AuthorScene) {
  const used = new Set(scene.beats.map((beat) => beat.id));
  let index = scene.beats.length + 1;
  while (used.has(`${scene.id}-B${String(index).padStart(2, "0")}`)) index += 1;
  return `${scene.id}-B${String(index).padStart(2, "0")}`;
}

function reindex(plan: ChapterScenePlan): ChapterScenePlan {
  return {
    ...plan,
    scenes: plan.scenes.map((scene, sceneIndex) => ({
      ...scene,
      order: sceneIndex + 1,
      beats: scene.beats.map((beat, beatIndex) => ({ ...beat, order: beatIndex + 1 })),
    })),
  };
}

export function useScenePlanEditor(projectId: string, chapter: number, remoteProjectId?: string | null) {
  const queryClient = useQueryClient();
  const { t } = useUiLanguage();
  const query = useQuery(chapterScenePlanQuery(projectId, chapter));
  const [draft, setDraft] = useState<ChapterScenePlan | null>(null);
  const [savedFingerprint, setSavedFingerprint] = useState("");
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const saveInFlight = useRef<Promise<ChapterScenePlan> | null>(null);
  const draftRef = useRef<ChapterScenePlan | null>(null);

  useEffect(() => {
    setDraft(null);
    draftRef.current = null;
    setSavedFingerprint("");
    setError("");
    setSaveNotice("");
  }, [projectId, chapter]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (!query.data) return;
    setDraft(query.data);
    draftRef.current = query.data;
    setSavedFingerprint(JSON.stringify(query.data.scenes));
    setError("");
  }, [query.data?.chapter, query.data?.updatedAt]);

  const dirty = Boolean(draft && JSON.stringify(draft.scenes) !== savedFingerprint);

  function mutate(fn: (plan: ChapterScenePlan) => ChapterScenePlan) {
    setDraft((current) => current ? reindex(fn(current)) : current);
  }

  function updateScene(sceneId: string, patch: Partial<AuthorScene>) {
    mutate((plan) => ({ ...plan, scenes: plan.scenes.map((scene) => scene.id === sceneId ? { ...scene, ...patch, id: scene.id } : scene) }));
  }

  function updateBeat(sceneId: string, beatId: string, patch: Partial<AuthorSceneBeat>) {
    mutate((plan) => ({
      ...plan,
      scenes: plan.scenes.map((scene) => scene.id === sceneId ? {
        ...scene,
        beats: scene.beats.map((beat) => beat.id === beatId ? { ...beat, ...patch, id: beat.id } : beat),
      } : scene),
    }));
  }

  function addScene() {
    mutate((plan) => {
      const id = nextSceneId(plan.scenes);
      const scene: AuthorScene = {
        id,
        order: plan.scenes.length + 1,
        title: `Cảnh ${plan.scenes.length + 1}`,
        pov: "",
        location: "",
        timeAnchor: "",
        purpose: "",
        entryState: "",
        characterDesire: "",
        resistance: "",
        turn: "",
        exitState: "",
        characterIds: [],
        canonNodeIds: [],
        status: "planned",
        beats: [],
      };
      return { ...plan, scenes: [...plan.scenes, scene] };
    });
  }

  function addBeat(sceneId: string) {
    mutate((plan) => ({
      ...plan,
      scenes: plan.scenes.map((scene) => {
        if (scene.id !== sceneId) return scene;
        const beat: AuthorSceneBeat = {
          id: nextBeatId(scene),
          order: scene.beats.length + 1,
          type: "action",
          intent: "",
          outcome: "",
          characterIds: [],
          canonNodeIds: [],
          status: "planned",
          locked: false,
        };
        return { ...scene, beats: [...scene.beats, beat] };
      }),
    }));
  }

  function removeScene(sceneId: string) {
    mutate((plan) => {
      if (plan.scenes.length <= 1) return plan;
      return { ...plan, scenes: plan.scenes.filter((scene) => scene.id !== sceneId) };
    });
  }

  function removeBeat(sceneId: string, beatId: string) {
    mutate((plan) => ({
      ...plan,
      scenes: plan.scenes.map((scene) => scene.id === sceneId
        ? { ...scene, beats: scene.beats.filter((beat) => beat.id !== beatId) }
        : scene),
    }));
  }

  function moveScene(sceneId: string, delta: -1 | 1) {
    mutate((plan) => {
      const scenes = [...plan.scenes];
      const index = scenes.findIndex((scene) => scene.id === sceneId);
      const next = index + delta;
      if (index < 0 || next < 0 || next >= scenes.length) return plan;
      [scenes[index], scenes[next]] = [scenes[next], scenes[index]];
      return { ...plan, scenes };
    });
  }

  function moveBeat(sceneId: string, beatId: string, delta: -1 | 1) {
    mutate((plan) => ({
      ...plan,
      scenes: plan.scenes.map((scene) => {
        if (scene.id !== sceneId) return scene;
        const beats = [...scene.beats];
        const index = beats.findIndex((beat) => beat.id === beatId);
        const next = index + delta;
        if (index < 0 || next < 0 || next >= beats.length) return scene;
        [beats[index], beats[next]] = [beats[next], beats[index]];
        return { ...scene, beats };
      }),
    }));
  }

  async function saveNow() {
    const currentDraft = draftRef.current;
    if (!currentDraft || JSON.stringify(currentDraft.scenes) === savedFingerprint) return currentDraft;
    if (saveInFlight.current) await saveInFlight.current;

    const sent = draftRef.current;
    if (!sent) return null;
    const sentFingerprint = JSON.stringify(sent.scenes);
    const isFirstPlan = savedFingerprint === JSON.stringify([]);
    setSaving(true);
    setError("");
    setSaveNotice("");
    const task = authoringService.saveScenePlan(projectId, chapter, sent)
      .then(async (saved) => {
        setSavedFingerprint(sentFingerprint);
        queryClient.setQueryData(authoringQueryKeys.scenePlan(projectId, chapter), saved);
        const sourceRef = `.novelos/plans/scenes/chapter-${String(chapter).padStart(4, "0")}.json`;
        const cloudOutcome = await syncLocalSaveToCloud(remoteProjectId, [sourceRef]);
        setSaveNotice(localSaveOutcomeMessage(cloudOutcome, t));
        if (JSON.stringify(draftRef.current?.scenes ?? null) === sentFingerprint) {
          setDraft(saved);
          draftRef.current = saved;
        }
        analyticsClient.track(isFirstPlan ? "scene_plan_created" : "scene_plan_edited", {
          projectId,
          chapterId: String(chapter),
          properties: { chapter_number: chapter },
        });
        return saved;
      });
    saveInFlight.current = task;
    try {
      return await task;
    } catch (caught) {
      setError(caught instanceof Error ? `Lưu Local thất bại: ${caught.message}` : "Lưu Local thất bại: không ghi được scene plan.");
      throw caught;
    } finally {
      if (saveInFlight.current === task) saveInFlight.current = null;
      setSaving(false);
    }
  }

  useEffect(() => {
    if (!dirty || !draft) return;
    const timer = window.setTimeout(() => void saveNow(), 900);
    return () => window.clearTimeout(timer);
  }, [dirty, draft?.scenes]);

  async function generateWithAi(input: {
    provider?: AuthoringProvider;
    model?: string;
    apiKey?: string;
    instruction?: string;
  }) {
    setGenerating(true);
    setError("");
    const provider = input.provider === "openai"
      ? "openai_api" as const
      : input.provider === "anthropic"
        ? "claude_api" as const
        : null;
    const startedAt = performance.now();
    if (provider) {
      analyticsClient.track("ai_task_started", {
        projectId,
        chapterId: String(chapter),
        properties: { provider, model: input.model, task_type: "scene_plan" },
      });
    }
    try {
      if (dirty) await saveNow();
      const result = await authoringService.generateScenePlan({
        projectId,
        chapter,
        ...input,
      });
      const sourceRef = `.novelos/plans/scenes/chapter-${String(chapter).padStart(4, "0")}.json`;
      const cloudOutcome = await syncAiGeneratedLocalSaveToCloud(remoteProjectId, [sourceRef]);
      setSaveNotice(localSaveOutcomeMessage(cloudOutcome, t));
      setDraft(result.plan);
      draftRef.current = result.plan;
      setSavedFingerprint(JSON.stringify(result.plan.scenes));
      queryClient.setQueryData(authoringQueryKeys.scenePlan(projectId, chapter), result.plan);
      if (provider) {
        analyticsClient.track("ai_task_completed", {
          projectId,
          chapterId: String(chapter),
          properties: {
            provider,
            model: input.model,
            task_type: "scene_plan",
            duration_ms: Math.round(performance.now() - startedAt),
          },
        });
      }
      return result;
    } catch (caught) {
      if (provider) {
        analyticsClient.track("ai_task_failed", {
          projectId,
          chapterId: String(chapter),
          properties: {
            provider,
            model: input.model,
            task_type: "scene_plan",
            duration_ms: Math.round(performance.now() - startedAt),
            failure_category: "provider_error",
            recoverable: true,
          },
        });
      }
      setError(caught instanceof Error ? caught.message : "AI không tạo được scene plan.");
      throw caught;
    } finally {
      setGenerating(false);
    }
  }

  return {
    plan: draft,
    pending: query.isPending,
    error: error || (query.error instanceof Error ? query.error.message : ""),
    dirty,
    saving,
    saveNotice,
    generating,
    current: useMemo(() => {
      if (!draft) return { sceneId: null as string | null, beatId: null as string | null };
      for (const scene of draft.scenes) {
        const sceneDone = scene.status === "written" || scene.status === "approved"
          || (scene.beats.length > 0 && scene.beats.every((beat) => beat.status === "satisfied"));
        if (sceneDone) continue;
        return { sceneId: scene.id, beatId: scene.beats.find((beat) => beat.status !== "satisfied")?.id ?? null };
      }
      return { sceneId: null, beatId: null };
    }, [draft]),
    updateScene,
    updateBeat,
    addScene,
    addBeat,
    removeScene,
    removeBeat,
    moveScene,
    moveBeat,
    saveNow,
    generateWithAi,
  };
}

export type ScenePlanEditor = ReturnType<typeof useScenePlanEditor>;
