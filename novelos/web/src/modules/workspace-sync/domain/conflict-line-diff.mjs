const MAX_EDIT_DISTANCE = 768;

/**
 * Produces a line-oriented Myers diff with one-based line numbers.
 * For very large rewrites, cap edit-distance work and show a full replacement
 * instead of blocking the sync screen.
 *
 * @param {string | null | undefined} before
 * @param {string | null | undefined} after
 * @returns {Array<{kind: "equal" | "remove" | "add", value: string, oldLine?: number, newLine?: number}>}
 */
export function diffLines(before, after) {
  const left = toLines(before);
  const right = toLines(after);
  const prefixLength = commonPrefixLength(left, right);
  const suffixLength = commonSuffixLength(left, right, prefixLength);
  const prefix = left.slice(0, prefixLength).map((value) => ({
    kind: "equal",
    value,
  }));
  const middleLeft = left.slice(prefixLength, left.length - suffixLength);
  const middleRight = right.slice(prefixLength, right.length - suffixLength);
  const suffix = suffixLength
    ? left.slice(left.length - suffixLength).map((value) => ({
        kind: "equal",
        value,
      }))
    : [];

  const middle = shortestEditScript(middleLeft, middleRight);
  const operations = [...prefix, ...middle, ...suffix];
  let oldLine = 0;
  let newLine = 0;

  return operations.map((operation) => {
    if (operation.kind === "equal") {
      oldLine += 1;
      newLine += 1;
      return { ...operation, oldLine, newLine };
    }
    if (operation.kind === "remove") {
      oldLine += 1;
      return { ...operation, oldLine };
    }
    newLine += 1;
    return { ...operation, newLine };
  });
}

function shortestEditScript(left, right) {
  if (!left.length) return right.map((value) => ({ kind: "add", value }));
  if (!right.length) return left.map((value) => ({ kind: "remove", value }));

  const maxDistance = left.length + right.length;
  const trace = [];
  let frontier = new Map([[1, 0]]);

  for (let distance = 0; distance <= maxDistance; distance += 1) {
    if (distance > MAX_EDIT_DISTANCE) return replacement(left, right);
    trace.push(new Map(frontier));

    for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
      const down =
        diagonal === -distance ||
        (diagonal !== distance &&
          get(frontier, diagonal - 1) < get(frontier, diagonal + 1));
      let x = down
        ? get(frontier, diagonal + 1)
        : get(frontier, diagonal - 1) + 1;
      let y = x - diagonal;

      while (x < left.length && y < right.length && left[x] === right[y]) {
        x += 1;
        y += 1;
      }

      frontier.set(diagonal, x);
      if (x >= left.length && y >= right.length) {
        return backtrack(trace, left, right);
      }
    }
  }

  return replacement(left, right);
}

function backtrack(trace, left, right) {
  let x = left.length;
  let y = right.length;
  const reversed = [];

  for (let distance = trace.length - 1; distance >= 0; distance -= 1) {
    const frontier = trace[distance];
    const diagonal = x - y;
    const previousDiagonal =
      diagonal === -distance ||
      (diagonal !== distance &&
        get(frontier, diagonal - 1) < get(frontier, diagonal + 1))
        ? diagonal + 1
        : diagonal - 1;
    const previousX = get(frontier, previousDiagonal);
    const previousY = previousX - previousDiagonal;

    while (x > previousX && y > previousY) {
      reversed.push({ kind: "equal", value: left[x - 1] });
      x -= 1;
      y -= 1;
    }

    if (distance === 0) break;
    if (x === previousX) {
      y -= 1;
      reversed.push({ kind: "add", value: right[y] });
    } else {
      x -= 1;
      reversed.push({ kind: "remove", value: left[x] });
    }
  }

  return reversed.reverse();
}

function replacement(left, right) {
  return [
    ...left.map((value) => ({ kind: "remove", value })),
    ...right.map((value) => ({ kind: "add", value })),
  ];
}

function toLines(content) {
  const normalized = String(content ?? "")
    .replace(/\r\n?/gu, "\n")
    .replace(/\n+$/u, "");
  return normalized ? normalized.split("\n") : [];
}

function commonPrefixLength(left, right) {
  let index = 0;
  while (index < left.length && left[index] === right[index]) index += 1;
  return index;
}

function commonSuffixLength(left, right, prefixLength) {
  let count = 0;
  while (
    count < left.length - prefixLength &&
    count < right.length - prefixLength &&
    left[left.length - count - 1] === right[right.length - count - 1]
  ) {
    count += 1;
  }
  return count;
}

function get(frontier, diagonal) {
  return frontier.get(diagonal) ?? Number.NEGATIVE_INFINITY;
}
