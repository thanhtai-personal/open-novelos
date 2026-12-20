import { useMemo, useState } from "react";
import type {
  ConflictDraft,
  SyncPlanItem,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { diffLines } from "@/modules/workspace-sync/domain/conflict-line-diff.mjs";
import { alignChangedLines } from "@/modules/workspace-sync/presentation/utils/conflict-diff-layout";

export type VersionKey = "base" | "local" | "cloud";
export type ComparisonKey = "local-cloud" | "base-local" | "base-cloud";
export type DiffView = "split" | "unified";

export const CONFLICT_COMPARISONS: Array<{
  key: ComparisonKey;
  left: VersionKey;
  right: VersionKey;
}> = [
  { key: "local-cloud", left: "local", right: "cloud" },
  { key: "base-local", left: "base", right: "local" },
  { key: "base-cloud", left: "base", right: "cloud" },
];

export function useConflictComparison(
  draft: ConflictDraft | null,
  item: SyncPlanItem | null,
) {
  const [comparisonKey, setComparisonKey] =
    useState<ComparisonKey>("local-cloud");
  const [view, setView] = useState<DiffView>("split");
  const comparison =
    CONFLICT_COMPARISONS.find((option) => option.key === comparisonKey) ??
    CONFLICT_COMPARISONS[0];
  const versions = useMemo(
    () => ({
      base: draft?.baseContent ?? "",
      local: draft?.localContent ?? "",
      cloud: draft?.cloudContent ?? "",
    }),
    [draft],
  );
  const lines = useMemo(
    () => diffLines(versions[comparison.left], versions[comparison.right]),
    [comparison.left, comparison.right, versions],
  );
  const splitRows = useMemo(() => alignChangedLines(lines), [lines]);
  const changes = useMemo(
    () =>
      lines.reduce(
        (counts, line) => {
          if (line.kind === "add") counts.added += 1;
          if (line.kind === "remove") counts.removed += 1;
          return counts;
        },
        { added: 0, removed: 0 },
      ),
    [lines],
  );

  return {
    comparisons: CONFLICT_COMPARISONS,
    comparisonKey,
    setComparisonKey,
    view,
    setView,
    comparison,
    lines,
    splitRows,
    changes,
    leftName: conflictVersionName(comparison.left),
    rightName: conflictVersionName(comparison.right),
    leftDeleted: conflictVersionDeleted(item, comparison.left),
    rightDeleted: conflictVersionDeleted(item, comparison.right),
  };
}

function conflictVersionName(version: VersionKey): string {
  if (version === "base") return "BASE";
  if (version === "local") return "LOCAL";
  return "CLOUD";
}

function conflictVersionDeleted(
  item: SyncPlanItem | null,
  version: VersionKey,
): boolean {
  if (!item || version === "base") return false;
  return version === "local"
    ? !item.local || Boolean(item.local.deleted)
    : !item.cloud || Boolean(item.cloud.deleted);
}
