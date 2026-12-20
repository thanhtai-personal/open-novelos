import { useState } from "react";

export type EditorContextMode = "context" | "canon" | "outline";

export function useAuthorEditorLayout() {
  const [contextMode, setContextMode] = useState<EditorContextMode | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [scenePlanOpen, setScenePlanOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  return {
    contextMode,
    focusMode,
    scenePlanOpen,
    mobileToolsOpen,
    setContextMode,
    setFocusMode,
    setScenePlanOpen,
    setMobileToolsOpen,
  };
}
