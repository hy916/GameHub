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
import { COLORS, sharedStyles } from '../../../constants/gameStyles';
import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import LanRoomModal from "../../../components/game/LanRoomModal";
import { getAIMove } from './chinesechess-ai';

const { width, height } = Dimensions.get('window');
const COLS = 9;
const ROWS = 10;
const PAD = 2;
const MAX_BOARD_H = height * 0.70;
const CELL = Math.min(
  Math.floor((width - PAD * 2) / COLS),
  Math.floor(MAX_BOARD_H / ROWS),
);
const PIECE_R = CELL * 0.42;
const D = 2 * CELL * Math.sqrt(2); // palace diagonal length
const PCX = 4.5 * CELL; // palace center X
const BPCY = 1.5 * CELL; // black palace center Y (rows 0-2)
const RPCY = 8.5 * CELL; // red palace center Y (rows 7-9)

const RED = 1;
const BLACK = 2;

// Piece types
const KING = 'king';
const ADVISOR = 'advisor';
const ELEPHANT = 'elephant';
const HORSE = 'horse';
const ROOK = 'rook';
const CANNON = 'cannon';
const PAWN = 'pawn';

const MODE = { SELECT: 'select', LOCAL: 'local', AI: 'ai', ONLINE: 'online' };

function initBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const place = (r, c, side, type) => { b[r][c] = { side, type }; };

  // Black (top)
  place(0, 0, BLACK, ROOK); place(0, 1, BLACK, HORSE); place(0, 2, BLACK, ELEPHANT);
  place(0, 3, BLACK, ADVISOR); place(0, 4, BLACK, KING); place(0, 5, BLACK, ADVISOR);
  place(0, 6, BLACK, ELEPHANT); place(0, 7, BLACK, HORSE); place(0, 8, BLACK, ROOK);
  place(2, 1, BLACK, CANNON); place(2, 7, BLACK, CANNON);
  place(3, 0, BLACK, PAWN); place(3, 2, BLACK, PAWN); place(3, 4, BLACK, PAWN);
  place(3, 6, BLACK, PAWN); place(3, 8, BLACK, PAWN);

  // Red (bottom)
  place(9, 0, RED, ROOK); place(9, 1, RED, HORSE); place(9, 2, RED, ELEPHANT);
  place(9, 3, RED, ADVISOR); place(9, 4, RED, KING); place(9, 5, RED, ADVISOR);
  place(9, 6, RED, ELEPHANT); place(9, 7, RED, HORSE); place(9, 8, RED, ROOK);
  place(7, 1, RED, CANNON); place(7, 7, RED, CANNON);
  place(6, 0, RED, PAWN); place(6, 2, RED, PAWN); place(6, 4, RED, PAWN);
  place(6, 6, RED, PAWN); place(6, 8, RED, PAWN);

  return b;
}

const PIECE_CHARS = {
  [RED]: {
    [KING]: '帅', [ADVISOR]: '仕', [ELEPHANT]: '相', [HORSE]: '馬',
    [ROOK]: '車', [CANNON]: '砲', [PAWN]: '兵',
  },
  [BLACK]: {
    [KING]: '将', [ADVISOR]: '士', [ELEPHANT]: '象', [HORSE]: '馬',
    [ROOK]: '車', [CANNON]: '炮', [PAWN]: '卒',
  },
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
  let redKing = null, blackKing = null;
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
  for (let r = Math.min(redKing.r, blackKing.r) + 1; r < Math.max(redKing.r, blackKing.r); r++) {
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
        if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS &&
            br >= 0 && br < ROWS && bc >= 0 && bc < COLS &&
            !board[br][bc] && inOwnHalf(tr, side)) {
          addIf(tr, tc);
        }
      }
      break;
    }
    case HORSE: {
      const jumps = [
        [-2,-1,-1,0], [-2,1,-1,0], [2,-1,1,0], [2,1,1,0],
        [-1,-2,0,-1], [-1,2,0,1], [1,-2,0,-1], [1,2,0,1],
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
      slideMoves([0,0,1,-1], [1,-1,0,0]);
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
    const nb = board.map(row => [...row]);
    nb[tr][tc] = nb[r][c];
    nb[r][c] = null;
    if (kingFacing(nb)) return false;
    return !isInCheck(nb, piece.side);
  });
}

function hasValidMoves(board, side) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        if (getValidMoves(board, r, c).length > 0) return true;
      }
    }
  }
  return false;
}

