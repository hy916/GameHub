const ROWS = 10;
const COLS = 9;

const RED = 1;
const BLACK = 2;

const KING = "king";
const ADVISOR = "advisor";
const ELEPHANT = "elephant";
const HORSE = "horse";
const ROOK = "rook";
const CANNON = "cannon";
const PAWN = "pawn";

const PIECE_VALUES = {
  [KING]: 10000,
  [ROOK]: 600,
  [CANNON]: 300,
  [HORSE]: 300,
  [ELEPHANT]: 120,
  [ADVISOR]: 120,
  [PAWN]: 70,
};

function inPalace(r, c, side) {
  if (c < 3 || c > 5) return false;
  if (side === RED) return r >= 7 && r <= 9;
  return r >= 0 && r <= 2;
}

function inOwnHalf(r, side) {
  if (side === RED) return r >= 5;
  return r <= 4;
}

function kingFacing(board) {
  let redKing = null,
    blackKing = null;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.type === KING) {
        if (p.side === RED) redKing = { r, c };
        else blackKing = { r, c };
      }
    }
  }
  if (!redKing || !blackKing) return false;
  if (redKing.c !== blackKing.c) return false;
  for (
    let r = Math.min(redKing.r, blackKing.r) + 1;
    r < Math.max(redKing.r, blackKing.r);
    r++
  ) {
    if (board[r][redKing.c]) return false;
  }
  return true;
}

function getMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, type } = piece;
  const moves = [];

  const addIf = (tr, tc) => {
    if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) return;
    const target = board[tr][tc];
    if (target && target.side === side) return;
    moves.push([tr, tc]);
  };

  const slideMoves = (drs, dcs) => {
    for (let i = 0; i < drs.length; i++) {
      for (let step = 1; step < 10; step++) {
        const tr = r + drs[i] * step;
        const tc = c + dcs[i] * step;
        if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) break;
        const target = board[tr][tc];
        if (target) {
          if (target.side !== side) moves.push([tr, tc]);
          break;
        }
        moves.push([tr, tc]);
      }
    }
  };

  switch (type) {
    case KING: {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of dirs) {
        const tr = r + dr, tc = c + dc;
        if (inPalace(tr, tc, side)) addIf(tr, tc);
      }
      break;
    }
    case ADVISOR: {
      const dirs = [[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const [dr, dc] of dirs) {
        const tr = r + dr, tc = c + dc;
        if (inPalace(tr, tc, side)) addIf(tr, tc);
      }
      break;
    }
    case ELEPHANT: {
      const dirs = [[2,2],[2,-2],[-2,2],[-2,-2]];
      const blocks = [[1,1],[1,-1],[-1,1],[-1,-1]];
      for (let i = 0; i < 4; i++) {
        const tr = r + dirs[i][0], tc = c + dirs[i][1];
        const br = r + blocks[i][0], bc = c + blocks[i][1];
        if (
          tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS &&
          br >= 0 && br < ROWS && bc >= 0 && bc < COLS &&
          !board[br][bc] && inOwnHalf(tr, side)
        ) {
          addIf(tr, tc);
        }
      }
      break;
    }
    case HORSE: {
      const jumps = [
        [-2,-1,-1,0],[-2,1,-1,0],[2,-1,1,0],[2,1,1,0],
        [-1,-2,0,-1],[-1,2,0,1],[1,-2,0,-1],[1,2,0,1],
      ];
      for (const [dr, dc, br, bc] of jumps) {
        const tr = r + dr, tc = c + dc;
        const legR = r + br, legC = c + bc;
        if (legR < 0 || legR >= ROWS || legC < 0 || legC >= COLS) continue;
        if (!board[legR][legC]) addIf(tr, tc);
      }
      break;
    }
    case ROOK:
      slideMoves([0,0,1,-1],[1,-1,0,0]);
      break;
    case CANNON: {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of dirs) {
        for (let step = 1; step < 10; step++) {
          const tr = r + dr * step, tc = c + dc * step;
          if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) break;
          if (!board[tr][tc]) { moves.push([tr, tc]); continue; }
          for (let s2 = step + 1; s2 < 10; s2++) {
            const tr2 = r + dr * s2, tc2 = c + dc * s2;
            if (tr2 < 0 || tr2 >= ROWS || tc2 < 0 || tc2 >= COLS) break;
            if (board[tr2][tc2]) {
              if (board[tr2][tc2].side !== side) moves.push([tr2, tc2]);
              break;
            }
          }
          break;
        }
      }
      break;
    }
    case PAWN: {
      const forward = side === RED ? -1 : 1;
      addIf(r + forward, c);
      if (!inOwnHalf(r, side)) {
        addIf(r, c - 1);
        addIf(r, c + 1);
      }
      break;
    }
  }
  return moves;
}

function isInCheck(board, side) {
  let kingR = -1, kingC = -1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === KING) {
        kingR = r; kingC = c;
      }
    }
  }
  const opp = side === RED ? BLACK : RED;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === opp) {
        const mvs = getMoves(board, r, c);
        if (mvs.some(([tr, tc]) => tr === kingR && tc === kingC)) return true;
      }
    }
  }
  return false;
}

function getValidMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const raw = getMoves(board, r, c);
  return raw.filter(([tr, tc]) => {
    const nb = board.map((row) => [...row]);
    nb[tr][tc] = nb[r][c];
    nb[r][c] = null;
    if (kingFacing(nb)) return false;
    return !isInCheck(nb, piece.side);
  });
}

function evaluate(board) {
  let score = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p.type] || 0;
      if (p.side === BLACK) {
        score += val;
        // Pawn advancement bonus
        if (p.type === PAWN) score += Math.floor(r / 2) * 20;
      } else {
        score -= val;
        if (p.type === PAWN) score -= Math.floor((9 - r) / 2) * 20;
      }
    }
  }
  // Bonus for checking opponent
  if (isInCheck(board, RED)) score += 50;
  if (isInCheck(board, BLACK)) score -= 50;
  return score;
}

export function getAIMove(board) {
  const side = BLACK;
  let bestScore = -Infinity;
  let bestMoves = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      const moves = getValidMoves(board, r, c);
      for (const [tr, tc] of moves) {
        const nb = board.map((row) => [...row]);
        const captureVal = nb[tr][tc] ? (PIECE_VALUES[nb[tr][tc].type] || 0) : 0;
        nb[tr][tc] = nb[r][c];
        nb[r][c] = null;
        const score = evaluate(nb) + captureVal * 2;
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
