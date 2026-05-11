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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BTN = width >= 768 ? 72 : 56;
const ROWS = 6;
const COLS = 6;
const CELL = Math.floor((width - 32) / COLS);
const BOARD_S = CELL * COLS;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

const DROP_LEVELS = 7;
const DROP_COLORS = [
  '#cce5ff', '#99ceff', '#66b5ff', '#339cff',
  '#0080ff', '#0066cc', '#004d99',
];
const DROP_SIZES = [0.35, 0.42, 0.50, 0.58, 0.66, 0.75, 0.85];

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function Overlay({ score, largest, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{largest >= 5 ? '🎉' : '💧'}</Text>
        <Text style={styles.overlayTitle}>游戏结束</Text>
        <Text style={styles.overlayScore}>得分：{score}</Text>
        <Text style={styles.overlayLargest}>
          最大水滴：{DROP_COLORS.map((_, i) => i <= largest - 1 ? '💧' : '').join('') || '无'}
        </Text>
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

function Drop({ row, col, level, isMerging }) {
  const scale = useSharedValue(isMerging ? 0.3 : 1);

  useEffect(() => {
    if (isMerging) {
      scale.value = withSequence(
        withTiming(1.3, { duration: 150 }),
        withTiming(1, { duration: 150 }),
      );
    }
  }, [isMerging]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const size = CELL * DROP_SIZES[Math.min(level, DROP_SIZES.length - 1)];

  return (
    <Animated.View
      style={[{
        position: 'absolute',
        left: col * CELL + (CELL - size) / 2,
        top: row * CELL + (CELL - size) / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: DROP_COLORS[Math.min(level, DROP_COLORS.length - 1)],
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
      }, animStyle]}
    >
      <Text style={{ fontSize: size * 0.5, color: level >= 4 ? '#fff' : '#333', fontWeight: 'bold' }}>
        {level + 1}
      </Text>
    </Animated.View>
  );
}

export default function WaterDropGame() {
  const [board, setBoard] = useState(() => createEmptyBoard());
  const [score, setScore] = useState(0);
  const [largest, setLargest] = useState(0);
  const [mergingCells, setMergingCells] = useState(new Set());
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;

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

  const findMergeChain = useCallback((b, row, col) => {
    if (!b[row][col]) return [];
    const level = b[row][col];
    const visited = new Set();
    const chain = [[row, col]];

    const queue = [[row, col]];
    visited.add(`${row},${col}`);

    while (queue.length) {
      const [cr, cc] = queue.shift();
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = cr + dr;
        const nc = cc + dc;
        const key = `${nr},${nc}`;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS &&
            !visited.has(key) && b[nr][nc] === level) {
          visited.add(key);
          chain.push([nr, nc]);
          queue.push([nr, nc]);
        }
      }
    }
    return chain.length >= 2 ? chain : [];
  }, []);

  const handleCellPress = useCallback((row, col) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (gameOver) return;

    const b = boardRef.current.map(r => [...r]);

    if (b[row][col] !== null) {
      // Try to merge
      const chain = findMergeChain(b, row, col);
      if (chain.length >= 2) {
        const newLevel = Math.min(b[row][col] + 1, DROP_LEVELS - 1);
        const mergeKeys = new Set(chain.map(([r, c]) => `${r},${c}`));
        setMergingCells(mergeKeys);
        setTimeout(() => setMergingCells(new Set()), 400);

        b[row][col] = newLevel;
        for (const [r, c] of chain) {
          if (r === row && c === col) continue;
          b[r][c] = null;
        }
        setBoard(b);
        boardRef.current = b;
        setScore(prev => prev + (newLevel + 1) * 20);
        setLargest(prev => Math.max(prev, newLevel));
        playSound();
        return;
      }
      return;
    }

    // Place a new drop
    b[row][col] = 0;
    const chain = findMergeChain(b, row, col);
    if (chain.length >= 2) {
      const newLevel = Math.min(1, DROP_LEVELS - 1);
      const mergeKeys = new Set(chain.map(([r, c]) => `${r},${c}`));
      setMergingCells(mergeKeys);
      setTimeout(() => setMergingCells(new Set()), 400);

      b[row][col] = newLevel;
      for (const [r, c] of chain) {
        if (r === row && c === col) continue;
        b[r][c] = null;
      }
      setScore(prev => prev + (newLevel + 1) * 20);
      setLargest(prev => Math.max(prev, newLevel));
      playSound();
    }

    setBoard(b);
    boardRef.current = b;

    // Check game over (board full)
    const isFull = b.every(row => row.every(cell => cell !== null));
    if (isFull) {
      // Check if any merges are possible
      let canMerge = false;
      for (let r = 0; r < ROWS && !canMerge; r++) {
        for (let c = 0; c < COLS && !canMerge; c++) {
          if (findMergeChain(b, r, c).length >= 2) canMerge = true;
        }
      }
      if (!canMerge) setGameOver(true);
    }
  }, [gameOver, findMergeChain, playSound]);

  const restart = useCallback(() => {
    setBoard(createEmptyBoard());
    boardRef.current = createEmptyBoard();
    setScore(0);
    setLargest(0);
    setGameOver(false);
    setMergingCells(new Set());
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <View>
          <Text style={styles.scoreText}>得分：{score}</Text>
          <Text style={styles.largestText}>最大：Lv{largest + 1}</Text>
        </View>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartIcon}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.hint}>
        <Text style={styles.hintText}>点击空格放置水滴，相同等级水滴相邻自动合并</Text>
      </View>

      <View style={styles.boardWrap}>
        <View style={styles.board}>
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => (
              <TouchableOpacity
                key={`${r}-${c}`}
                onPress={() => handleCellPress(r, c)}
                activeOpacity={0.7}
                style={[
                  styles.gridCell,
                  {
                    left: c * CELL + 1,
                    top: r * CELL + 1,
                    width: CELL - 2,
                    height: CELL - 2,
                  },
                ]}
              />
            ))
          )}
          {board.map((row, r) =>
            row.map((drop, c) =>
              drop !== null ? (
                <Drop
                  key={`drop-${r}-${c}`}
                  row={r} col={c}
                  level={drop}
                  isMerging={mergingCells.has(`${r},${c}`)}
                />
              ) : null
            )
          )}
        </View>
      </View>

      {gameOver && (
        <Overlay score={score} largest={largest}
          onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击空格放置水滴，点击已有水滴可触发合并。相同等级水滴相邻三个或以上自动合并升级，填满棋盘前尽量合成高级水滴！</Text>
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
  largestText: { fontSize: 12, color: '#888', textAlign: 'center', marginTop: 2 },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  hint: { paddingHorizontal: 16, paddingVertical: 6 },
  hintText: { fontSize: 12, color: '#999', textAlign: 'center' },
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.05)', position: 'relative',
  },
  gridCell: {
    position: 'absolute', borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.5)',
    borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.08)',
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
  overlayLargest: { fontSize: 16, color: '#666', marginBottom: 20 },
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
