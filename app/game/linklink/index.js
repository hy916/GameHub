import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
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
const ROWS = 6;
const COLS = 8;
const CELL = Math.floor((width - 32) / COLS);
const BOARD_W = CELL * COLS;

const EMOJIS = ['🍎','🍊','🍋','🍇','🍓','🍒','🥝','🍑','🍌','🍉','🥭','🍍'];
const SOUND_POP = require('../../../assets/audio/pop.mp3');

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createBoard() {
  const total = ROWS * COLS;
  const types = EMOJIS.slice(0, 8);
  const pool = [];
  for (const t of types) {
    pool.push(t, t, t, t);
  }
  const shuffled = shuffle(pool).slice(0, total);
  const board = [];
  for (let r = 0; r < ROWS; r++) {
    board.push(shuffled.slice(r * COLS, (r + 1) * COLS));
  }
  return board;
}

function canConnect(board, r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return false;
  if (board[r1][c1] !== board[r2][c2]) return false;

  const H = ROWS + 2;
  const W = COLS + 2;
  const grid = Array.from({ length: H }, () => Array(W).fill(0));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      grid[r + 1][c + 1] = board[r][c] ? 1 : 0;
    }
  }
  const sr = r1 + 1, sc = c1 + 1;
  const er = r2 + 1, ec = c2 + 1;

  // Helper to check if a straight line between two points is clear
  function isLineClear(ax, ay, bx, by) {
    if (ax === bx) {
      const minY = Math.min(ay, by);
      const maxY = Math.max(ay, by);
      for (let y = minY; y <= maxY; y++) {
        if (grid[ax][y] !== 0) return false;
      }
      return true;
    }
    if (ay === by) {
      const minX = Math.min(ax, bx);
      const maxX = Math.max(ax, bx);
      for (let x = minX; x <= maxX; x++) {
        if (grid[x][ay] !== 0) return false;
      }
      return true;
    }
    return false;
  }

  // 0 turns: straight line
  grid[sr][sc] = 0;
  grid[er][ec] = 0;
  const result = (() => {
    if (sr === er && isLineClear(sr, sc, er, ec)) return true;
    if (sc === ec && isLineClear(sr, sc, er, ec)) return true;

    // 1 turn
    if (grid[sr][ec] === 0 && isLineClear(sr, sc, sr, ec) && isLineClear(sr, ec, er, ec)) return true;
    if (grid[er][sc] === 0 && isLineClear(sr, sc, er, sc) && isLineClear(er, sc, er, ec)) return true;

    // 2 turns: via row
    for (let x = 0; x < H; x++) {
      if (grid[x][sc] === 0 && grid[x][ec] === 0 &&
          isLineClear(sr, sc, x, sc) && isLineClear(x, sc, x, ec) && isLineClear(x, ec, er, ec)) return true;
    }
    // 2 turns: via col
    for (let y = 0; y < W; y++) {
      if (grid[sr][y] === 0 && grid[er][y] === 0 &&
          isLineClear(sr, sc, sr, y) && isLineClear(sr, y, er, y) && isLineClear(er, y, er, ec)) return true;
    }
    return false;
  })();
  grid[sr][sc] = 1;
  grid[er][ec] = 1;
  return result;
}

function hasAnyMatch(board) {
  for (let r1 = 0; r1 < ROWS; r1++) {
    for (let c1 = 0; c1 < COLS; c1++) {
      if (!board[r1][c1]) continue;
      for (let r2 = 0; r2 < ROWS; r2++) {
        for (let c2 = 0; c2 < COLS; c2++) {
          if (r1 === r2 && c1 === c2) continue;
          if (!board[r2][c2]) continue;
          if (canConnect(board, r1, c1, r2, c2)) return true;
        }
      }
    }
  }
  return false;
}

