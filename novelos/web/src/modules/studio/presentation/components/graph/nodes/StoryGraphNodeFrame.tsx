import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { CSSProperties, ReactNode } from "react";
import { kindLabel, statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import type { StoryFlowNode, StoryFlowPort } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNode.types";
import { outlineResolutionLabel } from "@/modules/studio/presentation/components/graph/layout/outlineResolution.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { currentNodeSkillCount } from "@/modules/studio/domain/story-skill-provenance.mjs";

import "@/modules/studio/presentation/components/graph/atoms/storyGraphNodeState.css";

export type StoryGraphNodeTheme = { titleClass: string };

export function StoryGraphNodeFrame({
  data,
  theme,
  children,
}: NodeProps<StoryFlowNode> & { theme: StoryGraphNodeTheme; children?: ReactNode }) {
  const { t, language } = useUiLanguage();
  const { storyNode, ports } = data;
  const isDirty = typeof storyNode.data === "object" && storyNode.data !== null && !Array.isArray(storyNode.data) && storyNode.data.dirty === true;
  const active = storyNode.status.trim().toUpperCase() === "ACTIVE";
  const resolutionLabel = storyNode.kind === "outline"
    ? outlineResolutionLabel(storyNode, language)
    : null;
  const skillCount = currentNodeSkillCount(storyNode);

  return (
    <div className="relative h-full min-h-[inherit] w-full">
      {ports.map((port) => (
        <Handle
          key={port.type + ":" + port.id}
          id={port.id}
          type={port.type}
          position={toPosition(port.side)}
          isConnectable={false}
          style={handleStyle(port)}
        />
      ))}
      <div className="story-graph-node-card relative h-full min-h-[inherit] w-full min-w-0 text-left" data-kind={storyNode.kind} data-status-active={active} title={storyNode.label || storyNode.id}>
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold uppercase tracking-[.13em] opacity-60">
            {resolutionLabel ?? kindLabel(storyNode.kind, t)}
            {isDirty ? <span className="shrink-0 rounded-full border border-amber-400/40 px-1.5 py-0.5 text-[8px] text-amber-200 opacity-100">DIRTY</span> : null}
            {skillCount > 0 ? <span className="shrink-0 rounded-full border border-jade/40 px-1.5 py-0.5 text-[8px] text-jade opacity-100" title={t("Mở nút để xem bằng chứng kỹ năng", "Open node for skill evidence")}>{t("Kỹ năng", "Skills")} {skillCount}</span> : null}
          </span>
          <span className="max-w-[55%] truncate rounded-full border border-current/15 px-1.5 py-0.5 text-[10px] opacity-55">{statusLabel(storyNode.status, t)}</span>
        </div>
        <div className={"relative z-10 mt-2 line-clamp-3 break-words font-semibold leading-snug " + theme.titleClass}>
          {storyNode.label || storyNode.id}
        </div>
        {children}
        <div className="relative z-10 mt-1 truncate font-mono text-[10px] opacity-40">{storyNode.id}</div>
      </div>
    </div>
  );
}

function handleStyle(port: StoryFlowPort): CSSProperties {
  const style: CSSProperties = {
    width: 7,
    height: 7,
    border: "1px solid var(--card)",
    background: port.color,
    opacity: 0.72,
    zIndex: 30,
  };
  if (port.side === "top" || port.side === "bottom") style.left = port.offsetPercent + "%";
  else style.top = port.offsetPercent + "%";
  return style;
}

function toPosition(side: StoryFlowPort["side"]) {
  if (side === "top") return Position.Top;
  if (side === "right") return Position.Right;
  if (side === "bottom") return Position.Bottom;
  return Position.Left;
}
