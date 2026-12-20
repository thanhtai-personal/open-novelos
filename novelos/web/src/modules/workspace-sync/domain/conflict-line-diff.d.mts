export type ConflictDiffLine = {
  kind: "equal" | "remove" | "add";
  value: string;
  oldLine?: number;
  newLine?: number;
};

export function diffLines(
  before: string | null | undefined,
  after: string | null | undefined,
): ConflictDiffLine[];
