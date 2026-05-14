import {
  AIM_THROTTLE_MS,
  BALL_MARGIN,
  BALL_SIZE,
  CANNON_X,
  CANNON_Y,
  COLLISION_DISTANCE,
  COL_COUNT,
  COLOR_COUNT,
  GAME_TOP,
  GRID_ITEM,
  GRID_LEFT,
  INITIAL_FILLED_ROWS,
  ROW_COUNT,
  SHOT_SPEED,
  TOP_BOUNDARY_Y,
  TRAIL_POINT_LIMIT,
  width,
} from './constants';

function getHexDirections(row) {
  return row % 2 === 0
    ? [
      [-1, -1], [-1, 0],
      [0, -1], [0, 1],
      [1, -1], [1, 0],
    ]
    : [
      [-1, 0], [-1, 1],
      [0, -1], [0, 1],
      [1, 0], [1, 1],
    ];
}

export function getRandomColor() {
  return Math.floor(Math.random() * COLOR_COUNT);
}

export function createEmptyCell() {
  return { color: 0, exist: false };
}

export function createEmptyRow() {
  return Array.from({ length: COL_COUNT }, createEmptyCell);
}

export function cloneGrid(grid) {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

export function getCellCenter(row, col) {
  const cx = GRID_LEFT + BALL_MARGIN + BALL_SIZE / 2 +
    col * GRID_ITEM + (row % 2) * (GRID_ITEM / 2);
  const cy = GAME_TOP + BALL_MARGIN + BALL_SIZE / 2 + row * GRID_ITEM;
  return { x: cx, y: cy };
}

export function hasNeighbor(grid, row, col) {
  return getHexDirections(row).some(([dr, dc]) => {
    const nr = row + dr;
    const nc = col + dc;
    return isInsideGrid(nr, nc) && grid[nr][nc].exist;
  });
}

export function findPlacementCell(grid, hitX, hitY, collisionCell = null) {
  const candidates = [];

  if (collisionCell) {
    for (const [dr, dc] of getHexDirections(collisionCell.row)) {
      addPlacementCandidate(candidates, grid, collisionCell.row + dr, collisionCell.col + dc);
    }
  }

  const pointCell = getCellFromPoint(hitX, hitY);
  addPlacementCandidate(candidates, grid, pointCell.row, pointCell.col);

  if (hitY <= TOP_BOUNDARY_Y + BALL_SIZE / 2) {
    for (let col = 0; col < COL_COUNT; col++) {
      addPlacementCandidate(candidates, grid, 0, col);
    }
  }

  if (candidates.length === 0) {
    for (let row = 0; row < ROW_COUNT; row++) {
      for (let col = 0; col < COL_COUNT; col++) {
        addPlacementCandidate(candidates, grid, row, col);
      }
    }
  }

  return candidates
    .sort((a, b) => distanceToCell(a, hitX, hitY) - distanceToCell(b, hitX, hitY))[0] ?? null;
}

export function findConnected(grid, startRow, startCol, color) {
  const visited = createVisitedGrid();
  const queue = [[startRow, startCol]];
  const connected = [[startRow, startCol]];
  visited[startRow][startCol] = true;

  while (queue.length) {
    const [row, col] = queue.shift();
    for (const [dr, dc] of getHexDirections(row)) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isInsideGrid(nr, nc) || visited[nr][nc]) continue;
      if (!grid[nr][nc].exist || grid[nr][nc].color !== color) continue;

      visited[nr][nc] = true;
      queue.push([nr, nc]);
      connected.push([nr, nc]);
    }
  }

  return connected;
}

export function findFloating(grid) {
  const connectedToCeiling = createVisitedGrid();
  const queue = [];
  const anchorRow = findAnchorRow(grid);

  if (anchorRow === null) return [];

  for (let col = 0; col < COL_COUNT; col++) {
    if (grid[anchorRow][col].exist) {
      queue.push([anchorRow, col]);
      connectedToCeiling[anchorRow][col] = true;
    }
  }

  while (queue.length) {
    const [row, col] = queue.shift();
    for (const [dr, dc] of getHexDirections(row)) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isInsideGrid(nr, nc) || connectedToCeiling[nr][nc] || !grid[nr][nc].exist) continue;

      connectedToCeiling[nr][nc] = true;
      queue.push([nr, nc]);
    }
  }

  const floating = [];
  for (let row = 0; row < ROW_COUNT; row++) {
    for (let col = 0; col < COL_COUNT; col++) {
      if (grid[row][col].exist && !connectedToCeiling[row][col]) {
        floating.push([row, col]);
      }
    }
  }
  return floating;
}

