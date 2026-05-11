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
const BTN = width >= 768 ? 72 : 56;
const BIRD_SIZE = Math.floor(30 * scale);
const BIRD_X = width * 0.25;
const GRAVITY = 0.5;
const FLAP_VELOCITY = -8;
const PIPE_WIDTH = Math.floor(60 * scale);
const PIPE_GAP = Math.floor(150 * scale);
const PIPE_SPEED = 3;
const PIPE_SPAWN_INTERVAL = 2000;
const GROUND_HEIGHT = Math.floor(80 * scale);

export default function FlappyGame() {
  const [birdY, setBirdY] = useState(height / 2);
  const [birdVel, setBirdVel] = useState(0);
  const [pipes, setPipes] = useState([]);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const birdYRef = useRef(birdY);
  birdYRef.current = birdY;
  const birdVelRef = useRef(birdVel);
  birdVelRef.current = birdVel;
  const pipesRef = useRef(pipes);
  pipesRef.current = pipes;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const birdRotation = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver]);

  const spawnPipe = useCallback(() => {
    const minY = GROUND_HEIGHT + PIPE_GAP / 2;
    const maxY = height - GROUND_HEIGHT - PIPE_GAP / 2;
    const gapCenterY = minY + Math.random() * (maxY - minY);
    const newPipe = {
      id: Date.now(),
      x: width + PIPE_WIDTH,
      gapCenterY,
      passed: false,
    };
    setPipes(p => [...p, newPipe]);
  }, []);

  const flap = useCallback(() => {
    if (gameOverRef.current) return;
    if (!gameStartedRef.current) {
      setGameStarted(true);
      spawnPipe();
      spawnTimerRef.current = setInterval(spawnPipe, PIPE_SPAWN_INTERVAL);
    }
    setBirdVel(FLAP_VELOCITY);
    birdRotation.value = withSpring(-30, { damping: 12 });
    setTimeout(() => {
      birdRotation.value = withSpring(0, { damping: 8 });
    }, 200);
  }, [spawnPipe]);

  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const loop = () => {
      const vel = birdVelRef.current;
      const y = birdYRef.current;

      // Apply gravity
      const newVel = vel + GRAVITY;
      const newY = y + newVel;

      // Ground / ceiling collision
      if (newY + BIRD_SIZE / 2 >= height - GROUND_HEIGHT) {
        setBirdY(height - GROUND_HEIGHT - BIRD_SIZE / 2);
        setBirdVel(0);
        endGame();
        return;
      }
      if (newY - BIRD_SIZE / 2 <= 0) {
        setBirdY(BIRD_SIZE / 2);
        setBirdVel(0);
        endGame();
        return;
      }

      setBirdVel(newVel);
      setBirdY(newY);

      // Check pipe collisions
      const curPipes = pipesRef.current;
      const birdLeft = BIRD_X - BIRD_SIZE / 2;
      const birdRight = BIRD_X + BIRD_SIZE / 2;
      const birdTop = newY - BIRD_SIZE / 2;
      const birdBottom = newY + BIRD_SIZE / 2;

      for (const pipe of curPipes) {
        const pipeLeft = pipe.x - PIPE_WIDTH / 2;
        const pipeRight = pipe.x + PIPE_WIDTH / 2;

        if (birdRight > pipeLeft && birdLeft < pipeRight) {
          const topPipeBottom = pipe.gapCenterY - PIPE_GAP / 2;
          const bottomPipeTop = pipe.gapCenterY + PIPE_GAP / 2;

          if (birdTop < topPipeBottom || birdBottom > bottomPipeTop) {
            endGame();
            return;
          }

          // Score point
          if (!pipe.passed && BIRD_X > pipe.x) {
            pipe.passed = true;
            const newScore = scoreRef.current + 1;
            setScore(newScore);
            scoreScale.value = withSpring(1.4, { damping: 10 }, () => {
              scoreScale.value = withSpring(1);
            });
            if (newScore > bestScoreRef.current) {
              setBestScore(newScore);
            }
          }
        }
      }

      // Move pipes
      const movedPipes = curPipes
        .map(p => ({ ...p, x: p.x - PIPE_SPEED }))
        .filter(p => p.x > -PIPE_WIDTH);
      setPipes(movedPipes);

      gameLoopRef.current = requestAnimationFrame(loop);
    };

    gameLoopRef.current = requestAnimationFrame(loop);
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [gameStarted, gameOver]);

  const endGame = useCallback(() => {
    setGameOver(true);
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
  }, []);

  const restartGame = useCallback(() => {
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    setBirdY(height / 2);
    setBirdVel(0);
    setPipes([]);
    setScore(0);
    setGameOver(false);
    setGameStarted(false);
    overlayOpacity.value = 0;
    birdRotation.value = 0;
    scoreScale.value = 1;
  }, []);

  const birdAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${birdRotation.value}deg` }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          {score}
        </Animated.Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.gameArea}
        activeOpacity={1}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); flap(); }}
      >
        {/* Sky gradient-like background */}
        <View style={styles.sky} />

        {/* Pipes */}
        {pipes.map(pipe => (
          <View key={pipe.id}>
            {/* Top pipe */}
            <View
              style={[
                styles.pipe,
                styles.pipeTop,
                {
                  left: pipe.x - PIPE_WIDTH / 2,
                  height: pipe.gapCenterY - PIPE_GAP / 2,
                },
              ]}
            />
            {/* Bottom pipe */}
            <View
              style={[
                styles.pipe,
                styles.pipeBottom,
                {
                  left: pipe.x - PIPE_WIDTH / 2,
                  top: pipe.gapCenterY + PIPE_GAP / 2,
                  height: height - GROUND_HEIGHT - (pipe.gapCenterY + PIPE_GAP / 2),
                },
              ]}
            />
          </View>
        ))}

        {/* Ground */}
        <View style={styles.ground} />

        {/* Bird */}
        <Animated.View
          style={[
            styles.bird,
            birdAnimStyle,
            { left: BIRD_X - BIRD_SIZE / 2, top: birdY - BIRD_SIZE / 2 },
          ]}
        >
          <View style={styles.birdEye} />
          <View style={styles.birdBeak} />
          <View style={styles.birdWing} />
        </Animated.View>

        {!gameStarted && !gameOver && (
          <View style={styles.startHint}>
            <Text style={styles.startHintText}>点击屏幕开始</Text>
          </View>
        )}
      </TouchableOpacity>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>得分：{score}</Text>
            {bestScore > 0 && (
              <Text style={styles.bestScoreText}>最高分：{bestScore}</Text>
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
              <Text style={s.helpText}>点击屏幕让小鸟飞起，避开上下管道。每安全穿过一根管道得一分。碰到管道、天花板或地面游戏结束。保持节奏，挑战你的最高分！</Text>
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
  scoreText: { fontSize: 28, fontWeight: 'bold', color: '#ff4578' },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#42a5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  gameArea: { flex: 1 },
  sky: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#87CEEB',
    height: height - GROUND_HEIGHT,
  },
  pipe: {
    position: 'absolute',
    width: PIPE_WIDTH,
    backgroundColor: '#2ecc71',
    borderWidth: 2,
    borderColor: '#27ae60',
  },
  pipeTop: { borderBottomWidth: 0 },
  pipeBottom: { borderTopWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  ground: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
    backgroundColor: '#deb472',
    borderTopWidth: 3,
    borderTopColor: '#c49a3c',
  },
  bird: {
    position: 'absolute',
    width: BIRD_SIZE,
    height: BIRD_SIZE,
    backgroundColor: '#f1c40f',
    borderRadius: BIRD_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    borderWidth: 2,
    borderColor: '#f39c12',
  },
  birdEye: {
    position: 'absolute',
    right: 8,
    top: 7,
    width: 7,
    height: 7,
    backgroundColor: '#fff',
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#333',
  },
  birdBeak: {
    position: 'absolute',
    right: -4,
    top: 12,
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 6,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#e74c3c',
  },
  birdWing: {
    position: 'absolute',
    left: 4,
    top: 10,
    width: 12,
    height: 8,
    backgroundColor: '#f39c12',
    borderRadius: 4,
  },
  startHint: {
    position: 'absolute',
    top: '40%',
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
  },
  startHintText: { color: '#fff', fontSize: 16, fontWeight: '600' },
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
  bestScoreText: { fontSize: 14, color: '#42a5f5', fontWeight: '600', marginBottom: 16 },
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
