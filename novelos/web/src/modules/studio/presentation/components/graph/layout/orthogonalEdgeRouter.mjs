const CLEARANCE = 20;
const BEND_COST = 30;

export function routeOrthogonalEdge(start, end, obstacles, clearance = CLEARANCE) {
  const startPoint = point(start);
  const endPoint = point(end);
  if (samePoint(startPoint, endPoint)) return [startPoint, endPoint];

  const blocked = obstacles
    .map((rect) => ({
      left: rect.x - clearance,
      right: rect.x + rect.width + clearance,
      top: rect.y - clearance,
      bottom: rect.y + rect.height + clearance,
    }))
    .filter((rect) => Number.isFinite(rect.left + rect.right + rect.top + rect.bottom));

  const corridor = {
    left: Math.min(startPoint.x, endPoint.x) - 80,
    right: Math.max(startPoint.x, endPoint.x) + 80,
    top: Math.min(startPoint.y, endPoint.y) - 80,
    bottom: Math.max(startPoint.y, endPoint.y) + 80,
  };
  const relevant = blocked.filter((rect) =>
    rect.right >= corridor.left && rect.left <= corridor.right &&
    rect.bottom >= corridor.top && rect.top <= corridor.bottom,
  );
  const bounds = {
    left: Math.min(startPoint.x, endPoint.x, ...relevant.map((rect) => rect.left)) - 80,
    right: Math.max(startPoint.x, endPoint.x, ...relevant.map((rect) => rect.right)) + 80,
    top: Math.min(startPoint.y, endPoint.y, ...relevant.map((rect) => rect.top)) - 80,
    bottom: Math.max(startPoint.y, endPoint.y, ...relevant.map((rect) => rect.bottom)) + 80,
  };

  const xs = uniqueSorted([
    startPoint.x,
    endPoint.x,
    bounds.left,
    bounds.right,
    ...relevant.flatMap((rect) => [rect.left, rect.right]),
  ]);
  const ys = uniqueSorted([
    startPoint.y,
    endPoint.y,
    bounds.top,
    bounds.bottom,
    ...relevant.flatMap((rect) => [rect.top, rect.bottom]),
  ]);
  const startX = xs.indexOf(startPoint.x);
  const endX = xs.indexOf(endPoint.x);
  const startY = ys.indexOf(startPoint.y);
  const endY = ys.indexOf(endPoint.y);
  const startIndex = startY * xs.length + startX;
  const endIndex = endY * xs.length + endX;

  const queue = new MinHeap();
  const distance = new Map();
  const previous = new Map();
  const firstState = stateKey(startIndex, 0);
  distance.set(firstState, 0);
  queue.push({ state: firstState, index: startIndex, direction: 0, cost: 0, estimate: manhattan(startPoint, endPoint) });

  let finalState = null;
  while (queue.size) {
    const current = queue.pop();
    if (current.cost !== distance.get(current.state)) continue;
    if (current.index === endIndex) {
      finalState = current.state;
      break;
    }

    const column = current.index % xs.length;
    const row = Math.floor(current.index / xs.length);
    const neighbors = [];
    if (column > 0) neighbors.push({ index: current.index - 1, direction: 1, a: { x: xs[column], y: ys[row] }, b: { x: xs[column - 1], y: ys[row] } });
    if (column + 1 < xs.length) neighbors.push({ index: current.index + 1, direction: 1, a: { x: xs[column], y: ys[row] }, b: { x: xs[column + 1], y: ys[row] } });
    if (row > 0) neighbors.push({ index: current.index - xs.length, direction: 2, a: { x: xs[column], y: ys[row] }, b: { x: xs[column], y: ys[row - 1] } });
    if (row + 1 < ys.length) neighbors.push({ index: current.index + xs.length, direction: 2, a: { x: xs[column], y: ys[row] }, b: { x: xs[column], y: ys[row + 1] } });

    for (const next of neighbors) {
      if (segmentBlocked(next.a, next.b, relevant)) continue;
      const length = Math.abs(next.a.x - next.b.x) + Math.abs(next.a.y - next.b.y);
      const bend = current.direction && current.direction !== next.direction ? BEND_COST : 0;
      const cost = current.cost + length + bend;
      const state = stateKey(next.index, next.direction);
      if (cost >= (distance.get(state) ?? Infinity)) continue;
      distance.set(state, cost);
      previous.set(state, current.state);
      const nextPoint = { x: next.b.x, y: next.b.y };
      queue.push({ state, index: next.index, direction: next.direction, cost, estimate: cost + manhattan(nextPoint, endPoint) });
    }
  }

  if (!finalState) return fallbackRoute(startPoint, endPoint, relevant);

  const path = [];
  let cursor = finalState;
  while (cursor) {
    const [indexText] = cursor.split(":");
    const index = Number(indexText);
    path.push({ x: xs[index % xs.length], y: ys[Math.floor(index / xs.length)] });
    cursor = previous.get(cursor) ?? null;
  }
  return simplify(path.reverse());
}

