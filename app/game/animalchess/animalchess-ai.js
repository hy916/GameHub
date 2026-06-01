const ROWS = 9;
const COLS = 7;
const RED = 1;
const BLUE = 2;

const RANK = { 鼠: 0, 猫: 1, 狗: 2, 狼: 3, 豹: 4, 虎: 5, 狮: 6, 象: 7 };
const PIECE_VALUE = {
  鼠: 120,
  猫: 180,
  狗: 220,
  狼: 260,
  豹: 320,
  虎: 420,
  狮: 460,
  象: 520,
};

const RED_DEN = [8, 3];
const BLUE_DEN = [0, 3];
const RED_TRAPS = [
  [8, 2],
  [8, 4],
  [7, 3],
];
const BLUE_TRAPS = [
  [0, 2],
  [0, 4],
  [1, 3],
];

const WATER = new Set();
for (let r = 3; r <= 5; r++) {
  for (let c = 1; c <= 5; c++) {
    if (c !== 3) WATER.add(`${r},${c}`);
  }
}

function isWater(r, c) {
  return WATER.has(`${r},${c}`);
}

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

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function opponentOf(side) {
  return side === RED ? BLUE : RED;
}

function canBeat(atk, def) {
  if (!Object.prototype.hasOwnProperty.call(RANK, atk)) return false;
  if (!Object.prototype.hasOwnProperty.call(RANK, def)) return false;
  if (atk === "鼠" && def === "象") return true;
  if (atk === "象" && def === "鼠") return false;
  return RANK[atk] >= RANK[def];
}

function addMove(moves, seen, r, c) {
  const key = `${r},${c}`;
  if (!seen.has(key)) {
    seen.add(key);
    moves.push([r, c]);
  }
}

function canCaptureTarget(board, fromR, fromC, toR, toC) {
  const piece = board[fromR]?.[fromC];
  const target = board[toR]?.[toC];
  if (!piece || !target || piece.side === target.side) return false;

  // 非鼠不能进入水域，因此也不能吃水里的鼠。
  if (isWater(toR, toC) && piece.animal !== "鼠") return false;

  // 目标棋子在攻击方陷阱中时，防御力归零。
  if (isTrap(toR, toC, piece.side)) return true;

  return canBeat(piece.animal, target.animal);
}

function getMoves(board, r, c) {
  const piece = board[r]?.[c];
  if (!piece) return [];

  const { side, animal } = piece;
  const moves = [];
  const seen = new Set();
  const dirs = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  for (const [dr, dc] of dirs) {
    const tr = r + dr;
    const tc = c + dc;
    if (!inBounds(tr, tc)) continue;
    if (isOwnDen(tr, tc, side)) continue;

    // 先处理水域限制，避免非鼠吃水里的鼠。
    if (isWater(tr, tc)) {
      const target = board[tr][tc];
      if (animal !== "鼠") continue;
      if (!target || canCaptureTarget(board, r, c, tr, tc))
        addMove(moves, seen, tr, tc);
      continue;
    }

    const target = board[tr][tc];
    if (target) {
      if (canCaptureTarget(board, r, c, tr, tc)) addMove(moves, seen, tr, tc);
      continue;
    }

    addMove(moves, seen, tr, tc);
  }

  if (animal === "虎" || animal === "狮") {
    // 横向跳河：仅在 3、4、5 行且从 0/3/6 列跨水跳。
    if (r >= 3 && r <= 5 && (c === 0 || c === 3 || c === 6)) {
      const horizontalTargets = c === 3 ? [0, 6] : [3];
      for (const targetC of horizontalTargets) {
        const minC = Math.min(c, targetC);
        const maxC = Math.max(c, targetC);
        let blocked = false;
        for (let mc = minC + 1; mc < maxC; mc++) {
          if (!isWater(r, mc) || board[r][mc]) {
            blocked = true;
            break;
          }
        }
        if (blocked || isOwnDen(r, targetC, side)) continue;
        const tgt = board[r][targetC];
        if (!tgt || canCaptureTarget(board, r, c, r, targetC))
          addMove(moves, seen, r, targetC);
      }
    }

    // 纵向跳河：仅在水域列 1/2/4/5，从 2 行跳到 6 行，或反向。
    if ((r === 2 || r === 6) && (c === 1 || c === 2 || c === 4 || c === 5)) {
      const targetR = r === 2 ? 6 : 2;
      let blocked = false;
      const minR = Math.min(r, targetR);
      const maxR = Math.max(r, targetR);
      for (let mr = minR + 1; mr < maxR; mr++) {
        if (!isWater(mr, c) || board[mr][c]) {
          blocked = true;
          break;
        }
      }
      if (!blocked && !isOwnDen(targetR, c, side)) {
        const tgt = board[targetR][c];
        if (!tgt || canCaptureTarget(board, r, c, targetR, c))
          addMove(moves, seen, targetR, c);
      }
    }
  }

  return moves;
}

function cloneBoard(board) {
  return board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
}

function applyMove(board, move) {
  const [fromR, fromC, toR, toC] = move;
  const nb = cloneBoard(board);
  nb[toR][toC] = nb[fromR][fromC];
  nb[fromR][fromC] = null;
  return nb;
}

