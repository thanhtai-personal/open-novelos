import type { NodeProps } from "@xyflow/react";
import { StoryGraphNodeFrame } from "@/modules/studio/presentation/components/graph/nodes/StoryGraphNodeFrame";
import type { StoryFlowNode } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNode.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ChapterStoryGraphNode(props: NodeProps<StoryFlowNode>) {
  const { t } = useUiLanguage();
  const chapter = props.data.storyNode.data && typeof props.data.storyNode.data === "object" && !Array.isArray(props.data.storyNode.data)
    ? props.data.storyNode.data.chapter
    : null;
  return (
    <StoryGraphNodeFrame {...props} theme={{ titleClass: "text-sm" }}>
      {typeof chapter === "number" ? <div className="relative z-10 mt-1 text-[10px] text-muted-foreground">{t("Chương", "Chapter")} {chapter}</div> : null}
    </StoryGraphNodeFrame>
  );
}
