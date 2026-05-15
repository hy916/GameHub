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
const GROUND_Y = height * 0.7;
const PLAYER_X = 80;
const PLAYER_WIDTH = Math.floor(40 * scale);
const PLAYER_HEIGHT = Math.floor(50 * scale);
const OBSTACLE_WIDTH = Math.floor(30 * scale);
const OBSTACLE_HEIGHT = Math.floor(40 * scale);
const GROUND_HEIGHT = 20;
const INITIAL_SPEED = 5;
const MAX_SPEED = 12;
const GRAVITY = 0.8;
const JUMP_VEL = -12;
const DOUBLE_JUMP_VEL = -9;

export default function RunnerGame() {
  const [obstacles, setObstacles] = useState([]);
  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [jumpCount, setJumpCount] = useState(0); // 0 = ground, 1 = first jump, 2 = double jump
  const [showHelp, setShowHelp] = useState(false);

  const playerYRef = useRef(GROUND_Y - PLAYER_HEIGHT);
  const playerVyRef = useRef(0);
  const playerY = useSharedValue(GROUND_Y - PLAYER_HEIGHT);
  const playerScale = useSharedValue(1);
  const playerRotation = useSharedValue(0);

  const obstaclesRef = useRef(obstacles);
  obstaclesRef.current = obstacles;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const jumpCountRef = useRef(jumpCount);
  jumpCountRef.current = jumpCount;

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const spawnObstacle = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const type = Math.random() > 0.4 ? 'cactus' : 'rock';
    const h = type === 'cactus' ? OBSTACLE_HEIGHT : OBSTACLE_HEIGHT * 0.7;
    setObstacles(p => [
      ...p,
      {
        id: Date.now() + Math.random(),
        x: width + OBSTACLE_WIDTH,
        height: h,
        type,
      },
    ]);
  }, []);

  const jump = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    const jc = jumpCountRef.current;
    if (jc >= 2) return;

    if (jc === 0) {
      playerVyRef.current = JUMP_VEL;
      setJumpCount(1);
      playerScale.value = withSpring(0.85, { damping: 10 });
      playerRotation.value = withSpring(-15, { damping: 15 });
    } else if (jc === 1) {
      playerVyRef.current = DOUBLE_JUMP_VEL;
      setJumpCount(2);
      playerScale.value = withSpring(0.75, { damping: 10 });
      playerRotation.value = withSpring(-30, { damping: 15 });
    }
  }, [playerRotation, playerScale]);

  const endGame = useCallback(() => {
    setGameOver(true);
    gameStartedRef.current = false;
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, []);

  const gameLoopFn = useCallback(() => {
    if (gameOverRef.current) return;

    const curSpeed = speedRef.current;

    // Move obstacles
    setObstacles(p => {
      const updated = [];
      for (const obs of p) {
        const newX = obs.x - curSpeed;
        if (newX < -OBSTACLE_WIDTH - 20) continue;
        updated.push({ ...obs, x: newX });
      }
      return updated;
    });

    // Player physics
    let py = playerYRef.current;
    let vy = playerVyRef.current;
    vy += GRAVITY;
    py += vy;

    if (py >= GROUND_Y - PLAYER_HEIGHT) {
      py = GROUND_Y - PLAYER_HEIGHT;
      vy = 0;
      if (jumpCountRef.current > 0) {
        setJumpCount(0);
        playerScale.value = withSpring(1, { damping: 10 });
        playerRotation.value = withSpring(0, { damping: 10 });
      }
    }

    playerYRef.current = py;
    playerVyRef.current = vy;
    playerY.value = py;

    // Collision detection
    const curObstacles = obstaclesRef.current;
    const playerLeft = PLAYER_X;
    const playerRight = PLAYER_X + PLAYER_WIDTH - 10;
    const playerTop = py;
    const playerBottom = py + PLAYER_HEIGHT;

    for (const obs of curObstacles) {
      const obsLeft = obs.x;
      const obsRight = obs.x + OBSTACLE_WIDTH;
      const obsTop = GROUND_Y - obs.height;
      const obsBottom = GROUND_Y;

      if (
        playerRight > obsLeft + 5 &&
        playerLeft < obsRight - 5 &&
        playerBottom > obsTop + 8 &&
        playerTop < obsBottom - 8
      ) {
        endGame();
        return;
      }
    }

    // Score
    setScore(s => s + 1);
    if (speedRef.current < MAX_SPEED) {
      setSpeed(s => s + 0.002);
    }

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [endGame, playerRotation, playerScale, playerY]);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setObstacles([]);
    setScore(0);
    setSpeed(INITIAL_SPEED);
    setGameOver(false);
    setJumpCount(0);
    overlayOpacity.value = 0;
    playerY.value = GROUND_Y - PLAYER_HEIGHT;
    playerScale.value = 1;
    playerRotation.value = 0;
    playerYRef.current = GROUND_Y - PLAYER_HEIGHT;
    playerVyRef.current = 0;

    spawnTimerRef.current = setInterval(spawnObstacle, 1500);
    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [gameLoopFn, overlayOpacity, playerRotation, playerScale, playerY, spawnObstacle]);

  const restartGame = useCallback(() => {
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    };
  }, []);

  const playerAnimStyle = useAnimatedStyle(() => ({
    top: playerY.value,
    transform: [
      { scale: playerScale.value },
      { rotate: `${playerRotation.value}deg` },
    ],
  }));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>酷跑闯关</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.scoreText}>
          距离：{Math.floor(score / 10)}m
        </Text>
        <Text style={styles.jumpHint}>
          {jumpCount === 0 ? '点击跳跃' : jumpCount === 1 ? '再次点击二段跳' : '空中'}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.gameArea}
        activeOpacity={1}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (!gameStarted) {
            startGame();
          } else {
            jump();
          }
        }}
      >
        {/* Sky */}
        <View style={styles.sky}>
          {/* Moving background elements */}
          {Array.from({ length: 5 }, (_, i) => (
            <View
              key={`cloud-${i}`}
              style={[
                styles.cloud,
                {
                  top: 40 + i * 50,
                  left: ((score * 0.5 + i * 200) % (width + 100)) - 50,
                },
              ]}
            />
          ))}
        </View>

        {/* Ground */}
        <View style={styles.ground} />

        {/* Obstacles */}
        {obstacles.map(obs => (
          <View
            key={obs.id}
            style={[
              styles.obstacle,
              {
                left: obs.x,
                top: GROUND_Y - obs.height,
                height: obs.height,
                backgroundColor: obs.type === 'cactus' ? '#27ae60' : '#95a5a6',
              },
            ]}
          />
        ))}

        {/* Player */}
        <Animated.View style={[styles.player, playerAnimStyle]}>
          <Text style={styles.playerEmoji}>
            {jumpCount === 0 ? '🏃' : jumpCount === 1 ? '🤸' : '🦸'}
          </Text>
        </Animated.View>

        {!gameStarted && (
          <View style={styles.startWrap}>
            <Text style={styles.startTitle}>🏃 酷跑闯关</Text>
            <Text style={styles.startDesc}>点击跳跃，再点二段跳，避开障碍物！</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </View>
        )}
      </TouchableOpacity>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>
              距离：{Math.floor(score / 10)}m
            </Text>
            {bestScore > 0 && (
              <Text style={styles.bestText}>
                最高：{Math.floor(bestScore / 10)}m
              </Text>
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
              <Text style={s.helpText}>点击屏幕跳跃避开障碍物，在空中再次点击可触发二段跳。避开仙人掌和石块，跑得越远分数越高。碰到任何障碍物游戏立即结束，挑战最高纪录！</Text>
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
  scoreText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  jumpHint: { fontSize: 12, color: '#aaa' },
  gameArea: {
    flex: 1,
    overflow: 'hidden',
  },
  sky: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#87CEEB',
    height: GROUND_Y,
  },
  cloud: {
    position: 'absolute',
    width: 60,
    height: 25,
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderRadius: 14,
  },
  ground: {
    position: 'absolute',
    top: GROUND_Y,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
    backgroundColor: '#8B5E3C',
    zIndex: 2,
  },
  obstacle: {
    position: 'absolute',
    width: OBSTACLE_WIDTH,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'rgba(0,0,0,0.2)',
    zIndex: 5,
  },
  player: {
    position: 'absolute',
    left: PLAYER_X,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  playerEmoji: { fontSize: 36 },
  startWrap: {
    position: 'absolute',
    top: '25%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#2c3e50' },
  startDesc: { fontSize: 14, color: '#34495e', textAlign: 'center' },
  startBtn: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    backgroundColor: '#e74c3c',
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