function getAllMoves(board, side) {
  const result = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      for (const [tr, tc] of getMoves(board, r, c)) {
        result.push([r, c, tr, tc]);
      }
    }
  }
  return result;
}

function minDistanceToDen(r, c, side) {
  const den = side === BLUE ? RED_DEN : BLUE_DEN;
  return Math.abs(r - den[0]) + Math.abs(c - den[1]);
}

function pieceCanBeCaptured(board, r, c) {
  const p = board[r]?.[c];
  if (!p) return false;
  const opponent = opponentOf(p.side);
  for (const [fromR, fromC, toR, toC] of getAllMoves(board, opponent)) {
    if (toR === r && toC === c) return true;
  }
  return false;
}

function countThreats(board, side) {
  let threats = 0;
  let captures = 0;
  for (const [fromR, fromC, toR, toC] of getAllMoves(board, side)) {
    const target = board[toR][toC];
    if (target && target.side !== side) {
      captures += PIECE_VALUE[target.animal] || 0;
    }
    if (isEnemyDen(toR, toC, side)) threats += 1;
  }
  return { threats, captures };
}

function evaluate(board) {
  let score = 0;
  let bluePieces = 0;
  let redPieces = 0;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;

      const sign = p.side === BLUE ? 1 : -1;
      const pieceValue = PIECE_VALUE[p.animal] || (RANK[p.animal] + 1) * 60;
      const enemyDenDistance = minDistanceToDen(r, c, p.side);
      const ownDenDistance = minDistanceToDen(r, c, opponentOf(p.side));
      const inOwnTrap = isTrap(r, c, p.side);
      const inEnemyTrap = isTrap(r, c, opponentOf(p.side));

      if (p.side === BLUE) bluePieces += 1;
      else redPieces += 1;

      score += sign * pieceValue;
      score += sign * (22 - enemyDenDistance) * 9;

      // 靠近己方兽穴的敌子更危险；己方棋子守家也有轻微价值。
      score += sign * Math.max(0, 10 - ownDenDistance) * 3;

      // 进入自己的陷阱危险，进入对方陷阱通常是进攻位。
      if (inOwnTrap) score -= sign * pieceValue * 0.35;
      if (inEnemyTrap) score += sign * 12;

      if (p.animal === "鼠" && isWater(r, c)) score += sign * 20;
      if ((p.animal === "虎" || p.animal === "狮") && (r === 2 || r === 6))
        score += sign * 12;
    }
  }

  const blueMobility = getAllMoves(board, BLUE).length;
  const redMobility = getAllMoves(board, RED).length;
  score += (blueMobility - redMobility) * 2;

  const bluePressure = countThreats(board, BLUE);
  const redPressure = countThreats(board, RED);
  score += bluePressure.threats * 120 - redPressure.threats * 140;
  score += bluePressure.captures * 0.08 - redPressure.captures * 0.1;

  // 棋子数差距作为轻微稳定性指标。
  score += (bluePieces - redPieces) * 18;

  return score;
}

function moveTacticalScore(board, move, side) {
  const [fromR, fromC, toR, toC] = move;
  const mover = board[fromR][fromC];
  const captured = board[toR][toC];
  let score = 0;

  if (isEnemyDen(toR, toC, side)) return 1_000_000;
  if (captured) score += (PIECE_VALUE[captured.animal] || 0) * 1.2;

  const after = applyMove(board, move);
  const movedValue = PIECE_VALUE[mover.animal] || 0;

  if (pieceCanBeCaptured(after, toR, toC)) {
    score -= movedValue * 0.95;
  }

  if (isTrap(toR, toC, side)) score -= movedValue * 0.35;
  if (isTrap(toR, toC, opponentOf(side))) score += 10;

  // 鼓励向红方兽穴推进，尤其是有明显进攻路线时。
  const beforeDist = minDistanceToDen(fromR, fromC, side);
  const afterDist = minDistanceToDen(toR, toC, side);
  score += (beforeDist - afterDist) * 18;

  return score;
}

function opponentBestReplyScore(board, side) {
  const opponent = opponentOf(side);
  const replies = getAllMoves(board, opponent);
  if (replies.length === 0) return -300;

  let best = -Infinity;
  for (const reply of replies) {
    const [, , toR, toC] = reply;
    if (isEnemyDen(toR, toC, opponent)) return 1_000_000;
    const replyScore =
      evaluate(applyMove(board, reply)) * (side === BLUE ? -1 : 1) +
      moveTacticalScore(board, reply, opponent);
    if (replyScore > best) best = replyScore;
  }
  return best;
}

export function getAIMove(board) {
  const side = BLUE;
  const legalMoves = getAllMoves(board, side);
  if (legalMoves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const move of legalMoves) {
    const [, , toR, toC] = move;

    // 有直接进兽穴的胜利走法，立即执行。
    if (isEnemyDen(toR, toC, side)) return move;

    const nb = applyMove(board, move);
    const baseScore = evaluate(nb);
    const tacticalScore = moveTacticalScore(board, move, side);
    const replyPenalty = opponentBestReplyScore(nb, side) * 0.62;
    const score = baseScore + tacticalScore - replyPenalty;

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) < 0.0001) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