// Board hash for repetition detection
function boardHash(board) {
  let h = '';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      h += p ? `${p.side}${p.type}` : '00';
    }
  }
  return h;
}

function ModeSelect({ onSelect }) {
  return (
    <ScrollView style={s.modeContainer} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={s.modeTitle}>选择模式</Text>

      <TouchableOpacity
        style={[s.modeCard, { backgroundColor: '#FFF8ED' }]}
        onPress={() => onSelect(MODE.LOCAL)}
        activeOpacity={0.7}
      >
        <Text style={s.modeEmoji}>👥</Text>
        <View>
          <Text style={s.modeName}>本地双人</Text>
          <Text style={s.modeDesc}>两位玩家同机对弈</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[s.modeCard, { backgroundColor: '#EEF4FF' }]}
        onPress={() => onSelect(MODE.AI)}
        activeOpacity={0.7}
      >
        <Text style={s.modeEmoji}>🤖</Text>
        <View>
          <Text style={s.modeName}>人机对战</Text>
          <Text style={s.modeDesc}>与 AI 机器人对弈</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[s.modeCard, { backgroundColor: '#F3F0FF' }]}
        onPress={() => onSelect(MODE.ONLINE)}
        activeOpacity={0.7}
      >
        <Text style={s.modeEmoji}>🌐</Text>
        <View>
          <Text style={s.modeName}>局域网对战</Text>
          <Text style={s.modeDesc}>在线匹配其他玩家</Text>
        </View>
      </TouchableOpacity>

      <View style={s.lanGuide}>
        <Text style={s.lanGuideTitle}>📡 两台手机同一 WiFi 对战</Text>
        <Text style={s.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{"\n"}
          2. 一人创建房间，另一人输入对方 IP 加入{"\n"}
          3. 连接成功后自动匹配开始对战
        </Text>
      </View>
    </ScrollView>
  );
}

