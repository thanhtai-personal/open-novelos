export type ReviewDiffRow = {
  kind: "same" | "changed" | "added" | "removed";
  left: string;
  right: string;
  leftNumber: number | null;
  rightNumber: number | null;
};

function splitLines(value: string) {
  return String(value ?? "").replace(/\r\n?/g, "\n").split("\n");
}

export function buildReviewDiffRows(current: string, proposed: string): ReviewDiffRow[] {
  const left = splitLines(current);
  const right = splitLines(proposed);
  let prefix = 0;
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < left.length - prefix
    && suffix < right.length - prefix
    && left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const rows: ReviewDiffRow[] = [];
  for (let index = 0; index < prefix; index += 1) {
    rows.push({
      kind: "same",
      left: left[index],
      right: right[index],
      leftNumber: index + 1,
      rightNumber: index + 1,
    });
  }

  const leftMiddle = left.slice(prefix, left.length - suffix);
  const rightMiddle = right.slice(prefix, right.length - suffix);
  const middleLength = Math.max(leftMiddle.length, rightMiddle.length);
  for (let index = 0; index < middleLength; index += 1) {
    const hasLeft = index < leftMiddle.length;
    const hasRight = index < rightMiddle.length;
    rows.push({
      kind: hasLeft && hasRight ? "changed" : hasLeft ? "removed" : "added",
      left: hasLeft ? leftMiddle[index] : "",
      right: hasRight ? rightMiddle[index] : "",
      leftNumber: hasLeft ? prefix + index + 1 : null,
      rightNumber: hasRight ? prefix + index + 1 : null,
    });
  }

  for (let index = 0; index < suffix; index += 1) {
    const leftIndex = left.length - suffix + index;
    const rightIndex = right.length - suffix + index;
    rows.push({
      kind: "same",
      left: left[leftIndex],
      right: right[rightIndex],
      leftNumber: leftIndex + 1,
      rightNumber: rightIndex + 1,
    });
  }
  return rows;
}

export function buildUnifiedDiff(rows: ReviewDiffRow[]) {
  return rows.flatMap((row) => {
    if (row.kind === "same") return [`  ${row.left}`];
    if (row.kind === "removed") return [`- ${row.left}`];
    if (row.kind === "added") return [`+ ${row.right}`];
    return [`- ${row.left}`, `+ ${row.right}`];
  }).join("\n");
}
