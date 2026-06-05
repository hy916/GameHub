import { LEVELS } from "./levels";

export const COLORS = {
  red: "#ff5573",
  blue: "#4ba3ff",
  green: "#4ee38a",
  yellow: "#ffd84b",
  purple: "#b174ff",
  orange: "#ff9a3d",
};

export const BUBBLE_COLORS = Object.keys(COLORS);
export const COLS = 10;
export const RADIUS = 18;
export const DIAMETER = RADIUS * 2;
export const BASE_WIDTH = COLS * DIAMETER;
export const BASE_HEIGHT = 780;
export const TOP = RADIUS;
export const ROW_GAP = Math.sqrt(3) * RADIUS;
export const LEFT = RADIUS;
export const SPEED = 720;

export const randomColor = (pool = BUBBLE_COLORS) =>
  pool[Math.floor(Math.random() * pool.length)] ?? "red";

export function makeLevel(levelIndex = 0) {
  const data = LEVELS[levelIndex % LEVELS.length];
  const out = [];
  data.forEach((row, r) =>
    row.forEach((color, c) => {
      if (color)
        out.push({
          id: `${Date.now()}-${r}-${c}-${color}`,
          row: r,
          col: c,
          color,
        });
    }),
  );
  return out;
}

export function gridToPixel(row, col) {
  const offset = row % 2 === 0 ? 0 : RADIUS;
  return { x: LEFT + offset + col * DIAMETER, y: TOP + row * ROW_GAP };
}

export function pixelToGrid(x, y, occupied) {
  let best = { row: 0, col: 0, d: Number.POSITIVE_INFINITY };
  const maxRows = 14;
  for (let r = 0; r < maxRows; r++) {
    const cols = r % 2 === 0 ? COLS : COLS - 1;
    for (let c = 0; c < cols; c++) {
      if (occupied.some((b) => b.row === r && b.col === c)) continue;
      const p = gridToPixel(r, c);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best.d) best = { row: r, col: c, d };
    }
  }
  return { row: best.row, col: best.col };
}

export function neighbors(row, col) {
  const even = row % 2 === 0;
  const offsets = even
    ? [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ];
  return offsets
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter((p) => p.row >= 0 && p.col >= 0 && p.col < COLS);
}

export function findCluster(grid, start, sameColorOnly = true) {
  const result = [];
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const cur = stack.pop();
    const key = `${cur.row}:${cur.col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cur);
    for (const n of neighbors(cur.row, cur.col)) {
      const nb = grid.find((b) => b.row === n.row && b.col === n.col);
      if (!nb) continue;
      if (sameColorOnly && nb.color !== start.color) continue;
      stack.push(nb);
    }
  }
  return result;
}

export function resolveShot(grid, bubble) {
  const snap = pixelToGrid(bubble.x, bubble.y, grid);
  const placed = {
    id: `${Date.now()}-${Math.random()}`,
    row: snap.row,
    col: snap.col,
    color: bubble.color,
  };
  let next = [...grid, placed];
  const matching = findCluster(next, placed, true);
  let popped = [];
  let dropped = [];
  if (matching.length >= 3) {
    const matchKeys = new Set(matching.map((b) => `${b.row}:${b.col}`));
    popped = matching;
    next = next.filter((b) => !matchKeys.has(`${b.row}:${b.col}`));
    const connected = new Set();
    next
      .filter((b) => b.row === 0)
      .forEach((top) =>
        findCluster(next, top, false).forEach((b) =>
          connected.add(`${b.row}:${b.col}`),
        ),
      );
    dropped = next.filter((b) => !connected.has(`${b.row}:${b.col}`));
    next = next.filter((b) => connected.has(`${b.row}:${b.col}`));
  }
  return { grid: next, placed, popped, dropped };
}

export function collidesWithGrid(grid, flying) {
  if (flying.y <= TOP - RADIUS) return true;
  return grid.some((b) => {
    const p = gridToPixel(b.row, b.col);
    return Math.hypot(p.x - flying.x, p.y - flying.y) <= DIAMETER - 2;
  });
}

export function makeFlying(startX, startY, targetX, targetY, color) {
  const raw = Math.atan2(targetY - startY, targetX - startX);
  const min = -Math.PI + 0.18;
  const max = -0.18;
  const angle = Math.max(min, Math.min(max, raw));
  return {
    x: startX,
    y: startY,
    vx: Math.cos(angle) * SPEED,
    vy: Math.sin(angle) * SPEED,
    color,
  };
}

export function aimFromPoint(startX, startY, x, y) {
  const raw = Math.atan2(y - startY, x - startX);
  const min = -Math.PI + 0.18;
  const max = -0.18;
  const angle = Math.max(min, Math.min(max, raw));
  return {
    x: startX + Math.cos(angle) * 120,
    y: startY + Math.sin(angle) * 120,
    angle,
  };
}
