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
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const SOUND_POP = require('../../../assets/audio/pop.mp3');

const { width, height } = Dimensions.get('window');
const SIZE = 4;
const GAP = 12;
const BOARD_PAD = 16;
const CELL = Math.floor((width - BOARD_PAD * 2 - GAP * (SIZE - 1)) / SIZE);
const BOARD_W = CELL * SIZE + GAP * (SIZE - 1);

const COLORS = {
  0:     { bg: 'rgba(238,228,218,0.35)', fg: 'transparent' },
  2:     { bg: '#eee4da', fg: '#776e65' },
  4:     { bg: '#ede0c8', fg: '#776e65' },
  8:     { bg: '#f2b179', fg: '#f9f6f2' },
  16:    { bg: '#f59563', fg: '#f9f6f2' },
  32:    { bg: '#f67c5f', fg: '#f9f6f2' },
  64:    { bg: '#f65e3b', fg: '#f9f6f2' },
  128:   { bg: '#edcf72', fg: '#f9f6f2' },
  256:   { bg: '#edcc61', fg: '#f9f6f2' },
  512:   { bg: '#edc850', fg: '#f9f6f2' },
  1024:  { bg: '#edc53f', fg: '#f9f6f2' },
  2048:  { bg: '#edc22e', fg: '#f9f6f2' },
  4096:  { bg: '#3c3a32', fg: '#f9f6f2' },
  8192:  { bg: '#2c2a22', fg: '#f9f6f2' },
};

function fontSize(v) {
  if (v < 100) return Math.floor(CELL * 0.48);
  if (v < 1000) return Math.floor(CELL * 0.38);
  if (v < 10000) return Math.floor(CELL * 0.28);
  return Math.floor(CELL * 0.22);
}

// 游戏逻辑（纯函数，无副作用）
function emptyBoard() { return Array.from({ length: SIZE }, () => Array(SIZE).fill(0)); }

function addTile(board) {
  const empty = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (board[r][c] === 0) empty.push([r, c]);
  if (empty.length === 0) return { board, added: null };
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const nb = board.map(row => [...row]);
  nb[r][c] = Math.random() < 0.9 ? 2 : 4;
  return { board: nb, added: [r, c] };
}

function initBoard() {
  const a = addTile(emptyBoard());
  return addTile(a.board).board;
}

function slideLine(line) {
  const arr = line.filter(v => v !== 0);
  const merged = [];
  let score = 0;
  let i = 0;
  while (i < arr.length) {
    if (i + 1 < arr.length && arr[i] === arr[i + 1]) {
      merged.push(arr[i] * 2);
      score += arr[i] * 2;
      i += 2;
    } else { merged.push(arr[i]); i++; }
  }
  while (merged.length < SIZE) merged.push(0);
  return { result: merged, score };
}

function moveBoard(board, dir) {
  const nb = board.map(r => [...r]);
  let totalScore = 0, moved = false;

  const extract = (i) => dir === 'left' || dir === 'right' ? nb[i] : nb.map(r => r[i]);
  const inject = (i, arr) => {
    if (dir === 'left' || dir === 'right') nb[i] = arr;
    else for (let r = 0; r < SIZE; r++) nb[r][i] = arr[r];
  };
  const needsReverse = dir === 'right' || dir === 'down';

  for (let i = 0; i < SIZE; i++) {
    const line = extract(i);
    const input = needsReverse ? [...line].reverse() : [...line];
    const { result, score } = slideLine(input);
    totalScore += score;
    const final = needsReverse ? result.reverse() : result;
    if (final.join(',') !== line.join(',')) moved = true;
    inject(i, final);
  }
  return { board: nb, score: totalScore, moved };
}

function canMove(b) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (b[r][c] === 0) return true;
      if (r < SIZE - 1 && b[r][c] === b[r + 1][c]) return true;
      if (c < SIZE - 1 && b[r][c] === b[r][c + 1]) return true;
    }
  return false;
}

