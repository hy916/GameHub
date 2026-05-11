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
const SIZE = 4;
const GAP = Math.round(8 * scale);
const PADDING = 16;
const CELL_SIZE = Math.floor((width - PADDING * 2 - GAP * (SIZE + 1)) / SIZE);

const COLORS = {
  2:    { bg: '#eee4da', fg: '#776e65' },
  4:    { bg: '#ede0c8', fg: '#776e65' },
  8:    { bg: '#f2b179', fg: '#fff' },
  16:   { bg: '#f59563', fg: '#fff' },
  32:   { bg: '#f67c5f', fg: '#fff' },
  64:   { bg: '#f65e3b', fg: '#fff' },
  128:  { bg: '#edcf72', fg: '#fff' },
  256:  { bg: '#edcc61', fg: '#fff' },
  512:  { bg: '#edc850', fg: '#fff' },
  1024: { bg: '#edc53f', fg: '#fff' },
  2048: { bg: '#edc22e', fg: '#fff' },
};

function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function addRandomTile(board) {
  const empty = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++)
      if (board[r][c] === 0) empty.push([r, c]);
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const newBoard = board.map(row => [...row]);
  newBoard[r][c] = Math.random() < 0.9 ? 2 : 4;
  return newBoard;
}

function initBoard() {
  return addRandomTile(addRandomTile(emptyBoard()));
}

function slide(row) {
  const arr = row.filter(v => v !== 0);
  const merged = [];
  let score = 0;
  let i = 0;
  while (i < arr.length) {
    if (i + 1 < arr.length && arr[i] === arr[i + 1]) {
      merged.push(arr[i] * 2);
      score += arr[i] * 2;
      i += 2;
    } else {
      merged.push(arr[i]);
      i += 1;
    }
  }
  while (merged.length < SIZE) merged.push(0);
  return { row: merged, score };
}

function moveBoard(board, dir) {
  let newBoard = board.map(r => [...r]);
  let totalScore = 0;
  let moved = false;

  const getRow = (r) => newBoard[r];
  const setRow = (r, row) => { newBoard[r] = row; };

  if (dir === 'left') {
    for (let r = 0; r < SIZE; r++) {
      const { row, score } = slide(getRow(r));
      totalScore += score;
      if (row.join(',') !== board[r].join(',')) moved = true;
      setRow(r, row);
    }
  } else if (dir === 'right') {
    for (let r = 0; r < SIZE; r++) {
      const { row, score } = slide([...getRow(r)].reverse());
      totalScore += score;
      const reversed = [...row].reverse();
      if (reversed.join(',') !== board[r].join(',')) moved = true;
      setRow(r, reversed);
    }
  } else if (dir === 'up') {
    for (let c = 0; c < SIZE; c++) {
      const col = [];
      for (let r = 0; r < SIZE; r++) col.push(newBoard[r][c]);
      const { row, score } = slide(col);
      totalScore += score;
      if (row.join(',') !== col.join(',')) moved = true;
      for (let r = 0; r < SIZE; r++) newBoard[r][c] = row[r];
    }
  } else if (dir === 'down') {
    for (let c = 0; c < SIZE; c++) {
      const col = [];
      for (let r = 0; r < SIZE; r++) col.push(newBoard[r][c]);
      const { row, score } = slide(col.reverse());
      totalScore += score;
      const reversed = row.reverse();
      if (reversed.join(',') !== col.join(',')) moved = true;
      for (let r = 0; r < SIZE; r++) newBoard[r][c] = reversed[r];
    }
  }

  return { board: newBoard, score: totalScore, moved };
}

function isGameOver(b) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (b[r][c] === 0) return false;
      if (r < SIZE - 1 && b[r][c] === b[r + 1][c]) return false;
      if (c < SIZE - 1 && b[r][c] === b[r][c + 1]) return false;
    }
  return true;
}

function Tile({ value, row, col, isNew }) {
  const scale = useSharedValue(isNew ? 0 : 1);
  useEffect(() => {
    if (isNew) scale.value = withSpring(1, { damping: 12, stiffness: 150 });
  }, []);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const color = COLORS[value] || { bg: '#3c3a32', fg: '#fff' };

  return (
    <Animated.View style={[
      s.tile,
      {
        left: GAP + col * (CELL_SIZE + GAP),
        top: GAP + row * (CELL_SIZE + GAP),
        backgroundColor: color.bg,
      },
      anim,
    ]}>
      <Text style={[s.tileText, { color: color.fg, fontSize: value >= 1024 ? 20 : 28 }]}>
        {value}
      </Text>
    </Animated.View>
  );
}

