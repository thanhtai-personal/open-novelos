import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { projectDestinationForStudioTab, projectDestinationHref } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { projectDashboardQuery } from "@/modules/studio/queries/studio.queries";
import { useStudioActions } from "@/modules/studio/presentation/hooks/useStudioActions";
import { useStudioAi } from "@/modules/studio/presentation/hooks/useStudioAi";
import { useStudioFilters } from "@/modules/studio/presentation/hooks/useStudioFilters";

export function useStudioController(projectId: string, activeTab: StudioTab = "editor") {
  const navigate = useNavigate();
  const dashboardQuery = useQuery(projectDashboardQuery(projectId));
  const data = dashboardQuery.data ?? null;
  const ai = useStudioAi(projectId, data);
  const filters = useStudioFilters(data);

  const reload = useCallback(async () => {
    const result = await dashboardQuery.refetch();
    return result.data ?? null;
  }, [dashboardQuery]);

  const navigateToTab = useCallback((tab: StudioTab) => {
    const [destination, view] = projectDestinationForStudioTab(tab);
    void navigate({
      to: projectDestinationHref(projectId, destination, view) as "/",
    });
  }, [navigate, projectId]);

  const actions = useStudioActions({
    projectId,
    data,
    aiProvider: ai.provider,
    aiApiKey: ai.apiKey,
    setTab: navigateToTab,
    reload,
  });

  return {
    data,
    error: dashboardQuery.error instanceof Error ? dashboardQuery.error.message : "",
    notice: actions.notice,
    busy: actions.busy,
    aiProvider: ai.provider,
    aiReady: ai.ready,
    tab: activeTab,
    setTab: navigateToTab,
    preview: actions.preview,
    instruction: actions.instruction,
    setInstruction: actions.setInstruction,
    planInstruction: actions.planInstruction,
    setPlanInstruction: actions.setPlanInstruction,
    sourceQuery: filters.sourceQuery,
    setSourceQuery: filters.setSourceQuery,
    characterQuery: filters.characterQuery,
    setCharacterQuery: filters.setCharacterQuery,
    timelineQuery: filters.timelineQuery,
    setTimelineQuery: filters.setTimelineQuery,
    foreshadowingQuery: filters.foreshadowingQuery,
    setForeshadowingQuery: filters.setForeshadowingQuery,
    foreshadowingStatus: filters.foreshadowingStatus,
    setForeshadowingStatus: filters.setForeshadowingStatus,
    codexTitle: actions.codexTitle,
    setCodexTitle: actions.setCodexTitle,
    codexPrompt: actions.codexPrompt,
    setCodexPrompt: actions.setCodexPrompt,
    settingsDraft: actions.settingsDraft,
    setSettingsDraft: actions.setSettingsDraft,
    settingsDirty: actions.settingsDirty,
    sourceFiles: filters.sourceFiles,
    characters: filters.characters,
    timeline: filters.timeline,
    foreshadowing: filters.foreshadowing,
    openFile: actions.openFile,
    sync: actions.sync,
    createCodexTask: actions.createCodexTask,
    runCodexTask: actions.runCodexTask,
    prepareNextPlan: actions.prepareNextPlan,
    approveNextPlan: actions.approveNextPlan,
    writeNext: actions.writeNext,
    approveNextChapter: actions.approveNextChapter,
    saveSettings: actions.saveSettings,
    testOllama: actions.testOllama,
    restoreSettings: actions.restoreSettings,
    reload,
  };
}

export type StudioController = ReturnType<typeof useStudioController>;
