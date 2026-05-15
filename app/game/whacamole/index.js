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
import * as Haptics from 'expo-haptics';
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
const GAME_DURATION = 30;
const COL_COUNT = 3;
const ROW_COUNT = 3;
const HOLE_SIZE = Math.floor(75 * scale);
const MOLE_SIZE = Math.floor(HOLE_SIZE * 0.8);
const GRID_GAP = Math.floor(14 * scale);
const GRID_WIDTH = COL_COUNT * HOLE_SIZE + (COL_COUNT - 1) * GRID_GAP;

export default function WhackAMoleGame() {
  const [moles, setMoles] = useState(Array(9).fill(false));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [, setSpeed] = useState(1000);
  const [bestScore, setBestScore] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const molesRef = useRef(moles);
  molesRef.current = moles;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const timerRef = useRef(null);
  const moleTimerRef = useRef(null);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const spawnMole = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const idx = Math.floor(Math.random() * 9);
    setMoles(p => {
      const n = [...p];
      n[idx] = true;
      return n;
    });

    // Hide after a short time
    const hideTime = Math.random() * 400 + 500;
    setTimeout(() => {
      setMoles(p => {
        const n = [...p];
        n[idx] = false;
        return n;
      });
    }, hideTime);
  }, []);

  const endGame = useCallback(() => {
    setGameOver(true);
    if (timerRef.current) clearInterval(timerRef.current);
    if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, []);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setScore(0);
    setTimeLeft(GAME_DURATION);
    setGameOver(false);
    setMoles(Array(9).fill(false));
    setSpeed(1000);
    overlayOpacity.value = 0;

    timerRef.current = setInterval(() => {
      const t = timeLeftRef.current - 1;
      setTimeLeft(t);
      if (t <= 0) {
        endGame();
      }
    }, 1000);

    const scheduleMole = () => {
      if (gameOverRef.current) return;
      spawnMole();
      const newSpeed = Math.max(300, 1000 - scoreRef.current * 5);
      setSpeed(newSpeed);
      moleTimerRef.current = setTimeout(scheduleMole, newSpeed);
    };
    moleTimerRef.current = setTimeout(scheduleMole, 300);
  }, [endGame, overlayOpacity, spawnMole]);

  const whack = useCallback(
    (idx) => {
      if (!gameStartedRef.current || gameOverRef.current) return;
      if (!molesRef.current[idx]) {
        setScore(s => Math.max(0, s - 1));
        return;
      }
      setMoles(p => {
        const n = [...p];
        n[idx] = false;
        return n;
      });
      const newScore = scoreRef.current + 10;
      setScore(newScore);
      scoreScale.value = withSpring(1.3, { damping: 10 }, () => {
        scoreScale.value = withSpring(1);
      });
    },
    [scoreScale],
  );

  const restartGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
    };
  }, []);

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const renderHole = (idx) => {
    const col = idx % COL_COUNT;
    const row = Math.floor(idx / COL_COUNT);
    const left = col * (HOLE_SIZE + GRID_GAP);
    const top = row * (HOLE_SIZE + GRID_GAP + 10);

    return (
      <TouchableOpacity
        key={idx}
        style={[styles.holeCell, { left, top }]}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); whack(idx); }}
        activeOpacity={0.7}
      >
        {/* Hole */}
        <View style={styles.hole}>
          {moles[idx] && (
            <View style={styles.mole}>
              <Text style={styles.moleFace}>🐹</Text>
              <View style={styles.moleBody} />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>打地鼠</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <View style={styles.timerWrap}>
          <Text style={styles.timerText}>{timeLeft}s</Text>
        </View>
      </View>

      <View style={styles.gameArea}>
        {/* Hammer cursor hint animated on whack? Just show grid */}
        <View style={styles.grid}>
          {Array.from({ length: 9 }, (_, i) => renderHole(i))}
        </View>

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}
            activeOpacity={0.7}
          >
            <Text style={styles.startTitle}>🔨 打地鼠</Text>
            <Text style={styles.startDesc}>快速点击冒出的地鼠！</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </TouchableOpacity>
        )}
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>⏰</Text>
            <Text style={styles.overlayTitle}>时间到！</Text>
            <Text style={styles.overlayScore}>最终得分：{score}</Text>
            {bestScore > 0 && (
              <Text style={styles.bestText}>最高分：{bestScore}</Text>
            )}
            <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>快速点击从洞中冒出的地鼠得分。点击空穴会扣分，要认准地鼠再打。地鼠出现速度会随得分加快。每局游戏30秒，争取得分最高！</Text>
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
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#42a5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  timerWrap: {
    backgroundColor: '#333',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  timerText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  gameArea: { flex: 1 },
  grid: {
    position: 'relative',
    width: GRID_WIDTH,
    height: (HOLE_SIZE + 10) * ROW_COUNT + GRID_GAP * 2,
    alignSelf: 'center',
    marginTop: 20,
  },
  holeCell: {
    position: 'absolute',
    width: HOLE_SIZE,
    height: HOLE_SIZE + 20,
  },
  hole: {
    width: HOLE_SIZE,
    height: HOLE_SIZE,
    borderRadius: HOLE_SIZE / 2,
    backgroundColor: '#5D4037',
    justifyContent: 'flex-end',
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#3E2723',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  mole: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  moleFace: { fontSize: 36 },
  moleBody: {
    width: MOLE_SIZE - 10,
    height: 20,
    backgroundColor: '#8D6E63',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  startWrap: {
    position: 'absolute',
    top: '30%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#333' },
  startDesc: { fontSize: 15, color: '#888' },
  startBtn: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    backgroundColor: '#ff4578',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
    overflow: 'hidden',
    marginTop: 8,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    minWidth: 260,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 8 },
  bestText: { fontSize: 14, color: '#42a5f5', fontWeight: '600', marginBottom: 16 },
  overlayBtn: {
    backgroundColor: '#42a5f5',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
});
