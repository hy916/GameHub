import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLan } from '../../../contexts/LanContext';
import { backWithoutExitConfirm } from '../../../hooks/useExitConfirm';
import { COLORS, sharedStyles } from '../../../constants/gameStyles';
import { addGameReward } from '../../../utils/storage';
import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import LanRoomModal from "../../../components/game/LanRoomModal";
import ScaledGameBoard, {
  useGameBoardScale,
} from "../../../components/game/ScaledGameBoard";

const { width } = Dimensions.get('window');
const MIN_TOUCH = width >= 768 ? 64 : 48;
const SIZE = 8;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / SIZE);
const BOARD_PX = CELL * SIZE;

const WHITE = 'white';
const BLACK = 'black';
const MODE = { LOCAL: 'local', AI: 'ai', ONLINE: 'online' };

// Piece unicode symbols
const PIECE_SYM = {
  [WHITE]: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  [BLACK]: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

function initBoard() {
  const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const back = [BLACK, WHITE];
  back.forEach((side, idx) => {
    const r0 = idx === 0 ? 0 : 7;
    const pr = idx === 0 ? 1 : 6;
    b[r0][0] = { side, type: 'R' }; b[r0][7] = { side, type: 'R' };
    b[r0][1] = { side, type: 'N' }; b[r0][6] = { side, type: 'N' };
    b[r0][2] = { side, type: 'B' }; b[r0][5] = { side, type: 'B' };
    b[r0][3] = { side, type: 'Q' }; b[r0][4] = { side, type: 'K' };
    for (let c = 0; c < 8; c++) b[pr][c] = { side, type: 'P' };
  });
  return b;
}

function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function cloneBoard(b) {
  return b.map(r => r.map(p => p ? { ...p } : null));
}

function findKing(board, side) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'K') return [r, c];
    }
  return null;
}

function isAttacked(board, r, c, bySide) {
  // Check if position (r,c) is attacked by bySide
  for (let sr = 0; sr < SIZE; sr++) {
    for (let sc = 0; sc < SIZE; sc++) {
      const p = board[sr][sc];
      if (!p || p.side !== bySide) continue;
      const raw = getRawMoves(board, sr, sc, false);
      if (raw.some(([tr, tc]) => tr === r && tc === c)) return true;
    }
  }
  return false;
}

function isInCheck(board, side) {
  const king = findKing(board, side);
  if (!king) return true;
  return isAttacked(board, king[0], king[1], side === WHITE ? BLACK : WHITE);
}

function getRawMoves(board, r, c, skipKingCheck) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, type } = piece;
  const moves = [];

  const addIfEmptyOrCap = (tr, tc) => {
    if (!inBounds(tr, tc)) return false;
    const t = board[tr][tc];
    if (t && t.side === side) return false;
    moves.push([tr, tc]);
    return !t; // return true if can continue (empty)
  };

  const slide = (drs, dcs) => {
    for (let i = 0; i < drs.length; i++) {
      for (let step = 1; step < 8; step++) {
        if (!addIfEmptyOrCap(r + drs[i] * step, c + dcs[i] * step)) break;
      }
    }
  };

  switch (type) {
    case 'P': {
      const dir = side === WHITE ? -1 : 1;
      const startRow = side === WHITE ? 6 : 1;
      // Forward
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push([r + dir, c]);
        if (r === startRow && !board[r + dir * 2][c]) moves.push([r + dir * 2, c]);
      }
      // Captures
      for (const dc of [-1, 1]) {
        const tr = r + dir, tc = c + dc;
        if (inBounds(tr, tc) && board[tr][tc] && board[tr][tc].side !== side) {
          moves.push([tr, tc]);
        }
      }
      // En passant skipped for simplicity
      break;
    }
    case 'N': {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) addIfEmptyOrCap(r + dr, c + dc);
      break;
    }
    case 'B':
      slide([1,1,-1,-1], [1,-1,1,-1]);
      break;
    case 'R':
      slide([0,0,1,-1], [1,-1,0,0]);
      break;
    case 'Q':
      slide([1,1,-1,-1,0,0,1,-1], [1,-1,1,-1,1,-1,0,0]);
      break;
    case 'K': {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const [dr, dc] of dirs) addIfEmptyOrCap(r + dr, c + dc);
      // Castling simplified: skip
      break;
    }
  }
  return moves;
}

function getValidMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const raw = getRawMoves(board, r, c);
  return raw.filter(([tr, tc]) => {
    const nb = cloneBoard(board);
    nb[tr][tc] = nb[r][c];
    nb[r][c] = null;
    return !isInCheck(nb, piece.side);
  });
}

function hasAnyValidMoves(board, side) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (p && p.side === side && getValidMoves(board, r, c).length > 0) return true;
    }
  return false;
}

