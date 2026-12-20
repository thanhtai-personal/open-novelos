import { useEffect, useMemo, useState } from "react";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { parseCloudOutlineUnitsDraft } from "@/modules/cloud-workspace/domain/cloud-outline-units.mjs";
import { pagedItems, sortChapterRecords } from "@/shared/domain/paged-list.mjs";

export const NEW_CLOUD_RECORD_BODY = "## Nội dung\n\n";
export const OUTLINE_RESOLUTION_NAMES = [
  "macro_story_direction", "major_arcs", "event_sequences", "chapter_scale_beats",
  "chapter_map", "deep_refinement", "final_refinement",
] as const;

export function useCloudRecordEditorState({
  chapterListMode,
  records,
  query,
  selectedSyncId,
  selectedRevision,
  currentOutlineUnits,
  currentResolutionLevel,
  isCloudArcOutline,
  cloudDirty,
  onUnsavedChange,
}: {
  chapterListMode: boolean;
  records: WorkspaceSyncRecord[];
  query: string;
  selectedSyncId?: string;
  selectedRevision?: number;
  currentOutlineUnits: unknown;
  currentResolutionLevel: unknown;
  isCloudArcOutline: boolean;
  cloudDirty: boolean;
  onUnsavedChange?: (dirty: boolean) => void;
}) {
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState(NEW_CLOUD_RECORD_BODY);
  const [outlineUnitsDraft, setOutlineUnitsDraft] = useState<unknown[]>([]);
  const [resolutionLevelDraft, setResolutionLevelDraft] = useState("");
  const currentOutlineUnitsDraft = useMemo(
    () => Array.isArray(currentOutlineUnits) ? currentOutlineUnits : [],
    [currentOutlineUnits],
  );
  const outlineUnitsResult = useMemo(
    () => parseCloudOutlineUnitsDraft(JSON.stringify(outlineUnitsDraft)),
    [outlineUnitsDraft],
  );
  const outlineUnitsDirty = Boolean(isCloudArcOutline
    && JSON.stringify(outlineUnitsResult.units) !== JSON.stringify(currentOutlineUnits ?? null));
  const parsedResolutionLevel = Number(resolutionLevelDraft);
  const outlineResolutionMetadataDirty = Boolean(isCloudArcOutline
    && (Number.isInteger(currentResolutionLevel) ? currentResolutionLevel : null)
      !== (resolutionLevelDraft ? parsedResolutionLevel : null));
  const outlineResolutionMetadataOverride = isCloudArcOutline ? {
    resolutionLevel: resolutionLevelDraft ? parsedResolutionLevel : null,
    resolutionName: resolutionLevelDraft ? OUTLINE_RESOLUTION_NAMES[parsedResolutionLevel - 1] ?? null : null,
    resolutionPolicyVersion: 3,
  } : undefined;
  const outlineContentJsonOverride = isCloudArcOutline ? {
    ...(outlineUnitsResult.units ? { outlineUnits: outlineUnitsResult.units } : {}),
    ...(outlineResolutionMetadataOverride ?? {}),
  } : undefined;
  const recordDirty = cloudDirty || outlineUnitsDirty || outlineResolutionMetadataDirty;
  const orderedRecords = useMemo(
    () => chapterListMode ? sortChapterRecords(records, sortDirection) : records,
    [chapterListMode, records, sortDirection],
  );
  const pagination = useMemo(
    () => pagedItems(orderedRecords, page, pageSize),
    [orderedRecords, page, pageSize],
  );
  const newRecordDirty = creating && (Boolean(newTitle.trim()) || newBody !== NEW_CLOUD_RECORD_BODY);

  useEffect(() => { setPage(1); }, [query, pageSize, sortDirection]);
  useEffect(() => { setOutlineUnitsDraft(currentOutlineUnitsDraft); }, [selectedSyncId, selectedRevision, currentOutlineUnitsDraft]);
  useEffect(() => {
    setResolutionLevelDraft(typeof currentResolutionLevel === "number"
      && Number.isInteger(currentResolutionLevel)
      && currentResolutionLevel >= 1
      && currentResolutionLevel <= 7
      ? String(currentResolutionLevel) : "");
  }, [selectedSyncId, selectedRevision, currentResolutionLevel]);
  useEffect(() => { if (page !== pagination.page) setPage(pagination.page); }, [page, pagination.page]);
  useEffect(() => {
    onUnsavedChange?.(newRecordDirty || recordDirty);
    return () => onUnsavedChange?.(false);
  }, [newRecordDirty, onUnsavedChange, recordDirty]);

  function resetCreate() {
    setCreating(false);
    setNewTitle("");
    setNewBody(NEW_CLOUD_RECORD_BODY);
  }

  return {
    pageSize, setPageSize, page, setPage, sortDirection, setSortDirection,
    creating, setCreating, newTitle, setNewTitle, newBody, setNewBody,
    outlineUnitsDraft, setOutlineUnitsDraft, resolutionLevelDraft, setResolutionLevelDraft,
    outlineUnitsResult, outlineContentJsonOverride, recordDirty, orderedRecords, pagination,
    newRecordDirty, resetCreate,
  };
}