export function createInitialGrid() {
  const grid = [];

  for (let row = 0; row < ROW_COUNT; row++) {
    const rowCells = [];

    for (let col = 0; col < COL_COUNT; col++) {
      if (row >= INITIAL_FILLED_ROWS) {
        rowCells.push(createEmptyCell());
        continue;
      }

      let color;
      let tries = 0;
      do {
        color = getRandomColor();
        tries += 1;
      } while (tries < 50 && wouldMatchThree(grid, rowCells, row, col, color));

      rowCells.push({ color, exist: true });
    }

    grid.push(rowCells);
  }

  return grid;
}

export function settleShot(grid, color, collision) {
  const nextGrid = cloneGrid(grid);
  const placement = findPlacementCell(nextGrid, collision.x, collision.y, collision.cell);

  if (!placement) {
    return {
      grid: nextGrid,
      placement: null,
      placementCenter: null,
      matched: [],
      floating: [],
      scoreGain: 0,
    };
  }

  nextGrid[placement.row][placement.col] = { color, exist: true };

  const matched = findConnected(nextGrid, placement.row, placement.col, color);
  const didMatch = matched.length >= 3;
  const popped = didMatch ? matched : [];

  popped.forEach(([row, col]) => {
    nextGrid[row][col].exist = false;
  });

  const floating = didMatch ? findFloating(nextGrid) : [];
  floating.forEach(([row, col]) => {
    nextGrid[row][col].exist = false;
  });

  return {
    grid: nextGrid,
    placement,
    placementCenter: getCellCenter(placement.row, placement.col),
    matched: popped,
    floating,
    scoreGain: (popped.length + floating.length) * 10,
  };
}

export function descendCeiling(grid) {
  const nextGrid = cloneGrid(grid);
  nextGrid.pop();
  nextGrid.unshift(createEmptyRow());
  return nextGrid;
}

export function areAllBubblesCleared(grid) {
  return !grid.some((row) => row.some((cell) => cell.exist));
}

export function hasReachedWarningLine(grid) {
  return grid[ROW_COUNT - 1].some((cell) => cell.exist);
}

export function createAimDots(aimLine) {
  const dx = aimLine.x2 - aimLine.x1;
  const dy = aimLine.y2 - aimLine.y1;
  const length = Math.hypot(dx, dy);
  if (length < 1) return [];

  const count = Math.floor(length / 10);
  return Array.from({ length: count }, (_, index) => {
    const t = (index + 1) / (count + 1);
    return {
      x: aimLine.x1 + dx * t,
      y: aimLine.y1 + dy * t,
      size: 5 - t * 2.5,
      opacity: 0.9 - t * 0.7,
    };
  });
}

export function createInitialAimLine() {
  return {
    x1: CANNON_X,
    y1: CANNON_Y,
    x2: CANNON_X,
    y2: TOP_BOUNDARY_Y,
  };
}

export function getAimLine(tx, ty) {
  const dx = tx - CANNON_X;
  const dy = ty - CANNON_Y;
  if (dy >= 0) return null;

  const length = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = dx / length;
  const ny = dy / length;
  const topT = (TOP_BOUNDARY_Y - CANNON_Y) / ny;
  const leftWallT = nx < 0 ? (BALL_SIZE / 2 - CANNON_X) / nx : Infinity;
  const rightWallT = nx > 0 ? (width - BALL_SIZE / 2 - CANNON_X) / nx : Infinity;
  const t = Math.min(topT, leftWallT, rightWallT);

  return {
    x1: CANNON_X,
    y1: CANNON_Y,
    x2: CANNON_X + nx * t,
    y2: CANNON_Y + ny * t,
  };
}

