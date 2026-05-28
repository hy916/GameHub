import { Audio } from 'expo-av';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../../../contexts/OnlineContext';
import GameResultOverlay from '../../../components/game/GameResultOverlay';
import { getAIMove } from './go-ai';

const { width, height } = Dimensions.get('window');
const SIZE = 19;
const CELL = Math.floor((width * 1.75) / SIZE); // 格子加大，棋盘超出屏幕可滚动
const STONE_R = CELL * 0.42; // 棋子直径 = 84% 格子，交叉点清晰可见
const BOARD_PX = CELL * SIZE; // 19 格等宽，四周边距对称

const SOUND_PLACE = require('../../../assets/audio/yinxiao.mp3');

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const MODE = { SELECT: 'select', LOCAL: 'local', AI: 'ai', ONLINE: 'online' };
const DIRS = [[0,1],[0,-1],[1,0],[-1,0]];

// 19×19 标准星位
const STAR_POINTS = [
  [3,3],[3,9],[3,15],
  [9,3],[9,9],[9,15],
  [15,3],[15,9],[15,15],
];

function createBoard() { return Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY)); }
function cloneBoard(b) { return b.map(r => [...r]); }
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

function findCaptured(board) {
  const captured = [], visited = new Set();
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === EMPTY || visited.has(`${r},${c}`)) continue;
      const group = getGroup(board, r, c);
      group.forEach(([gr, gc]) => visited.add(`${gr},${gc}`));
      if (getLiberties(board, group) === 0) captured.push(...group);
    }
  return captured;
}

function wouldBeKo(prevBoard, newBoard) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (prevBoard[r][c] !== newBoard[r][c]) return false;
  return true;
}

function scoreTerritory(board) {
  const visited = new Set(); let black = 0, white = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== EMPTY || visited.has(`${r},${c}`)) continue;
      const region = [], borders = new Set(), stack = [[r, c]], rv = new Set();
      while (stack.length) {
        const [cr, cc] = stack.pop();
        const key = `${cr},${cc}`;
        if (rv.has(key)) continue;
        rv.add(key);
        if (board[cr][cc] === EMPTY) {
          region.push([cr, cc]); visited.add(key);
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr, nc = cc + dc;
            if (inBounds(nr, nc)) {
              if (board[nr][nc] === EMPTY && !rv.has(`${nr},${nc}`)) stack.push([nr, nc]);
              else if (board[nr][nc] !== EMPTY) borders.add(board[nr][nc]);
            }
          }
        }
      }
      if (borders.size === 1) {
        const owner = borders.values().next().value;
        if (owner === BLACK) black += region.length; else white += region.length;
      }
    }
  return { black, white };
}

