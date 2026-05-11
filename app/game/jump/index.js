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
const PLAYER_SIZE = Math.floor(36 * scale);
const PLATFORM_WIDTH = Math.floor(70 * scale);
const PLATFORM_HEIGHT = 20;
const INITIAL_PLATFORM_Y = height * 0.55;
const MAX_POWER = 15;
const GRAVITY = 0.05;

function randomPlatform() {
  const x = 30 + Math.random() * (width - PLATFORM_WIDTH - 60);
  return { id: Date.now() + Math.random(), x, y: 0, width: PLATFORM_WIDTH, height: PLATFORM_HEIGHT, color: getRandomColor() };
}

const PLATFORM_COLORS = ['#ff6b6b', '#ff9f43', '#feca57', '#54a0ff', '#5f27cd', '#1dd1a1', '#ff4578'];
function getRandomColor() {
  return PLATFORM_COLORS[Math.floor(Math.random() * PLATFORM_COLORS.length)];
}

export default function JumpGame() {
  const [platforms, setPlatforms] = useState(() => {
    return [{ id: 0, x: width / 2 - PLATFORM_WIDTH / 2, y: INITIAL_PLATFORM_Y, width: PLATFORM_WIDTH + 20, height: PLATFORM_HEIGHT, color: '#54a0ff', isStart: true }];
  });
  const [playerPos, setPlayerPos] = useState({ x: width / 2, y: INITIAL_PLATFORM_Y - PLAYER_SIZE });
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [pressing, setPressing] = useState(false);
  const [power, setPower] = useState(0);
  const [isJumping, setIsJumping] = useState(false);
  const [currentPlatform, setCurrentPlatform] = useState(0);
  const [direction, setDirection] = useState(1); // 1 = right, -1 = left
  const [showHelp, setShowHelp] = useState(false);

  const platformsRef = useRef(platforms);
  platformsRef.current = platforms;
  const playerPosRef = useRef(playerPos);
  playerPosRef.current = playerPos;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const comboRef = useRef(combo);
  comboRef.current = combo;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const currentPlatformRef = useRef(currentPlatform);
  currentPlatformRef.current = currentPlatform;
  const directionRef = useRef(direction);
  directionRef.current = direction;

  const playerTranslateX = useSharedValue(width / 2);
  const playerTranslateY = useSharedValue(INITIAL_PLATFORM_Y - PLAYER_SIZE);
  const playerScale = useSharedValue(1);
  const playerRotation = useSharedValue(0);
  const powerBarScale = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);
  const comboOpacity = useSharedValue(0);

  const gameLoopRef = useRef(null);
  const pressTimerRef = useRef(null);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver]);

  const generateNextPlatform = useCallback(() => {
    const dir = directionRef.current;
    const currentPlat = platformsRef.current[currentPlatformRef.current];
    if (!currentPlat) return;

    const distX = (30 + Math.random() * (width * 0.35)) * dir;
    let newX = currentPlat.x + currentPlat.width / 2 + distX - PLATFORM_WIDTH / 2;
    // Reverse direction if near edge
    let newDir = dir;
    if (newX < 10 || newX + PLATFORM_WIDTH > width - 10) {
      newX = Math.max(10, Math.min(width - PLATFORM_WIDTH - 10, newX));
      newDir = -dir;
    }
    setDirection(newDir);

    const newPlat = {
      id: Date.now() + Math.random(),
      x: newX,
      y: 0, // will be set when it becomes current
      width: PLATFORM_WIDTH + Math.random() * 20 - 10,
      height: PLATFORM_HEIGHT,
      color: getRandomColor(),
    };

    setPlatforms(p => [...p, newPlat]);
  }, []);

  const startPress = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current || isJumping) return;
    if (gameStartedRef.current) {
      setPressing(true);
      setPower(0);
      // Animate player squishing
      playerScale.value = withTiming(0.85, { duration: 100 });
      // Animate power bar
      pressTimerRef.current = setInterval(() => {
        setPower(p => {
          const n = Math.min(MAX_POWER, p + 0.25);
          powerBarScale.value = n / MAX_POWER;
          return n;
        });
      }, 16);
    }
  }, [isJumping]);

  const executeJump = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    if (!pressing) return;

    setPressing(false);
    if (pressTimerRef.current) clearInterval(pressTimerRef.current);

    const currentPower = Math.max(2, power);
    playerScale.value = withSpring(1, { damping: 10 });

    const player = playerPosRef.current;
    const platforms = platformsRef.current;
    const cpIdx = currentPlatformRef.current;
    const cp = platforms[cpIdx];
    if (!cp) return;

    // Calculate target based on direction and power
    const dir = directionRef.current;
    const distX = (currentPower / MAX_POWER) * (width * 0.5) * dir;
    const distY = -currentPower * 12;

    // Determine which platform (if any) we'll land on
    const nextIdx = cpIdx + 1;
    const nextPlat = platforms[nextIdx];
    let targetX, targetY, landedOnPlat = false;

    if (nextPlat) {
      const platCenterX = nextPlat.x + nextPlat.width / 2;
      const playerTargetX = player.x + distX;
      const playerTargetY = player.y + distY;

      // Check if player lands on this platform
      if (
        playerTargetX + PLAYER_SIZE / 2 > nextPlat.x &&
        playerTargetX - PLAYER_SIZE / 2 < nextPlat.x + nextPlat.width &&
        playerTargetY + PLAYER_SIZE <= nextPlat.y &&
        playerTargetY + PLAYER_SIZE >= nextPlat.y - 10
      ) {
        // Adjust: snap to center
        targetX = playerTargetX;
        targetY = nextPlat.y - PLAYER_SIZE;
        landedOnPlat = true;

        // Center bonus
        const centerDist = Math.abs(playerTargetX - platCenterX);
        const bonus = centerDist < 10 ? 2 : centerDist < 20 ? 1 : 0;

        setCurrentPlatform(nextIdx);
        setCombo(c => c + 1);
        const newScore = scoreRef.current + 1 + bonus;
        setScore(newScore);
        scoreScale.value = withSpring(1.3, { damping: 10 }, () => {
          scoreScale.value = withSpring(1);
        });

        if (bonus > 0) {
          comboOpacity.value = withTiming(1);
          setTimeout(() => {
            comboOpacity.value = withTiming(0);
          }, 800);
        }

        if (newScore > bestScoreRef.current) {
          setBestScore(newScore);
        }

        // Generate more platforms
        if (platforms.length - nextIdx <= 3) {
          for (let i = 0; i < 2; i++) generateNextPlatform();
        }
      }
    }

    if (!landedOnPlat) {
      // Fall - game over
      targetX = player.x + distX;
      targetY = height + 100;
      failJump();
    }

    // Animate jump
    setIsJumping(true);
    const startX = player.x;
    const startY = player.y;
    const duration = 400;
    const startTime = Date.now();

    const animateJump = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / duration);
      // Parabolic arc
      const curvedT = t;
      const arcHeight = distY * (1 - Math.pow(2 * curvedT - 1, 2));

      const cx = startX + (targetX - startX) * t;
      const cy = startY + arcHeight * 0.3 + (targetY - startY) * t;

      playerTranslateX.value = cx;
      playerTranslateY.value = cy;
      playerRotation.value = t * 360 * dir;

      if (t < 1) {
        requestAnimationFrame(animateJump);
      } else {
        playerTranslateX.value = targetX;
        playerTranslateY.value = targetY;
        playerRotation.value = 0;
        setPlayerPos({ x: targetX, y: targetY });
        setIsJumping(false);
        playerScale.value = withSpring(1, { damping: 10 });
      }
    };
    requestAnimationFrame(animateJump);
  }, [pressing, power, generateNextPlatform]);

  const failJump = useCallback(() => {
    const newLives = lives - 1;
    setLives(newLives);
    if (newLives <= 0) {
      setGameOver(true);
      gameStartedRef.current = false;
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    } else {
      // Reset to start platform
      const firstPlat = platformsRef.current[0];
      setPlayerPos({ x: width / 2, y: firstPlat.y - PLAYER_SIZE });
      playerTranslateX.value = width / 2;
      playerTranslateY.value = firstPlat.y - PLAYER_SIZE;
      setCurrentPlatform(0);
      setCombo(0);
      setIsJumping(false);
    }
  }, [lives]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !gameOverRef.current,
      onMoveShouldSetPanResponder: () => false,
      onPanResponderGrant: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startPress(); },
      onPanResponderRelease: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); executeJump(); },
    }),
  ).current;

  const startGame = useCallback(() => {
    const startPlat = { id: 0, x: width / 2 - (PLATFORM_WIDTH + 20) / 2, y: INITIAL_PLATFORM_Y, width: PLATFORM_WIDTH + 20, height: PLATFORM_HEIGHT, color: '#54a0ff', isStart: true };
    const p2 = {
      id: Date.now() + 1,
      x: width / 2 + 60 - PLATFORM_WIDTH / 2,
      y: INITIAL_PLATFORM_Y - 60,
      width: PLATFORM_WIDTH,
      height: PLATFORM_HEIGHT,
      color: getRandomColor(),
    };
    const p3 = {
      id: Date.now() + 2,
      x: width / 2 - 40 - PLATFORM_WIDTH / 2,
      y: INITIAL_PLATFORM_Y - 120,
      width: PLATFORM_WIDTH,
      height: PLATFORM_HEIGHT,
      color: getRandomColor(),
    };
    const p4 = {
      id: Date.now() + 3,
      x: width / 2 + 30 - PLATFORM_WIDTH / 2,
      y: INITIAL_PLATFORM_Y - 180,
      width: PLATFORM_WIDTH,
      height: PLATFORM_HEIGHT,
      color: getRandomColor(),
    };
    const initialPlatforms = [startPlat, p2, p3, p4];

    setPlatforms(initialPlatforms);
    setPlayerPos({ x: width / 2, y: startPlat.y - PLAYER_SIZE });
    setScore(0);
    setCombo(0);
    setLives(3);
    setGameOver(false);
    setGameStarted(true);
    setPressing(false);
    setPower(0);
    setIsJumping(false);
    setCurrentPlatform(0);
    setDirection(1);
    overlayOpacity.value = 0;
    playerTranslateX.value = width / 2;
    playerTranslateY.value = startPlat.y - PLAYER_SIZE;
    playerScale.value = 1;
    playerRotation.value = 0;
    powerBarScale.value = 0;
    comboOpacity.value = 0;
  }, []);

  const restartGame = useCallback(() => {
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) clearInterval(pressTimerRef.current);
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, []);

  const playerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: playerTranslateX.value - PLAYER_SIZE / 2 },
      { translateY: playerTranslateY.value },
      { scale: playerScale.value },
      { rotate: `${playerRotation.value}deg` },
    ],
  }));

  const powerBarAnimStyle = useAnimatedStyle(() => ({
    width: `${powerBarScale.value * 100}%`,
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const comboAnimStyle = useAnimatedStyle(() => ({
    opacity: comboOpacity.value,
    transform: [{ scale: comboOpacity.value }],
  }));

  const renderPlatforms = () => {
    return platforms.map((p, i) => (
      <View
        key={p.id}
        style={[
          styles.platform,
          {
            left: p.x,
            top: p.y,
            width: p.width,
            height: p.height,
            backgroundColor: p.color,
          },
        ]}
      >
        {p.isStart && (
          <Text style={styles.platLabel}>起点</Text>
        )}
      </View>
    ));
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>跳一跳</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          {score}
        </Animated.Text>
        <Text style={styles.livesText}>
          {'❤️'.repeat(Math.max(0, lives))}
        </Text>
        {combo > 1 && (
          <Animated.Text style={[styles.comboText, comboAnimStyle]}>
            {combo}连跳！
          </Animated.Text>
        )}
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* Platforms */}
        {renderPlatforms()}

        {/* Power indicator */}
        {pressing && (
          <View style={styles.powerWrap}>
            <View style={styles.powerBar}>
              <Animated.View style={[styles.powerFill, powerBarAnimStyle]} />
            </View>
            <Text style={styles.powerLabel}>力度</Text>
          </View>
        )}

        {/* Player */}
        <Animated.View style={[styles.player, playerAnimStyle]}>
          <Text style={styles.playerEmoji}>🐧</Text>
        </Animated.View>

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}
            activeOpacity={0.7}
          >
            <Text style={styles.startTitle}>🐧 跳一跳</Text>
            <Text style={styles.startDesc}>按住蓄力，松手跳跃到下一个平台</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </TouchableOpacity>
        )}

        {gameStarted && !gameOver && !isJumping && !pressing && (
          <View style={styles.pressHint}>
            <Text style={styles.pressHintText}>按住屏幕蓄力</Text>
          </View>
        )}
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>得分：{score}</Text>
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
              <Text style={s.helpText}>按住屏幕蓄力，松手跳出到下一个平台。落在平台上得分，落在平台中心有额外加分。跳空落到平台外会失去一条命。连续跳跃可获得连跳加分，挑战最高分！</Text>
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
    gap: 12,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 22, fontWeight: 'bold', color: '#ff4578' },
  livesText: { fontSize: 16 },
  comboText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#ff9f43',
  },
  gameArea: {
    flex: 1,
    backgroundColor: '#e8f8f5',
  },
  platform: {
    position: 'absolute',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  platLabel: { fontSize: 10, color: '#fff', fontWeight: 'bold' },
  powerWrap: {
    position: 'absolute',
    bottom: 60,
    alignSelf: 'center',
    alignItems: 'center',
  },
  powerBar: {
    width: 120,
    height: 10,
    backgroundColor: '#ddd',
    borderRadius: 5,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ccc',
  },
  powerFill: {
    height: '100%',
    backgroundColor: '#ff4578',
    borderRadius: 5,
  },
  powerLabel: { fontSize: 11, color: '#888', marginTop: 2 },
  player: {
    position: 'absolute',
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
  },
  playerEmoji: { fontSize: 28 },
  startWrap: {
    position: 'absolute',
    top: '25%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#333' },
  startDesc: { fontSize: 14, color: '#888', textAlign: 'center' },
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
  pressHint: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 12,
  },
  pressHintText: { color: '#fff', fontSize: 13 },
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
