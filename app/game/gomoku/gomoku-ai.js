const BOARD_SIZE = 15;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

// 评估某个位置在某个方向上的模式
function evaluateDirection(board, row, col, dr, dc, player) {
  let count = 1;
  let openEnds = 0;

  // 正方向计数
  let r = row + dr;
  let c = col + dc;
  while (
    r >= 0 && r < BOARD_SIZE &&
    c >= 0 && c < BOARD_SIZE &&
    board[r][c] === player
  ) {
    count++;
    r += dr;
    c += dc;
  }
  if (
    r >= 0 && r < BOARD_SIZE &&
    c >= 0 && c < BOARD_SIZE &&
    board[r][c] === EMPTY
  ) {
    openEnds++;
  }

  // 反方向计数
  r = row - dr;
  c = col - dc;
  while (
    r >= 0 && r < BOARD_SIZE &&
    c >= 0 && c < BOARD_SIZE &&
    board[r][c] === player
  ) {
    count++;
    r -= dr;
    c -= dc;
  }
  if (
    r >= 0 && r < BOARD_SIZE &&
    c >= 0 && c < BOARD_SIZE &&
    board[r][c] === EMPTY
  ) {
    openEnds++;
  }

  return { count, openEnds };
}

function patternScore(count, openEnds) {
  if (count >= 5) return 1000000;
  if (count === 4) {
    if (openEnds === 2) return 100000;  // 活四
    if (openEnds === 1) return 10000;   // 冲四
  }
  if (count === 3) {
    if (openEnds === 2) return 10000;   // 活三
    if (openEnds === 1) return 1000;    // 眠三
  }
  if (count === 2) {
    if (openEnds === 2) return 1000;    // 活二
    if (openEnds === 1) return 100;     // 眠二
  }
  if (count === 1 && openEnds === 2) return 100; // 孤子开放两端
  return 0;
}

// 评估某个空位对指定玩家的价值
function evaluatePosition(board, row, col, player) {
  let totalScore = 0;
  for (const [dr, dc] of DIRECTIONS) {
    const { count, openEnds } = evaluateDirection(
      board, row, col, dr, dc, player,
    );
    totalScore += patternScore(count, openEnds);
  }
  return totalScore;
}

// 生成候选位置（已有棋子周围2格内的空位）
function getCandidates(board) {
  const candidateSet = new Set();
  const hasPieces = board.some((row) =>
    row.some((cell) => cell !== EMPTY),
  );

  if (!hasPieces) {
    return [[7, 7]]; // 天元
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== EMPTY) {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (
              nr >= 0 && nr < BOARD_SIZE &&
              nc >= 0 && nc < BOARD_SIZE &&
              board[nr][nc] === EMPTY
            ) {
              candidateSet.add(nr * BOARD_SIZE + nc);
            }
          }
        }
      }
    }
  }

  return Array.from(candidateSet).map((key) => [
    Math.floor(key / BOARD_SIZE),
    key % BOARD_SIZE,
  ]);
}

export function getAIMove(board) {
  const candidates = getCandidates(board);

  let bestScore = -Infinity;
  let bestMoves = [];

  for (const [r, c] of candidates) {
    // 模拟落子
    board[r][c] = WHITE;
    const attackScore = evaluatePosition(board, r, c, WHITE);
    board[r][c] = EMPTY;

    // 评估防守（假设对手在这里落子）
    board[r][c] = BLACK;
    const defenseScore = evaluatePosition(board, r, c, BLACK);
    board[r][c] = EMPTY;

    // 攻防结合，进攻权重稍高
    const score = attackScore * 1.1 + defenseScore;

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [[r, c]];
    } else if (score === bestScore) {
      bestMoves.push([r, c]);
    }
  }

  // 多个最优时随机选一个
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