function Overlay({ score, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>🎉</Text>
        <Text style={styles.overlayTitle}>恭喜通关！</Text>
        <Text style={styles.overlayScore}>得分：{score}</Text>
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

export default function LinkLinkGame() {
  const [board, setBoard] = useState(() => createBoard());
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [hintPair, setHintPair] = useState(null);
  const [gameOver, setGameOver] = useState(false);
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

  const checkGameOver = useCallback((b) => {
    const remaining = b.flat().filter(v => v !== null).length;
    if (remaining === 0 || !hasAnyMatch(b)) {
      setGameOver(true);
    }
  }, []);

  const handlePress = useCallback((r, c) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!board[r][c] || gameOver) return;
    setHintPair(null);

    if (!selected) {
      setSelected({ r, c });
      return;
    }

    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }

    if (canConnect(board, selected.r, selected.c, r, c)) {
      playSound();
      const newBoard = board.map(row => [...row]);
      newBoard[selected.r][selected.c] = null;
      newBoard[r][c] = null;
      setBoard(newBoard);
      setScore(prev => prev + 20);
      setSelected(null);
      setTimeout(() => checkGameOver(newBoard), 100);
    } else {
      setSelected({ r, c });
    }
  }, [board, selected, gameOver, playSound, checkGameOver]);

  const handleHint = useCallback(() => {
    for (let r1 = 0; r1 < ROWS; r1++) {
      for (let c1 = 0; c1 < COLS; c1++) {
        if (!board[r1][c1]) continue;
        for (let r2 = 0; r2 < ROWS; r2++) {
          for (let c2 = 0; c2 < COLS; c2++) {
            if (r1 === r2 && c1 === c2) continue;
            if (!board[r2][c2]) continue;
            if (canConnect(board, r1, c1, r2, c2)) {
              setHintPair({ r1, c1, r2, c2 });
              setTimeout(() => setHintPair(null), 1500);
              return;
            }
          }
        }
      }
    }
  }, [board]);

  const restart = useCallback(() => {
    setBoard(createBoard());
    setSelected(null);
    setScore(0);
    setGameOver(false);
    setHintPair(null);
  }, []);

  const isHinted = (r, c) => {
    if (!hintPair) return false;
    return (hintPair.r1 === r && hintPair.c1 === c) || (hintPair.r2 === r && hintPair.c2 === c);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.scoreText}>得分：{score}</Text>
        <View style={styles.topActions}>
          <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.hintBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleHint(); }}>
            <Text style={styles.hintText}>💡</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
            <Text style={styles.restartIcon}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.boardWrap}>
        {board.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((emoji, c) => {
              if (!emoji) return <View key={c} style={styles.cell} />;
              const sel = selected && selected.r === r && selected.c === c;
              const hinted = isHinted(r, c);
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => handlePress(r, c)}
                  activeOpacity={0.7}
                  style={[
                    styles.cell,
                    sel && styles.cellSelected,
                    hinted && styles.cellHinted,
                  ]}
                >
                  <Text style={styles.emoji}>{emoji}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {gameOver && (
        <Overlay score={score} onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击两个相同图案的方块，如果它们之间能用不超过两个拐角的直线连接，即可消除。全部消除即为通关，使用提示按钮可以获得帮助。</Text>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hintBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#e8e0cc', justifyContent: 'center', alignItems: 'center',
  },
  hintText: { fontSize: 18 },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  boardWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  row: { flexDirection: 'row' },
  cell: {
    width: CELL,
    height: CELL,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.8)',
    margin: 2,
    borderRadius: 8,
  },
  cellSelected: {
    backgroundColor: 'rgba(66,165,245,0.3)',
    borderWidth: 2,
    borderColor: '#42a5f5',
  },
  cellHinted: {
    backgroundColor: 'rgba(255,69,120,0.2)',
    borderWidth: 2,
    borderColor: '#ff4578',
  },
  emoji: { fontSize: CELL * 0.6 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36, alignItems: 'center',
    minWidth: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 24 },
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
