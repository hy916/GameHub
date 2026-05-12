import { DR, DC, OPPOSITE } from './constants';
import { getConnections } from './gameLogic';

// BFS 水流检测，返回连通单元格集合和是否到达终点
export function findWaterFlow(grid, gridSize, startPos, endPos) {
  const flowing = new Set();
  const startKey = `${startPos[0]},${startPos[1]}`;
  const endKey = `${endPos[0]},${endPos[1]}`;

  // 检查起点的连接状态：如果起点没有对外连接则无法流动
  const startCell = grid[startPos[0]][startPos[1]];
  const startConns = getConnections(startCell.base, startCell.rotation);
  const hasOutgoing = startConns.some(Boolean);
  if (!hasOutgoing) return { flowing, reachesEnd: false };

  const queue = [[startPos[0], startPos[1]]];
  flowing.add(startKey);

  let head = 0;
  while (head < queue.length) {
    const [r, c] = queue[head++];
    const cell = grid[r][c];
    const conns = getConnections(cell.base, cell.rotation);

    for (let d = 0; d < 4; d++) {
      if (!conns[d]) continue;

      const nr = r + DR[d];
      const nc = c + DC[d];
      const nKey = `${nr},${nc}`;

      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
      if (flowing.has(nKey)) continue;

      const neighbor = grid[nr][nc];
      const nConns = getConnections(neighbor.base, neighbor.rotation);
      if (nConns[OPPOSITE[d]]) {
        flowing.add(nKey);
        queue.push([nr, nc]);
      }
    }
  }

  return { flowing, reachesEnd: flowing.has(endKey) };
}