export function createShotTrajectory(touchX, touchY) {
  const dx = touchX - CANNON_X;
  const dy = touchY - CANNON_Y;
  if (dy >= 0) return null;

  const length = Math.sqrt(dx * dx + dy * dy) || 1;
  return {
    x: CANNON_X,
    y: CANNON_Y,
    vx: (dx / length) * SHOT_SPEED,
    vy: (dy / length) * SHOT_SPEED,
    frame: 0,
    maxFrames: 240,
    trail: [],
  };
}

export function advanceShot(trajectory) {
  const next = { ...trajectory };
  next.x += next.vx;
  next.y += next.vy;
  next.frame += 1;

  if (next.frame % 2 === 0) {
    next.trail = [...next.trail, { x: next.x, y: next.y, id: next.frame }]
      .slice(-TRAIL_POINT_LIMIT);
  }

  if (next.x <= BALL_SIZE / 2) {
    next.x = BALL_SIZE / 2;
    next.vx = Math.abs(next.vx);
  }

  if (next.x >= width - BALL_SIZE / 2) {
    next.x = width - BALL_SIZE / 2;
    next.vx = -Math.abs(next.vx);
  }

  return next;
}

export function getShotCollision(grid, trajectory) {
  let closest = null;

  for (let row = 0; row < ROW_COUNT; row++) {
    for (let col = 0; col < COL_COUNT; col++) {
      if (!grid[row][col].exist) continue;

      const center = getCellCenter(row, col);
      const distance = Math.hypot(trajectory.x - center.x, trajectory.y - center.y);
      if (distance <= COLLISION_DISTANCE && (!closest || distance < closest.distance)) {
        closest = { row, col, distance };
      }
    }
  }

  if (closest) {
    return {
      type: 'bubble',
      x: trajectory.x,
      y: trajectory.y,
      cell: { row: closest.row, col: closest.col },
    };
  }

  if (trajectory.y <= TOP_BOUNDARY_Y) {
    return {
      type: 'ceiling',
      x: trajectory.x,
      y: TOP_BOUNDARY_Y,
      cell: null,
    };
  }

  return null;
}

export function hasShotExpired(trajectory) {
  return trajectory.frame >= trajectory.maxFrames || trajectory.y < -BALL_SIZE;
}

export { AIM_THROTTLE_MS };

function addPlacementCandidate(candidates, grid, row, col) {
  if (!canPlaceInCell(grid, row, col)) return;
  if (candidates.some((cell) => cell.row === row && cell.col === col)) return;
  candidates.push({ row, col });
}

function canPlaceInCell(grid, row, col) {
  return isInsideGrid(row, col) && !grid[row][col].exist && (row === 0 || hasNeighbor(grid, row, col));
}

function createVisitedGrid() {
  return Array.from({ length: ROW_COUNT }, () => Array(COL_COUNT).fill(false));
}

function distanceToCell(cell, x, y) {
  const center = getCellCenter(cell.row, cell.col);
  return Math.hypot(center.x - x, center.y - y);
}

function getCellFromPoint(x, y) {
  const row = clamp(Math.round((y - TOP_BOUNDARY_Y) / GRID_ITEM), 0, ROW_COUNT - 1);
  const rowLeft = GRID_LEFT + BALL_MARGIN + BALL_SIZE / 2 + (row % 2) * (GRID_ITEM / 2);
  const col = clamp(Math.round((x - rowLeft) / GRID_ITEM), 0, COL_COUNT - 1);
  return { row, col };
}

function findAnchorRow(grid) {
  for (let row = 0; row < ROW_COUNT; row++) {
    if (grid[row].some((cell) => cell.exist)) return row;
  }
  return null;
}

function isInsideGrid(row, col) {
  return row >= 0 && row < ROW_COUNT && col >= 0 && col < COL_COUNT;
}

function wouldMatchThree(grid, rowCells, row, col, color) {
  const same = (cell) => cell?.color === color;
  if (col >= 2 && same(rowCells[col - 1]) && same(rowCells[col - 2])) return true;
  if (row >= 2 && same(grid[row - 1]?.[col]) && same(grid[row - 2]?.[col])) return true;
  if (row >= 2 && col >= 2 && same(grid[row - 1]?.[col - 1]) && same(grid[row - 2]?.[col - 2])) return true;
  if (row >= 2 && col <= COL_COUNT - 3 && same(grid[row - 1]?.[col + 1]) && same(grid[row - 2]?.[col + 2])) return true;
  return false;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
