import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BIRD_SIZE = Math.floor(30 * scale);
const BIRD_X = width * 0.25;
const BIRD_CRUISE_X = Math.floor(6 * scale);
const GRAVITY = 0.5;
const FLAP_VELOCITY = -8;
const PIPE_WIDTH = Math.floor(60 * scale);
const BASE_GAP_MIN = Math.floor(200 * scale);
const BASE_GAP_MAX = Math.floor(300 * scale);
const BASE_SPEED = 140; // 像素/秒 — 初始管道速度
const SPEED_PER_POINT = 6; // 每得 1 分加速 6px/s
const MAX_SPEED = 380; // 速度上限
const PIPE_SPAWN_INTERVAL = 2000;
const GROUND_HEIGHT = Math.floor(20 * scale);
const PIPE_IMAGE_HEIGHT = Math.floor(PIPE_WIDTH * 5.4);

const TOP_PIPE_IMAGE = require("../../../assets/images/flappy/top-pipe.png");
const BOTTOM_PIPE_IMAGE = require("../../../assets/images/flappy/bottom-pipe.png");

const SOUND_CLICK = require("../../../assets/audio/dianji.mp3");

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
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_CLICK, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playClickSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const birdCruise = useSharedValue(0);
  const birdRotation = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);
  const wingFlap = useSharedValue(0);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  useEffect(() => {
    if (gameStarted && !gameOver) {
      birdCruise.value = withRepeat(withTiming(1, { duration: 520 }), -1, true);
      wingFlap.value = withRepeat(withTiming(1, { duration: 130 }), -1, true);
      return;
    }

    birdCruise.value = withTiming(0, { duration: 180 });
    wingFlap.value = withTiming(0, { duration: 120 });
  }, [birdCruise, gameOver, gameStarted, wingFlap]);

  const spawnPipe = useCallback(() => {
    const gap = BASE_GAP_MIN + Math.random() * (BASE_GAP_MAX - BASE_GAP_MIN);
    const minY = GROUND_HEIGHT + gap / 2;
    const maxY = height - GROUND_HEIGHT - gap / 2;
    const gapCenterY = minY + Math.random() * (maxY - minY);
    const newPipe = {
      id: Date.now(),
      x: width + PIPE_WIDTH,
      gapCenterY,
      gap,
      passed: false,
    };
    setPipes((p) => [...p, newPipe]);
  }, []);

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

  const flap = useCallback(() => {
    if (gameOverRef.current) return;
    playClickSound();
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
  }, [spawnPipe, birdRotation, playClickSound]);

  useEffect(() => {
    if (!gameStarted || gameOver) return;

    let lastTime = performance.now();

    const loop = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05); // 时间增量，上限 50ms
      lastTime = now;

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

      // Progressive speed
      const speed = Math.min(
        BASE_SPEED + scoreRef.current * SPEED_PER_POINT,
        MAX_SPEED,
      );
      const moveAmount = speed * dt;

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
          const gap = pipe.gap || BASE_GAP_MIN;
          const topPipeBottom = pipe.gapCenterY - gap / 2;
          const bottomPipeTop = pipe.gapCenterY + gap / 2;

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
        .map((p) => ({ ...p, x: p.x - moveAmount }))
        .filter((p) => p.x > -PIPE_WIDTH);
      setPipes(movedPipes);

      gameLoopRef.current = requestAnimationFrame(loop);
    };

    gameLoopRef.current = requestAnimationFrame(loop);
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    };
  }, [gameStarted, gameOver, endGame, scoreScale]);

  const restartGame = useCallback(() => {
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    setBirdY(height / 2);
    setBirdVel(0);
    setPipes([]);
    setScore(0);
    setGameOver(false);
    setGameStarted(false);
    birdCruise.value = 0;
    overlayOpacity.value = 0;
    birdRotation.value = 0;
    scoreScale.value = 1;
    wingFlap.value = 0;
  }, [birdCruise, birdRotation, overlayOpacity, scoreScale, wingFlap]);

  const birdAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: birdCruise.value * BIRD_CRUISE_X },
      { rotate: `${birdRotation.value}deg` },
    ],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const wingAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -wingFlap.value * 2 },
      { rotate: `${-16 + wingFlap.value * 32}deg` },
      { scaleY: 0.85 + wingFlap.value * 0.25 },
    ],
  }));

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          {score}
        </Animated.Text>
        <TouchableOpacity
          style={s.helpBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowHelp(true);
          }}
        >
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.restartBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            restartGame();
          }}
        >
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.gameArea}
        activeOpacity={1}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          flap();
        }}
      >
        {/* CSS Sky */}
        <View style={styles.sky}>
          {/* Gradient bands */}
          <View style={styles.skyBand1} />
          <View style={styles.skyBand2} />
          <View style={styles.skyBand3} />
          {/* Clouds */}
          <View style={[styles.cloud, styles.cloud1]} />
          <View style={[styles.cloud, styles.cloud2]} />
          <View style={[styles.cloud, styles.cloud3]} />
          <View style={[styles.cloud, styles.cloud4]} />
        </View>

        {pipes.map((pipe) => {
          const gap = pipe.gap || BASE_GAP_MIN;
          const topPipeHeight = pipe.gapCenterY - gap / 2;
          const bottomPipeTop = pipe.gapCenterY + gap / 2;
          const bottomPipeHeight = height - GROUND_HEIGHT - bottomPipeTop;
          const pipeLeft = pipe.x - PIPE_WIDTH / 2;

          return (
            <View key={pipe.id}>
              <View
                style={[
                  styles.pipeFrame,
                  styles.pipeTop,
                  {
                    left: pipeLeft,
                    height: topPipeHeight,
                  },
                ]}
              >
                <Image
                  source={TOP_PIPE_IMAGE}
                  style={[
                    styles.pipeImage,
                    styles.topPipeImage,
                    { height: Math.max(topPipeHeight, PIPE_IMAGE_HEIGHT) },
                  ]}
                  contentFit="fill"
                />
              </View>
              <View
                style={[
                  styles.pipeFrame,
                  styles.pipeBottom,
                  {
                    left: pipeLeft,
                    top: bottomPipeTop,
                    height: bottomPipeHeight,
                  },
                ]}
              >
                <Image
                  source={BOTTOM_PIPE_IMAGE}
                  style={[
                    styles.pipeImage,
                    styles.bottomPipeImage,
                    { height: Math.max(bottomPipeHeight, PIPE_IMAGE_HEIGHT) },
                  ]}
                  contentFit="fill"
                />
              </View>
            </View>
          );
        })}

        <View style={styles.groundHitbox} />

        {/* CSS Ground — 层级高于管道图片 */}
        <View style={styles.ground}>
          <View style={styles.grassStrip} />
          <View style={styles.groundDark} />
        </View>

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
          <Animated.View style={[styles.birdWing, wingAnimStyle]} />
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
            <TouchableOpacity
              style={styles.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                restartGame();
              }}
            >
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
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
              <Text style={s.helpText}>
                点击屏幕让小鸟飞起，避开上下管道。每安全穿过一根管道得一分。碰到管道、天花板或地面游戏结束。保持节奏，挑战你的最高分！
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={s.helpCloseBtn}
              onPress={() => setShowHelp(false)}
            >
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  helpCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fdf6e3" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  scoreText: { fontSize: 28, fontWeight: "bold", color: "#ff4578" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  gameArea: { flex: 1, overflow: "hidden" },
  // Sky
  sky: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#7ec8e3",
  },
  skyBand1: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "55%",
    backgroundColor: "#5bb5d6",
  },
  skyBand2: {
    position: "absolute",
    top: "10%",
    left: 0,
    right: 0,
    height: "30%",
    backgroundColor: "#a0ddf0",
    opacity: 0.6,
  },
  skyBand3: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "25%",
    backgroundColor: "#c8ecf8",
    opacity: 0.5,
  },
  // Clouds
  cloud: {
    position: "absolute",
    backgroundColor: "#fff",
    borderRadius: 30,
    opacity: 0.8,
  },
  cloud1: {
    top: "12%",
    left: "10%",
    width: width * 0.18,
    height: Math.floor(width * 0.07),
  },
  cloud2: {
    top: "8%",
    right: "12%",
    width: width * 0.22,
    height: Math.floor(width * 0.08),
  },
  cloud3: {
    top: "22%",
    left: "45%",
    width: width * 0.2,
    height: Math.floor(width * 0.06),
  },
  cloud4: {
    top: "18%",
    right: "30%",
    width: width * 0.14,
    height: Math.floor(width * 0.055),
  },
  // Ground
  ground: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
  },
  grassStrip: {
    height: Math.floor(16 * scale),
    backgroundColor: "#7bc74d",
  },
  groundDark: {
    flex: 1,
    backgroundColor: "#764f00",
  },
  pipeFrame: {
    position: "absolute",
    width: PIPE_WIDTH,
    overflow: "hidden",
  },
  pipeTop: { top: 0 },
  pipeBottom: {},
  pipeImage: {
    position: "absolute",
    left: 0,
    width: PIPE_WIDTH,
  },
  topPipeImage: { bottom: 0 },
  bottomPipeImage: { top: 0 },
  groundHitbox: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
    backgroundColor: "transparent",
  },
  bird: {
    position: "absolute",
    width: BIRD_SIZE,
    height: BIRD_SIZE,
    backgroundColor: "#f1c40f",
    borderRadius: BIRD_SIZE / 2,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
    borderWidth: 2,
    borderColor: "#f39c12",
  },
  birdEye: {
    position: "absolute",
    right: 8,
    top: 7,
    width: 7,
    height: 7,
    backgroundColor: "#fff",
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#333",
  },
  birdBeak: {
    position: "absolute",
    right: -4,
    top: 12,
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 6,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#e74c3c",
  },
  birdWing: {
    position: "absolute",
    left: 4,
    top: 10,
    width: 12,
    height: 8,
    backgroundColor: "#f39c12",
    borderRadius: 4,
  },
  startHint: {
    position: "absolute",
    top: "40%",
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
  },
  startHintText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 36,
    alignItems: "center",
    minWidth: 260,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  overlayScore: {
    fontSize: 18,
    color: "#ff4578",
    fontWeight: "600",
    marginBottom: 8,
  },
  bestScoreText: {
    fontSize: 14,
    color: "#42a5f5",
    fontWeight: "600",
    marginBottom: 16,
  },
  overlayBtn: {
    backgroundColor: "#42a5f5",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: "#888", fontSize: 14 },
});