export default function Game() {
  const [board, setBoard] = useState(initBoard);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [win, setWin] = useState(false);
  const [newTiles, setNewTiles] = useState(new Set());
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(
          require('../../../assets/audio/yinxiao.mp3'),
          { volume: 0.5 }
        );
        soundRef.current = sound;
      } catch {}
    })();
    return () => { if (soundRef.current) soundRef.current.unloadAsync(); };
  }, []);

  const playSound = async () => {
    if (soundRef.current) try { await soundRef.current.replayAsync(); } catch {}
  };

  const processMove = useCallback((dir) => {
    if (gameOver || win) return;
    const result = moveBoard(board, dir);
    if (!result.moved) return;

    const afterMove = addRandomTile(result.board);
    const newScore = score + result.score;
    const newSet = new Set();
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        if (afterMove[r][c] !== board[r][c]) newSet.add(`${r},${c}`);

    setBoard(afterMove);
    setScore(newScore);
    setNewTiles(newSet);
    if (newScore > bestScore) setBestScore(newScore);
    playSound();

    const has2048 = afterMove.some(r => r.some(v => v >= 2048));
    if (has2048 && !win) {
      setWin(true);
    } else if (isGameOver(afterMove)) {
      setGameOver(true);
    }
  }, [board, score, bestScore, gameOver, win]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10,
      onPanResponderRelease: (_, g) => {
        const dx = g.dx;
        const dy = g.dy;
        if (Math.abs(dx) < 15 && Math.abs(dy) < 15) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          processMove(dx > 0 ? 'right' : 'left');
        } else {
          processMove(dy > 0 ? 'down' : 'up');
        }
      },
    })
  ).current;

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(initBoard());
    setScore(0);
    setGameOver(false);
    setWin(false);
    setNewTiles(new Set());
  };

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>2048</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.restartBtn} onPress={restart}>
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={s.scoreRow}>
        <View style={s.scoreBox}>
          <Text style={s.scoreLabel}>得分</Text>
          <Text style={s.scoreNum}>{score}</Text>
        </View>
        <View style={s.scoreBox}>
          <Text style={s.scoreLabel}>最高</Text>
          <Text style={s.scoreNum}>{bestScore}</Text>
        </View>
      </View>

      <View style={s.boardWrap} {...panResponder.panHandlers}>
        <View style={s.board}>
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <View
              key={i}
              style={[
                s.cell,
                {
                  left: GAP + (i % SIZE) * (CELL_SIZE + GAP),
                  top: GAP + Math.floor(i / SIZE) * (CELL_SIZE + GAP),
                },
              ]}
            />
          ))}
          {board.map((row, rIdx) =>
            row.map((cell, cIdx) =>
              cell !== 0 ? (
                <Tile
                  key={`${rIdx}-${cIdx}-${cell}`}
                  value={cell}
                  row={rIdx}
                  col={cIdx}
                  isNew={newTiles.has(`${rIdx},${cIdx}`)}
                />
              ) : null
            )
          )}
        </View>
      </View>

      <Text style={s.hint}>滑动屏幕移动方块，相同数字合并</Text>

      {(gameOver || win) && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>{win ? '🎉' : '😵'}</Text>
            <Text style={s.overlayTitle}>{win ? '恭喜！达到 2048！' : '游戏结束'}</Text>
            <Text style={s.overlaySubtitle}>得分：{score}</Text>
            <TouchableOpacity style={s.overlayBtn} onPress={restart}>
              <Text style={s.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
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
                滑动屏幕移动数字方块，相同数字碰撞后合并为两数之和。每次移动后在空白处随机生成一个2或4。目标为合成2048方块，当棋盘满格且无相邻相同数字时游戏结束，达到2048即为胜利。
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
  title: { fontSize: 24, fontWeight: 'bold', color: '#776e65' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  scoreRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 12,
    paddingHorizontal: 16, marginTop: 12, marginBottom: 8,
  },
  scoreBox: {
    backgroundColor: '#bbada0', borderRadius: 8, paddingVertical: 8,
    paddingHorizontal: 24, alignItems: 'center', minWidth: 100,
  },
  scoreLabel: { fontSize: 13, color: '#eee4da', fontWeight: '600' },
  scoreNum: { fontSize: 24, color: '#fff', fontWeight: 'bold' },
  boardWrap: { alignItems: 'center', marginTop: 8 },
  board: {
    width: CELL_SIZE * SIZE + GAP * (SIZE + 1),
    height: CELL_SIZE * SIZE + GAP * (SIZE + 1),
    backgroundColor: '#bbada0', borderRadius: 8,
  },
  cell: {
    position: 'absolute',
    width: CELL_SIZE, height: CELL_SIZE,
    backgroundColor: 'rgba(238,228,218,0.35)', borderRadius: 6,
  },
  tile: {
    position: 'absolute',
    width: CELL_SIZE, height: CELL_SIZE,
    borderRadius: 6,
    justifyContent: 'center', alignItems: 'center',
  },
  tileText: { fontWeight: 'bold' },
  hint: {
    textAlign: 'center', color: '#aaa', fontSize: 13, marginTop: 16,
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
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#776e65', marginBottom: 16 },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7, width: isTablet ? 500 : undefined },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
