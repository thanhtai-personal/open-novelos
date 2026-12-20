import {
  ChevronLeft,
  ChevronRight,
  BookOpenText,
  Focus,
  GitBranch,
  ListTree,
  Minimize2,
  FileText,
  FolderKey,
  HardDrive,
  Loader2,
  Save,
  Search,
  Trash2,
  ArrowDownAZ,
  ArrowUpAZ,
  Plus,
  X,
} from "lucide-react";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import { PAGE_SIZE_OPTIONS } from "@/shared/domain/paged-list.mjs";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum, localizeUiTag } from "@/shared/i18n/ui-enum-labels";
import { AppLink } from "@/shared/presentation/AppLink";
import { CloudRecordVersionPanel } from "@/modules/cloud-workspace/presentation/components/CloudRecordVersionPanel";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { LibraryRecordKind } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceRecordSave";
import { canLeaveCloudEditorState } from "@/modules/cloud-workspace/domain/cloud-editor-navigation.mjs";
import { CloudOutlineUnitsEditor } from "@/modules/cloud-workspace/presentation/components/CloudOutlineUnitsEditor";
import { MarkdownPreviewEditor } from "@/modules/studio/presentation/components/file-viewers/MarkdownPreviewEditor";
import { editableCloudRecordContent } from "@/modules/cloud-workspace/domain/cloud-record-edit.mjs";
import {
  cloudChapterNumber,
  cloudRecordEditorKind,
} from "@/modules/cloud-workspace/domain/cloud-record-editor-kind.mjs";
import {
  AuthorChapterEditor,
  type EditorSelection,
} from "@/modules/authoring/presentation/components/AuthorChapterEditor";
import { OUTLINE_RESOLUTION_NAMES, useCloudRecordEditorState } from "@/modules/cloud-workspace/presentation/hooks/useCloudRecordEditorState";
import { ResourceExplorerControls, type ExplorerGroup, type ExplorerSort } from "@/modules/cloud-workspace/presentation/components/ResourceExplorerControls";
import { ResourceReferencePicker } from "@/modules/cloud-workspace/presentation/components/ResourceReferencePicker";

const ignoreChapterSelection = (_selection: EditorSelection) => {};
const OUTLINE_RESOLUTION_LABELS = [
  "Định hướng lớn",
  "Tinh luyện 2",
  "Tinh luyện 3",
  "Tinh luyện 4",
  "Tinh luyện 5",
  "Tinh luyện 6",
  "Tinh luyện 7",
] as const;

type Controller = Pick<
  ReturnType<typeof useCloudWorkspaceController>,
  | "project"
  | "dataSource"
  | "records"
  | "tabRecords"
  | "selected"
  | "authorWorkingExists"
  | "selectedSyncId"
  | "query"
  | "draft"
  | "dirty"
  | "saving"
  | "recordDetailLoading"
  | "recordDetailError"
  | "retryRecordDetail"
  | "saveError"
  | "commitWarning"
  | "notice"
  | "conflict"
  | "saveAgainstLatest"
  | "loadLatestConflict"
  | "localEditHref"
  | "localRequesting"
  | "localError"
  | "localAccessAction"
  | "requestLocalAccess"
  | "setQuery"
  | "submitChapterSearch"
  | "setDraft"
  | "select"
  | "save"
  | "deleteRecord"
  | "upgradeVersion"
  | "serverPager"
> & Partial<Pick<ReturnType<typeof useCloudWorkspaceController>,
  "submitQuery" |
  "resourceFacets" | "resourceFacetCounts" | "resourceStatus" | "setResourceStatus" | "resourceTag" | "setResourceTag"
  | "resourceType" | "setResourceType" | "resourceCategory" | "setResourceCategory"
  | "resourceFormat" | "setResourceFormat" | "resourceScope" | "setResourceScope"
  | "clearResourceFilters" | "explorerSearch" | "updateExplorerUrl"
>>;

