import { useState } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export function useCloudWorkspacePageState(controlledTab?: StudioTab) {
  const [internalTab, setInternalTab] = useState<StudioTab>("overview");
  const [newRecordDraftDirty, setNewRecordDraftDirty] = useState(false);
  return {
    tab: controlledTab ?? internalTab,
    newRecordDraftDirty,
    setInternalTab,
    setNewRecordDraftDirty,
  };
}
