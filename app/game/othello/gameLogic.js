import {
  BLACK,
  BOARD_SIZE,
  DIRECTIONS,
  DRAW,
  EMPTY,
  WHITE,
} from './constants';

export function createInitialBoard() {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
  board[3][3] = WHITE;
  board[3][4] = BLACK;
  board[4][3] = BLACK;
  board[4][4] = WHITE;
  return board;
}

export function createNewGame() {
  const board = createInitialBoard();
  return {
    board,
    turn: BLACK,
    validMoves: getValidMoves(board, BLACK),
    winner: null,
    skippedPlayer: null,
    lastMove: null,
  };
}

export function createGameFromBoard(board, turn = BLACK) {
  const validMoves = getValidMoves(board, turn);
  if (validMoves.length > 0) {
    return {
      board,
      turn,
      validMoves,
      winner: null,
      skippedPlayer: null,
      lastMove: null,
    };
  }

  return {
    ...advanceTurn(board, turn),
    lastMove: null,
  };
}

export function getOpponent(player) {
  return player === BLACK ? WHITE : BLACK;
}

export function getFlipsForMove(board, row, col, player) {
  if (!isInsideBoard(row, col) || board[row][col] !== EMPTY) return [];

  const opponent = getOpponent(player);
  const flips = [];

  for (const [dr, dc] of DIRECTIONS) {
    const line = [];
    let r = row + dr;
    let c = col + dc;

    while (isInsideBoard(r, c) && board[r][c] === opponent) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }

    if (line.length > 0 && isInsideBoard(r, c) && board[r][c] === player) {
      flips.push(...line);
    }
  }

  return flips;
}

export function getValidMoves(board, player) {
  const moves = [];

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const flips = getFlipsForMove(board, row, col, player);
      if (flips.length > 0) moves.push({ row, col, flips });
    }
  }

  return moves;
}

export function applyMove(board, row, col, player) {
  const flips = getFlipsForMove(board, row, col, player);
  if (flips.length === 0) {
    return { isValid: false, board, flips: [] };
  }

  const nextBoard = cloneBoard(board);
  nextBoard[row][col] = player;

  for (const [flipRow, flipCol] of flips) {
    nextBoard[flipRow][flipCol] = player;
  }

  return {
    isValid: true,
    board: nextBoard,
    flips,
  };
}

export function playMove(game, row, col) {
  const move = applyMove(game.board, row, col, game.turn);
  if (!move.isValid) return { isValid: false, game };

  const next = advanceTurn(move.board, getOpponent(game.turn));
  return {
    isValid: true,
    flips: move.flips,
    game: {
      ...next,
      lastMove: {
        row,
        col,
        player: game.turn,
        flipped: move.flips.length,
      },
    },
  };
}

export function advanceTurn(board, preferredPlayer) {
  const preferredMoves = getValidMoves(board, preferredPlayer);
  if (preferredMoves.length > 0) {
    return {
      board,
      turn: preferredPlayer,
      validMoves: preferredMoves,
      winner: null,
      skippedPlayer: null,
    };
  }

  const opponent = getOpponent(preferredPlayer);
  const opponentMoves = getValidMoves(board, opponent);
  if (opponentMoves.length > 0) {
    return {
      board,
      turn: opponent,
      validMoves: opponentMoves,
      winner: null,
      skippedPlayer: preferredPlayer,
    };
  }

  return {
    board,
    turn: preferredPlayer,
    validMoves: [],
    winner: getWinner(board),
    skippedPlayer: null,
  };
}

export function countPieces(board) {
  let black = 0;
  let white = 0;

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      if (board[row][col] === BLACK) black += 1;
      if (board[row][col] === WHITE) white += 1;
    }
  }

  return { black, white };
}

export function isBoardFull(board) {
  return board.every((row) => row.every((cell) => cell !== EMPTY));
}

export function getWinner(board) {
  const { black, white } = countPieces(board);
  if (black > white) return BLACK;
  if (white > black) return WHITE;
  return DRAW;
}

export function isGameOver(board) {
  return (
    isBoardFull(board) ||
    (getValidMoves(board, BLACK).length === 0 && getValidMoves(board, WHITE).length === 0)
  );
}

export function isValidMove(validMoves, row, col) {
  return validMoves.some((move) => move.row === row && move.col === col);
}

export function getAIMove(board, player) {
  const moves = getValidMoves(board, player);
  if (moves.length === 0) return null;

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (const move of moves) {
    const simulated = applyMove(board, move.row, move.col, player).board;
    const score = scoreMove(simulated, move, player);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return { row: bestMove.row, col: bestMove.col };
}

function scoreMove(board, move, player) {
  const opponent = getOpponent(player);
  const opponentMoves = getValidMoves(board, opponent).length;
  const myMoves = getValidMoves(board, player).length;
  let score = move.flips.length * 10 + (myMoves - opponentMoves) * 2;

  if (isCorner(move.row, move.col)) score += 140;
  if (isEdge(move.row, move.col)) score += 18;
  if (isNearCorner(move.row, move.col) && !isCornerOwned(board, move.row, move.col, player)) score -= 45;

  return score;
}

function isCorner(row, col) {
  return (
    (row === 0 && col === 0) ||
    (row === 0 && col === BOARD_SIZE - 1) ||
    (row === BOARD_SIZE - 1 && col === 0) ||
    (row === BOARD_SIZE - 1 && col === BOARD_SIZE - 1)
  );
}

function isEdge(row, col) {
  return row === 0 || row === BOARD_SIZE - 1 || col === 0 || col === BOARD_SIZE - 1;
}

function isNearCorner(row, col) {
  const nearRows = [0, 1, BOARD_SIZE - 2, BOARD_SIZE - 1];
  const nearCols = [0, 1, BOARD_SIZE - 2, BOARD_SIZE - 1];
  return nearRows.includes(row) && nearCols.includes(col) && !isCorner(row, col);
}

function isCornerOwned(board, row, col, player) {
  const cornerRow = row < BOARD_SIZE / 2 ? 0 : BOARD_SIZE - 1;
  const cornerCol = col < BOARD_SIZE / 2 ? 0 : BOARD_SIZE - 1;
  return board[cornerRow][cornerCol] === player;
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function isInsideBoard(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}
