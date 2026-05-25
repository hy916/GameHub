import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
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
import { useOnline } from '../../../contexts/OnlineContext';

const { width, height } = Dimensions.get('window');
const MIN_TOUCH = width >= 768 ? 64 : 48;
const SIZE = 8;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / SIZE);
const BOARD_PX = CELL * SIZE;

const WHITE = 'white';
const BLACK = 'black';
const MODE = { SELECT: 'select', LOCAL: 'local', AI: 'ai', ONLINE: 'online' };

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
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(WHITE);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [inCheck, setInCheck] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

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
  } = useOnline();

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

  const restart = useCallback(() => {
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
        { text: '确定', onPress: () => { leaveGame(); restart(); router.back(); } },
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
      alert('请先在游戏列表右上角连接联机服务器');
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
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  }, [leaveGame]);

  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);
  const sideName = (s) => s === WHITE ? '白方' : '黑方';

  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={s.container} edges={['top']}>
        <View style={s.topBar}>
          <TouchableOpacity onPress={handleBack}>
            <Text style={s.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={s.title}>国际象棋</Text>
          <View style={{ width: 64 }} />
        </View>
        <View style={s.modeWrap}>
          <Text style={s.modeTitle}>选择模式</Text>
          <TouchableOpacity style={[s.modeCard, { backgroundColor: '#FFF8ED' }]} onPress={() => { restart(); setGameMode(MODE.LOCAL); }}>
            <Text style={s.modeEmoji}>👥</Text>
            <View>
              <Text style={s.modeName}>本地双人</Text>
              <Text style={s.modeDesc}>两位玩家同机对弈</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={[s.modeCard, { backgroundColor: '#EEF4FF' }]} onPress={() => { restart(); setGameMode(MODE.AI); }}>
            <Text style={s.modeEmoji}>🤖</Text>
            <View>
              <Text style={s.modeName}>人机对战</Text>
              <Text style={s.modeDesc}>你执白方，AI 执黑方</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={[s.modeCard, { backgroundColor: '#F3F0FF' }]} onPress={enterOnline}>
            <Text style={s.modeEmoji}>🌐</Text>
            <View>
              <Text style={s.modeName}>联机对战</Text>
              <Text style={s.modeDesc}>在线匹配其他玩家</Text>
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={s.container} edges={['top']}>
        <View style={s.topBar}>
          <TouchableOpacity onPress={() => { leaveGame(); router.back(); }}>
            <Text style={s.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={s.title}>国际象棋</Text>
          <View style={{ width: 64 }} />
        </View>
        <View style={s.waitWrap}>
          <ActivityIndicator size="large" color="#42a5f5" />
          <Text style={s.waitText}>正在匹配对手...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={handleBack}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>国际象棋{gameMode === MODE.ONLINE ? ' · 联机' : gameMode === MODE.AI ? ' · AI' : ''}</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.restartBtn, gameMode === MODE.ONLINE && oppRestart && { backgroundColor: '#4CAF50' }]}
          onPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
        >
          <Text style={s.restartText}>
            {gameMode === MODE.ONLINE ? (oppRestart ? '✓' : restartSent ? '⏳' : '↻') : '↻'}
          </Text>
        </TouchableOpacity>
      </View>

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
          </View>
        </ScrollView>
      </ScrollView>

      {winner && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>{winner === 'draw' ? '🤝' : '🎉'}</Text>
            <Text style={s.overlayTitle}>
              {winner === 'draw' ? '平局！' : `${sideName(winner)} 获胜！`}
            </Text>
            <Text style={s.overlaySub}>
              {winner === 'draw' ? '逼和 (Stalemate)' : '将杀 (Checkmate)'}
            </Text>
            <TouchableOpacity style={s.overlayBtn} onPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}>
              <Text style={s.overlayBtnText}>
                {gameMode === MODE.ONLINE ? (oppRestart ? '同意重新开始' : restartSent ? '已发送' : '重新开始') : '再来一局'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.overlayBackBtn} onPress={handleBack}>
              <Text style={s.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>
                国际象棋在8x8棋盘上进行，白方先行。每种棋子有特定走法：王每步一格；后走直线或斜线任意格；车走直线；象走斜线；马跳日字形；兵向前走一格（首次可走两格），斜前方吃子。兵到达对方底线可升变为后。将死对方王获胜，无合法走法且未将军则为逼和。
                {'\n\n'}
                人机对战中你执白方先行；联机对战会自动匹配对手并按回合同步棋局。
              </Text>
            </ScrollView>
            <TouchableOpacity style={s.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  status: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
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
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 4 },
  overlaySub: { fontSize: 14, color: '#888', marginBottom: 16 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modeWrap: { padding: 24, gap: 16 },
  modeTitle: { fontSize: 26, fontWeight: '800', color: '#333', marginBottom: 4, textAlign: 'center' },
  modeCard: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    borderRadius: 16, padding: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  modeEmoji: { fontSize: 34 },
  modeName: { fontSize: 18, fontWeight: '800', color: '#333' },
  modeDesc: { fontSize: 14, color: '#666', marginTop: 4 },
  waitWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  waitText: { fontSize: 17, fontWeight: '700', color: '#333' },
});