// ==== Animated Tile ====
function Tile({ value, row, col }) {
  const s = useSharedValue(0);
  useEffect(() => { s.value = withSpring(1, { damping: 14, stiffness: 170 }); }, [s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const c = COLORS[value] || COLORS[8192];

  return (
    <Animated.View style={[st.tile, {
      left: GAP / 2 + col * (CELL + GAP),
      top: GAP / 2 + row * (CELL + GAP),
      width: CELL, height: CELL,
      backgroundColor: c.bg,
    }, anim]}>
      <Text style={[st.tileText, { color: c.fg, fontSize: fontSize(value) }]}>{value}</Text>
    </Animated.View>
  );
}

// ==== Game ====
export default function Game2048() {
  const [board, setBoard] = useState(initBoard);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const boardRef = useRef(board); boardRef.current = board;
  const scoreRef = useRef(score); scoreRef.current = score;
  const bestRef = useRef(best); bestRef.current = best;
  const goRef = useRef(gameOver); goRef.current = gameOver;
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playMergeSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const doMove = useCallback((dir) => {
    if (goRef.current) return;
    const { board: nb, score: add, moved } = moveBoard(boardRef.current, dir);
    if (!moved) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (add > 0) playMergeSound();
    const { board: nb2 } = addTile(nb);
    const ns = scoreRef.current + add;
    setBoard(nb2); setScore(ns);
    if (ns > bestRef.current) setBest(ns);
    const has2048 = nb2.some(r => r.some(v => v >= 2048));
    if (has2048 && !won) setWon(true);
    if (!canMove(nb2)) setGameOver(true);
  }, [playMergeSound, won]);

  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
    onPanResponderRelease: (_, g) => {
      const { dx, dy } = g;
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    },
  })).current;

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(initBoard()); setScore(0); setGameOver(false); setWon(false); setKeepPlaying(false);
  };

  const goOn = () => { setKeepPlaying(true); setWon(false); };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}><Text style={st.backText}>← 返回</Text></TouchableOpacity>
        <Text style={st.title}>2048</Text>
        <View style={st.topAct}>
          <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.rstBtn} onPress={restart}><Text style={st.rstText}>↻</Text></TouchableOpacity>
        </View>
      </View>

      <View style={st.header}>
        <View style={st.scoreBox}>
          <Text style={st.scoreLbl}>得分</Text>
          <Text style={st.scoreVal}>{score}</Text>
        </View>
        <View style={st.scoreBox}>
          <Text style={st.scoreLbl}>最高</Text>
          <Text style={st.scoreVal}>{best}</Text>
        </View>
      </View>

      <View style={st.boardWrap} {...panResponder.panHandlers}>
        <View style={st.boardBg}>
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <View key={`bg-${i}`} style={[st.bgCell, {
              left: GAP / 2 + (i % SIZE) * (CELL + GAP),
              top: GAP / 2 + Math.floor(i / SIZE) * (CELL + GAP),
              width: CELL, height: CELL,
            }]} />
          ))}
          <View style={st.boardFg} pointerEvents="none">
            {board.map((row, ri) => row.map((v, ci) =>
              v !== 0 ? <Tile key={`${ri}-${ci}-${v}`} value={v} row={ri} col={ci} /> : null
            ))}
          </View>
        </View>
      </View>

      <Text style={st.hint}>滑动合并相同数字，目标 2048</Text>

      {(gameOver || (won && !keepPlaying)) && (
        <View style={st.overlay}>
          <View style={st.ovCard}>
            <Text style={st.ovEmoji}>{won ? '🎉' : '😵'}</Text>
            <Text style={st.ovTitle}>{won ? '恭喜！达成 2048！' : '游戏结束'}</Text>
            <Text style={st.ovSub}>{score} 分</Text>
            {won && !keepPlaying && (
              <TouchableOpacity style={[st.ovBtn, { backgroundColor: '#edc22e' }]} onPress={goOn}>
                <Text style={[st.ovBtnT, { color: '#776e65' }]}>继续挑战</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={st.ovBtn} onPress={restart}><Text style={st.ovBtnT}>再来一局</Text></TouchableOpacity>
            <TouchableOpacity style={st.ovBack} onPress={() => router.back()}><Text style={st.ovBackT}>返回首页</Text></TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.hOverlay}><View style={st.hCard}>
          <ScrollView style={{ maxHeight: height * 0.6 }}>
            <Text style={st.hTitle}>2048 · 国际规则</Text>
            <Text style={st.hText}>
              4×4 棋盘，滑动屏幕移动数字方块。相同数字碰撞后合并为两数之和。{'\n\n'}
              每次移动后在空白处随机生成 2（90%）或 4（10%）。{'\n'}
              目标：合成 2048 方块。达到 2048 后可选择继续挑战更高分数。{'\n'}
              棋盘满格且无相邻相同数字时游戏结束。
            </Text>
          </ScrollView>
          <TouchableOpacity style={st.hClose} onPress={() => setShowHelp(false)}><Text style={st.hCloseT}>知道了</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#faf8ef' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 10 },
  backText: { fontSize: 16, color: '#776e65', fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '900', color: '#776e65' },
  topAct: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rstBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#8f7a66', justifyContent: 'center', alignItems: 'center' },
  rstText: { color: '#f9f6f2', fontSize: 20, fontWeight: 'bold' },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#d6cdc4', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 15, fontWeight: '800', color: '#776e65' },

  header: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 12 },
  scoreBox: { backgroundColor: '#bbada0', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 20, alignItems: 'center', minWidth: 90 },
  scoreLbl: { fontSize: 12, color: '#eee4da', fontWeight: '700', textTransform: 'uppercase' },
  scoreVal: { fontSize: 22, color: '#fff', fontWeight: 'bold' },

  boardWrap: { alignItems: 'center' },
  boardBg: { width: BOARD_W + GAP, height: BOARD_W + GAP, backgroundColor: '#bbada0', borderRadius: 8, position: 'relative' },
  bgCell: { position: 'absolute', backgroundColor: 'rgba(238,228,218,0.35)', borderRadius: 6 },
  boardFg: { position: 'absolute', top: 0, left: 0, width: BOARD_W + GAP, height: BOARD_W + GAP, alignSelf: 'center' },

  tile: { position: 'absolute', borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  tileText: { fontWeight: '800' },

  hint: { textAlign: 'center', color: '#bbada0', fontSize: 13, marginTop: 14 },

  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(250,248,239,0.7)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  ovCard: { backgroundColor: '#fff', borderRadius: 20, padding: 32, alignItems: 'center', minWidth: 250, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 8 },
  ovEmoji: { fontSize: 48, marginBottom: 10 },
  ovTitle: { fontSize: 22, fontWeight: 'bold', color: '#776e65', marginBottom: 6 },
  ovSub: { fontSize: 16, color: '#bbada0', marginBottom: 18 },
  ovBtn: { backgroundColor: '#8f7a66', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 20, marginBottom: 8 },
  ovBtnT: { color: '#f9f6f2', fontSize: 15, fontWeight: '700' },
  ovBack: { paddingVertical: 6 },
  ovBackT: { color: '#bbada0', fontSize: 14 },

  hOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  hCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  hTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  hText: { fontSize: 15, color: '#555', lineHeight: 24 },
  hClose: { marginTop: 16, backgroundColor: '#8f7a66', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  hCloseT: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
