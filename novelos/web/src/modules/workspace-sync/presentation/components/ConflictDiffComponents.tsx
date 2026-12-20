import { Cloud, FileDiff, FolderOpen } from "lucide-react";
import type { ConflictDiffLine } from "@/modules/workspace-sync/domain/conflict-line-diff.mjs";
import {
  alignChangedLines,
  isCollapsedContext,
  type SplitRow,
} from "@/modules/workspace-sync/presentation/utils/conflict-diff-layout";
import { useConflictDiffContext } from "@/modules/workspace-sync/presentation/hooks/useConflictDiffContext";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function SplitDiff({
  rows,
  hasChanges,
  leftName,
  rightName,
  leftDeleted,
  rightDeleted,
  emptyLabel,
}: {
  rows: SplitRow[];
  hasChanges: boolean;
  leftName: string;
  rightName: string;
  leftDeleted: boolean;
  rightDeleted: boolean;
  emptyLabel: string;
}) {
  const { t } = useUiLanguage();
  const { visibleRows, expandContext } = useConflictDiffContext(rows);

  return (
    <div className="max-h-[64vh] min-w-0 overflow-auto bg-background/25">
      <div className="min-w-[46rem]">
        <div className="sticky top-0 z-10 grid grid-cols-2 border-b border-border bg-card/95 backdrop-blur">
          <DiffVersionHeader name={leftName} deleted={leftDeleted} />
          <DiffVersionHeader name={rightName} deleted={rightDeleted} />
        </div>
        {hasChanges ? (
          <div
            role="region"
            aria-label={`${leftName} compared with ${rightName}`}
          >
            {visibleRows.map((row, index) =>
              isCollapsedContext(row) ? (
                <button
                  key={row.key}
                  type="button"
                  aria-expanded={false}
                  onClick={() => expandContext(row.key)}
                  className="flex w-full items-center justify-center gap-2 border-y border-border bg-card/70 py-2 text-xs text-muted-foreground transition-colors hover:bg-jade/10 hover:text-jade"
                >
                  <span aria-hidden="true">···</span>
                  {t(
                    `${row.hiddenCount} dòng không đổi`,
                    `${row.hiddenCount} unchanged lines`,
                  )}
                  <span aria-hidden="true">···</span>
                </button>
              ) : (
                <div
                  key={`${row.left?.oldLine ?? "_"}-${row.right?.newLine ?? "_"}-${index}`}
                  className="grid grid-cols-2 border-b border-border/40 last:border-0"
                >
                  <DiffCell line={row.left} side="left" />
                  <DiffCell line={row.right} side="right" />
                </div>
              ),
            )}
          </div>
        ) : (
          <div className="grid min-h-32 place-items-center px-4 text-sm text-muted-foreground">
            {emptyLabel}
          </div>
        )}
      </div>
    </div>
  );
}