function getPromotionChoice(r, turn) {
  // Auto-promote pawn at end of board to queen
  if (turn === WHITE && r === 0) return 'Q';
  if (turn === BLACK && r === 7) return 'Q';
  return null;
}

function opposite(side) {
  return side === WHITE ? BLACK : WHITE;
}

function onlineColorToSide(color) {
  return color === 'black' ? WHITE : BLACK;
}

function sideToOnlineColor(side) {
  return side === WHITE ? 'black' : 'white';
}

function getAllValidMoves(board, side) {
  const result = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (!p || p.side !== side) continue;
      for (const [toRow, toCol] of getValidMoves(board, r, c)) {
        result.push({ fromRow: r, fromCol: c, toRow, toCol });
      }
    }
  }
  return result;
}

const PIECE_VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

function evaluateBoard(board, aiSide) {
  let score = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const centerBonus = (3.5 - Math.abs(3.5 - r)) + (3.5 - Math.abs(3.5 - c));
      const value = PIECE_VALUE[piece.type] + centerBonus * 4;
      score += piece.side === aiSide ? value : -value;
    }
  }
  return score;
}

function applyMoveToBoard(board, move, side) {
  const nb = cloneBoard(board);
  const piece = nb[move.fromRow][move.fromCol];
  if (!piece || piece.side !== side) return null;
  nb[move.toRow][move.toCol] = piece;
  nb[move.fromRow][move.fromCol] = null;

  if (piece.type === 'P') {
    const promo = getPromotionChoice(move.toRow, side);
    if (promo) nb[move.toRow][move.toCol] = { side, type: promo };
  }

  const next = opposite(side);
  const check = isInCheck(nb, next);
  const hasMoves = hasAnyValidMoves(nb, next);
  return {
    board: nb,
    next,
    check,
    winner: hasMoves ? null : (check ? side : 'draw'),
  };
}

