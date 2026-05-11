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
const ROWS = 8;
const COLS = 8;
const GEMS = ['💎', '🔮', '💠', '🔷', '💍', '✨'];
const GEM_COUNT = GEMS.length;
const CELL = Math.floor((width - 32) / COLS);
const BOARD_S = CELL * COLS;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

function randomGem() { return Math.floor(Math.random() * GEM_COUNT); }

function createBoard() {
  const b = [];
  for (let r = 0; r < ROWS; r++) {
    b.push([]);
    for (let c = 0; c < COLS; c++) {
      let g;
      do { g = randomGem(); }
      while (
        (c >= 2 && b[r][c - 1] === g && b[r][c - 2] === g) ||
        (r >= 2 && b[r - 1][c] === g && b[r - 2][c] === g)
      );
      b[r].push(g);
    }
  }
  return b;
}

function findMatches(board) {
  const matched = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] === null) continue;
      const g = board[r][c];
      let len = 1;
      while (c + len < COLS && board[r][c + len] === g) len++;
      if (len >= 3) for (let i = 0; i < len; i++) matched.add(`${r},${c + i}`);
      len = 1;
      while (r + len < ROWS && board[r + len] && board[r + len][c] === g) len++;
      if (len >= 3) for (let i = 0; i < len; i++) matched.add(`${r + i},${c}`);
    }
  }
  return matched;
}

function applyGravity(board) {
  const b = board.map(r => [...r]);
  for (let c = 0; c < COLS; c++) {
    let w = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (b[r][c] !== null) b[w--][c] = b[r][c];
    }
    while (w >= 0) b[w--][c] = randomGem();
  }
  return b;
}

function Overlay({ score, combo, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>💎</Text>
        <Text style={styles.overlayTitle}>游戏结束</Text>
        <Text style={styles.overlayScore}>得分：{score}</Text>
        <Text style={styles.overlayCombo}>最大连击：{combo}x</Text>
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

export default function BejeweledGame() {
  const [board, setBoard] = useState(() => createBoard());
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [moves, setMoves] = useState(30);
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

  const processCascade = useCallback((b, baseScore, currentCombo) => {
    let board = b.map(r => [...r]);
    let totalScore = baseScore;
    let cascadeLevel = 0;

    while (true) {
      const matches = findMatches(board);
      if (matches.size === 0) break;
      cascadeLevel++;
      const multiplier = cascadeLevel * currentCombo;
      totalScore += matches.size * 10 * multiplier;
      matches.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        board[r][c] = null;
      });
      board = applyGravity(board);
    }

    return { board, score: totalScore, cascade: cascadeLevel };
  }, []);

  const handlePress = useCallback((r, c) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (animating || gameOver) return;

    if (!selected) {
      setSelected({ r, c });
      return;
    }

    const { r: sr, c: sc } = selected;
    const dr = Math.abs(r - sr);
    const dc = Math.abs(c - sc);

    if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) {
      setSelected({ r, c });
      return;
    }

    setAnimating(true);
    const newBoard = board.map(row => [...row]);
    [newBoard[sr][sc], newBoard[r][c]] = [newBoard[r][c], newBoard[sr][sc]];

    const afterSwap = findMatches(newBoard);
    if (afterSwap.size === 0) {
      // Invalid swap, revert
      setTimeout(() => {
        setBoard(board.map(row => [...row]));
        setAnimating(false);
      }, 150);
      setSelected(null);
      return;
    }

    setSelected(null);
    setTimeout(() => {
      playSound();
      const result = processCascade(newBoard, 0, 1);
      setBoard(result.board);
      setScore(prev => prev + result.score);
      setCombo(result.cascade);
      setMaxCombo(prev => Math.max(prev, result.cascade));
      const newMoves = moves - 1;
      setMoves(newMoves);
      if (newMoves <= 0) setGameOver(true);
      setAnimating(false);
    }, 100);
  }, [board, selected, animating, gameOver, moves, playSound, processCascade]);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try { await soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const restart = useCallback(() => {
    setBoard(createBoard());
    setSelected(null);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setAnimating(false);
    setMoves(30);
    setGameOver(false);
  }, []);

  const isSelected = (r, c) => selected && selected.r === r && selected.c === c;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.scoreText}>得分：{score}</Text>
          <Text style={styles.moveText}>剩余步数：{moves}</Text>
        </View>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartIcon}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.boardWrap}>
        <View style={styles.board}>
          {board.map((row, r) =>
            row.map((gem, c) =>
              gem !== null ? (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  onPress={() => handlePress(r, c)}
                  activeOpacity={0.7}
                  style={[
                    styles.cell,
                    { left: c * CELL + 3, top: r * CELL + 3 },
                    isSelected(r, c) && styles.cellSel,
                  ]}
                >
                  <Text style={styles.gemText}>{GEMS[gem]}</Text>
                </TouchableOpacity>
              ) : null
            )
          )}
        </View>
      </View>

      {combo > 1 && (
        <Text style={styles.comboText}>{combo}x 连击！</Text>
      )}

      {gameOver && (
        <Overlay score={score} combo={maxCombo}
          onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击相邻宝石交换位置，三个或以上相同宝石连成一线即可消除。每步操作都能触发连锁消除，30步内争取最高分！</Text>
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
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.05)', position: 'relative',
  },
  cell: {
    position: 'absolute',
    width: CELL - 6, height: CELL - 6,
    borderRadius: 10, backgroundColor: '#fff',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1, shadowRadius: 2, elevation: 2,
  },
  cellSel: {
    backgroundColor: 'rgba(66,165,245,0.2)',
    borderWidth: 2, borderColor: '#42a5f5',
  },
  gemText: { fontSize: CELL * 0.5 },
  comboText: {
    textAlign: 'center', fontSize: 22, fontWeight: 'bold',
    color: '#ff4578', marginVertical: 8,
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
  overlayCombo: { fontSize: 14, color: '#666', marginBottom: 20 },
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
