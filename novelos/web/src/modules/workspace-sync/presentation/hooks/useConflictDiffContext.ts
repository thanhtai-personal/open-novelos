import { useState } from "react";
import {
  collapseUnchangedContext,
  type SplitRow,
} from "@/modules/workspace-sync/presentation/utils/conflict-diff-layout";

export function useConflictDiffContext(rows: SplitRow[]) {
  const [expandedContexts, setExpandedContexts] = useState<Set<string>>(
    () => new Set(),
  );
  return {
    visibleRows: collapseUnchangedContext(rows, expandedContexts),
    expandContext: (key: string) => {
      setExpandedContexts((current) => new Set(current).add(key));
    },
  };
}
