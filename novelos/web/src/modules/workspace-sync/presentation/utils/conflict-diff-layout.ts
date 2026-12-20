import type { ConflictDiffLine } from "@/modules/workspace-sync/domain/conflict-line-diff.mjs";

export type SplitRow = { left?: ConflictDiffLine; right?: ConflictDiffLine };
export type CollapsedSplitRow = {
  type: "collapsed";
  key: string;
  hiddenCount: number;
};

export function collapseUnchangedContext(
  rows: SplitRow[],
  expanded: Set<string>,
): Array<SplitRow | CollapsedSplitRow> {
  const visible: Array<SplitRow | CollapsedSplitRow> = [];
  let index = 0;
  while (index < rows.length) {
    if (!isEqualSplitRow(rows[index])) {
      visible.push(rows[index]);
      index += 1;
      continue;
    }
    const start = index;
    while (index < rows.length && isEqualSplitRow(rows[index])) index += 1;
    const context = rows.slice(start, index);
    if (context.length < 10) {
      visible.push(...context);
      continue;
    }
    const key = `${context[0].left?.oldLine ?? start}-${context.at(-1)?.right?.newLine ?? index}`;
    if (expanded.has(key)) {
      visible.push(...context);
      continue;
    }
    visible.push(...context.slice(0, 3));
    visible.push({ type: "collapsed", key, hiddenCount: context.length - 6 });
    visible.push(...context.slice(-3));
  }
  return visible;
}

export function isCollapsedContext(
  row: SplitRow | CollapsedSplitRow,
): row is CollapsedSplitRow {
  return "type" in row && row.type === "collapsed";
}

export function alignChangedLines(lines: ConflictDiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let index = 0;
  while (index < lines.length) {
    const current = lines[index];
    if (current.kind === "equal") {
      rows.push({ left: current, right: current });
      index += 1;
      continue;
    }
    const removed: ConflictDiffLine[] = [];
    const added: ConflictDiffLine[] = [];
    while (index < lines.length && lines[index].kind !== "equal") {
      if (lines[index].kind === "remove") removed.push(lines[index]);
      else added.push(lines[index]);
      index += 1;
    }
    for (
      let changedIndex = 0;
      changedIndex < Math.max(removed.length, added.length);
      changedIndex += 1
    ) {
      rows.push({ left: removed[changedIndex], right: added[changedIndex] });
    }
  }
  return rows;
}

function isEqualSplitRow(row: SplitRow): boolean {
  return row.left?.kind === "equal" && row.right?.kind === "equal";
}