export function CloudRecordEditor({
  cloud,
  title,
  empty,
  localActionLabel,
  chapterListMode = false,
  explorerTab,
  resourcePickerContext,
  onCreate,
  libraryCreate,
  onUnsavedChange,
  onNavigateToTab,
  renderLinkedContext,
}: {
  cloud: Controller;
  title: string;
  empty: string;
  localActionLabel?: string;
  chapterListMode?: boolean;
  explorerTab?: StudioTab;
  resourcePickerContext?: { projectId: string; userId: string | null };
  onCreate?: (
    title: string,
    body: string,
    kind?: LibraryRecordKind,
  ) => Promise<WorkspaceSyncRecord | null>;
  /** Library creates either an idea or a motif. */
  libraryCreate?: boolean;
  onUnsavedChange?: (dirty: boolean) => void;
  /** Uses the existing CloudWorkspacePage unsaved-draft navigation guard. */
  onNavigateToTab?: (tab: StudioTab) => void;
  renderLinkedContext?: (record: WorkspaceSyncRecord) => ReactNode;
}) {
  const { t } = useUiLanguage();
  const selectedEditorKind = cloudRecordEditorKind(cloud.selected);
  const selectedSummary = cloud.records.find((record) => record.syncId === cloud.selected?.syncId);
  const selectedScope = selectedSummary?.scope;
  const sharedResourceReadOnly = selectedScope === "GLOBAL" || selectedScope === "AUTHOR";
  const [newKind, setNewKind] = useState<LibraryRecordKind>("IDEA");
  const [chapterRailOpen, setChapterRailOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [explorerGroup, setExplorerGroup] = useState<ExplorerGroup>(parseExplorerGroup(cloud.explorerSearch?.rg));
  const [explorerSort, setExplorerSort] = useState<ExplorerSort>(parseExplorerSort(cloud.explorerSearch?.rsort));
  const [explorerCompact, setExplorerCompact] = useState(false);
  const [categoryChipsOpen, setCategoryChipsOpen] = useState(false);
  const [explorerDetailTab, setExplorerDetailTab] = useState<"overview" | "content" | "links" | "metadata">("content");
  const [explorerMobileDetail, setExplorerMobileDetail] = useState(false);
  const [resourcePickerOpen, setResourcePickerOpen] = useState(false);
  // Chapter search filters the loaded list locally as the author types.
  // It must not hit the server per keystroke (that reloaded the whole
  // editor, cut the typed text, and auto-opened the first match);
  // Enter runs the full server search explicitly.
  const [chapterSearch, setChapterSearch] = useState("");
  useEffect(() => {
    setExplorerGroup(parseExplorerGroup(cloud.explorerSearch?.rg));
    setExplorerSort(parseExplorerSort(cloud.explorerSearch?.rsort));
  }, [explorerTab, cloud.explorerSearch?.rg, cloud.explorerSearch?.rsort]);
  const selectedFrontMatter = useMemo(() => parseExplorerFrontMatter(cloud.selected?.contentMd ?? ""), [cloud.selected?.contentMd]);
  const explorerRecords = useMemo(() => {
    if (!explorerTab || cloud.serverPager || (explorerSort === "default" && explorerGroup === "none")) return cloud.records;
    return [...cloud.records].sort((a, b) => {
      if (explorerGroup !== "none") {
        const group = explorerGroupKey(a, explorerGroup).localeCompare(explorerGroupKey(b, explorerGroup), "vi");
        if (group) return group;
      }
      const direction = explorerSort === "title-desc" ? -1 : 1;
      if (explorerSort === "updated-desc") {
        const updated = (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
        if (updated) return updated;
      } else if (explorerSort !== "default") {
        const title = a.title.localeCompare(b.title, "vi") * direction;
        if (title) return title;
      }
      return a.syncId.localeCompare(b.syncId);
    });
  }, [cloud.records, cloud.serverPager, explorerSort, explorerGroup, explorerTab]);
  const contextId = useId();
  const chapterRailId = useId();
  const isManuscriptWorkspace = selectedEditorKind === "manuscript";
   // Keep record identity and data source changes from stranding the editor in focus view.
  useEffect(() => { setFocusMode(false); setContextOpen(false); setChapterRailOpen(false); }, [cloud.selectedSyncId, cloud.dataSource]);
  useEffect(() => {
    if (!focusMode) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFocusMode(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [focusMode]);
  useEffect(() => {
    if (!chapterRailOpen) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChapterRailOpen(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [chapterRailOpen]);
  useEffect(() => {
    // Conflict resolution controls live outside focus mode; expose them immediately.
    if (cloud.conflict || cloud.saveError) setFocusMode(false);
  }, [cloud.conflict, cloud.saveError]);
  const rawReviewOnly = cloud.dataSource === "cloud"
    && cloud.selected?.subtype === "CHAPTER"
    && cloud.selected.versionKind === "RAW";
  const chapterReadOnly = cloud.dataSource === "cloud"
    && cloud.selected?.subtype === "CHAPTER"
    && ["PUBLIC", "APPROVED"].includes(cloud.selected.versionKind ?? "");
  const isCloudArcOutline = cloud.dataSource === "cloud"
    && cloud.selected?.recordType === "DOCUMENT"
    && cloud.selected.subtype === "ARC_OUTLINE";
  const currentOutlineUnits = cloud.selected?.contentJson?.outlineUnits;
  const currentResolutionLevel = cloud.selected?.contentJson?.resolutionLevel;
  const editor = useCloudRecordEditorState({
    chapterListMode,
    records: explorerRecords,
    query: cloud.query,
    selectedSyncId: cloud.selected?.syncId,
    selectedRevision: cloud.selected?.revision,
    currentOutlineUnits,
    currentResolutionLevel,
    isCloudArcOutline,
    cloudDirty: cloud.dirty,
    onUnsavedChange,
  });
  const {
    pageSize, setPageSize, setPage, sortDirection, setSortDirection,
    creating, setCreating, newTitle, setNewTitle, newBody, setNewBody,
    outlineUnitsDraft, setOutlineUnitsDraft, resolutionLevelDraft,
    setResolutionLevelDraft, outlineUnitsResult, outlineContentJsonOverride,
    recordDirty, orderedRecords, pagination, newRecordDirty,
  } = editor;
  const chapterWriting = isManuscriptWorkspace && !creating;
  const showChapterRail = !chapterWriting || (chapterRailOpen && !focusMode);
  const serverPager = cloud.dataSource === "cloud" ? cloud.serverPager : undefined;
  const explorerEnabled = Boolean(explorerTab && cloud.setResourceStatus && cloud.setResourceTag
    && cloud.setResourceType && cloud.setResourceCategory && cloud.setResourceFormat);
  // Tàng Thư Các: the record detail is a drawer (bottom sheet on mobile,
  // right drawer on desktop), not an inline section beside/below the list.
  const canonExplorer = explorerEnabled && explorerTab === "state";
  const canonDetailOpen = canonExplorer && explorerMobileDetail;
  useEffect(() => {
    if (!canonDetailOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExplorerMobileDetail(false);
    };
    document.addEventListener("keydown", onEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onEscape);
    };
  }, [canonDetailOpen]);
  const categoryFacets = useMemo(() => {
    if (cloud.serverPager && cloud.resourceFacetCounts) {
      const categories = cloud.resourceFacetCounts.category ?? [];
      const sceneTypes = cloud.resourceFacetCounts.sceneType ?? [];
      const useSceneTypes = explorerTab === "style"
        || (explorerTab === "source"
          && categories.some((row) => row.value === "STYLE_GUIDE")
          && sceneTypes.some((row) => row.value !== "__unclassified__"));
      const rows = useSceneTypes
        ? [...categories.filter((row) => row.value !== "STYLE_GUIDE"), ...sceneTypes]
        : categories;
      return rows
        .map((row) => [row.value === "__unclassified__" ? "" : row.value, row.count] as const)
        .sort(([a], [b]) => a.localeCompare(b, "vi"));
    }
    const counts = new Map<string, number>();
    for (const record of cloud.resourceFacets ?? []) {
      const category = record.subtype || "";
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b, "vi"));
  }, [cloud.resourceFacetCounts, cloud.resourceFacets, cloud.serverPager, explorerTab]);
  // World tab: the Characters chip must always be visible (the screen copy
  // tells authors to tap it), even when no character facet exists yet.
  const visibleCategoryFacets = useMemo(() => {
    if (explorerTab !== "worldHistory") return categoryFacets;
    const character = categoryFacets.find(([category]) =>
      category === "CHARACTER" || category === "CHARACTER_REFERENCE");
    const rest = categoryFacets.filter(([category]) =>
      category !== "CHARACTER" && category !== "CHARACTER_REFERENCE");
    return [character ?? ["CHARACTER", 0] as const, ...rest];
  }, [categoryFacets, explorerTab]);
  useEffect(() => { if (explorerEnabled && !serverPager) setPage(1); }, [explorerEnabled,
    serverPager, cloud.resourceStatus, cloud.resourceTag, cloud.resourceType,
    cloud.resourceCategory, cloud.resourceFormat, cloud.resourceScope, explorerSort, explorerGroup, setPage]);
  useEffect(() => {
    if (!explorerEnabled || serverPager) return;
    const requested = Number(cloud.explorerSearch?.rp);
    setPage(Number.isSafeInteger(requested) && requested > 0 ? requested : 1);
  }, [explorerEnabled, serverPager, explorerTab, cloud.explorerSearch?.rp, setPage]);
  const listRecords = serverPager ? cloud.records : pagination.items;
  useEffect(() => {
    if (!explorerEnabled || serverPager || !cloud.explorerSearch?.rsel || cloud.explorerSearch.rp) return;
    const position = orderedRecords.findIndex((record) => record.syncId === cloud.explorerSearch?.rsel);
    if (position < 0) return;
    const targetPage = Math.floor(position / pageSize) + 1;
    if (targetPage !== pagination.page) {
      setPage(targetPage);
      cloud.updateExplorerUrl?.({ rp: targetPage > 1 ? String(targetPage) : undefined }, true);
    }
  }, [explorerEnabled, serverPager, cloud.explorerSearch?.rsel, cloud.explorerSearch?.rp,
    orderedRecords, pageSize, pagination.page, setPage, cloud.updateExplorerUrl]);
  useEffect(() => {
    if (!explorerEnabled || serverPager || !pagination.items.length) return;
    if (cloud.explorerSearch?.rsel && !cloud.explorerSearch.rp
      && orderedRecords.some((record) => record.syncId === cloud.explorerSearch?.rsel)) return;
    const requestedValue = Number(cloud.explorerSearch?.rp);
    const requested = Number.isSafeInteger(requestedValue) && requestedValue > 0 ? requestedValue : 1;
    if (pagination.page !== Math.min(requested, pagination.pageCount)) return;
    if (!pagination.items.some((record) => record.syncId === cloud.selectedSyncId)) {
      cloud.select(pagination.items[0].syncId, true);
    }
  }, [explorerEnabled, serverPager, pagination.items, pagination.page,
    pagination.pageCount, cloud.explorerSearch?.rp, cloud.explorerSearch?.rsel,
    orderedRecords, cloud.selectedSyncId, cloud.select]);
  const groupedRecords = useMemo(() => {
    if (serverPager && (explorerTab === "source" || explorerTab === "worldHistory"
      || explorerTab === "library")) return listRecords;
    if (!explorerEnabled || explorerGroup === "none" || !serverPager) return listRecords;
    return [...listRecords].sort((a, b) =>
      explorerGroupKey(a, explorerGroup).localeCompare(explorerGroupKey(b, explorerGroup), "vi")
      || a.title.localeCompare(b.title, "vi") || a.syncId.localeCompare(b.syncId));
  }, [explorerEnabled, explorerGroup, explorerTab, listRecords, serverPager]);
  const displayedRecords = useMemo(() => {
    if (!chapterListMode || !chapterSearch.trim()) return null;
    const needle = chapterSearch.trim().toLocaleLowerCase("vi");
    return groupedRecords.filter((record) => {
      const number = cloudChapterNumber(record);
      return record.title.toLocaleLowerCase("vi").includes(needle)
        || (number != null && String(number).includes(needle))
        || (record.summary ?? "").toLocaleLowerCase("vi").includes(needle);
    });
  }, [chapterListMode, chapterSearch, groupedRecords]);
  const visibleRecords = displayedRecords ?? groupedRecords;
  const unfilteredChapters = useRef<WorkspaceSyncRecord[]>([]);
  useEffect(() => {
    if (chapterListMode && !chapterSearch.trim() && !cloud.query) {
      unfilteredChapters.current = groupedRecords;
    }
  }, [chapterListMode, chapterSearch, cloud.query, groupedRecords]);
  const chapterNeighbours = useMemo(() => {
    if (!chapterListMode || !cloud.selected) return { previous: null, next: null };
    const neighbourSource = unfilteredChapters.current.length > groupedRecords.length
      ? unfilteredChapters.current : groupedRecords;
    const numbered = neighbourSource
      .map((record) => ({ record, number: cloudChapterNumber(record) }))
      .filter((row) => row.number != null)
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
    const currentNumber = cloudChapterNumber(cloud.selected);
    const index = numbered.findIndex((row) => row.record.syncId === cloud.selected?.syncId);
    if (index >= 0) {
      return {
        previous: numbered[index - 1]?.record ?? null,
        next: numbered[index + 1]?.record ?? null,
      };
    }
    if (currentNumber == null) return { previous: null, next: null };
    const before = numbered.filter((row) => (row.number ?? 0) < currentNumber);
    const after = numbered.filter((row) => (row.number ?? 0) > currentNumber);
    return { previous: before[before.length - 1]?.record ?? null, next: after[0]?.record ?? null };
  }, [chapterListMode, cloud.selected, groupedRecords]);
  const groupCounts = useMemo(() => {
    if (serverPager && cloud.resourceFacetCounts && explorerGroup !== "none") {
      const rows = explorerGroup === "type"
        ? cloud.resourceFacetCounts.type ?? []
        : explorerGroup === "category"
          ? (() => {
              const categories = cloud.resourceFacetCounts.category ?? [];
              const sceneTypes = cloud.resourceFacetCounts.sceneType ?? [];
              const useSceneTypes = explorerTab === "style"
                || (explorerTab === "source"
                  && categories.some((row) => row.value === "STYLE_GUIDE")
                  && sceneTypes.some((row) => row.value !== "__unclassified__"));
              return useSceneTypes
                ? [...categories.filter((row) => row.value !== "STYLE_GUIDE"), ...sceneTypes]
                : categories;
            })()
          : cloud.resourceFacetCounts.status ?? [];
      return new Map(rows.map((row) => [row.value, row.count]));
    }
    const counts = new Map<string, number>();
    for (const record of serverPager ? cloud.records : orderedRecords) {
      const key = explorerGroupKey(record, explorerGroup);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [cloud.records, cloud.resourceFacetCounts, explorerGroup, explorerTab, orderedRecords, serverPager]);
  const projectDataJsonValid = useMemo(() => {
    if (cloud.selected?.recordType !== "PROJECT_DATA") return true;
    try {
      const value: unknown = JSON.parse(cloud.draft);
      return (
        value !== null && typeof value === "object" && !Array.isArray(value)
      );
    } catch {
      return false;
    }
  }, [cloud.draft, cloud.selected?.recordType]);

  function confirmDiscard(dirty: boolean, message: string) {
    return canLeaveCloudEditorState({
      dirty,
      confirmDiscard: () => window.confirm(message),
    });
  }
  function selectRecord(syncId: string) {
    if (syncId === cloud.selectedSyncId) { if (explorerTab) setExplorerMobileDetail(true); return; }
    if (
      !confirmDiscard(
        recordDirty || newRecordDirty,
        t(
          "Bỏ thay đổi chưa lưu và mở bản ghi khác?",
          "Discard unsaved changes and open another record?",
        ),
      )
    )
      return;
    cloud.select(syncId);
    setChapterRailOpen(false);
    if (explorerTab) setExplorerMobileDetail(true);
    if (creating) {
      editor.resetCreate();
    }
  }
  function toggleCreate() {
    if (creating && explorerTab === "state" && !explorerMobileDetail) {
      // The create form lives in the canon drawer; reopen it instead of
      // treating the header button as cancel while the drawer is closed.
      setExplorerMobileDetail(true);
      return;
    }
    if (!creating) {
      if (
        !confirmDiscard(
          recordDirty,
          t(
            "Bỏ thay đổi chưa lưu trước khi tạo bản ghi mới?",
            "Discard unsaved changes before creating a new record?",
          ),
        )
      )
        return;
      if (recordDirty && cloud.selected) {
        cloud.setDraft(editableCloudRecordContent(cloud.selected));
      }
      setCreating(true);
      if (explorerTab) setExplorerMobileDetail(true);
      return;
    }
    if (
      !confirmDiscard(
        newRecordDirty,
        t(
          "Bỏ nội dung bản ghi mới chưa lưu?",
          "Discard the unsaved new record?",
        ),
      )
    )
      return;
    editor.resetCreate();
    if (explorerTab === "state") setExplorerMobileDetail(false);
  }
  function prepareExplorerChange() {
    if (!confirmDiscard(recordDirty || newRecordDirty, t(
      "Bỏ thay đổi chưa lưu trước khi đổi bộ lọc?",
      "Discard unsaved edits before changing filters?",
    ))) return false;
    if (recordDirty && cloud.selected) cloud.setDraft(editableCloudRecordContent(cloud.selected));
    if (newRecordDirty) editor.resetCreate();
    return true;
  }
  function changeExplorerFilter(setter: ((value: string) => void) | undefined, value: string) {
    if (!setter || !prepareExplorerChange()) return false;
    setter(value);
    return true;
  }
  function clearExplorerFilters() {
    if (!prepareExplorerChange()) return;
    if (cloud.clearResourceFilters) { cloud.clearResourceFilters(); return; }
    cloud.setResourceType?.(""); cloud.setResourceCategory?.("");
    cloud.setResourceStatus?.(""); cloud.setResourceTag?.("");
    cloud.setResourceFormat?.(""); cloud.setResourceScope?.("");
  }

  return (
    <div className="grid gap-2 pb-36 md:gap-3 md:pb-24">
      <header className={chapterWriting ? "hidden" : "xianxia-panel flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"}>
        <div className={chapterWriting ? "hidden min-w-0 sm:block" : "min-w-0"}>
          <h2 className={`${chapterWriting ? "text-sm" : "text-lg"} font-semibold tracking-[-0.015em] text-foreground`}>{title}</h2>
          <p className={`${chapterWriting ? "hidden" : "mt-1 inline-flex"} items-center gap-1.5 text-xs text-muted-foreground`}>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-indigo-ink" />
            {displayedRecords ? visibleRecords.length : serverPager ? serverPager.totalCount ?? "…" : cloud.tabRecords.length}{" "}
            {cloud.dataSource === "local"
              ? t(
                  "bản ghi từ không gian làm việc cục bộ",
                  "records from Local Workspace",
                )
              : t("bản ghi từ NovelOS Cloud", "records from NovelOS Cloud")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {chapterListMode && !focusMode ? (
            <button
              type="button"
              aria-expanded={chapterRailOpen}
              aria-controls={chapterRailId}
              onClick={() => setChapterRailOpen((open) => !open)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ListTree className="h-4 w-4" />
              {chapterRailOpen ? t("Ẩn danh sách chương", "Hide chapter list") : t("Danh sách chương", "Chapter list")}
            </button>
          ) : null}
          {onCreate ? (
            <button
              type="button"
              onClick={toggleCreate}
              disabled={cloud.saving}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-40 ${creating ? "border-border bg-secondary text-foreground hover:bg-accent" : "border-primary/70 bg-primary text-primary-foreground hover:bg-primary/90"}`}
            >
              {creating && !(canonExplorer && !explorerMobileDetail) ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {creating && canonExplorer && !explorerMobileDetail
                ? t("Tiếp tục tạo", "Resume create")
                : creating
                  ? t("Hủy tạo", "Cancel create")
                  : t("Tạo mới", "New record")}
            </button>
          ) : null}
          {localActionLabel &&
            (cloud.localEditHref ? (
              <AppLink
                href={cloud.localEditHref}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/16"
              >
                <HardDrive className="h-3.5 w-3.5" /> {localActionLabel}
              </AppLink>
            ) : (
              <button
                type="button"
                onClick={() => void cloud.requestLocalAccess()}
                disabled={cloud.localRequesting}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-indigo-ink/30 bg-indigo-ink/10 px-3 text-xs font-medium text-indigo-ink transition-colors hover:bg-indigo-ink/16 disabled:opacity-50"
              >
                {cloud.localRequesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderKey className="h-3.5 w-3.5" />
                )}
                {localActionLabel}
              </button>
            ))}
        </div>
      </header>
      <InlineNotice
        show={Boolean(cloud.localError)}
        tone="error"
        visibleClassName=""
        className="text-xs"
      >
        {cloud.localError}
      </InlineNotice>
      <InlineNotice
        show={Boolean(cloud.saveError)}
        tone="error"
        visibleClassName=""
        className="text-xs"
      >
        {cloud.saveError}
      </InlineNotice>
      <InlineNotice
        show={Boolean(cloud.commitWarning)}
        tone="warning"
        visibleClassName=""
        className="text-xs"
      >
        {cloud.commitWarning}
      </InlineNotice>
      <InlineNotice
        show={Boolean(cloud.notice)}
        tone="success"
        visibleClassName=""
        className="text-xs"
      >
        {cloud.notice}
      </InlineNotice>
      {cloud.conflict ? (
        <section
          role="alert"
          className="xianxia-panel grid gap-3 border-l-4 !border-l-amber-ink p-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-amber-ink">
              {t("Cloud đã có revision mới", "Cloud has a newer revision")}
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {t(
                "Draft của bạn vẫn nằm trong editor. Đối chiếu nội dung active bên dưới; nếu giữ draft, hãy gộp thay đổi cần thiết trước khi xác nhận ghi lên revision mới.",
                "Your draft remains in the editor. Compare it with the active content below; if you keep your draft, merge any needed changes before confirming a write against the latest revision.",
              )}
            </p>
          </div>
          {cloud.conflict.latest ? (
            <>
              <details className="rounded-lg border border-border bg-secondary/50 p-3">
                <summary className="cursor-pointer text-xs font-medium">
                  {t(
                    "Xem nội dung Cloud active mới nhất",
                    "View latest active Cloud content",
                  )}{" "}
                  · r{cloud.conflict.latest.revision ?? "?"}
                </summary>
                <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-foreground/90">
                  {editableCloudRecordContent(cloud.conflict.latest)}
                </pre>
              </details>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void cloud.loadLatestConflict()}
                  disabled={cloud.saving}
                  className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground transition-colors hover:bg-accent disabled:opacity-40"
                >
                  {t(
                    "Bỏ draft, nạp Cloud mới nhất",
                    "Discard draft and load latest Cloud",
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void cloud.saveAgainstLatest(outlineContentJsonOverride)}
                  disabled={
                    !recordDirty || cloud.saving || !projectDataJsonValid || (isCloudArcOutline && !outlineUnitsResult.units)
                  }
                  className="rounded-lg border border-amber-ink/40 bg-amber-ink/12 px-3 py-2 text-xs font-semibold text-amber-ink transition-colors hover:bg-amber-ink/18 disabled:opacity-40"
                >
                  {t(
                    "Xác nhận dùng draft trên revision mới nhất",
                    "Confirm using my draft on the latest revision",
                  )}
                </button>
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-destructive/25 bg-destructive/8 p-3 text-xs text-muted-foreground">
              {t(
                "Record này đã bị xóa hoặc ngừng hoạt động trên Cloud. Hãy sao chép draft nếu muốn tạo thành một record mới.",
                "This record was deleted or made inactive in Cloud. Copy your draft if you want to create a new record from it.",
              )}
            </p>
          )}
        </section>
      ) : null}
      <InlineNotice
        show={!chapterWriting && cloud.dataSource === "local"}
        tone="neutral"
        visibleClassName=""
        className="text-xs"
      >
        {t(
          "Bạn đang sửa bản Local. NovelOS Cloud vẫn là dữ liệu chính; các thay đổi Local chỉ lên Cloud sau khi đồng bộ chủ động.",
          "You are editing the Local copy. NovelOS Cloud remains the primary data; Local changes reach Cloud only after an explicit sync.",
        )}
      </InlineNotice>

      <section
        aria-label={chapterWriting ? t("Không gian viết chương", "Chapter writing workspace") : undefined}
        className={focusMode && chapterWriting
          ? "fixed inset-0 z-[80] grid min-w-0 grid-cols-1 overflow-y-auto bg-background p-2 sm:p-5"
          : chapterWriting && !chapterRailOpen
            ? "grid min-w-0 gap-3"
            : chapterWriting
              ? "grid min-w-0 gap-3 lg:grid-cols-[minmax(12rem,0.33fr)_minmax(0,1fr)]"
              : canonExplorer
                ? "grid min-w-0 gap-3"
                : "grid min-w-0 gap-3 lg:grid-cols-[minmax(19rem,24rem)_minmax(0,1fr)]"}
      >
        {chapterListMode && chapterRailOpen && !focusMode ? (
          <button
            type="button"
            aria-label={t("Đóng danh sách chương", "Close chapter list")}
            onClick={() => setChapterRailOpen(false)}
            className="fixed inset-0 z-[83] bg-black/70 lg:hidden"
          />
        ) : null}
        <div
          id={chapterRailId}
          className={`xianxia-panel min-w-0 p-3 ${chapterListMode && chapterRailOpen && !focusMode ? "fixed inset-y-0 left-0 z-[84] w-[min(92vw,24rem)] overflow-y-auto shadow-2xl lg:static lg:w-auto lg:overflow-visible lg:shadow-none" : showChapterRail && !chapterListMode ? "" : chapterListMode && !chapterWriting && !focusMode ? "hidden lg:block" : "hidden"} ${explorerEnabled && !canonExplorer && explorerMobileDetail ? "max-xl:hidden" : ""}`}
        >
          {chapterListMode && chapterRailOpen && !focusMode ? (
            <div className="sticky -top-3 z-10 -mx-3 -mt-3 mb-3 flex items-center justify-between border-b border-border bg-[var(--panel-surface)] px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] lg:hidden">
              <span className="text-base font-semibold text-foreground">{t("Chọn chương", "Choose chapter")}</span>
              <button type="button" onClick={() => setChapterRailOpen(false)} aria-label={t("Đóng", "Close")} className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </div>
          ) : null}
          <div className={explorerEnabled
            ? "sticky top-16 z-20 -mx-1 mb-3 bg-card/95 px-1 py-1 backdrop-blur"
            : "relative mb-3"}>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={chapterListMode ? chapterSearch : cloud.query}
              aria-label={chapterListMode ? t("Tìm chương", "Search chapters") : explorerEnabled ? t("Tìm tài nguyên", "Search resources") : t("Tìm bản ghi", "Search records")}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                if (chapterListMode) {
                  // Explicit full search only on Enter; typing above only
                  // filters the loaded list and never opens a chapter.
                  // submitChapterSearch keeps the open chapter selected,
                  // so the editor stays mounted and only the rail reloads.
                  cloud.submitChapterSearch(chapterSearch);
                } else {
                  cloud.submitQuery?.();
                }
              }}
              onChange={(event) => {
                if (chapterListMode) {
                  setChapterSearch(event.target.value);
                  return;
                }
                if ((recordDirty || newRecordDirty)
                  && !confirmDiscard(true, t(
                    "Bỏ thay đổi chưa lưu trước khi tìm kiếm?",
                    "Discard unsaved edits before searching?",
                  ))) return;
                if (recordDirty && cloud.selected) {
                  cloud.setDraft(editableCloudRecordContent(cloud.selected));
                }
                cloud.setQuery(event.target.value);
              }}
              placeholder={t(
                chapterListMode ? "Tìm số/tên chương trong danh sách đã tải — Enter để tìm toàn bộ…" : explorerEnabled && serverPager ? "Tìm theo tiêu đề…" : serverPager ? "Tìm ý tưởng theo tiêu đề…" : "Tìm tiêu đề, loại, nhãn…",
                chapterListMode ? "Filter loaded chapters by number/title — Enter searches all…" : explorerEnabled && serverPager ? "Search by title…" : serverPager ? "Search idea titles…" : "Search title, type, tag…",
              )}
              className="min-h-11 w-full rounded-md border border-input bg-background/50 py-2 pl-9 pr-11 text-sm outline-none focus:border-jade"
            />
            {(chapterListMode ? chapterSearch : cloud.query) ? <button type="button" aria-label={t("Xóa tìm kiếm", "Clear search")}
              onClick={() => {
                if (chapterListMode) {
                  setChapterSearch("");
                  if (cloud.query) cloud.submitChapterSearch("");
                  return;
                }
                if (!confirmDiscard(recordDirty || newRecordDirty, t("Bỏ thay đổi chưa lưu trước khi xóa tìm kiếm?", "Discard unsaved edits before clearing search?"))) return;
                if (recordDirty && cloud.selected) cloud.setDraft(editableCloudRecordContent(cloud.selected));
                cloud.setQuery(""); cloud.submitQuery?.("");
              }}
              className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button> : null}
          </div>
          {explorerEnabled && visibleCategoryFacets.length > 0 ? (
            <nav aria-label={t("Lọc nhanh theo danh mục", "Quick category filter")} className="mb-3 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => changeExplorerFilter(cloud.setResourceCategory, "")}
                aria-current={!cloud.resourceCategory ? "true" : undefined}
                className="min-h-11 rounded-full border border-border px-3 text-xs text-muted-foreground hover:text-foreground aria-current:border-jade/50 aria-current:bg-jade/10 aria-current:font-medium aria-current:text-foreground">
                {t("Tất cả", "All")}
              </button>
              {(categoryChipsOpen ? visibleCategoryFacets : visibleCategoryFacets.slice(0, 8)).map(([category, count]) => (
                <button key={category || "unclassified"} type="button"
                  onClick={() => changeExplorerFilter(cloud.setResourceCategory, category || "__unclassified__")}
                  aria-current={cloud.resourceCategory === (category || "__unclassified__") ? "true" : undefined}
                  className="min-h-11 rounded-full border border-border px-3 text-xs text-muted-foreground hover:text-foreground aria-current:border-jade/50 aria-current:bg-jade/10 aria-current:font-medium aria-current:text-foreground">
                  {category ? localizeUiTag(category, t) : t("Chưa phân loại", "Unclassified")} · {count}
                </button>
              ))}
              {visibleCategoryFacets.length > 8 ? (
                <button type="button" aria-expanded={categoryChipsOpen}
                  onClick={() => setCategoryChipsOpen((open) => !open)}
                  className="min-h-11 rounded-full border border-dashed border-border px-3 text-xs text-muted-foreground hover:text-foreground">
                  {categoryChipsOpen
                    ? t("Thu gọn danh mục", "Show fewer categories")
                    : t(`Xem thêm ${visibleCategoryFacets.length - 8} danh mục`, `Show ${visibleCategoryFacets.length - 8} more categories`)}
                </button>
              ) : null}
            </nav>
          ) : null}
          {explorerEnabled ? <ResourceExplorerControls
            records={cloud.resourceFacets ?? cloud.tabRecords}
            facetCounts={cloud.resourceFacetCounts}
            paged={Boolean(serverPager)}
            serverExplorerView={serverPager && (explorerTab === "source" || explorerTab === "style"
              || explorerTab === "worldHistory" || explorerTab === "library")
              ? explorerTab : undefined}
            sceneTypeFilter={Boolean(serverPager && explorerTab === "style")}
            type={cloud.resourceType ?? ""} category={cloud.resourceCategory ?? ""}
            status={cloud.resourceStatus ?? ""} tag={cloud.resourceTag ?? ""}
            format={cloud.resourceFormat ?? ""} scope={cloud.resourceScope ?? ""}
            group={explorerGroup} sort={explorerSort} compact={explorerCompact}
            onType={(value) => changeExplorerFilter(cloud.setResourceType, value)}
            onCategory={(value) => changeExplorerFilter(cloud.setResourceCategory, value)}
            onStatus={(value) => changeExplorerFilter(cloud.setResourceStatus, value)}
            onTag={(value) => changeExplorerFilter(cloud.setResourceTag, value)}
            onFormat={(value) => changeExplorerFilter(cloud.setResourceFormat, value)}
            onScope={(value) => changeExplorerFilter(cloud.setResourceScope, value)}
            onGroup={(value) => { if (prepareExplorerChange()) { setExplorerGroup(value); cloud.updateExplorerUrl?.({ rg: value === "none" ? undefined : value, rp: undefined }); } }}
            onSort={(value) => { if (prepareExplorerChange()) { setExplorerSort(value); cloud.updateExplorerUrl?.({ rsort: value === "updated-desc" ? undefined : value, rp: undefined }); } }}
            onCompact={setExplorerCompact} onClear={clearExplorerFilters}
          /> : null}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {chapterListMode && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmDiscard(recordDirty || newRecordDirty, t(
                    "Bỏ thay đổi chưa lưu trước khi đổi thứ tự chương?",
                    "Discard unsaved edits before changing chapter order?",
                  ))) return;
                  if (serverPager) serverPager.toggleSort();
                  else setSortDirection((value) => value === "desc" ? "asc" : "desc");
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs text-foreground hover:bg-secondary"
              >
                {(serverPager?.sortDirection ?? sortDirection) === "desc" ? (
                  <ArrowDownAZ className="h-3.5 w-3.5" />
                ) : (
                  <ArrowUpAZ className="h-3.5 w-3.5" />
                )}
                {(serverPager?.sortDirection ?? sortDirection) === "desc"
                  ? t("Chương mới nhất", "Newest chapter")
                  : t("Chương đầu tiên", "First chapter")}
              </button>
            )}
            {!serverPager && <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <span>{t("Mỗi trang", "Per page")}</span>
              <select
                value={pageSize}
                onChange={(event) => {
                  if (explorerEnabled && !prepareExplorerChange()) return;
                  setPageSize(Number(event.target.value));
                  if (explorerEnabled) cloud.updateExplorerUrl?.({ rp: undefined });
                }}
                className="min-h-11 rounded-md border border-input bg-background px-2 text-foreground"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>}
          </div>
          {serverPager?.loading && <p role="status" className="mb-2 text-xs text-muted-foreground">
            {t("Đang tải trang…", "Loading page…")}
          </p>}
          <div className="rounded-md border border-border" aria-busy={serverPager?.loading}>
            {visibleRecords.map((record, index) => (
              <Fragment key={`${record.recordType}:${record.syncId}`}>
              {explorerEnabled && explorerGroup !== "none"
                && (index === 0 || explorerGroupKey(visibleRecords[index - 1], explorerGroup) !== explorerGroupKey(record, explorerGroup))
                ? <div className="border-b border-border bg-secondary/40 px-3 py-2 text-xs font-semibold text-foreground">
                    {displayExplorerGroupKey(explorerGroupKey(record, explorerGroup), t)} · {groupCounts.get(explorerGroupKey(record, explorerGroup)) ?? 0}
                  </div> : null}
              <button
                type="button"
                onClick={() => selectRecord(record.syncId)}
                disabled={cloud.saving || serverPager?.loading}
                className={`grid w-full gap-1 border-b border-border px-3 ${explorerEnabled && explorerCompact ? "py-2" : "py-3"} text-left text-xs transition-colors last:border-0 hover:bg-secondary/60 disabled:cursor-wait disabled:opacity-60 ${cloud.selectedSyncId === record.syncId ? "bg-jade/10" : ""}`}
              >
                <span className="font-medium text-foreground" title={record.title}>
                  {record.title}
                </span>
                {explorerEnabled && !explorerCompact && record.summary ? <span className="line-clamp-2 text-muted-foreground">{record.summary}</span> : null}
                <span className="text-[11px] text-muted-foreground/70">
                  {chapterListMode
                    ? [cloudChapterNumber(record) != null ? `${t("Chương", "Chapter")} ${cloudChapterNumber(record)}` : null,
                        localizeUiEnum(record.versionKind ?? record.status, t)].filter(Boolean).join(" · ")
                    : [...new Set([localizeUiEnum(record.recordType, t), record.subtype ? localizeUiTag(record.subtype, t) : null, localizeUiEnum(record.status, t)].filter(Boolean))].join(" · ")}
                  {record.sceneType ? ` · ${localizeUiEnum(record.sceneType, t)}` : ""}
                  {record.scope && record.scope !== "PROJECT" ? ` · ${localizeUiEnum(record.scope, t)}` : ""}
                </span>
                {explorerEnabled && record.tags?.length ? <span className="line-clamp-1 text-[11px] text-jade">{record.tags.map((tag) => localizeUiTag(tag, t)).join(" · ")}</span> : null}
              </button>
              </Fragment>
            ))}
            {visibleRecords.length === 0 && !serverPager?.loading && (
              <div className="p-6 text-center text-xs leading-5 text-muted-foreground">
                {cloud.dataSource === "local"
                  ? t(
                      "Không gian làm việc cục bộ chưa có bản ghi phù hợp.",
                      "Local Workspace has no matching records.",
                    )
                  : chapterListMode && chapterSearch.trim()
                    ? t("Không có chương nào trong danh sách đã tải khớp từ khóa. Bấm Enter để tìm trong toàn bộ chương.", "No loaded chapter matches. Press Enter to search all chapters.")
                    : cloud.query || cloud.resourceStatus || cloud.resourceTag || cloud.resourceType || cloud.resourceCategory || cloud.resourceFormat || cloud.resourceScope
                    ? t("Không có tài nguyên khớp bộ lọc. Hãy xóa bộ lọc để xem toàn bộ.", "No matching resources. Clear filters to see all records.")
                    : empty}
              </div>
            )}
          </div>
          {((serverPager && (serverPager.totalCount ?? orderedRecords.length) > 0) || orderedRecords.length > 0) && (
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {t("Trang", "Page")} {displayedRecords
                  ? "1/1"
                  : serverPager
                    ? `${serverPager.page}${serverPager.pageCount ? `/${serverPager.pageCount}` : ""}`
                    : `${pagination.page}/${pagination.pageCount}`} ·{" "}
                {displayedRecords ? visibleRecords.length : serverPager ? serverPager.totalCount ?? "…" : orderedRecords.length} {t("bản ghi", "records")}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  aria-label={t("Trang trước", "Previous page")}
                  disabled={Boolean(displayedRecords) || (serverPager ? !serverPager.hasPrevious : pagination.page <= 1)}
                  onClick={() => {
                    if (!confirmDiscard(recordDirty || newRecordDirty, t(
                      "Bỏ thay đổi chưa lưu trước khi chuyển trang?",
                      "Discard unsaved edits before changing page?",
                    ))) return;
                    if (serverPager) serverPager.previous();
                    else { setPage(pagination.page - 1); if (explorerEnabled) cloud.updateExplorerUrl?.({ rp: pagination.page > 2 ? String(pagination.page - 1) : undefined }); }
                  }}
                  className="grid h-11 w-11 place-items-center rounded-lg border border-border bg-secondary transition-colors hover:bg-accent disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t("Trang sau", "Next page")}
                  disabled={Boolean(displayedRecords) || (serverPager ? !serverPager.hasNext : pagination.page >= pagination.pageCount)}
                  onClick={() => {
                    if (!confirmDiscard(recordDirty || newRecordDirty, t(
                      "Bỏ thay đổi chưa lưu trước khi chuyển trang?",
                      "Discard unsaved edits before changing page?",
                    ))) return;
                    if (serverPager) serverPager.next();
                    else { setPage(pagination.page + 1); if (explorerEnabled) cloud.updateExplorerUrl?.({ rp: String(pagination.page + 1) }); }
                  }}
                  className="grid h-11 w-11 place-items-center rounded-lg border border-border bg-secondary transition-colors hover:bg-accent disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {canonDetailOpen ? (
          <button
            type="button"
            aria-label={t("Đóng chi tiết mục", "Close record detail")}
            onClick={() => setExplorerMobileDetail(false)}
            className="fixed inset-0 z-[91] cursor-default bg-black/60"
          />
        ) : null}
        <div
          role={canonExplorer ? "dialog" : undefined}
          aria-modal={canonDetailOpen || undefined}
          aria-label={canonExplorer ? t("Chi tiết mục Tàng Thư Các", "Library Pavilion record detail") : undefined}
          className={`xianxia-panel min-w-0 ${chapterWriting ? "p-2 sm:p-4" : "p-4"} ${focusMode && chapterWriting ? "min-h-full rounded-none border-0" : ""} ${canonExplorer
            ? canonDetailOpen
              ? "fixed inset-x-0 bottom-0 z-[92] max-h-[92dvh] w-full max-w-[100vw] overflow-x-hidden overflow-y-auto rounded-t-2xl shadow-2xl sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-dvh sm:max-h-none sm:w-[min(46rem,96vw)] sm:rounded-none"
              : "hidden"
            : explorerEnabled && !explorerMobileDetail ? "max-xl:hidden" : ""}`}
        >
          {canonExplorer ? (
            <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-3 flex items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-2 backdrop-blur">
              <span className="min-w-0 break-words text-sm font-semibold text-foreground">
                {creating ? t("Tạo mục mới", "Create record") : t("Chi tiết mục", "Record detail")}
              </span>
              <button
                type="button"
                onClick={() => setExplorerMobileDetail(false)}
                aria-label={t("Đóng chi tiết mục", "Close record detail")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : explorerEnabled ? <button type="button" onClick={() => setExplorerMobileDetail(false)}
            className="mb-3 rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground xl:hidden">
            ← {t("Danh sách tài nguyên", "Resource list")}
          </button> : null}
          {creating ? (
            <form
              className="grid gap-3"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!onCreate || !newTitle.trim()) return;
                const created = await onCreate(newTitle, newBody, libraryCreate ? newKind : undefined);
                if (created) {
                  editor.resetCreate();
                }
              }}
            >
              <div className="flex items-center gap-3 border-b border-border pb-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary"><FileText className="h-4 w-4" /></span>
                <div>
                  <h3 className="text-base font-semibold">
                    {t("Tạo bản ghi Cloud mới", "Create a Cloud record")}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t(
                      "Bản ghi mới bắt đầu ở trạng thái nháp; việc tạo tại đây không tự duyệt hoặc xuất bản.",
                      "New records start as drafts; creating here does not approve or publish them.",
                    )}
                  </p>
                </div>
              </div>
              {libraryCreate ? (
                <label className="grid gap-1.5 text-xs font-medium text-foreground/90">
                  {t("Loại tài nguyên", "Resource type")}
                  <select
                    value={newKind}
                    onChange={(event) => setNewKind(event.target.value === "MOTIF" ? "MOTIF" : "IDEA")}
                    disabled={cloud.saving}
                    className="min-h-11 rounded-lg border border-border bg-input px-3 text-base sm:text-sm font-normal text-foreground disabled:opacity-70"
                  >
                    <option value="IDEA">{t("Ý tưởng", "Idea")}</option>
                    <option value="MOTIF">{t("Motif", "Motif")}</option>
                  </select>
                </label>
              ) : null}
              <label className="grid gap-1.5 text-xs font-medium text-foreground/90">
                {t("Tiêu đề", "Title")}
                <input
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  required
                  maxLength={500}
                  autoFocus
                  disabled={cloud.saving}
                  className="h-10 rounded-lg border border-border bg-input px-3 text-base font-normal text-foreground disabled:cursor-wait disabled:opacity-70"
                />
              </label>
              <div className="grid gap-1.5 text-xs font-medium text-foreground/90">
                <span>{t("Nội dung", "Content")}</span>
                <MarkdownPreviewEditor
                  value={newBody}
                  onChange={setNewBody}
                  ariaLabel={t("Nội dung", "Content")}
                  maxLength={1_990_000}
                  disabled={cloud.saving}
                  editorClassName="min-h-[60vh]"
                  previewClassName="min-h-[60vh]"
                />
              </div>
              <div className="flex justify-end border-t border-border pt-3">
                <button
                  type="submit"
                  disabled={cloud.saving || !newTitle.trim()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-primary/70 bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-[0_8px_22px_-12px_var(--primary)] transition-colors hover:bg-primary/90 disabled:opacity-40"
                >
                  {cloud.saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {t("Tạo bản nháp", "Create draft")}
                </button>
              </div>
            </form>
          ) : cloud.recordDetailLoading ? (
            <div role="status" className="grid min-h-[55vh] place-items-center text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("Đang tải tài liệu…", "Loading document…")}
              </span>
            </div>
          ) : cloud.recordDetailError ? (
            <div role="alert" className="grid min-h-[55vh] content-center justify-items-center gap-3 text-center text-sm">
              <p className="text-destructive">{cloud.recordDetailError}</p>
              <button type="button" onClick={() => void cloud.retryRecordDetail()}
                className="rounded-lg border border-border bg-secondary px-3 py-2 text-xs text-foreground transition-colors hover:bg-accent">
                {t("Thử lại", "Retry")}
              </button>
            </div>
          ) : cloud.selected ? (
            <>
              <div className={`flex min-w-0 flex-wrap items-center gap-2 border-b border-border ${chapterWriting ? "hidden" : "mb-4 gap-3 pb-4"} ${focusMode && chapterWriting ? "sticky top-0 z-10 bg-background/95 pt-2 backdrop-blur" : ""}`}>
                {!chapterWriting ? <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-gradient-to-br from-primary/15 to-indigo-ink/15 text-primary"><FileText className="h-4 w-4" /></span> : null}
                <div className={chapterWriting ? "hidden" : "min-w-0 flex-1"}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div title={cloud.selected.title} className={`line-clamp-2 min-w-0 break-words font-semibold leading-snug tracking-[-0.01em] ${chapterWriting ? "text-sm" : "text-base"}`}>
                      {cloud.selected.title}
                    </div>
                    {cloud.selected.versionKind ? (
                      <span className="rounded-full border border-indigo-ink/30 bg-indigo-ink/10 px-2 py-0.5 text-[11px] font-medium text-indigo-ink">
                        {localizeUiEnum(cloud.selected.versionKind, t)}
                      </span>
                    ) : null}
                    {sharedResourceReadOnly ? <span className="rounded-full border border-amber-ink/30 bg-amber-ink/10 px-2 py-0.5 text-[11px] font-medium text-amber-ink">
                      {localizeUiEnum(selectedScope, t)} · {t("Chỉ đọc", "Read only")}
                    </span> : null}
                  </div>
                  <details className="mt-1 text-[11px] text-muted-foreground">
                    <summary className="w-fit cursor-pointer py-0.5 hover:text-foreground">
                      {t("Chi tiết kỹ thuật", "Technical details")}
                    </summary>
                    <div className="mt-1 grid gap-0.5 break-all">
                      <span>{t("Định dạng", "Format")}: {cloud.selected.recordType === "PROJECT_DATA" ? "JSON" : cloud.selected.recordType === "SKILL" ? "SKILL.md" : "Markdown"}</span>
                      <span>{t("Đường dẫn nguồn", "Source path")}: {cloud.selected.sourceRef}</span>
                      <span className="font-mono" title={cloud.selected.syncId}>
                        {t("Mã bản ghi", "Record ID")}: {cloud.selected.syncId}
                      </span>
                    </div>
                  </details>
                </div>
                {!chapterWriting ? (
                  <CloudRecordVersionPanel
                    projectId={cloud.project?.id ?? ""}
                    record={cloud.selected}
                  canMutateCloud={cloud.dataSource === "cloud" && !rawReviewOnly && !sharedResourceReadOnly}
                  canManageChapter={cloud.dataSource === "cloud"}
                  disabled={cloud.saving || (isCloudArcOutline && !outlineUnitsResult.units)}
                  hasUnsavedChanges={recordDirty}
                    onUpgrade={() => cloud.upgradeVersion({ contentJsonOverride: outlineContentJsonOverride })}
                  />
                ) : null}
                {selectedEditorKind !== "manuscript" ? (
                  <button
                    type="button"
                    onClick={() => void cloud.save({ contentJsonOverride: outlineContentJsonOverride })}
                    disabled={
                      sharedResourceReadOnly || !recordDirty || cloud.saving || !projectDataJsonValid || (isCloudArcOutline && !outlineUnitsResult.units)
                    }
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-primary/70 bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-[0_8px_22px_-12px_var(--primary)] transition-colors hover:bg-primary/90 disabled:opacity-40 disabled:shadow-none"
                  >
                    {cloud.saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {t("Lưu chỉnh sửa bản hiện tại", "Save current version")}
                  </button>
                ) : null}
                {cloud.dataSource === "cloud" && !rawReviewOnly && !sharedResourceReadOnly ? (
                  <button
                    type="button"
                    onClick={() => {
                      const message = recordDirty
                        ? t(
                            "Xóa mềm tài liệu trên Cloud? Các thay đổi chưa lưu trong editor cũng sẽ bị loại bỏ.",
                            "Soft-delete this Cloud record? Unsaved editor changes will also be discarded.",
                          )
                        : t(
                            "Xóa mềm tài liệu này khỏi dữ liệu Cloud đang hoạt động?",
                            "Soft-delete this record from active Cloud data?",
                          );
                      if (window.confirm(message)) void cloud.deleteRecord();
                    }}
                    disabled={cloud.saving}
                    aria-label={t("Xóa bản ghi Cloud", "Delete Cloud record")}
                    className={`${chapterWriting ? "hidden" : "inline-flex"} min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t("Xóa", "Delete")}
                  </button>
                ) : null}
              </div>
              {resourcePickerContext && !explorerEnabled && !chapterWriting ? <div className="mb-3">
                <button type="button" aria-expanded={resourcePickerOpen}
                  onClick={() => setResourcePickerOpen((open) => !open)}
                  className="rounded-lg border border-indigo-ink/30 bg-indigo-ink/10 px-3 py-2 text-xs font-medium text-indigo-ink transition-colors hover:bg-indigo-ink/16">
                  {t("Tham khảo tài nguyên", "Browse reference resources")}
                </button>
                {resourcePickerOpen ? <ResourceReferencePicker
                  projectId={resourcePickerContext.projectId} userId={resourcePickerContext.userId}
                  onClose={() => setResourcePickerOpen(false)} /> : null}
              </div> : null}
              {explorerEnabled ? <nav aria-label={t("Chi tiết tài nguyên", "Resource details")}
                className="mb-4 inline-flex flex-wrap gap-1 rounded-xl border border-border bg-secondary/60 p-1">
                {([
                  ["overview", t("Tổng quan", "Overview")],
                  ["content", t("Nội dung", "Content")],
                  ["links", t("Liên kết", "Links")],
                  ["metadata", t("Thông tin bản ghi", "Record info")],
                ] as const).map(([key, label]) => <button key={key} type="button"
                  aria-current={explorerDetailTab === key ? "page" : undefined}
                  onClick={() => setExplorerDetailTab(key)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-current:bg-card aria-current:text-foreground aria-current:shadow-sm">
                  {label}
                </button>)}
              </nav> : null}
              {explorerEnabled && explorerDetailTab === "overview" ? <div className="grid gap-3 text-sm">
                <h3 className="font-semibold text-foreground">{cloud.selected.title}</h3>
                {selectedSummary?.summary ? <p className="whitespace-pre-wrap leading-6 text-muted-foreground">{selectedSummary.summary}</p> : null}
                {selectedSummary?.tags?.length ? <div className="flex flex-wrap gap-1">{selectedSummary.tags.map((tag) =>
                  <span key={tag} className="rounded-full border border-indigo-ink/25 bg-indigo-ink/10 px-2.5 py-0.5 text-xs text-indigo-ink">{localizeUiTag(tag, t)}</span>)}</div> : null}
                {selectedFrontMatter.use_when || selectedSummary?.useWhen?.length ? <p className="text-xs leading-5 text-foreground">
                  <strong>{t("Dùng khi", "Use when")}: </strong>{selectedFrontMatter.use_when || selectedSummary?.useWhen?.join(" · ")}
                </p> : null}
              </div> : explorerEnabled && explorerDetailTab === "links" ? (
                renderLinkedContext ? renderLinkedContext(cloud.selected) : <p className="text-xs text-muted-foreground">{t("Chưa có dữ liệu liên kết.", "No link data available.")}</p>
              ) : explorerEnabled && explorerDetailTab === "metadata" ? <dl className="grid gap-2 text-xs">
                {[
                  [t("Loại", "Type"), localizeUiEnum(cloud.selected.recordType, t)],
                  [t("Danh mục", "Category"), cloud.selected.subtype ? localizeUiEnum(cloud.selected.subtype, t) : t("Chưa phân loại", "Unclassified")],
                  [t("Trạng thái", "Status"), localizeUiEnum(cloud.selected.status, t)],
                  [t("Phạm vi", "Scope"), localizeUiEnum(selectedSummary?.scope ?? "PROJECT", t)],
                  [t("Nguồn", "Source"), cloud.selected.sourceRef],
                  [t("Cập nhật", "Updated"), selectedSummary?.updatedAt ?? ""],
                  ...Object.entries(selectedFrontMatter)
                    .filter(([key]) => key !== "id" && key !== "source")
                    .map(([key, value]) => [localizeUiEnum(key, t),
                      key === "facets" || key === "search_terms"
                        ? value.split(/[,;]/u).map((tag) => localizeUiTag(tag, t)).join(" · ")
                        : value]),
                ].filter(([, value]) => Boolean(value)).map(([key, value]) =>
                  <div key={key} className="grid gap-1 border-b border-border pb-2 sm:grid-cols-[9rem_minmax(0,1fr)]">
                    <dt className="text-muted-foreground">{key}</dt><dd className="min-w-0 break-words text-foreground">{value}</dd>
                  </div>)}
              </dl> : (
                <>
              {selectedEditorKind === "manuscript" ? (
                <>
                  {chapterReadOnly ? (
                    <p className="mb-3 rounded-lg border border-amber-ink/30 bg-amber-ink/8 px-3 py-2 text-xs text-muted-foreground">
                      {t("Đây là bản chương chỉ đọc. Để chỉnh sửa, mở Phiên bản và tạo một bản sửa riêng. Bản độc giả và bản cũ không bị ghi đè.",
                        "This chapter version is read-only. Open Versions and create a separate edit. Reader and legacy copies are never overwritten.")}
                    </p>
                  ) : null}
                  {rawReviewOnly ? (
                    <p className="mb-3 rounded-lg border border-indigo-ink/30 bg-indigo-ink/8 px-3 py-2 text-xs text-muted-foreground">
                      {t("Đây là bản thô chỉ đọc. Tạo một bản sửa riêng để chỉnh sửa; bản sửa mới sẽ là bản đang dùng và bản thô được giữ nguyên.",
                        "This raw draft is read-only. Create a separate edit to make changes; the new edit becomes the version in use and the raw draft is preserved.")}
                    </p>
                  ) : null}
                  {rawReviewOnly ? (
                    <button
                      type="button"
                      onClick={() => void cloud.save({ startAuthorWorking: true })}
                      disabled={cloud.saving || sharedResourceReadOnly}
                      className="mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary/70 bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {t("Tạo bản sửa từ bản thô", "Create an edit from the raw draft")}
                    </button>
                  ) : null}
                  <div className={contextOpen && !focusMode && renderLinkedContext ? "grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.48fr)] xl:grid-cols-[minmax(0,1fr)_minmax(17rem,0.48fr)]" : "min-w-0"}>
                    <div className="min-w-0">
                  <AuthorChapterEditor
                    key={cloud.selected.syncId}
                    value={cloud.draft}
                    chapterNumber={cloudChapterNumber(cloud.selected)}
                    chapterTitle={cloud.selected.title}
                    chapterMeta={t(
                      cloud.dataSource === "cloud"
                        ? "Bản thảo tác giả · NovelOS Cloud"
                        : "Bản thảo tác giả · Không gian làm việc cục bộ",
                      cloud.dataSource === "cloud"
                        ? "Author manuscript · NovelOS Cloud"
                        : "Author manuscript · Local Workspace",
                    )}
                    onChange={cloud.setDraft}
                    onSelectionChange={ignoreChapterSelection}
                    onSave={() => { if (!rawReviewOnly && !chapterReadOnly) void cloud.save(); }}
                    saving={cloud.saving}
                    saved={!cloud.dirty}
                    disabled={cloud.saving || rawReviewOnly || chapterReadOnly}
                    focusMode={focusMode}
                    fullWidth
                    mobileBottomBar
                    extraInfo={(
                      <div className="grid gap-2">
                        <p className="text-xs leading-5 text-muted-foreground">
                          {cloud.dataSource === "local"
                            ? t("Bạn đang sửa bản trên máy. NovelOS Cloud vẫn là dữ liệu chính; các thay đổi trên máy chỉ lên Cloud sau khi đồng bộ chủ động.", "You are editing the Local copy. NovelOS Cloud remains the primary data; Local changes reach Cloud only after an explicit sync.")
                            : t("Bạn đang sửa bản trên NovelOS Cloud.", "You are editing the NovelOS Cloud copy.")}
                        </p>
                        <dl className="grid gap-1.5 text-xs text-muted-foreground">
                          <div>
                            {t("Loại bản", "Version kind")}: {localizeUiEnum(cloud.selected.versionKind ?? cloud.selected.status, t)}
                            {cloud.selected.versionNumber != null ? ` · v${cloud.selected.versionNumber}` : ""}
                          </div>
                          <div className="break-all">
                            {t("Đường dẫn nguồn", "Source path")}: {cloud.selected.sourceRef}
                          </div>
                          <div className="break-all font-mono">
                            {t("Mã bản ghi", "Record ID")}: {cloud.selected.syncId}
                          </div>
                        </dl>
                        <CloudRecordVersionPanel
                          projectId={cloud.project?.id ?? ""}
                          record={cloud.selected}
                          canMutateCloud={cloud.dataSource === "cloud" && !rawReviewOnly && !sharedResourceReadOnly}
                          canManageChapter={cloud.dataSource === "cloud"}
                          disabled={cloud.saving || (isCloudArcOutline && !outlineUnitsResult.units)}
                          hasUnsavedChanges={recordDirty}
                          onUpgrade={() => cloud.upgradeVersion({ contentJsonOverride: outlineContentJsonOverride })}
                        />
                        {resourcePickerContext && !explorerEnabled ? (
                          <>
                            <button
                              type="button"
                              aria-expanded={resourcePickerOpen}
                              onClick={() => setResourcePickerOpen((open) => !open)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-indigo-ink/30 bg-indigo-ink/10 px-3 text-xs font-medium text-indigo-ink hover:bg-indigo-ink/16"
                            >
                              {t("Tham khảo tài nguyên", "Browse reference resources")}
                            </button>
                            {resourcePickerOpen ? (
                              <ResourceReferencePicker
                                projectId={resourcePickerContext.projectId}
                                userId={resourcePickerContext.userId}
                                onClose={() => setResourcePickerOpen(false)}
                              />
                            ) : null}
                          </>
                        ) : null}
                        {onNavigateToTab ? (
                          <>
                            <button type="button" onClick={() => onNavigateToTab("outline")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent">
                              <GitBranch className="h-3.5 w-3.5" />
                              {t("Dàn ý", "Outline")}
                            </button>
                            <button type="button" onClick={() => onNavigateToTab("state")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent">
                              <BookOpenText className="h-3.5 w-3.5" />
                              {t("Ngữ cảnh truyện", "Story context")}
                            </button>
                            <button type="button" onClick={() => onNavigateToTab("reviews")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent">
                              {t("Duyệt", "Review")}
                            </button>
                          </>
                        ) : null}
                        {renderLinkedContext && !focusMode ? (
                          <button
                            type="button"
                            aria-expanded={contextOpen}
                            aria-controls={contextOpen ? contextId : undefined}
                            onClick={() => setContextOpen((current) => !current)}
                            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
                          >
                            <BookOpenText className="h-3.5 w-3.5" />
                            {contextOpen ? t("Ẩn tài nguyên liên kết", "Hide linked resources") : t("Tài nguyên liên kết", "Linked resources")}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-pressed={focusMode}
                          onClick={() => setFocusMode((current) => !current)}
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
                        >
                          {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Focus className="h-3.5 w-3.5" />}
                          {focusMode ? t("Thoát tập trung", "Exit focus") : t("Chế độ tập trung", "Focus mode")}
                        </button>
                        {onCreate ? (
                          <button
                            type="button"
                            onClick={toggleCreate}
                            disabled={cloud.saving}
                            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t("Tạo bản ghi mới", "New record")}
                          </button>
                        ) : null}
                        {localActionLabel ? (
                          cloud.localEditHref ? (
                            <AppLink
                              href={cloud.localEditHref}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 text-xs font-medium text-primary hover:bg-primary/16"
                            >
                              <HardDrive className="h-3.5 w-3.5" /> {localActionLabel}
                            </AppLink>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void cloud.requestLocalAccess()}
                              disabled={cloud.localRequesting}
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-indigo-ink/30 bg-indigo-ink/10 px-3 text-xs font-medium text-indigo-ink hover:bg-indigo-ink/16 disabled:opacity-50"
                            >
                              {cloud.localRequesting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <FolderKey className="h-3.5 w-3.5" />
                              )}
                              {localActionLabel}
                            </button>
                          )
                        ) : null}
                        {cloud.dataSource === "cloud" && !rawReviewOnly && !sharedResourceReadOnly ? (
                          <button
                            type="button"
                            disabled={cloud.saving}
                            onClick={() => {
                              const message = recordDirty
                                ? t("Xóa mềm tài liệu trên Cloud? Các thay đổi chưa lưu trong editor cũng sẽ bị loại bỏ.", "Soft-delete this Cloud record? Unsaved editor changes will also be discarded.")
                                : t("Xóa mềm tài liệu này khỏi dữ liệu Cloud đang hoạt động?", "Soft-delete this record from active Cloud data?");
                              if (window.confirm(message)) void cloud.deleteRecord();
                            }}
                            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-transparent px-3 text-xs text-muted-foreground hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t("Xóa bản ghi Cloud", "Delete Cloud record")}
                          </button>
                        ) : null}
                      </div>
                    )}
                  />
                    </div>
                    {contextOpen && !focusMode && renderLinkedContext ? <div id={contextId} className="min-w-0 xl:sticky xl:top-4 xl:self-start">{renderLinkedContext(cloud.selected)}</div> : null}
                  </div>
                  <nav
                    aria-label={t("Điều hướng và lưu chương", "Chapter navigation and save")}
                    className="fixed inset-x-0 bottom-0 z-[81] grid grid-cols-[auto_minmax(7.5rem,1fr)_auto_auto] items-center gap-1.5 border-t border-border bg-popover/95 py-2 pl-2 pr-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] backdrop-blur lg:inset-x-auto lg:bottom-4 lg:right-4 lg:rounded-xl lg:border lg:pr-[4.75rem] lg:shadow-[var(--shadow-panel)]"
                  >
                    <button
                      type="button"
                      disabled={!chapterNeighbours.previous}
                      onClick={() => chapterNeighbours.previous && selectRecord(chapterNeighbours.previous.syncId)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4 w-4 shrink-0" />
                      <span className="hidden min-[430px]:inline">{t("Trước", "Prev")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChapterRailOpen(true)}
                      aria-haspopup="dialog"
                      className="inline-flex min-h-11 min-w-[7.5rem] items-center justify-center gap-1 rounded-lg border border-border bg-card px-1.5 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      <ListTree className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">{t("Chọn chương", "Choose chapter")}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!chapterNeighbours.next}
                      onClick={() => chapterNeighbours.next && selectRecord(chapterNeighbours.next.syncId)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-35"
                    >
                      <span className="hidden min-[430px]:inline">{t("Sau", "Next")}</span>
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={cloud.saving || rawReviewOnly || chapterReadOnly || !recordDirty}
                      onClick={() => void cloud.save()}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-primary/70 bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:border-border disabled:bg-secondary disabled:text-muted-foreground"
                    >
                      {cloud.saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {t("Lưu", "Save")}
                    </button>
                  </nav>
                </>
              ) : (
                <>
                  {selectedEditorKind === "json" ? (
                    <textarea
                      value={cloud.draft}
                      onChange={(event) => cloud.setDraft(event.target.value)}
                      disabled={cloud.saving || sharedResourceReadOnly}
                      spellCheck={false}
                      aria-label={t("Nội dung JSON của dự án", "Project JSON data")}
                      className="min-h-[68vh] w-full resize-y rounded-xl border border-border bg-input p-4 font-mono text-sm leading-7 text-foreground/90 outline-none transition-colors disabled:cursor-wait disabled:opacity-70"
                    />
                  ) : (
                    <MarkdownPreviewEditor
                      key={cloud.selected.syncId}
                      value={cloud.draft}
                      onChange={cloud.setDraft}
                      disabled={cloud.saving || sharedResourceReadOnly}
                      ariaLabel={cloud.dataSource === "local"
                        ? t("Nội dung bản trên máy", "Local content")
                        : t("Nội dung bản đám mây", "Cloud content")}
                      editorClassName="min-h-[68vh]"
                      previewClassName="min-h-[68vh]"
                    />
                  )}
                  {isCloudArcOutline ? (
                    <div className="mt-4 grid gap-4">
                      <label className="grid max-w-xl gap-1.5 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{t("Cấp ngữ nghĩa dàn ý", "Outline semantic resolution")}</span>
                        <select
                          value={resolutionLevelDraft}
                          onChange={(event) => setResolutionLevelDraft(event.target.value)}
                          disabled={cloud.saving}
                          className="min-h-11 rounded-lg border border-border bg-input px-3 text-base sm:text-sm text-foreground outline-none"
                        >
                          <option value="">{t("Chưa phân loại", "Unclassified")}</option>
                          {OUTLINE_RESOLUTION_NAMES.map((name, index) => (
                            <option key={name} value={String(index + 1)}>
                              L{index + 1} · {OUTLINE_RESOLUTION_LABELS[index]}
                            </option>
                          ))}
                        </select>
                        <span>{t("Cấp này cho biết cục dàn ý lớn hay nhỏ: L1 là đại cục, cấp càng sâu càng chi tiết.", "This marks how broad the outline unit is: L1 is a major arc; deeper levels are more detailed.")}</span>
                      </label>
                      <CloudOutlineUnitsEditor
                        units={outlineUnitsDraft as Array<{ stableId: string; type: string; title: string; order: number; parentId: string | null; [key: string]: unknown }>}
                        error={outlineUnitsResult.error}
                        disabled={cloud.saving}
                        onChange={setOutlineUnitsDraft}
                      />
                    </div>
                  ) : null}
                  {!projectDataJsonValid ? (
                    <p role="alert" className="mt-2 text-xs text-destructive">
                      {t(
                        "JSON phải hợp lệ và có dạng object trước khi lưu.",
                        "JSON must be a valid object before it can be saved.",
                      )}
                    </p>
                  ) : null}
                </>
              )}
                </>
              )}
            </>
          ) : (
            <div className="grid min-h-[55vh] place-items-center text-center text-sm text-muted-foreground">
              <div className="max-w-sm">
                <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-dashed border-indigo-ink/40 bg-indigo-ink/8 text-indigo-ink"><FileText className="h-6 w-6" /></span>
                {groupedRecords.length > 0
                  ? t("Chọn một bản ghi ở danh sách để xem nội dung.", "Select a record from the list to read it.")
                  : t("Chưa có bản ghi để mở.", "Nothing to open yet.")}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function explorerGroupKey(record: WorkspaceSyncRecord, group: ExplorerGroup) {
  if (group === "type") return record.recordType;
  if (group === "category" && !record.subtype) return "__unclassified__";
  if (group === "category" && record.subtype === "STYLE_GUIDE" && record.sceneType) return record.sceneType;
  if (group === "status" && !record.status) return "__unclassified__";
  if (group === "category") return record.subtype || "Chưa phân loại";
  if (group === "status") return record.status || "Không xác định";
  return "";
}

function displayExplorerGroupKey(value: string, t: (vi: string, en: string) => string) {
  return value === "__unclassified__" ? t("Chưa phân loại", "Unclassified") : localizeUiTag(value, t);
}

function parseExplorerGroup(value: string | undefined): ExplorerGroup {
  return value === "type" || value === "category" || value === "status" ? value : "none";
}

function parseExplorerSort(value: string | undefined): ExplorerSort {
  return value === "default" || value === "title-asc" || value === "title-desc" ? value : "updated-desc";
}

function parseExplorerFrontMatter(markdown: string): Record<string, string> {
  const match = /^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(markdown);
  if (!match) return {};
  const result: Record<string, string> = {};
  const visibleFields = new Set(["id", "source", "scene_class", "scene_type", "search_terms", "facets", "use_when"]);
  for (const line of match[1].split(/\r?\n/u)) {
    const field = /^([a-z_]+):\s*(.+)$/iu.exec(line);
    if (!field || !visibleFields.has(field[1])) continue;
    result[field[1]] = field[2].replace(/^['"]|['"]$/gu, "");
  }
  return result;
}
