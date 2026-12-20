import fs from "node:fs";
import path from "node:path";
import { chapterTimelineMatchesChapterList, reconcileChapterTimeline } from "@novelos/root/engine/lib/chapter-state-timeline.mjs";
import { applyAuthorProjectionCorrections, groupAuthorProjectionCorrectionsByChapter } from "@novelos/root/engine/lib/chapter-projection-corrections.mjs";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";
import { mergeDashboardCharacters } from "@/modules/studio/domain/dashboard-characters.mjs";
import { projectChapterTimelineGraph } from "@/modules/studio/domain/chapter-projection-graph";
import { draftChapterRegistryRowServer } from "@/modules/studio/infrastructure/chapter-registry.server";
import { readJson, toJsonObject, toJsonObjectArray } from "@/modules/studio/infrastructure/studio-server.utils";
import { readStoryGraphView } from "@/modules/studio/infrastructure/story-graph.server";
import { readLocalCloudSyncStatus } from "@/modules/studio/infrastructure/local-cloud-sync-status.server";
import {
  codexStatus,
  listJobs,
  listProjectFiles,
  listRawChapters,
  ollamaStatus,
  readPreflightSnapshot,
  resolveProject,
} from "@/modules/studio/infrastructure/studio-core.server";

async function chapterPlanView(runtime: string, chapter: number, canonicalCard: any) {
  if (canonicalCard) {
    return {
      status: "canonical" as const,
      source: "canonical" as const,
      file: String(canonicalCard.file ?? "") || null,
      title: String(canonicalCard.title ?? "") || null,
      pov: String(canonicalCard.pov ?? "") || null,
      purpose: String(canonicalCard.plot ?? "") || null,
      beats: String(canonicalCard.plot ?? "").split(/\s*(?:→|;|\n)\s*/).filter(Boolean),
      ending: String(canonicalCard.ending ?? "") || null,
      constraints: String(canonicalCard.constraints ?? "").split(/\s*;\s*/).filter(Boolean),
      continuityChecks: [],
      avoid: [],
      outlineNodeIds: Array.isArray(canonicalCard.outlineNodeIds) ? canonicalCard.outlineNodeIds.map(String) : [],
      canonNodeIds: Array.isArray(canonicalCard.canonNodeIds) ? canonicalCard.canonNodeIds.map(String) : [],
    };
  }

  const key = `chapter-${String(chapter).padStart(4, "0")}`;
  const planRoot = path.join(runtime, "plans", "chapters");
  const approvedFile = path.join(planRoot, `${key}.approved.json`);
  const proposalFile = path.join(planRoot, `${key}.proposal.json`);
  const approvedPlan = fs.existsSync(approvedFile) ? await readJson<any>(approvedFile, null) : null;
  const proposalPlan = fs.existsSync(proposalFile) ? await readJson<any>(proposalFile, null) : null;
  const runtimePlan = approvedPlan ?? proposalPlan;

  if (runtimePlan) {
    return {
      status: approvedPlan ? "approved" as const : "proposal" as const,
      source: "runtime" as const,
      file: path.relative(path.dirname(runtime), approvedPlan ? approvedFile : proposalFile).split(path.sep).join("/"),
      title: String(runtimePlan.title ?? "") || null,
      pov: String(runtimePlan.pov ?? "") || null,
      purpose: String(runtimePlan.purpose ?? "") || null,
      beats: Array.isArray(runtimePlan.beats) ? runtimePlan.beats.map(String) : [],
      ending: String(runtimePlan.ending ?? "") || null,
      constraints: Array.isArray(runtimePlan.constraints) ? runtimePlan.constraints.map(String) : [],
      continuityChecks: Array.isArray(runtimePlan.continuityChecks) ? runtimePlan.continuityChecks.map(String) : [],
      avoid: Array.isArray(runtimePlan.avoid) ? runtimePlan.avoid.map(String) : [],
      outlineNodeIds: Array.isArray(runtimePlan.outlineNodeIds) ? runtimePlan.outlineNodeIds.map(String) : [],
      canonNodeIds: Array.isArray(runtimePlan.canonNodeIds) ? runtimePlan.canonNodeIds.map(String) : [],
    };
  }

  return {
    status: "missing" as const,
    source: null,
    file: null,
    title: null,
    pov: null,
    purpose: null,
    beats: [],
    ending: null,
    constraints: [],
    continuityChecks: [],
    avoid: [],
    outlineNodeIds: [],
    canonNodeIds: [],
  };
}

