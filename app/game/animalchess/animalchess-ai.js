const ROWS = 9;
const COLS = 7;
const RED = 1;
const BLUE = 2;

const RANK = { 鼠: 0, 猫: 1, 狗: 2, 狼: 3, 豹: 4, 虎: 5, 狮: 6, 象: 7 };

const RED_DEN = [8, 3];
const BLUE_DEN = [0, 3];
const RED_TRAPS = [[8, 2],[8, 4],[7, 3]];
const BLUE_TRAPS = [[0, 2],[0, 4],[1, 3]];

const WATER = new Set();
for (let r = 3; r <= 5; r++) {
  for (let c = 1; c <= 5; c++) {
    if (c !== 3) WATER.add(`${r},${c}`);
  }
}

function isWater(r, c) { return WATER.has(`${r},${c}`); }
function isOwnDen(r, c, side) {
  const d = side === RED ? RED_DEN : BLUE_DEN;
  return d[0] === r && d[1] === c;
}
function isEnemyDen(r, c, side) {
  const d = side === RED ? BLUE_DEN : RED_DEN;
  return d[0] === r && d[1] === c;
}
function isTrap(r, c, side) {
  const traps = side === RED ? RED_TRAPS : BLUE_TRAPS;
  return traps.some(([tr, tc]) => tr === r && tc === c);
}
function inBounds(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }

function canBeat(atk, def) {
  if (atk === "鼠" && def === "象") return true;
  if (atk === "象" && def === "鼠") return false;
  return RANK[atk] >= RANK[def];
}

function getMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, animal } = piece;
  const moves = [];
  const dirs = [[0,1],[0,-1],[1,0],[-1,0]];

  for (const [dr, dc] of dirs) {
    const tr = r + dr, tc = c + dc;
    if (!inBounds(tr, tc)) continue;
    if (isOwnDen(tr, tc, side)) continue;
    const target = board[tr][tc];
    if (target) {
      if (target.side === side) continue;
      if (isTrap(tr, tc, target.side)) { moves.push([tr, tc]); continue; }
      if (canBeat(animal, target.animal)) { moves.push([tr, tc]); }
      continue;
    }
    if (isWater(tr, tc)) {
      if (animal === "鼠") moves.push([tr, tc]);
      continue;
    }
    moves.push([tr, tc]);
  }

  if (animal === "虎" || animal === "狮") {
    // Horizontal river jumps
    for (const hDir of [[0,-1],[0,1]]) {
      if (c === 0 || c === 3 || c === 6) {
        const targetC = c === 0 ? 3 : c === 3 ? (hDir[1] > 0 ? 6 : 0) : 3;
        if (targetC !== c) {
          const minC = Math.min(c, targetC), maxC = Math.max(c, targetC);
          let blocked = false;
          for (let mc = minC + 1; mc < maxC; mc++) {
            if (!isWater(r, mc) || board[r][mc]) { blocked = true; break; }
          }
          if (!blocked) {
            const tgt = board[r][targetC];
            if (!tgt) moves.push([r, targetC]);
            else if (tgt.side !== side && (isTrap(r, targetC, tgt.side) || canBeat(animal, tgt.animal)))
              moves.push([r, targetC]);
          }
        }
      }
    }
    // Vertical river jumps
    for (const vDir of [[-1,0],[1,0]]) {
      if (c === 1 || c === 2 || c === 4 || c === 5) {
        const targetR = vDir[0] < 0 ? 2 : 6;
        if (targetR >= 0 && targetR < ROWS) {
          let blocked = false;
          const minR = Math.min(r, targetR), maxR = Math.max(r, targetR);
          for (let mr = minR + 1; mr < maxR; mr++) {
            if (!isWater(mr, c) || board[mr][c]) { blocked = true; break; }
          }
          if (!blocked) {
            const tgt = board[targetR][c];
            if (!tgt) moves.push([targetR, c]);
            else if (tgt.side !== side && (isTrap(targetR, c, tgt.side) || canBeat(animal, tgt.animal)))
              moves.push([targetR, c]);
          }
        }
      }
    }
  }
  return moves;
}

function evaluate(board) {
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      const rankVal = RANK[p.animal] + 1;
      if (p.side === BLUE) {
        score += rankVal * 10;
        // Bonus for proximity to enemy den (RED den at [8,3])
        const denDist = Math.abs(r - RED_DEN[0]) + Math.abs(c - RED_DEN[1]);
        score += (18 - denDist) * 2;
        // Penalty for being in own trap
        if (isTrap(r, c, BLUE)) score -= rankVal * 5;
        // Mouse in water is safe
        if (p.animal === "鼠" && isWater(r, c)) score += 5;
      } else {
        score -= rankVal * 10;
        // Enemy close to BLUE den is dangerous
        const denDist = Math.abs(r - BLUE_DEN[0]) + Math.abs(c - BLUE_DEN[1]);
        score -= (18 - denDist) * 2;
        if (isTrap(r, c, RED)) score += rankVal * 5;
        if (p.animal === "鼠" && isWater(r, c)) score -= 5;
      }
    }
  }
  return score;
}

export function getAIMove(board) {
  const side = BLUE;
  let bestScore = -Infinity;
  let bestMoves = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      const moves = getMoves(board, r, c);
      for (const [tr, tc] of moves) {
        // Winning move
        if (isEnemyDen(tr, tc, side)) {
          return [r, c, tr, tc];
        }
        // Simulate move
        const nb = board.map((row) => [...row]);
        nb[tr][tc] = nb[r][c];
        nb[r][c] = null;
        const score = evaluate(nb);
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [[r, c, tr, tc]];
        } else if (score === bestScore) {
          bestMoves.push([r, c, tr, tc]);
        }
      }
    }
  }

  if (bestMoves.length === 0) return null;
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