export function UnifiedDiff({
  lines,
  hasChanges,
  leftName,
  rightName,
  emptyLabel,
}: {
  lines: ConflictDiffLine[];
  hasChanges: boolean;
  leftName: string;
  rightName: string;
  emptyLabel: string;
}) {
  const { t } = useUiLanguage();
  const rows = alignChangedLines(lines);
  const { visibleRows, expandContext } = useConflictDiffContext(rows);

  return (
    <div className="max-h-[64vh] min-w-0 overflow-auto bg-background/25">
      <div className="sticky top-0 z-10 grid min-w-[38rem] grid-cols-[minmax(10rem,1fr)_auto_minmax(10rem,1fr)] border-b border-border bg-card/95 px-3 py-2 text-xs backdrop-blur">
        <span className="font-medium text-destructive">{leftName}</span>
        <span className="px-3 text-muted-foreground">→</span>
        <span className="font-medium text-jade">{rightName}</span>
      </div>
      {hasChanges ? (
        <div
          role="region"
          aria-label={`${leftName} compared with ${rightName}`}
          className="min-w-[38rem]"
        >
          {visibleRows.map((row, index) =>
            isCollapsedContext(row) ? (
              <button
                key={row.key}
                type="button"
                aria-expanded={false}
                onClick={() => expandContext(row.key)}
                className="flex w-full items-center justify-center gap-2 border-y border-border bg-card/70 py-2 text-xs text-muted-foreground transition-colors hover:bg-jade/10 hover:text-jade"
              >
                <span aria-hidden="true">···</span>
                {t(`${row.hiddenCount} dòng không đổi`, `${row.hiddenCount} unchanged lines`)}
                <span aria-hidden="true">···</span>
              </button>
            ) : (
              <div key={`${row.left?.oldLine ?? "_"}-${row.right?.newLine ?? "_"}-${index}`}>
                {(row.left?.kind === "equal"
                  ? [row.left]
                  : [row.left, row.right].filter((line): line is ConflictDiffLine => Boolean(line))
                ).map((line, lineIndex) => (
                  <UnifiedDiffLine
                    key={`${line.kind}-${line.oldLine ?? line.newLine}-${lineIndex}`}
                    line={line}
                  />
                ))}
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="grid min-h-32 place-items-center px-4 text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      )}
    </div>
  );
}

function DiffVersionHeader({
  name,
  deleted,
}: {
  name: string;
  deleted: boolean;
}) {
  const { t } = useUiLanguage();
  const icon =
    name === "CLOUD" ? (
      <Cloud className="h-3.5 w-3.5" />
    ) : name === "LOCAL" ? (
      <FolderOpen className="h-3.5 w-3.5" />
    ) : (
      <FileDiff className="h-3.5 w-3.5" />
    );

  return (
    <div className="flex items-center justify-between gap-2 border-r border-border px-3 py-2 text-xs last:border-r-0">
      <span className="flex items-center gap-2 font-medium text-muted-foreground">
        {icon} {name}
      </span>
      {deleted && (
        <span className="rounded border border-destructive/20 bg-destructive/5 px-1.5 py-0.5 text-[10px] text-destructive">
          {t("ĐÃ XÓA", "DELETED")}
        </span>
      )}
    </div>
  );
}

function DiffCell({
  line,
  side,
}: {
  line?: ConflictDiffLine;
  side: "left" | "right";
}) {
  const isRemove = line?.kind === "remove";
  const isAdd = line?.kind === "add";
  const lineNumber = side === "left" ? line?.oldLine : line?.newLine;
  const tone = isRemove
    ? "bg-destructive/10"
    : isAdd
      ? "bg-emerald-400/10"
      : "bg-transparent";

  return (
    <div
      className={`grid min-w-0 grid-cols-[3rem_minmax(0,1fr)] border-r border-border/60 last:border-r-0 ${tone}`}
    >
      <span
        className={`select-none border-r border-border/40 px-2 text-right font-mono text-[11px] leading-6 ${isRemove ? "text-destructive/70" : isAdd ? "text-jade/70" : "text-muted-foreground/55"}`}
      >
        {lineNumber ?? ""}
      </span>
      <pre
        className={`overflow-x-auto px-3 font-mono text-[11px] leading-6 ${isRemove ? "text-destructive" : isAdd ? "text-jade" : "text-foreground/80"}`}
      >
        {line ? line.value || " " : " "}
      </pre>
    </div>
  );
}

function UnifiedDiffLine({ line }: { line: ConflictDiffLine }) {
  const isRemove = line.kind === "remove";
  const isAdd = line.kind === "add";
  return (
    <div
      className={`grid grid-cols-[3rem_3rem_1.5rem_minmax(0,1fr)] border-b border-border/40 font-mono text-[11px] leading-6 ${isRemove ? "bg-destructive/10 text-destructive" : isAdd ? "bg-jade/10 text-jade" : "text-foreground/80"}`}
    >
      <span className="select-none border-r border-border/40 px-2 text-right text-muted-foreground/55">
        {line.oldLine ?? ""}
      </span>
      <span className="select-none border-r border-border/40 px-2 text-right text-muted-foreground/55">
        {line.newLine ?? ""}
      </span>
      <span className="select-none text-center opacity-75">
        {isRemove ? "−" : isAdd ? "+" : " "}
      </span>
      <pre className="overflow-x-auto px-2">{line.value || " "}</pre>
    </div>
  );
}