// ==== 游戏 ====
export default function GoGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [board, setBoard] = useState(createBoard);
  const [turn, setTurn] = useState(BLACK);
  const [passCount, setPassCount] = useState(0);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [capturedBlack, setCapturedBlack] = useState(0);
  const [capturedWhite, setCapturedWhite] = useState(0);
  const [prevBoard, setPrevBoard] = useState(null);
  const [lastMove, setLastMove] = useState(null);

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: oppRestart,
    restartSent,
    joinGame,
    sendMove: ctxSendMove,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useOnline();

  const boardRef = useRef(board); boardRef.current = board;
  const launchHandledRef = useRef(false);
  const turnRef = useRef(turn); turnRef.current = turn;
  const gameModeRef = useRef(gameMode); gameModeRef.current = gameMode;
  const myColorRef = useRef(myColor); myColorRef.current = myColor;
  const passCountRef = useRef(passCount); passCountRef.current = passCount;
  const capturedWhiteRef = useRef(capturedWhite); capturedWhiteRef.current = capturedWhite;
  const capturedBlackRef = useRef(capturedBlack); capturedBlackRef.current = capturedBlack;

  const isMyOnlineTurn = (myColor === 'black' && turn === BLACK) || (myColor === 'white' && turn === WHITE);
  const soundRef = useRef(null);

  // 加载落子音效
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_PLACE, { volume: 0.5 });
        if (mounted) soundRef.current = sound;
      } catch {}
    })();
    return () => { mounted = false; if (soundRef.current) { soundRef.current.unloadAsync(); soundRef.current = null; } };
  }, []);

  const playSound = useCallback(() => {
    if (soundRef.current) {
      try { soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(createBoard());
    setTurn(BLACK);
    setPassCount(0);
    setWinner(null);
    setCapturedBlack(0);
    setCapturedWhite(0);
    setPrevBoard(null);
    setLastMove(null);
  }, []);

  const placeStone = useCallback((r, c) => {
    if (winner || boardRef.current[r][c] !== EMPTY) return;
    if (gameModeRef.current === MODE.ONLINE) {
      const myStone = myColorRef.current === 'black' ? BLACK : WHITE;
      if (turnRef.current !== myStone || onlineStatus !== 'playing') return;
    }
    if (gameModeRef.current === MODE.AI && turnRef.current !== BLACK) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const curTurn = turnRef.current;
    const nb = cloneBoard(boardRef.current);
    nb[r][c] = curTurn;

    const captured = findCaptured(nb);
    if (captured.length === 0) {
      const ownGroup = getGroup(nb, r, c);
      if (getLiberties(nb, ownGroup) === 0) return;
    }

    const pBoard = prevBoard;
    if (pBoard && wouldBeKo(pBoard, nb)) return;

    let capCount = 0;
    for (const [cr, cc] of captured) {
      nb[cr][cc] = EMPTY;
      capCount++;
    }

    setPrevBoard(cloneBoard(boardRef.current));
    setBoard(nb);
    setLastMove([r, c]);
    setPassCount(0);
    if (curTurn === BLACK) setCapturedWhite(c => c + capCount);
    else setCapturedBlack(c => c + capCount);

    // Online: send move
    if (gameModeRef.current === MODE.ONLINE) {
      ctxSendMove(r, c, false);
    }

    playSound();
    setTurn(curTurn === BLACK ? WHITE : BLACK);
  }, [winner, prevBoard, onlineStatus, ctxSendMove, playSound]);

  const pass = useCallback(() => {
    if (winner) return;
    if (gameModeRef.current === MODE.ONLINE && !isMyOnlineTurn) return;
    if (gameModeRef.current === MODE.AI && turnRef.current !== BLACK) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const pc = passCount + 1;
    setPassCount(pc);
    setLastMove(null);
    if (pc >= 2) {
      const territory = scoreTerritory(boardRef.current);
      const blackScore = territory.black + capturedWhite;
      const whiteScore = territory.white + capturedBlack + 6.5;
      if (blackScore > whiteScore) setWinner(BLACK);
      else if (whiteScore > blackScore) setWinner(WHITE);
      else setWinner('draw');
    } else {
      setTurn(turnRef.current === BLACK ? WHITE : BLACK);
    }
    // 联机模式：通知对手 pass
    if (gameModeRef.current === MODE.ONLINE) {
      sendMsg({ type: 'move', pass: true });
    }
  }, [passCount, winner, capturedWhite, capturedBlack, isMyOnlineTurn, sendMsg]);

  // Online opponent left
  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); restart(); router.back(); } },
      ]);
    }
  }, [gameMode, leaveGame, opponentLeft, restart]);

  // AI 回合
  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== WHITE) return;
    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((row) => [...row]);
      const result = getAIMove(curBoard, prevBoard);
      if (!result) {
        // AI passes
        const pc = passCount + 1;
        setPassCount(pc);
        setLastMove(null);
        if (pc >= 2) {
          const territory = scoreTerritory(curBoard);
          const blackScore = territory.black + capturedWhite;
          const whiteScore = territory.white + capturedBlack + 6.5;
          if (blackScore > whiteScore) setWinner(BLACK);
          else if (whiteScore > blackScore) setWinner(WHITE);
          else setWinner('draw');
        } else {
          setTurn(BLACK);
        }
        return;
      }
      const [r, c] = result;
      const nb = curBoard.map((row) => [...row]);
      nb[r][c] = WHITE;

      const captured = findCaptured(nb);
      if (captured.length === 0) {
        const ownGroup = getGroup(nb, r, c);
        if (getLiberties(nb, ownGroup) === 0) return; // shouldn't happen with valid moves
      }

      let capCount = 0;
      for (const [cr, cc] of captured) {
        nb[cr][cc] = EMPTY;
        capCount++;
      }

      setPrevBoard(curBoard);
      setBoard(nb);
      setLastMove([r, c]);
      setPassCount(0);
      setCapturedBlack((c) => c + capCount);
      playSound();
      setTurn(BLACK);
    }, 300);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner, prevBoard, passCount, capturedWhite, capturedBlack, playSound]);

  // Online restart
  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (oppRestart) { acceptRestart(); restart(); }
    else if (!restartSent) offerRestart();
  }, [gameMode, oppRestart, restartSent, acceptRestart, offerRestart, restart]);

  // Enter online
  const enterOnline = useCallback(() => {
    if (onlineStatus === 'idle') { alert('请先在游戏列表右上角连接联机服务器'); return; }
    if (onlineStatus === 'playing') { alert('当前已有对局进行中'); return; }
    setGameMode(MODE.ONLINE);
    joinGame('go', {
      onMove: (data) => {
        const nb = cloneBoard(boardRef.current);
        const opp = myColorRef.current === 'black' ? WHITE : BLACK;

        // 对手 Pass
        if (data.pass) {
          const pc = passCountRef.current + 1;
          setPassCount(pc);
          setLastMove(null);
          if (pc >= 2) {
            const territory = scoreTerritory(nb);
            const blackScore = territory.black + capturedWhiteRef.current;
            const whiteScore = territory.white + capturedBlackRef.current + 6.5;
            if (blackScore > whiteScore) setWinner(BLACK);
            else if (whiteScore > blackScore) setWinner(WHITE);
            else setWinner('draw');
          } else {
            setTurn(myColorRef.current === 'black' ? BLACK : WHITE);
          }
          return;
        }

        nb[data.row][data.col] = opp;

        // 计算并移除被吃的棋子
        const captured = findCaptured(nb);
        let capCount = 0;
        for (const [cr, cc] of captured) {
          nb[cr][cc] = EMPTY;
          capCount++;
        }
        if (opp === BLACK) {
          setCapturedWhite(c => c + capCount);
        } else {
          setCapturedBlack(c => c + capCount);
        }

        setBoard(nb);
        setLastMove([data.row, data.col]);
        setPassCount(0);
        setTurn(myColorRef.current === 'black' ? BLACK : WHITE);
        playSound();
      },
      onGameStart: () => restart(),
      onGameOver: (data) => setWinner(data.winner === 'black' ? BLACK : WHITE),
    });
  }, [onlineStatus, joinGame, restart, playSound]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  };

  // ---- Render ----

  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={ss.container} edges={['top']}>
        <View style={ss.topBar}>
          <TouchableOpacity onPress={handleBack}><Text style={ss.backText}>← 返回</Text></TouchableOpacity>
          <Text style={ss.title}>围棋 19×19</Text>
          <View style={{ width: 50 }} />
        </View>
        <View style={ss.modeContainer}>
          <Text style={ss.modeTitle}>选择模式</Text>
          <TouchableOpacity style={[ss.modeCard, { backgroundColor: '#FFF8ED' }]} onPress={() => { restart(); setGameMode(MODE.LOCAL); }}>
            <Text style={ss.modeEmoji}>👥</Text><View><Text style={ss.modeName}>本地双人</Text><Text style={ss.modeDesc}>两位玩家同机对弈</Text></View>
          </TouchableOpacity>
          <TouchableOpacity style={[ss.modeCard, { backgroundColor: '#EEF4FF' }]} onPress={() => { restart(); setGameMode(MODE.AI); }}>
            <Text style={ss.modeEmoji}>🤖</Text><View><Text style={ss.modeName}>人机对战</Text><Text style={ss.modeDesc}>与 AI 机器人对弈</Text></View>
          </TouchableOpacity>
          <TouchableOpacity style={[ss.modeCard, { backgroundColor: '#F3F0FF' }]} onPress={enterOnline}>
            <Text style={ss.modeEmoji}>🌐</Text><View><Text style={ss.modeName}>联机对战</Text><Text style={ss.modeDesc}>在线匹配其他玩家</Text></View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Online connecting
  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={ss.container} edges={['top']}>
        <View style={ss.topBar}>
          <TouchableOpacity onPress={() => { leaveGame(); router.back(); }}><Text style={ss.backText}>← 返回</Text></TouchableOpacity>
          <Text style={ss.title}>围棋 19×19</Text><View style={{ width: 50 }} />
        </View>
        <View style={ss.waitWrap}>
          <Text style={ss.waitText}>正在匹配对手...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ss.container} edges={['top']}>
      <View style={ss.topBar}>
        <TouchableOpacity onPress={handleBack}><Text style={ss.backText}>← 返回</Text></TouchableOpacity>
        <Text style={ss.title}>围棋 19×19</Text>
        <View style={ss.topActions}>
          <TouchableOpacity style={ss.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={ss.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[ss.restartBtn, gameMode === MODE.ONLINE && oppRestart && { backgroundColor: '#4CAF50' }]}
            onPress={() => gameMode === MODE.ONLINE ? handleOnlineRestart() : restart()}>
            <Text style={ss.restartText}>{gameMode === MODE.ONLINE ? (oppRestart ? '✓' : restartSent ? '⏳' : '↻') : '↻'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={ss.statusBar}>
        {winner ? (
          <Text style={ss.winText}>{winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}</Text>
        ) : (
          <View style={ss.turnRow}>
            <View style={[ss.turnDot, { backgroundColor: turn === BLACK ? '#222' : '#fff', borderWidth: 1, borderColor: '#ccc' }]} />
            <Text style={ss.turnText}>
              {gameMode === MODE.ONLINE
                ? (isMyOnlineTurn ? '轮到你' : '等待对手落子') + `（你执${myColor === 'black' ? '黑棋' : '白棋'}）`
                : gameMode === MODE.AI
                  ? turn === BLACK ? '当前：黑棋（你）' : 'AI 思考中...'
                  : `当前：${turn === BLACK ? '黑棋' : '白棋'}`}
            </Text>
          </View>
        )}
        <Text style={ss.capText}>提子 - 黑: {capturedBlack}  白: {capturedWhite}</Text>
      </View>

      <ScrollView horizontal contentContainerStyle={ss.scrollH} showsHorizontalScrollIndicator={true}>
        <ScrollView contentContainerStyle={ss.scrollV} showsVerticalScrollIndicator={true} nestedScrollEnabled>
          <View style={ss.boardWrap}>
            <View style={ss.board}>
              {Array.from({ length: SIZE }, (_, i) => (
                <View key={`h-${i}`} style={[ss.lineH, { top: CELL/2 + i * CELL, left: CELL/2, width: (SIZE - 1) * CELL }]} />
              ))}
              {Array.from({ length: SIZE }, (_, i) => (
                <View key={`v-${i}`} style={[ss.lineV, { left: CELL/2 + i * CELL, top: CELL/2, height: (SIZE - 1) * CELL }]} />
              ))}
              {STAR_POINTS.map(([r, c]) => {
                const sx = CELL/2 + c * CELL;
                const sy = CELL/2 + r * CELL;
                return (<View key={`star-${r}-${c}`} style={[ss.star, { left: sx - 3, top: sy - 3 }]} />);
              })}
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => {
                  const cx = CELL/2 + c * CELL;
                  const cy = CELL/2 + r * CELL;
                  const halfTouch = CELL * 0.44;
                  return (
                    <TouchableOpacity key={`cell-${r}-${c}`} style={[ss.cell, {
                      left: cx - halfTouch, top: cy - halfTouch,
                      width: CELL * 0.88, height: CELL * 0.88,
                    }]} onPress={() => placeStone(r, c)} activeOpacity={0.5} />
                  );
                })
              )}
              {board.map((row, ri) => row.map((cell, ci) => {
                if (cell === EMPTY) return null;
                const sx = CELL/2 + ci * CELL;
                const sy = CELL/2 + ri * CELL;
                return (
                  <View key={`stone-${ri}-${ci}`} style={[ss.stone, {
                    left: sx - STONE_R, top: sy - STONE_R,
                    backgroundColor: cell === BLACK ? '#222' : '#fff',
                    borderColor: cell === BLACK ? '#111' : '#ccc',
                  }]} />
                );
              }))}
              {lastMove && (() => {
                const mx = CELL/2 + lastMove[1] * CELL;
                const my = CELL/2 + lastMove[0] * CELL;
                return (<View style={[ss.lastMark, { left: mx - 4, top: my - 4 }]} />);
              })()}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {!winner && (
        <View style={ss.actionBar}>
          <TouchableOpacity style={ss.passBtn} onPress={pass}><Text style={ss.passText}>虚手 (Pass)</Text></TouchableOpacity>
        </View>
      )}

      <GameResultOverlay
        visible={!!winner}
        result={
          winner === 'draw'
            ? 'draw'
            : (gameMode === MODE.AI && winner === WHITE) ||
                (gameMode === MODE.ONLINE &&
                  myColor &&
                  winner !== (myColor === 'black' ? BLACK : WHITE))
              ? 'lose'
              : 'win'
        }
        title={winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}
        primaryLabel={gameMode === MODE.ONLINE ? (oppRestart ? '同意重新开始' : restartSent ? '已发送' : '重新开始') : '再来一局'}
        onPrimaryPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
        secondaryLabel="返回首页"
        onSecondaryPress={handleBack}
      />

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={ss.helpOverlay}>
          <View style={ss.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={ss.helpTitle}>玩法介绍</Text>
              <Text style={ss.helpText}>
                国际规则 · 19×19 标准棋盘{'\n\n'}
                · 黑方先行，交替落子在交叉点{'\n'}
                · 一组棋子相邻气点全部被占时被提走{'\n'}
                · 禁止自杀（落子后己方无气）{'\n'}
                · 打劫规则：禁止全局同形再现{'\n'}
                · 双方连续虚手则终局{'\n'}
                · 黑方贴 6.5 目（日本规则 Komi）{'\n'}
                · 终局计算：围地 + 提子 = 目数，多者胜
              </Text>
            </ScrollView>
            <TouchableOpacity style={ss.helpCloseBtn} onPress={() => setShowHelp(false)}><Text style={ss.helpCloseText}>知道了</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 10 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restartBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center' },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statusBar: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  turnDot: { width: 18, height: 18, borderRadius: 9 },
  turnText: { fontSize: 15, fontWeight: '600', color: '#555' },
  capText: { fontSize: 12, color: '#888', marginTop: 2 },
  scrollH: { alignItems: 'center' },
  scrollV: { alignItems: 'center' },
  boardWrap: { padding: CELL * 0.5 },
  board: { width: BOARD_PX, height: BOARD_PX, backgroundColor: '#deb472', borderRadius: 4 },
  lineH: { position: 'absolute', left: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.5)' },
  lineV: { position: 'absolute', top: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.5)' },
  star: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.5)' },
  cell: { position: 'absolute' },
  stone: { position: 'absolute', width: STONE_R * 2, height: STONE_R * 2, borderRadius: STONE_R, borderWidth: 1.5, shadowColor: '#000', shadowOffset: { width: 1, height: 2 }, shadowOpacity: 0.2, shadowRadius: 2, elevation: 3, zIndex: 10 },
  lastMark: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#ff4578', zIndex: 3 },
  actionBar: { alignItems: 'center', paddingVertical: 10 },
  passBtn: { backgroundColor: '#e8e0cc', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20 },
  passText: { fontSize: 15, color: '#666', fontWeight: '600' },
  modeContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  modeTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 32 },
  modeCard: { flexDirection: 'row', alignItems: 'center', padding: 20, borderRadius: 16, marginBottom: 16, gap: 16 },
  modeEmoji: { fontSize: 36 },
  modeName: { fontSize: 18, fontWeight: '700', color: '#333' },
  modeDesc: { fontSize: 13, color: '#888', marginTop: 4 },
  waitWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  waitText: { fontSize: 18, color: '#666', fontWeight: '600' },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  overlayCard: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 24, padding: 36, alignItems: 'center', minWidth: 260 },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 16 },
  overlayBtn: { backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12, borderRadius: 24, marginBottom: 10 },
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
});
