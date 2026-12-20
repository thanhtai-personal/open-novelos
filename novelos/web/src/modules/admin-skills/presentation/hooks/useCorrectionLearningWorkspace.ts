import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CorrectionExperienceDetail,
  CorrectionExperienceFilters,
  CorrectionExperiencePage,
  CreateSkillSynthesisRunInput,
  SkillSynthesisProposal,
  SkillSynthesisRun,
} from "@/modules/admin-skills/domain/correction-learning.types";
import { correctionLearningService } from "@/modules/admin-skills/services/correction-learning.service";

const INITIAL_FILTERS: CorrectionExperienceFilters = {
  projectId: "",
  authorUserId: "",
  captureStatus: "",
  issueType: "",
  provider: "",
  model: "",
  createdFrom: "",
  createdTo: "",
  page: 1,
  pageSize: 25,
};

const EMPTY_PAGE: CorrectionExperiencePage = {
  items: [],
  page: 1,
  pageSize: 25,
  total: 0,
};

function errorMessage(value: unknown, fallback: string) {
  return value instanceof Error ? value.message : fallback;
}

export function useCorrectionLearningWorkspace(enabled: boolean) {
  const [filters, setFilters] =
    useState<CorrectionExperienceFilters>(INITIAL_FILTERS);
  const [page, setPage] = useState<CorrectionExperiencePage>(EMPTY_PAGE);
  const [detail, setDetail] = useState<CorrectionExperienceDetail | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [run, setRun] = useState<SkillSynthesisRun | null>(null);
  const [proposals, setProposals] = useState<SkillSynthesisProposal[]>([]);
  const [busy, setBusy] = useState<string | null>(
    enabled ? "experiences" : null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const detailRequest = useRef(0);

  const loadExperiences = useCallback(async () => {
    if (!enabled) return;
    setBusy("experiences");
    setError("");
    try {
      const result = await correctionLearningService.listExperiences(filters);
      setPage(result);
    } catch (value) {
      setError(errorMessage(value, "CORRECTION_EXPERIENCES_LOAD_FAILED"));
    } finally {
      setBusy(null);
    }
  }, [enabled, filters]);

  useEffect(() => {
    void loadExperiences();
  }, [loadExperiences]);

  const selectExperience = useCallback(async (id: string) => {
    const request = ++detailRequest.current;
    setSelectedId(id);
    setDetail(null);
    setBusy(`detail:${id}`);
    setError("");
    try {
      const result = await correctionLearningService.experienceDetail(id);
      if (request === detailRequest.current) setDetail(result);
    } catch (value) {
      if (request === detailRequest.current)
        setError(errorMessage(value, "CORRECTION_EXPERIENCE_DETAIL_FAILED"));
    } finally {
      if (request === detailRequest.current) setBusy(null);
    }
  }, []);

  const closeDetail = useCallback(() => {
    detailRequest.current += 1;
    setSelectedId(null);
    setDetail(null);
    setBusy((current) => (current?.startsWith("detail:") ? null : current));
  }, []);

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < 500) next.add(id);
      return next;
    });
  }, []);

  const togglePage = useCallback(() => {
    setSelectedIds((current) => {
      const visibleIds = page.items
        .filter((item) => item.captureStatus === "CAPTURED")
        .map((item) => item.id);
      const allSelected =
        visibleIds.length > 0 && visibleIds.every((id) => current.has(id));
      const next = new Set(current);
      for (const id of visibleIds) {
        if (allSelected) next.delete(id);
        else if (next.size < 500) next.add(id);
      }
      return next;
    });
  }, [page.items]);

  const clearSelected = useCallback(() => setSelectedIds(new Set()), []);

  const createRun = useCallback(
    async (input: Omit<CreateSkillSynthesisRunInput, "experienceIds">) => {
      if (!selectedIds.size) return;
      setBusy("synthesis");
      setError("");
      setNotice("");
      try {
        const created = await correctionLearningService.createRun({
          ...input,
          experienceIds: [...selectedIds],
        });
        setRun(created);
        setProposals(await correctionLearningService.listProposals(created.id));
        setNotice("SYNTHESIS_RUN_CREATED");
      } catch (value) {
        setError(errorMessage(value, "CORRECTION_SYNTHESIS_FAILED"));
      } finally {
        setBusy(null);
      }
    },
    [selectedIds],
  );

  const refreshRun = useCallback(async () => {
    if (!run) return;
    setBusy("refresh-run");
    setError("");
    try {
      const [nextRun, nextProposals] = await Promise.all([
        correctionLearningService.getRun(run.id),
        correctionLearningService.listProposals(run.id),
      ]);
      setRun(nextRun);
      setProposals(nextProposals);
    } catch (value) {
      setError(errorMessage(value, "CORRECTION_SYNTHESIS_REFRESH_FAILED"));
    } finally {
      setBusy(null);
    }
  }, [run]);

  const reviewProposal = useCallback(
    async (
      proposalId: string,
      decision: "APPROVE" | "REJECT",
      note?: string,
    ) => {
      setBusy(`review:${proposalId}`);
      setError("");
      try {
        const reviewed = await correctionLearningService.reviewProposal(
          proposalId,
          decision,
          note,
        );
        setProposals((current) =>
          current.map((item) => (item.id === proposalId ? reviewed : item)),
        );
        if (run) setRun(await correctionLearningService.getRun(run.id));
        setNotice(
          decision === "APPROVE"
            ? "SYNTHESIS_PROPOSAL_APPROVED"
            : "SYNTHESIS_PROPOSAL_REJECTED",
        );
      } catch (value) {
        setError(errorMessage(value, "CORRECTION_SYNTHESIS_REVIEW_FAILED"));
      } finally {
        setBusy(null);
      }
    },
    [run],
  );

  const setFilter = useCallback(
    <K extends keyof CorrectionExperienceFilters>(
      key: K,
      value: CorrectionExperienceFilters[K],
    ) => {
      setFilters((current) => ({
        ...current,
        [key]: value,
        ...(key === "page" ? {} : { page: 1 }),
      }));
    },
    [],
  );

  return {
    busy,
    clearSelected,
    closeDetail,
    createRun,
    detail,
    error,
    filters,
    loadExperiences,
    notice,
    page,
    proposals,
    refreshRun,
    reviewProposal,
    run,
    selectedId,
    selectedIds,
    selectExperience,
    setFilter,
    togglePage,
    toggleSelected,
  };
}