export function routeAvoidsObstacles(points, obstacles, clearance = CLEARANCE) {
  const blocked = obstacles.map((rect) => ({
    left: rect.x - clearance,
    right: rect.x + rect.width + clearance,
    top: rect.y - clearance,
    bottom: rect.y + rect.height + clearance,
  }));
  for (let i = 1; i < points.length; i++) {
    if (segmentBlocked(points[i - 1], points[i], blocked)) return false;
  }
  return true;
}

function fallbackRoute(start, end, obstacles) {
  const above = Math.min(start.y, end.y, ...obstacles.map((rect) => rect.top)) - 32;
  const below = Math.max(start.y, end.y, ...obstacles.map((rect) => rect.bottom)) + 32;
  const left = Math.min(start.x, end.x, ...obstacles.map((rect) => rect.left)) - 32;
  const right = Math.max(start.x, end.x, ...obstacles.map((rect) => rect.right)) + 32;
  const candidates = [
    [start, { x: start.x, y: above }, { x: end.x, y: above }, end],
    [start, { x: start.x, y: below }, { x: end.x, y: below }, end],
    [start, { x: left, y: start.y }, { x: left, y: end.y }, end],
    [start, { x: right, y: start.y }, { x: right, y: end.y }, end],
  ];
  const clear = candidates.find((candidate) => candidate.slice(1).every((p, i) => !segmentBlocked(candidate[i], p, obstacles)));
  return clear ? simplify(clear) : [];
}

function segmentBlocked(a, b, rectangles) {
  for (const rect of rectangles) {
    if (a.y === b.y) {
      if (a.y > rect.top && a.y < rect.bottom && Math.max(Math.min(a.x, b.x), rect.left) < Math.min(Math.max(a.x, b.x), rect.right)) return true;
    } else if (a.x === b.x) {
      if (a.x > rect.left && a.x < rect.right && Math.max(Math.min(a.y, b.y), rect.top) < Math.min(Math.max(a.y, b.y), rect.bottom)) return true;
    }
  }
  return false;
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

function simplify(points) {
  const compact = [];
  for (const current of points) {
    const prior = compact.at(-1);
    if (prior && samePoint(prior, current)) continue;
    const before = compact.at(-2);
    if (before && prior && ((before.x === prior.x && prior.x === current.x) || (before.y === prior.y && prior.y === current.y))) compact.pop();
    compact.push(current);
  }
  return compact;
}

function point(value) { return { x: Number(value.x), y: Number(value.y) }; }
function samePoint(a, b) { return a.x === b.x && a.y === b.y; }
function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
function stateKey(index, direction) { return `${index}:${direction}`; }

class MinHeap {
  items = [];
  get size() { return this.items.length; }
  push(value) {
    this.items.push(value);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.items[parent].estimate <= value.estimate) break;
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.items[i] = value;
  }
  pop() {
    const first = this.items[0];
    const last = this.items.pop();
    if (this.items.length && last) {
      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        if (left >= this.items.length) break;
        const child = right < this.items.length && this.items[right].estimate < this.items[left].estimate ? right : left;
        if (this.items[child].estimate >= last.estimate) break;
        this.items[i] = this.items[child];
        i = child;
      }
      this.items[i] = last;
    }
    return first;
  }
}
