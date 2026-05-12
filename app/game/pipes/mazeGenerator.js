import { DR, DC, OPPOSITE } from './constants';
import { getConnections } from './gameLogic';

// 根据需要的方向找到匹配的管道类型和旋转
function pipeFromDirections(dirs) {
  const count = dirs.filter(Boolean).length;

  if (count === 4) return { base: 'CROSS', rotation: 0 };

  if (count === 2) {
    // 检查是否是对向
    if (dirs[0] && dirs[2]) return { base: 'STRAIGHT', rotation: 1 };
    if (dirs[1] && dirs[3]) return { base: 'STRAIGHT', rotation: 0 };

    // 相邻：匹配弯管
    for (let r = 0; r < 4; r++) {
      const conns = getConnections('CORNER', r);
      if (conns.every((v, i) => v === dirs[i])) return { base: 'CORNER', rotation: r };
    }
  }

  if (count === 3) {
    for (let r = 0; r < 4; r++) {
      const conns = getConnections('T_JUNCTION', r);
      if (conns.every((v, i) => v === dirs[i])) return { base: 'T_JUNCTION', rotation: r };
    }
  }

  // 回退
  return randomPipe();
}

// 生成随机管道（用于非路径单元格）
function randomPipe() {
  const types = ['STRAIGHT', 'CORNER', 'T_JUNCTION'];
  const weights = [0.35, 0.45, 0.20];
  const r = Math.random();
  let acc = 0;
  let base = types[0];
  for (let i = 0; i < types.length; i++) {
    acc += weights[i];
    if (r <= acc) { base = types[i]; break; }
  }
  return { base, rotation: Math.floor(Math.random() * 4) };
}

// DFS 寻找从起点到终点的随机路径
function dfsPath(startPos, endPos, size) {
  const startKey = `${startPos[0]},${startPos[1]}`;
  const endKey = `${endPos[0]},${endPos[1]}`;
  const parent = new Map();
  const visited = new Set();
  const stack = [[startPos[0], startPos[1]]];

  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1];
    const key = `${r},${c}`;

    if (!visited.has(key)) {
      visited.add(key);
      if (key === endKey) break;
    }

    const neighbors = [];
    for (let d = 0; d < 4; d++) {
      const nr = r + DR[d];
      const nc = c + DC[d];
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited.has(`${nr},${nc}`)) {
        neighbors.push([nr, nc, d]);
      }
    }

    if (neighbors.length > 0) {
      const [nr, nc] = neighbors[Math.floor(Math.random() * neighbors.length)];
      parent.set(`${nr},${nc}`, key);
      stack.push([nr, nc]);
    } else {
      stack.pop();
    }
  }

  // 从 parent map 重构路径
  const path = [];
  let key = endKey;
  while (key) {
    const [r, c] = key.split(',').map(Number);
    path.unshift([r, c]);
    key = parent.get(key);
  }

  return path;
}

// 生成可解谜题
export function generatePuzzle(size) {
  const grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );

  const startPos = [0, 0];
  const endPos = [size - 1, size - 1];

  // 1. DFS 寻找从起点到终点的路径
  const path = dfsPath(startPos, endPos, size);

  // 2. 沿路径放置管道
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    const dirs = [0, 0, 0, 0];

    // 确定来向
    let inDir = -1;
    if (i > 0) {
      const [pr, pc] = path[i - 1];
      for (let d = 0; d < 4; d++) {
        if (pr + DR[d] === r && pc + DC[d] === c) {
          dirs[d] = 1;
          inDir = d;
        }
      }
    }

    // 确定去向
    let outDir = -1;
    if (i < path.length - 1) {
      const [nr, nc] = path[i + 1];
      for (let d = 0; d < 4; d++) {
        if (nr === r + DR[d] && nc === c + DC[d]) {
          dirs[d] = 1;
          outDir = d;
        }
      }
    }

    // 起点：单一出口方向
    if (r === startPos[0] && c === startPos[1]) {
      const rotation = outDir >= 0 ? (outDir + 3) % 4 : 0;
      grid[r][c] = { base: 'START', rotation };
    }
    // 终点：单一入口方向
    else if (r === endPos[0] && c === endPos[1]) {
      const connDir = inDir >= 0 ? OPPOSITE[inDir] : 3;
      const rotation = (connDir + 1) % 4;
      grid[r][c] = { base: 'END', rotation };
    }
    // 普通路径管道
    else {
      grid[r][c] = pipeFromDirections(dirs);
    }
  }

  // 3. 填充剩余空白格
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === null) {
        grid[r][c] = randomPipe();
      }
    }
  }

  // 4. 随机旋转所有可旋转管道（起点和终点保持正确方向）
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const cell = grid[r][c];
      if (cell.base !== 'START' && cell.base !== 'END') {
        cell.rotation = Math.floor(Math.random() * 4);
      }
    }
  }

  return { grid, startPos, endPos };
}
