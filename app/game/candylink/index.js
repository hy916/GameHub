import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BTN = width >= 768 ? 72 : 56;
const ROWS = 8;
const COLS = 8;
const CELL = Math.floor((width - 32) / COLS);
const BOARD_S = CELL * COLS;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

const CANDIES = ['🍬', '🍭', '🍫', '🍩', '🍪', '🧁'];
const CANDY_COUNT = CANDIES.length;
const CANDY_COLORS = ['#ff6b6b', '#ffd93d', '#8B4513', '#ff922b', '#cc5de8', '#ff6b8a'];

function randomCandy() {
  return Math.floor(Math.random() * CANDY_COUNT);
}

function createBoard() {
  const b = [];
  for (let r = 0; r < ROWS; r++) {
    b.push([]);
    for (let c = 0; c < COLS; c++) {
      b[r].push(randomCandy());
    }
  }
  return b;
}

function fillBoard(board) {
  const b = board.map(r => [...r]);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] === null) b[r][c] = randomCandy();
    }
  }
  return b;
}

function Overlay({ score, maxChain, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>🍭</Text>
        <Text style={styles.overlayTitle}>游戏结束</Text>
        <Text style={styles.overlayScore}>得分：{score}</Text>
        <Text style={styles.overlayChain}>最长连线：{maxChain}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRestart(); }}>
          <Text style={styles.overlayBtnText}>再来一局</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onBack(); }}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function CandyLinkGame() {
  const [board, setBoard] = useState(() => createBoard());
  const [path, setPath] = useState([]);
  const [score, setScore] = useState(0);
  const [maxChain, setMaxChain] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [moves, setMoves] = useState(20);
  const pathRef = useRef([]);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 });
        soundRef.current = sound;
      } catch {}
    })();
    return () => { if (soundRef.current) soundRef.current.unloadAsync(); };
  }, []);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try { await soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const getCellFromTouch = useCallback((x, y) => {
    const boardLeft = (width - BOARD_S) / 2;
    const boardTop = 100;
    const col = Math.floor((x - boardLeft) / CELL);
    const row = Math.floor((y - boardTop) / CELL);
    if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
      return { row, col };
    }
    return null;
  }, []);

  const isAdjacent = useCallback((r1, c1, r2, c2) => {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        if (gameOver || moves <= 0) return;
        const cell = getCellFromTouch(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        if (cell && board[cell.row][cell.col] !== null) {
          setPath([cell]);
          pathRef.current = [cell];
        }
      },
      onPanResponderMove: (evt) => {
        if (gameOver || moves <= 0) return;
        const cell = getCellFromTouch(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        if (!cell) return;
        const last = pathRef.current[pathRef.current.length - 1];
        if (!last) return;

        // Allow backtracking: if we go back to the previous cell
        if (pathRef.current.length >= 2) {
          const prev = pathRef.current[pathRef.current.length - 2];
          if (cell.row === prev.row && cell.col === prev.col) {
            pathRef.current = pathRef.current.slice(0, -1);
            setPath([...pathRef.current]);
            return;
          }
        }

        // Skip same cell
        if (cell.row === last.row && cell.col === last.col) return;

        // Check already visited
        if (pathRef.current.some(p => p.row === cell.row && p.col === cell.col)) return;

        // Check adjacent and same color
        const startColor = board[pathRef.current[0].row][pathRef.current[0].col];
        if (isAdjacent(last.row, last.col, cell.row, cell.col) &&
            board[cell.row][cell.col] === startColor) {
          pathRef.current = [...pathRef.current, cell];
          setPath([...pathRef.current]);
        }
      },
      onPanResponderRelease: () => {
        if (pathRef.current.length >= 2) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          const chainLen = pathRef.current.length;
          setScore(prev => prev + chainLen * 15);
          setMaxChain(prev => Math.max(prev, chainLen));
          playSound();

          const newBoard = board.map(r => [...r]);
          pathRef.current.forEach(({ row, col }) => {
            newBoard[row][col] = null;
          });
          const filled = fillBoard(newBoard);
          setBoard(filled);
          setMoves(prev => {
            const nm = prev - 1;
            if (nm <= 0) setGameOver(true);
            return nm;
          });
        }
        setPath([]);
        pathRef.current = [];
      },
    })
  ).current;

  const restart = useCallback(() => {
    setBoard(createBoard());
    setPath([]);
    pathRef.current = [];
    setScore(0);
    setMaxChain(0);
    setGameOver(false);
    setMoves(20);
  }, []);

  const pathSet = new Set(path.map(p => `${p.row},${p.col}`));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.scoreText}>得分：{score}</Text>
          <Text style={styles.moveText}>剩余：{moves} 步</Text>
        </View>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartIcon}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.hint}>
        <Text style={styles.hintText}>
          滑动连接相邻相同糖果，{path.length > 0 ? `当前连接：${path.length} 个` : '连接越长分数越高'}
        </Text>
      </View>

      <View style={styles.boardWrap} {...panResponder.panHandlers}>
        <View style={styles.board}>
          {board.map((row, r) =>
            row.map((candy, c) => {
              const inPath = pathSet.has(`${r},${c}`);
              const dotPositions = path.slice(0, -1).map((p, i) => {
                const next = path[i + 1];
                return { from: p, to: next };
              });
              const connected = dotPositions.some(
                d => (d.from.row === r && d.from.col === c) || (d.to.row === r && d.to.col === c)
              );

              return candy !== null ? (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  activeOpacity={0.7}
                  style={[
                    styles.cell,
                    {
                      left: c * CELL + 3,
                      top: r * CELL + 3,
                      width: CELL - 6,
                      height: CELL - 6,
                    },
                    inPath && styles.cellInPath,
                    inPath && { backgroundColor: CANDY_COLORS[candy] + '50' },
                  ]}
                >
                  <Text style={styles.candyText}>{CANDIES[candy]}</Text>
                  {inPath && (
                    <Text style={styles.pathNum}>
                      {path.findIndex(p => p.row === r && p.col === c) + 1}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : null;
            })
          )}
        </View>
      </View>

      {gameOver && (
        <Overlay score={score} maxChain={maxChain}
          onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>按住并滑动连接相邻相同糖果，连接至少2个即可消除。连接越长分数越高，20步内挑战最高分！</Text>
            </ScrollView>
            <TouchableOpacity style={styles.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  scoreText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578', textAlign: 'center' },
  moveText: { fontSize: 12, color: '#888', textAlign: 'center', marginTop: 2 },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  hint: { paddingHorizontal: 16, paddingVertical: 6 },
  hintText: { fontSize: 13, color: '#999', textAlign: 'center' },
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.05)', position: 'relative',
  },
  cell: {
    position: 'absolute',
    borderRadius: 10, backgroundColor: '#fff',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1, shadowRadius: 2, elevation: 2,
  },
  cellInPath: {
    borderWidth: 2, borderColor: '#ff4578',
    shadowOpacity: 0.3, shadowRadius: 6,
  },
  candyText: { fontSize: CELL * 0.5 },
  pathNum: {
    position: 'absolute', top: 2, right: 4,
    fontSize: 10, fontWeight: 'bold', color: '#ff4578',
  },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36, alignItems: 'center',
    minWidth: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 4 },
  overlayChain: { fontSize: 14, color: '#666', marginBottom: 20 },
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
});
