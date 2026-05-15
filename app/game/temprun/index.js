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
const LANE_COUNT = 3;
const LANE_WIDTH = width / LANE_COUNT;
const PLAYER_WIDTH = Math.floor(40 * scale);
const PLAYER_HEIGHT = Math.floor(60 * scale);
const PLAYER_Y = height * 0.7;
const OBSTACLE_WIDTH = Math.floor(50 * scale);
const OBSTACLE_HEIGHT = Math.floor(60 * scale);
const INITIAL_SPEED = 4;
const MAX_SPEED = 10;

export default function TempleRunGame() {
  const [lane, setLane] = useState(1); // 0, 1, 2
  const [obstacles, setObstacles] = useState([]);
  const [playerState, setPlayerState] = useState('run'); // 'run', 'jump', 'slide'
  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const laneRef = useRef(lane);
  laneRef.current = lane;
  const obstaclesRef = useRef(obstacles);
  obstaclesRef.current = obstacles;
  const playerStateRef = useRef(playerState);
  playerStateRef.current = playerState;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;

  const playerY = useSharedValue(PLAYER_Y);
  const playerScale = useSharedValue(1);
  const playerTranslateX = useSharedValue(
    LANE_WIDTH / 2 - PLAYER_WIDTH / 2 + LANE_WIDTH * 1,
  );

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);
  const jumpVelocityRef = useRef(0);
  const isJumpingRef = useRef(false);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  useEffect(() => {
    playerTranslateX.value = withSpring(
      LANE_WIDTH / 2 - PLAYER_WIDTH / 2 + LANE_WIDTH * lane,
      { damping: 20, stiffness: 150 },
    );
  }, [lane, playerTranslateX]);

  const spawnObstacle = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const obstacleLane = Math.floor(Math.random() * LANE_COUNT);
    const type = Math.random() > 0.5 ? 'block' : 'block'; // could expand to barriers
    setObstacles(p => [
      ...p,
      {
        id: Date.now() + Math.random(),
        lane: obstacleLane,
        y: -OBSTACLE_HEIGHT,
        type,
      },
    ]);
  }, []);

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
        const newY = obs.y + curSpeed;
        if (newY > height + 50) continue;
        updated.push({ ...obs, y: newY });
      }
      return updated;
    });

    // Jump physics
    if (isJumpingRef.current) {
      jumpVelocityRef.current += 0.5;
      const newY = playerY.value + jumpVelocityRef.current;
      if (newY >= PLAYER_Y) {
        playerY.value = PLAYER_Y;
        isJumpingRef.current = false;
        setPlayerState('run');
      } else {
        playerY.value = newY;
      }
    }

    // Increment score
    setScore(s => s + 1);

    // Increase speed
    setSpeed(s => Math.min(MAX_SPEED, s + 0.003));

    // Collision detection
    const curObstacles = obstaclesRef.current;
    const curLane = laneRef.current;
    const pY = playerY.value;

    for (const obs of curObstacles) {
      if (obs.lane !== curLane) continue;
      if (playerStateRef.current === 'jump') {
        // Jump over obstacles (extra clearance needed for tall obstacles)
        if (pY <= obs.y + OBSTACLE_HEIGHT - 20 && pY >= obs.y - 30) {
          // Still collide if jumping and obstacle at same height
          const playerBottom = pY + PLAYER_HEIGHT;
          const obsBottom = obs.y + OBSTACLE_HEIGHT;
          if (playerBottom > obs.y && pY < obsBottom) {
            if (pY <= obs.y) continue; // jumping over top
          }
        }
      } else if (playerStateRef.current === 'slide') {
        if (pY + PLAYER_HEIGHT > obs.y + 10 && pY < obs.y + OBSTACLE_HEIGHT) {
          endGame();
          return;
        }
      } else {
        // Running - check full collision
        const playerBottom = pY + PLAYER_HEIGHT;
        const playerTop = pY;
        const obsBottom = obs.y + OBSTACLE_HEIGHT;
        if (playerBottom > obs.y + 15 && playerTop < obsBottom - 15) {
          endGame();
          return;
        }
      }
    }

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [endGame, playerY]);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setLane(1);
    setObstacles([]);
    setPlayerState('run');
    setScore(0);
    setSpeed(INITIAL_SPEED);
    setGameOver(false);
    overlayOpacity.value = 0;
    playerY.value = PLAYER_Y;
    playerScale.value = 1;
    playerTranslateX.value = LANE_WIDTH / 2 - PLAYER_WIDTH / 2 + LANE_WIDTH;
    isJumpingRef.current = false;
    jumpVelocityRef.current = 0;

    spawnTimerRef.current = setInterval(spawnObstacle, 1500);

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [gameLoopFn, overlayOpacity, playerScale, playerTranslateX, playerY, spawnObstacle]);

  const jump = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    if (playerStateRef.current !== 'run') return;
    setPlayerState('jump');
    isJumpingRef.current = true;
    jumpVelocityRef.current = -12;
    playerScale.value = withSpring(0.8, { damping: 10 });
  }, [playerScale]);

  const slide = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    if (playerStateRef.current !== 'run') return;
    setPlayerState('slide');
    playerScale.value = withSpring(0.6, { damping: 10 });
    setTimeout(() => {
      if (playerStateRef.current === 'slide') {
        setPlayerState('run');
        playerScale.value = withSpring(1, { damping: 10 });
      }
    }, 600);
  }, [playerScale]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !gameOverRef.current,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 || Math.abs(g.dy) > 20,
      onPanResponderRelease: (_, g) => {
        const { dx, dy } = g;
        if (Math.abs(dx) > Math.abs(dy)) {
          // Horizontal swipe
          if (dx > 30) {
            setLane(l => Math.min(2, l + 1));
          } else if (dx < -30) {
            setLane(l => Math.max(0, l - 1));
          }
        } else {
          // Vertical swipe
          if (dy < -30) {
            jump();
          } else if (dy > 30) {
            slide();
          }
        }
      },
    }),
  ).current;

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
    transform: [
      { translateX: playerTranslateX.value },
      { scale: playerScale.value },
    ],
    top: playerY.value,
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
        <Text style={styles.title}>神庙逃亡</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          距离：{Math.floor(score / 10)}m
        </Animated.Text>
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* Lane indicators */}
        {[0, 1, 2].map(l => (
          <View
            key={l}
            style={[
              styles.laneLine,
              { left: l * LANE_WIDTH + LANE_WIDTH / 2 - 1 },
            ]}
          />
        ))}

        {/* Road surface */}
        <View style={styles.road} />

        {/* Obstacles */}
        {obstacles.map(obs => (
          <View
            key={obs.id}
            style={[
              styles.obstacle,
              {
                left: obs.lane * LANE_WIDTH + (LANE_WIDTH - OBSTACLE_WIDTH) / 2,
                top: obs.y,
              },
            ]}
          />
        ))}

        {/* Player */}
        <Animated.View style={[styles.player, playerAnimStyle]}>
          <Text style={styles.playerEmoji}>
            {playerState === 'slide' ? '🏃' : playerState === 'jump' ? '🤾' : '🏃'}
          </Text>
        </Animated.View>

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}
            activeOpacity={0.7}
          >
            <Text style={styles.startTitle}>🏃 神庙逃亡</Text>
            <Text style={styles.startDesc}>
              左右滑动切换跑道，上滑跳跃，下滑滑行
            </Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Control buttons */}
      {gameStarted && !gameOver && (
        <View style={styles.controls}>
          <TouchableOpacity
            style={styles.ctrlBtn}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setLane(l => Math.max(0, l - 1)); }}
          >
            <Text style={styles.ctrlText}>◀</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.ctrlBtn, styles.ctrlJump]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); jump(); }}>
            <Text style={styles.ctrlText}>▲</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.ctrlBtn, styles.ctrlSlide]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); slide(); }}>
            <Text style={styles.ctrlText}>▼</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.ctrlBtn}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setLane(l => Math.min(2, l + 1)); }}
          >
            <Text style={styles.ctrlText}>▶</Text>
          </TouchableOpacity>
        </View>
      )}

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
              <Text style={s.helpText}>左右滑动或点击方向键切换跑道。上滑或点击上键跳跃，下滑或点击下键滑行。避开路上的障碍物向前奔跑。碰到障碍物游戏结束，跑得越远分数越高！</Text>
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
    paddingVertical: 6,
  },
  scoreText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  gameArea: {
    flex: 1,
    backgroundColor: '#2c3e50',
    overflow: 'hidden',
  },
  road: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#34495e',
  },
  laneLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    zIndex: 1,
  },
  obstacle: {
    position: 'absolute',
    width: OBSTACLE_WIDTH,
    height: OBSTACLE_HEIGHT,
    backgroundColor: '#c0392b',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#e74c3c',
    zIndex: 5,
  },
  player: {
    position: 'absolute',
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  playerEmoji: { fontSize: 40 },
  startWrap: {
    position: 'absolute',
    top: '30%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#ecf0f1' },
  startDesc: { fontSize: 15, color: '#bdc3c7', textAlign: 'center' },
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
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  ctrlBtn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    backgroundColor: '#e8e0cc',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d5cda8',
  },
  ctrlJump: { backgroundColor: '#42a5f5' },
  ctrlSlide: { backgroundColor: '#ff9f43' },
  ctrlText: { fontSize: BTN >= 72 ? 22 : 18, color: '#333', fontWeight: 'bold' },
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
