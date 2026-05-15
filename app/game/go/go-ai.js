const SIZE = 19;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const DIRS = [[0,1],[0,-1],[1,0],[-1,0]];

function inBounds(r, c) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }

function getGroup(board, r, c) {
  const color = board[r][c];
  if (!color) return [];
  const group = [], visited = new Set(), stack = [[r, c]];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    const key = `${cr},${cc}`;
    if (visited.has(key)) continue;
    visited.add(key);
    group.push([cr, cc]);
    for (const [dr, dc] of DIRS) {
      const nr = cr + dr, nc = cc + dc;
      if (inBounds(nr, nc) && board[nr][nc] === color) stack.push([nr, nc]);
    }
  }
  return group;
}

function getLiberties(board, group) {
  const liberties = new Set();
  for (const [r, c] of group)
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === EMPTY) liberties.add(`${nr},${nc}`);
    }
  return liberties.size;
}

function wouldBeKo(prevBoard, newBoard) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (prevBoard[r][c] !== newBoard[r][c]) return false;
  return true;
}

function isValidMove(board, r, c, color, prevBoard) {
  if (board[r][c] !== EMPTY) return false;
  const nb = board.map((row) => [...row]);
  nb[r][c] = color;
  // Check own liberties
  const ownGroup = getGroup(nb, r, c);
  if (getLiberties(nb, ownGroup) === 0) {
    // Check if move captures opponent
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && nb[nr][nc] !== EMPTY && nb[nr][nc] !== color) {
        const oppGroup = getGroup(nb, nr, nc);
        if (getLiberties(nb, oppGroup) === 0) {
          // Capture succeeds, but check ko
          for (const [gr, gc] of oppGroup) nb[gr][gc] = EMPTY;
          if (prevBoard && wouldBeKo(prevBoard, nb)) return false;
          return true;
        }
      }
    }
    return false; // suicide
  }
  // Check ko
  if (prevBoard && wouldBeKo(prevBoard, nb)) return false;
  return true;
}

function getCaptures(board, r, c, color) {
  let count = 0;
  const nb = board.map((row) => [...row]);
  nb[r][c] = color;
  for (const [dr, dc] of DIRS) {
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc) && nb[nr][nc] !== EMPTY && nb[nr][nc] !== color) {
      const oppGroup = getGroup(nb, nr, nc);
      if (getLiberties(nb, oppGroup) === 0) {
        count += oppGroup.length;
        for (const [gr, gc] of oppGroup) nb[gr][gc] = EMPTY;
      }
    }
  }
  return count;
}

// Simple evaluation: prefer center proximity, captures, and proximity to existing stones
function evaluateMove(board, r, c, color, prevBoard) {
  if (!isValidMove(board, r, c, color, prevBoard)) return -1;

  let score = 0;

  // Proximity to center (star points)
  const centerDist = Math.abs(r - 9) + Math.abs(c - 9);
  score += (19 - centerDist) * 0.5;

  // Captures are good
  const captures = getCaptures(board, r, c, color);
  score += captures * 10;

  // Proximity to own stones (connection)
  for (const [dr, dc] of DIRS) {
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc) && board[nr][nc] === color) score += 3;
  }

  // Avoid edges in early game
  if (r === 0 || r === SIZE-1 || c === 0 || c === SIZE-1) score -= 2;

  return score;
}

export function getAIMove(board, prevBoard) {
  const color = WHITE;
  let bestScore = -Infinity;
  let bestMoves = [];

  // Get candidate positions: empty spots near existing stones + some random
  const candidates = [];
  const nearStones = new Set();

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== EMPTY) {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr, nc = c + dc;
            if (inBounds(nr, nc) && board[nr][nc] === EMPTY) {
              nearStones.add(nr * SIZE + nc);
            }
          }
        }
      }
    }
  }

  if (nearStones.size === 0) {
    // First move: play near center
    return [9, 9];
  }

  for (const key of nearStones) {
    const r = Math.floor(key / SIZE), c = key % SIZE;
    const s = evaluateMove(board, r, c, color, prevBoard);
    if (s < 0) continue;
    if (s > bestScore) {
      bestScore = s;
      bestMoves = [[r, c]];
    } else if (s === bestScore) {
      bestMoves.push([r, c]);
    }
  }

  if (bestMoves.length === 0) return null; // pass
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