function chooseAIMove(board, side) {
  const moves = getAllValidMoves(board, side);
  if (!moves.length) return null;

  let best = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const applied = applyMoveToBoard(board, move, side);
    if (!applied) continue;
    let score = evaluateBoard(applied.board, side);
    if (applied.winner === side) score += 100000;
    if (applied.check) score += 40;
    score += Math.random() * 8;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

export default function ChessGame() {
  const boardScale = useGameBoardScale(BOARD_PX, BOARD_PX, {
    reservedHeight: 220,
    horizontalPadding: 24,
    minScale: 0.35,
  });
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(WHITE);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [inCheck, setInCheck] = useState(false);
  const rewardGivenRef = useRef(false);
  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: oppRestart,
    restartSent,
    joinGame,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useLan();

  const moveSoundRef = useRef(null);
  const launchHandledRef = useRef(false);
  const captureSoundRef = useRef(null);

  useEffect(() => {
    const loadSounds = async () => {
      try {
        const { sound: moveSound } = await Audio.Sound.createAsync(
          require('../../../assets/audio/xqluozi.mp3'),
        );
        moveSoundRef.current = moveSound;
        const { sound: captureSound } = await Audio.Sound.createAsync(
          require('../../../assets/audio/xqchizi.mp3'),
        );
        captureSoundRef.current = captureSound;
      } catch {
        // ignore audio loading errors
      }
    };
    loadSounds();
    return () => {
      if (moveSoundRef.current) moveSoundRef.current.unloadAsync();
      if (captureSoundRef.current) captureSoundRef.current.unloadAsync();
    };
  }, []);

  const boardRef = useRef(board);
  const turnRef = useRef(turn);
  const winnerRef = useRef(winner);
  const gameModeRef = useRef(gameMode);
  const myColorRef = useRef(myColor);
  boardRef.current = board;
  turnRef.current = turn;
  winnerRef.current = winner;
  gameModeRef.current = gameMode;
  myColorRef.current = myColor;

  const mySide = onlineColorToSide(myColor);
  const isMyOnlineTurn = gameMode === MODE.ONLINE && onlineStatus === 'playing' && turn === mySide;
  const canAct = !winner && (
    gameMode === MODE.LOCAL ||
    (gameMode === MODE.AI && turn === WHITE) ||
    isMyOnlineTurn
  );

  const commitMove = useCallback((move, options = {}) => {
    const side = options.side || turnRef.current;
    const curBoard = boardRef.current;
    const isCapture = curBoard[move.toRow] && curBoard[move.toRow][move.toCol] !== null;
    const applied = applyMoveToBoard(curBoard, move, side);
    if (!applied) return false;

    if (isCapture) {
      captureSoundRef.current?.replayAsync();
    } else {
      moveSoundRef.current?.replayAsync();
    }

    setBoard(applied.board);
    setSelected(null);
    setMoves([]);
    setInCheck(applied.check);

    if (applied.winner) {
      setWinner(applied.winner);
    } else {
      setTurn(applied.next);
    }

    if (options.sendOnline) {
      sendMsg({
        type: 'move',
        ...move,
        side: sideToOnlineColor(side),
        winner: applied.winner === 'draw' ? 'draw' : applied.winner ? sideToOnlineColor(applied.winner) : null,
        win: !!applied.winner && applied.winner !== 'draw',
        check: applied.check,
      });
    }

    return true;
  }, [sendMsg]);

  const selectPiece = useCallback((r, c) => {
    if (!canAct) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const p = boardRef.current[r][c];

    if (selected) {
      if (moves.some(([mr, mc]) => mr === r && mc === c)) {
        commitMove({
          fromRow: selected[0],
          fromCol: selected[1],
          toRow: r,
          toCol: c,
        }, { sendOnline: gameModeRef.current === MODE.ONLINE });
        return;
      }

      if (p && p.side === turnRef.current) {
        setSelected([r, c]);
        setMoves(getValidMoves(boardRef.current, r, c));
        return;
      }
      setSelected(null);
      setMoves([]);
    } else if (p && p.side === turnRef.current) {
      setSelected([r, c]);
      setMoves(getValidMoves(boardRef.current, r, c));
    }
  }, [canAct, selected, moves, commitMove]);

  // 发放奖励
  useEffect(() => {
    if (!winner || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const isLose =
      (gameModeRef.current === MODE.AI && winner === BLACK) ||
      (gameModeRef.current === MODE.ONLINE && mySide && winner !== mySide);
    const coins = winner === 'draw' ? 5 : isLose ? 5 : 10;
    const exp = winner === 'draw' ? 5 : isLose ? 5 : 10;
    addGameReward({ coins, exp }).catch(() => {});
  }, [winner]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(initBoard());
    setTurn(WHITE);
    setSelected(null);
    setMoves([]);
    setWinner(null);
    setInCheck(false);
  }, []);

  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== BLACK) return;
    const timer = setTimeout(() => {
      const move = chooseAIMove(boardRef.current, BLACK);
      if (move) commitMove(move, { side: BLACK });
    }, 450);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner, commitMove]);

  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); restart(); backWithoutExitConfirm(); } },
      ]);
    }
  }, [gameMode, leaveGame, opponentLeft, restart]);

  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (oppRestart) {
      acceptRestart();
      restart();
    } else if (!restartSent) {
      offerRestart();
    }
  }, [acceptRestart, gameMode, offerRestart, oppRestart, restart, restartSent]);

  const enterOnline = useCallback(() => {
    if (onlineStatus === 'idle') {
      setShowLanModal(true);
      return;
    }
    if (onlineStatus === 'playing') {
      alert('当前已有对局进行中');
      return;
    }

    setGameMode(MODE.ONLINE);
    joinGame('chess', {
      onMove: (data) => {
        const side = onlineColorToSide(data.side);
        const ok = commitMove({
          fromRow: data.fromRow,
          fromCol: data.fromCol,
          toRow: data.toRow,
          toCol: data.toCol,
        }, { side });
        if (!ok) return;
        if (data.win) {
          setWinner(myColorRef.current === 'black' ? BLACK : WHITE);
          return;
        }
        if (data.winner) setWinner(data.winner === 'draw' ? 'draw' : onlineColorToSide(data.winner));
        if (typeof data.check === 'boolean') setInCheck(data.check);
      },
      onGameStart: () => restart(),
    });
  }, [commitMove, joinGame, onlineStatus, restart]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const handleBack = useCallback(() => {
    if (gameModeRef.current === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); backWithoutExitConfirm(); } },
      ]);
      return;
    }
    router.back();
  }, [leaveGame]);

  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);
  const sideName = (s) => s === WHITE ? '白方' : '黑方';

  // Auto-start with LOCAL mode when no params (detail page handles mode selection)
  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
      restart();
    }
  }, [gameMode, restart]);

  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <GameHeader title="国际象棋" onBack={() => router.back()} />
        <View style={s.waitWrap}>
          <ActivityIndicator size="large" color="#42a5f5" />
          <Text style={s.waitText}>正在匹配对手...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <GameHeader
        title={`国际象棋${gameMode === MODE.ONLINE ? ' · 局域网' : gameMode === MODE.AI ? ' · AI' : ''}`}
        onBack={handleBack}
        onRestart={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
        restartDisabled={gameMode === MODE.ONLINE && restartSent && !oppRestart}
      />

      <View style={s.status}>
        {winner ? (
          <Text style={s.winText}>
            {winner === 'draw' ? '平局！' : `${sideName(winner)} 获胜！`}
          </Text>
        ) : (
          <Text style={s.turnText}>
            {gameMode === MODE.ONLINE
              ? `${isMyOnlineTurn ? '轮到你' : '等待对手'}（你执${sideName(mySide)}）`
              : gameMode === MODE.AI && turn === BLACK
                ? 'AI 思考中...'
                : `当前：${sideName(turn)}`}
            {inCheck ? ' (将军!)' : ''}
          </Text>
        )}
      </View>

      <ScrollView horizontal contentContainerStyle={s.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={s.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={s.boardWrap}>
            <ScaledGameBoard width={BOARD_PX} height={BOARD_PX} scale={boardScale}>
              <View style={s.board}>
                {/* Grid cells */}
                {Array.from({ length: SIZE }, (_, r) =>
                  Array.from({ length: SIZE }, (_, c) => {
                    const isLight = (r + c) % 2 === 0;
                    const isSel = selected && selected[0] === r && selected[1] === c;
                    const mv = isMove(r, c);
                    return (
                      <TouchableOpacity
                        key={`cell-${r}-${c}`}
                        style={[s.cell, {
                          left: c * CELL, top: r * CELL,
                          width: Math.max(CELL, MIN_TOUCH), height: Math.max(CELL, MIN_TOUCH),
                          backgroundColor: isSel ? '#ffe082' : mv ? 'rgba(66,165,245,0.3)' : isLight ? '#f0d9b5' : '#b58863',
                        }]}
                        onPress={() => selectPiece(r, c)}
                        activeOpacity={0.7}
                      >
                        {mv && !board[r][c] && <View style={s.moveDot} />}
                        {mv && board[r][c] && <View style={s.captureRing} />}
                      </TouchableOpacity>
                    );
                  })
                )}

                {/* Pieces */}
                {board.map((row, ri) =>
                  row.map((piece, ci) => {
                    if (!piece) return null;
                    return (
                      <View
                        key={`p-${ri}-${ci}`}
                        style={[s.pieceWrap, {
                          left: ci * CELL, top: ri * CELL,
                          width: CELL, height: CELL,
                        }]}
                        pointerEvents="none"
                      >
                        <Text style={[s.pieceText, {
                          color: piece.side === WHITE ? '#fff' : '#212121',
                        }]}>
                          {PIECE_SYM[piece.side][piece.type]}
                        </Text>
                      </View>
                    );
                  })
                )}
              </View>
            </ScaledGameBoard>
          </View>
        </ScrollView>
      </ScrollView>

      <GameResultOverlay
        visible={!!winner}
        onClose={() => setWinner(null)}
        result={
          winner === 'draw'
            ? 'draw'
            : (gameMode === MODE.AI && winner === BLACK) ||
                (gameMode === MODE.ONLINE && mySide && winner !== mySide)
              ? 'lose'
              : 'win'
        }
        title={winner === 'draw' ? '平局！' : winner ? `${sideName(winner)} 获胜！` : ''}
        reward={{
          coins:
            winner === 'draw'
              ? 5
              : (gameMode === MODE.AI && winner === BLACK) ||
                  (gameMode === MODE.ONLINE && mySide && winner !== mySide)
                ? 5
                : 10,
          exp:
            winner === 'draw'
              ? 5
              : (gameMode === MODE.AI && winner === BLACK) ||
                  (gameMode === MODE.ONLINE && mySide && winner !== mySide)
                ? 5
                : 10,
        }}
        subtitle={winner === 'draw' ? '逼和 (Stalemate)' : winner ? '将杀 (Checkmate)' : ''}
        primaryLabel={gameMode === MODE.ONLINE ? (oppRestart ? '同意重新开始' : restartSent ? '已发送' : '重新开始') : '再来一局'}
        onPrimaryPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
        secondaryLabel="返回首页"
        onSecondaryPress={handleBack}
      />

      <LanRoomModal
        visible={showLanModal}
        onClose={() => setShowLanModal(false)}
        onConnected={() => enterOnline()}
      />

    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: sharedStyles.container,
  actionRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 4 },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  status: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#d7def6' },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: 8 },
  board: {
    width: BOARD_PX, height: BOARD_PX,
    borderRadius: 4, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 12, elevation: 6,
    position: 'relative',
  },
  cell: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  moveDot: { width: CELL * 0.25, height: CELL * 0.25, borderRadius: CELL * 0.125, backgroundColor: 'rgba(66,165,245,0.6)' },
  captureRing: {
    position: 'absolute', width: CELL * 0.85, height: CELL * 0.85,
    borderRadius: CELL * 0.425, borderWidth: 3, borderColor: 'rgba(66,165,245,0.6)',
  },
  pieceWrap: {
    position: 'absolute', justifyContent: 'center', alignItems: 'center',
    zIndex: 2,
  },
  pieceText: {
    fontSize: CELL * 0.6, textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2,
  },
  waitWrap: sharedStyles.waitingContainer,
  waitText: sharedStyles.waitingText,
});