function OnlineWaiting({ onCancel }) {
  return (
    <View style={s.waitingContainer}>
      <ActivityIndicator size="large" color="#42a5f5" />
      <Text style={s.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={s.cancelBtn} onPress={onCancel}>
        <Text style={s.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function ChineseChessGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(RED);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [lastMove, setLastMove] = useState(null);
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

  // AI 回合
  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== BLACK) return;
    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((row) => [...row]);
      const result = getAIMove(curBoard);
      if (!result) return;
      const [fromR, fromC, toR, toC] = result;
      const isCapture = curBoard[toR][toC] !== null;
      curBoard[toR][toC] = curBoard[fromR][fromC];
      curBoard[fromR][fromC] = null;
      if (isCapture) {
        captureSoundRef.current?.replayAsync();
      } else {
        moveSoundRef.current?.replayAsync();
      }
      setBoard(curBoard);
      setLastMove({ from: [fromR, fromC], to: [toR, toC] });
      setSelected(null);
      setMoves([]);
      if (!hasValidMoves(curBoard, RED)) {
        setWinner(BLACK);
        return;
      }
      setTurn(RED);
    }, 300);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner]);

  // Perpetual check tracking
  const checkCountRef = useRef({ [RED]: 0, [BLACK]: 0 });
  const moveHistoryRef = useRef([]);
  const boardHashHistoryRef = useRef({});

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: opponentRestart,
    restartSent,
    joinGame,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useLan();

  const boardRef = useRef(board);
  boardRef.current = board;
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;

  const isMyOnlineTurn =
    (myColor === 'white' && turn === RED) ||
    (myColor === 'black' && turn === BLACK);
  const canMove = winner
    ? false
    : gameMode === MODE.ONLINE
      ? isMyOnlineTurn && onlineStatus === 'playing'
      : gameMode === MODE.AI
        ? turn === RED
        : true;

  // Track perpetual check
  const trackCheck = useCallback((nb, side, fromR, fromC, toR, toC) => {
    moveHistoryRef.current.push({ fromR, fromC, toR, toC, side });
    if (moveHistoryRef.current.length > 24) {
      moveHistoryRef.current = moveHistoryRef.current.slice(-24);
    }

    const opp = side === RED ? BLACK : RED;
    if (isInCheck(nb, opp)) {
      checkCountRef.current[side]++;
      if (checkCountRef.current[side] >= 3) {
        return opp; // Perpetual check — checking side loses
      }
    } else {
      checkCountRef.current[side] = 0;
    }

    // Repetition detection
    const hash = boardHash(nb);
    boardHashHistoryRef.current[hash] = (boardHashHistoryRef.current[hash] || 0) + 1;
    if (boardHashHistoryRef.current[hash] >= 3) {
      return 'draw';
    }

    return null;
  }, []);

  const selectPiece = useCallback((r, c) => {
    if (winnerRef.current) return;
    if (!canMove) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const curBoard = boardRef.current;
    const p = curBoard[r][c];
    if (selected) {
      if (moves.some(([tr, tc]) => tr === r && tc === c)) {
        const nb = curBoard.map(row => [...row]);
        const isCapture = nb[r][c] !== null;
        nb[r][c] = nb[selected[0]][selected[1]];
        nb[selected[0]][selected[1]] = null;
        // Play sound
        if (isCapture) {
          captureSoundRef.current?.replayAsync();
        } else {
          moveSoundRef.current?.replayAsync();
        }
        setBoard(nb);
        setLastMove({ from: [selected[0], selected[1]], to: [r, c] });
        const curTurn = turnRef.current;

        // Check perpetual
        const violation = trackCheck(nb, curTurn, selected[0], selected[1], r, c);
        if (violation) {
          if (violation === 'draw') {
            setWinner('draw');
          } else {
            setWinner(violation);
          }
          setSelected(null);
          setMoves([]);
          // Send move if online
          if (gameModeRef.current === MODE.ONLINE) {
            sendMsg({ type: 'move', fromRow: selected[0], fromCol: selected[1], toRow: r, toCol: c, win: true });
          }
          return;
        }

        const next = curTurn === RED ? BLACK : RED;
        setTurn(next);
        setSelected(null);
        setMoves([]);

        if (!hasValidMoves(nb, next)) {
          setWinner(curTurn);
          if (gameModeRef.current === MODE.ONLINE) {
            sendMsg({ type: 'move', fromRow: selected[0], fromCol: selected[1], toRow: r, toCol: c, win: true });
          }
          return;
        }

        if (gameModeRef.current === MODE.ONLINE) {
          sendMsg({ type: 'move', fromRow: selected[0], fromCol: selected[1], toRow: r, toCol: c, win: false });
        }
        return;
      }
      if (p && p.side === turnRef.current) {
        setSelected([r, c]);
        setMoves(getValidMoves(curBoard, r, c));
        return;
      }
      setSelected(null);
      setMoves([]);
    } else if (p && p.side === turnRef.current) {
      setSelected([r, c]);
      setMoves(getValidMoves(curBoard, r, c));
    }
  }, [selected, moves, canMove, trackCheck, sendMsg]);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(initBoard());
    setTurn(RED);
    setSelected(null);
    setMoves([]);
    setWinner(null);
    setLastMove(null);
    checkCountRef.current = { [RED]: 0, [BLACK]: 0 };
    moveHistoryRef.current = [];
    boardHashHistoryRef.current = {};
  }, []);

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
    joinGame('chinesechess', {
      onMove: (data) => {
        const curBoard = boardRef.current.map(row => [...row]);
        const { fromRow, fromCol, toRow, toCol } = data;
        curBoard[toRow][toCol] = curBoard[fromRow][fromCol];
        curBoard[fromRow][fromCol] = null;
        setBoard(curBoard);
        setLastMove({ from: [fromRow, fromCol], to: [toRow, toCol] });
        setTurn(turnRef.current === RED ? BLACK : RED);
        setSelected(null);
        setMoves([]);
        if (data.win) {
          setWinner(turnRef.current === RED ? BLACK : RED);
        }
      },
      onGameStart: () => {
        restart();
      },
      onGameOver: (data) => {
        setWinner(data.winner === 'white' ? RED : BLACK);
      },
    });
  }, [onlineStatus, joinGame, restart]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    router.back();
  }, [leaveGame]);

  const handleBack = useCallback(() => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  }, [gameMode, leaveGame]);

  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); router.back(); } },
      ]);
    }
  }, [opponentLeft, leaveGame, gameMode]);

  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (opponentRestart) {
      acceptRestart();
      restart();
    } else if (!restartSent) {
      offerRestart();
    }
  }, [gameMode, opponentRestart, restartSent, restart, acceptRestart, offerRestart]);

  const sideName = (s) => {
    if (s === RED) return '红方';
    if (s === BLACK) return '黑方';
    return '';
  };

  // Mode select screen
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <GameHeader title="中国象棋" onBack={handleBack} />
        <ModeSelect onSelect={(m) => {
          if (m === MODE.ONLINE) { setShowLanModal(true); return; }
          setGameMode(m);
          restart();
        }} />
        <LanRoomModal
          visible={showLanModal}
          onClose={() => setShowLanModal(false)}
          onConnected={() => enterOnline()}
        />
      </SafeAreaView>
    );
  }

  // Online waiting screen
  if (gameMode === MODE.ONLINE && onlineStatus === 'matching') {
    return (
      <SafeAreaView style={s.container} edges={["bottom"]}>
        <GameHeader title="中国象棋" onBack={cancelMatch} />
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container} edges={["bottom"]}>
      <GameHeader title="中国象棋" onBack={handleBack} />
      <View style={s.actionRow}>
        <TouchableOpacity
          style={s.restartBtn}
          onPress={() => {
            if (gameMode === MODE.ONLINE) { handleOnlineRestart(); } else { restart(); }
          }}
        >
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={s.status}>
        {winner ? (
          <Text style={s.winText}>
            {winner === 'draw' ? '长将/重复局面 — 和棋' : `${sideName(winner)} 获胜！`}
          </Text>
        ) : gameMode === MODE.ONLINE ? (
          <View style={s.statusRow}>
            <Text style={s.turnText}>
              当前：{sideName(turn)} {isMyOnlineTurn ? '(你)' : '(对手)'}
            </Text>
            {opponentRestart && (
              <TouchableOpacity style={s.acceptBtn} onPress={handleOnlineRestart}>
                <Text style={s.acceptBtnText}>同意再来一局</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <Text style={s.turnText}>
            {gameMode === MODE.AI
              ? turn === RED ? '当前：红方（你）' : 'AI 思考中...'
              : `当前：${sideName(turn)}`}
          </Text>
        )}
      </View>

      <View style={s.boardWrap}>
        <View style={s.board}>
          {/* Grid lines */}
          {Array.from({ length: ROWS }, (_, i) => (
            <View key={`h-${i}`} style={[s.lineH, { top: i * CELL + CELL / 2 }]} />
          ))}
          {Array.from({ length: COLS }, (_, i) => (
            <View key={`v-${i}`} style={[s.lineV, { left: i * CELL + CELL / 2, height: (ROWS - 1) * CELL }]} />
          ))}
          {/* Black palace 米字 diagonals (rows 0-2, cols 3-5) */}
          <View style={[s.palaceDiag, { left: PCX - D / 2, top: BPCY, width: D, transform: [{ rotate: '45deg' }] }]} />
          <View style={[s.palaceDiag, { left: PCX - D / 2, top: BPCY, width: D, transform: [{ rotate: '-45deg' }] }]} />
          {/* Red palace 米字 diagonals (rows 7-9, cols 3-5) */}
          <View style={[s.palaceDiag, { left: PCX - D / 2, top: RPCY, width: D, transform: [{ rotate: '45deg' }] }]} />
          <View style={[s.palaceDiag, { left: PCX - D / 2, top: RPCY, width: D, transform: [{ rotate: '-45deg' }] }]} />
          {/* River text */}
          <Text style={[s.river, { top: 4 * CELL }]}>楚 河　　　　汉 界</Text>

          {/* Pieces */}
          {board.map((row, ri) =>
            row.map((piece, ci) => {
              if (!piece) return null;
              const isSel = selected && selected[0] === ri && selected[1] === ci;
              const isLastFrom = lastMove && lastMove.from[0] === ri && lastMove.from[1] === ci;
              const isLastTo = lastMove && lastMove.to[0] === ri && lastMove.to[1] === ci;
              return (
                <TouchableOpacity
                  key={`p-${ri}-${ci}`}
                  style={[
                    s.piece,
                    {
                      left: ci * CELL + CELL / 2 - PIECE_R,
                      top: ri * CELL + CELL / 2 - PIECE_R,
                      backgroundColor: isSel ? '#ffe082' : isLastFrom || isLastTo ? '#e8f5e9' : '#fdf6e3',
                      borderColor: piece.side === RED ? '#d32f2f' : '#212121',
                    },
                  ]}
                  onPress={() => selectPiece(ri, ci)}
                  activeOpacity={0.6}
                >
                  <Text style={[s.pieceText, { color: piece.side === RED ? '#c62828' : '#111' }]}>
                    {PIECE_CHARS[piece.side][piece.type]}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}

          {/* Move indicators */}
          {moves.map(([mr, mc], i) => (
            <TouchableOpacity
              key={`mv-${i}`}
              style={[s.moveDot, {
                left: mc * CELL + CELL / 2 - 8,
                top: mr * CELL + CELL / 2 - 8,
              }]}
              onPress={() => selectPiece(mr, mc)}
              activeOpacity={0.5}
            />
          ))}

          {/* Selected highlight */}
          {selected && (
            <View style={[s.selRing, {
              left: selected[1] * CELL + CELL / 2 - PIECE_R - 4,
              top: selected[0] * CELL + CELL / 2 - PIECE_R - 4,
              width: PIECE_R * 2 + 8,
              height: PIECE_R * 2 + 8,
              borderRadius: PIECE_R + 4,
            }]} />
          )}
        </View>
      </View>

      <GameResultOverlay
        visible={!!winner}
        result={
          winner === 'draw'
            ? 'draw'
            : (gameMode === MODE.AI && winner === BLACK) ||
                (gameMode === MODE.ONLINE &&
                  myColor &&
                  winner !== (myColor === 'white' ? RED : BLACK))
              ? 'lose'
              : 'win'
        }
        title={winner === 'draw' ? '和棋' : winner ? `${sideName(winner)} 获胜！` : ''}
        message={gameMode === MODE.ONLINE && restartSent && !opponentRestart ? '等待对手同意...' : undefined}
        primaryLabel={
          gameMode === MODE.ONLINE
            ? opponentRestart
              ? '同意再来一局'
              : restartSent
                ? undefined
                : '再来一局'
            : '再来一局'
        }
        onPrimaryPress={
          gameMode === MODE.ONLINE
            ? restartSent && !opponentRestart
              ? undefined
              : handleOnlineRestart
            : restart
        }
        secondaryLabel="返回首页"
        onSecondaryPress={handleBack}
      />

    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: sharedStyles.container,
  actionRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 4 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  status: { alignItems: 'center', paddingVertical: 6 },
  statusRow: { alignItems: 'center', gap: 4 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 15, fontWeight: '600', color: '#d7def6' },
  acceptBtn: {
    backgroundColor: '#ff4f82', paddingHorizontal: 16, paddingVertical: 6,
    borderRadius: 14,
  },
  acceptBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  waitingRestart: { fontSize: 14, color: '#d7def6', marginBottom: 16 },
  boardWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 2,
  },
  board: {
    width: COLS * CELL,
    height: ROWS * CELL,
    backgroundColor: '#e8d5a0',
    borderRadius: 4,
    position: 'relative',
  },
  lineH: {
    position: 'absolute', left: CELL / 2,
    width: (COLS - 1) * CELL, height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  lineV: {
    position: 'absolute', top: CELL / 2,
    width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.4)',
  },
  palaceDiag: {
    position: 'absolute',
    height: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
    borderColor: 'rgba(0,0,0,0.4)',
  },
  river: {
    position: 'absolute', left: 0, width: COLS * CELL,
    textAlign: 'center', color: 'rgba(0,0,0,0.25)', fontSize: 16,
    fontWeight: '600', letterSpacing: 8,
  },
  piece: {
    position: 'absolute', width: PIECE_R * 2, height: PIECE_R * 2,
    borderRadius: PIECE_R, borderWidth: 2.5,
    justifyContent: 'center', alignItems: 'center',
    zIndex: 2, elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 2,
  },
  pieceText: { fontSize: PIECE_R * 1.1, fontWeight: 'bold' },
  moveDot: {
    position: 'absolute', width: 16, height: 16, borderRadius: 8,
    backgroundColor: 'rgba(66,165,245,0.5)', zIndex: 3,
  },
  selRing: {
    position: 'absolute', borderWidth: 3, borderColor: '#ffa726',
    zIndex: 1,
  },
  modeContainer: sharedStyles.modeContainer,
  modeTitle: { fontSize: 22, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 20 },
  modeCard: sharedStyles.modeCard,
  modeEmoji: sharedStyles.modeEmoji,
  modeName: { fontSize: 18, fontWeight: '600', color: '#263128', marginBottom: 4 },
  modeDesc: { fontSize: 14, color: '#6c6c60' },
  lanGuide: {
    marginTop: 20, backgroundColor: 'rgba(13, 15, 33, 0.92)', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: 'rgba(139, 154, 190, 0.5)',
  },
  lanGuideTitle: { fontSize: 15, fontWeight: '600', color: '#d7def6', marginBottom: 8 },
  lanGuideText: { fontSize: 13, color: '#d7def6', lineHeight: 22 },
  waitingContainer: sharedStyles.waitingContainer,
  waitingText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,
});