export async function getProjectDashboardServer(projectId: string): Promise<ProjectDashboard> {
  // Dashboard là read path: không spawn engine/sync mỗi lần reload hoặc đổi tab. Sync thật chỉ chạy khi user/tác vụ yêu cầu.
  const preflight = await readPreflightSnapshot(projectId);
  const { project, root } = await resolveProject(projectId);
  const runtime = path.join(root, project.runtimeRoot || ".novelos");
  const manuscriptRoot = project.manuscriptRoot || "manuscript";
  const [knowledge, storyMap, chapterListDraftData, storyGraphData, currentState, sourceIndex, config, rawChapters, jobs, plans, drafts, ready, audits, patches, auditData, timelineData, chapterTimelineData, projectionCorrections, foreshadowingData, characterData, structureHealthData, structureQuarantineData, cloudSync] = await Promise.all([
    readJson<any>(path.join(runtime, "state", "knowledge", "manifest.json"), {}),
    readJson<any>(path.join(runtime, "state", "development", "story-map.json"), {}),
    readJson<any>(path.join(runtime, "plans", "chapter-list", "draft.json"), {}),
    readStoryGraphView(runtime),
    readJson<any>(path.join(runtime, "state", "narrative", "current-state.json"), {}),
    readJson<any>(path.join(runtime, "indexes", "story-section-index.json"), {}),
    readJson<JsonObject | null>(path.join(runtime, "config", "novel-os.json"), null),
    listRawChapters(root, manuscriptRoot),
    listJobs(root),
    listProjectFiles(root, path.join(project.runtimeRoot || ".novelos", "plans")),
    listProjectFiles(root, path.join(manuscriptRoot, "drafts"), new Set([".md"])),
    listProjectFiles(root, path.join(manuscriptRoot, "ready"), new Set([".md"])),
    listProjectFiles(root, path.join(project.runtimeRoot || ".novelos", "audits")),
    listProjectFiles(root, path.join(project.runtimeRoot || ".novelos", "patches")),
    readJson<any>(path.join(runtime, "audits", "deterministic-audit.json"), {}),
    readJson<any>(path.join(runtime, "state", "timeline", "timeline.json"), {}),
    readJson<any>(path.join(runtime, "state", "timeline", "chapter-state-timeline.json"), {}),
    readJson<any>(path.join(runtime, "state", "timeline", "chapter-projection-corrections.json"), {}),
    readJson<any>(path.join(runtime, "state", "foreshadowing", "foreshadowing.json"), {}),
    readJson<any>(path.join(runtime, "state", "characters", "characters.json"), {}),
    readJson<any>(path.join(runtime, "state", "structure", "health.json"), {}),
    readJson<any>(path.join(runtime, "state", "structure", "quarantine.json"), {}),
    readLocalCloudSyncStatus(root),
  ]);

  const chapterListCards = new Map<number, any>();
  const mergeChapterCards = (rows: any[]) => {
    for (const row of rows ?? []) {
      const chapter = Number(row.chapter ?? row.data?.chapter);
      if (!Number.isInteger(chapter) || chapter <= 0) continue;
      const previous = chapterListCards.get(chapter) ?? {};
      chapterListCards.set(chapter, {
        ...previous,
        ...row,
        outlineNodeIds: [...new Set([
          ...(previous.outlineNodeIds ?? []),
          ...(row.outlineNodeIds ?? row.data?.plannedOutlineNodeIds ?? []),
        ].map(String).filter(Boolean))],
      });
    }
  };
  mergeChapterCards(storyMap.chapterCards);
  mergeChapterCards(chapterListDraftData.rows);
  mergeChapterCards(storyGraphData.nodes.filter((node) => node.kind === "chapter").map((node) => ({
    chapter: (node.data as any)?.chapter,
    title: (node.data as any)?.title ?? node.label,
    outlineNodeIds: (node.data as any)?.plannedOutlineNodeIds,
  })));
  for (const edge of storyGraphData.edges) {
    if (edge.kind !== "chapter_candidate_outline" && edge.kind !== "chapter_uses_outline") continue;
    const node = storyGraphData.nodes.find((candidate) => candidate.id === edge.from && candidate.kind === "chapter");
    if (node) mergeChapterCards([{ chapter: (node.data as any)?.chapter, outlineNodeIds: [edge.to] }]);
  }

  const manuscriptSources = [
    ...rawChapters.map((row) => ({ ...row, status: "raw" })),
    ...drafts.map((row) => ({ ...row, status: "draft" })),
    ...ready.map((row) => ({ ...row, status: "ready" })),
  ].map((row) => ({
    chapter: "chapter" in row && Number.isInteger(row.chapter)
      ? Number(row.chapter)
      : Number(row.name.match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1] ?? 0),
    status: row.status,
    path: row.path,
    modifiedAt: row.modifiedAt,
  }));
  const chapterTimelineView = reconcileChapterTimeline({
    existingPoints: Array.isArray(chapterTimelineData.chapters) ? chapterTimelineData.chapters : [],
    sources: manuscriptSources,
    cards: chapterListCards,
    profilePaths: new Set((sourceIndex.sections ?? [])
      .filter((row: any) => row.category === "character")
      .map((row: any) => String(row.path ?? ""))),
  });
  let correctionChangedAt: number | null = null;
  const correctionsByChapter = groupAuthorProjectionCorrectionsByChapter(projectionCorrections);
  chapterTimelineView.points = chapterTimelineView.points.map((point) => {
    if (point.sourceStatus === "planned") return point;
    const projections = Array.isArray(point.projections) ? point.projections as Array<Record<string, any>> : [];
    const characters = Object.fromEntries((Array.isArray(point.characters) ? point.characters : [])
      .filter((row): row is Record<string, any> => Boolean(row) && typeof row === "object" && typeof row.name === "string")
      .map(({ name, ...state }) => [name, state]));
    const applied = applyAuthorProjectionCorrections({
      chapter: point.chapter,
      sourceHash: String(point.sourceHash ?? ""),
      projections,
      characters,
      projectionStatus: String(point.projectionStatus ?? "missing"),
      document: correctionsByChapter.get(point.chapter) ?? null,
    });
    const newlyApplied = applied.projections.some((projection, index) =>
      Number(projection.correctionRevision ?? 0) > Number(projections[index]?.correctionRevision ?? 0));
    if (newlyApplied || applied.unresolvedCorrections.length) correctionChangedAt ??= point.chapter;
    const downstreamStale = correctionChangedAt !== null && point.chapter > correctionChangedAt;
    const projectionStatus = downstreamStale && applied.projectionStatus === "current" ? "stale" : applied.projectionStatus;
    return {
      ...point,
      projections: applied.projections.map((projection) => ({ ...projection, stale: downstreamStale || projection.stale === true })),
      characters: Object.entries(applied.characters).map(([name, state]) => ({ name, ...state }))
        .sort((left, right) => left.name.localeCompare(right.name, "vi")),
      projectionStatus,
      unresolvedCorrections: applied.unresolvedCorrections,
    };
  });
  if (correctionChangedAt !== null) chapterTimelineView.stale = true;
  const storyGraphWithProjections = projectChapterTimelineGraph(
    storyGraphData,
    chapterTimelineView.points as Parameters<typeof projectChapterTimelineGraph>[1],
  );

  const storedCharacters = Array.isArray(characterData.characters) ? characterData.characters : [];
  const dashboardCharacters = mergeDashboardCharacters({
    sourceSections: sourceIndex.sections ?? [],
    storedCharacters,
    derivedStale: preflight.derivedStale,
  });

  const lastCompletedChapter = Number(currentState.lastCompletedChapter ?? 0);
  const nextChapter = lastCompletedChapter + 1;
  const sourceNextCard = (storyMap.chapterCards ?? []).find((row: any) => Number(row.chapter) === nextChapter) ?? null;
  const draftNextRow = await draftChapterRegistryRowServer(projectId, nextChapter);
  const nextCard = draftNextRow ? {
    ...(sourceNextCard ?? {}),
    ...draftNextRow,
    title: draftNextRow.title || sourceNextCard?.title || `Chương ${nextChapter}`,
    plot: draftNextRow.summary || sourceNextCard?.summary || "",
    summary: draftNextRow.summary || sourceNextCard?.summary || "",
    file: ".novelos/plans/chapter-list/draft.json",
  } : null;
  const pendingRawForNext = rawChapters.find((row) => row.chapter === nextChapter) ?? null;
  const plan = await chapterPlanView(runtime, nextChapter, nextCard);
  const authorPhase = pendingRawForNext
    ? "raw_review"
    : plan.status === "proposal"
      ? "plan_review"
      : plan.status === "approved" || plan.status === "canonical"
        ? "ready_to_write"
        : "needs_plan";

  return {
    project,
    resolvedRoot: root,
    generatedAt: new Date().toISOString(),
    preflight,
    knowledge: {
      version: knowledge.version ?? null,
      previousVersion: knowledge.previousVersion ?? null,
      sourceFileCount: Number(knowledge.sourceFileCount ?? sourceIndex.files?.length ?? 0),
      changedFiles: Array.isArray(knowledge.changedFiles) ? knowledge.changedFiles : [],
      generatedAt: knowledge.generatedAt ?? null,
    },
    cloudSync,
    story: {
      lastCompletedChapter,
      maxPlannedChapter: Number(storyMap.maxChapter ?? 0),
      nextChapter,
      nextChapterTitle: plan.title ?? nextCard?.title ?? null,
      pendingRawForNext,
      authorPhase,
      plan,
    },
    source: {
      fileCount: Number(sourceIndex.files?.length ?? 0),
      sectionCount: Number(sourceIndex.sections?.length ?? 0),
      files: sourceIndex.files ?? [],
    },
    storyGraph: storyGraphWithProjections,
    rawChapters,
    structureHealth: {
      status: String(structureHealthData.status ?? "unknown"),
      generatedAt: structureHealthData.generatedAt ?? null,
      counts: {
        files: Number(structureHealthData.counts?.files ?? 0),
        healthy: Number(structureHealthData.counts?.healthy ?? 0),
        partial: Number(structureHealthData.counts?.partial ?? 0),
        quarantined: Number(structureHealthData.counts?.quarantined ?? 0),
        chapterCards: Number(structureHealthData.counts?.chapterCards ?? storyMap.chapterCards?.length ?? 0),
        duplicateChapters: Number(structureHealthData.counts?.duplicateChapters ?? 0),
        brokenReferences: Number(structureHealthData.counts?.brokenReferences ?? 0),
        duplicateDrafts: Number(structureHealthData.counts?.duplicateDrafts ?? 0),
      },
      rows: Array.isArray(structureHealthData.rows) ? structureHealthData.rows : [],
      duplicateChapters: toJsonObjectArray(structureHealthData.duplicateChapters),
      brokenReferences: Array.isArray(structureHealthData.brokenReferences) ? structureHealthData.brokenReferences : [],
      quarantine: Array.isArray(structureQuarantineData.rows) ? structureQuarantineData.rows : [],
    },
    artifacts: { plans, drafts, ready, audits, patches },
    inspector: {
      findings: toJsonObjectArray(auditData.findings),
      timeline: preflight.derivedStale ? [] : toJsonObjectArray(timelineData.events),
      chapterTimeline: {
        sourceKnowledgeVersion: chapterTimelineData.sourceKnowledgeVersion ?? null,
        latestChapter: chapterTimelineView.latestChapter,
        stale: !Array.isArray(chapterTimelineData.chapters)
          || chapterTimelineData.sourceKnowledgeVersion !== (knowledge.version ?? null)
          || !chapterTimelineMatchesChapterList(chapterTimelineData.chapters, chapterListCards)
          || chapterTimelineView.stale,
        chapters: toJsonObjectArray(chapterTimelineView.points),
      },
      foreshadowing: toJsonObjectArray(foreshadowingData.records),
      characters: toJsonObjectArray(dashboardCharacters),
      currentState: toJsonObject(currentState),
    },
    jobs,
    codex: codexStatus(),
    ollama: await ollamaStatus(config as Record<string, any> | null, runtime),
    config,
  };
}
