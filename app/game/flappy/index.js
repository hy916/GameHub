import AsyncStorage from "@react-native-async-storage/async-storage";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router } from "expo-router";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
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

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const BIRD_SIZE = Math.floor(30 * scale);
const BIRD_HITBOX_SIZE = BIRD_SIZE * 0.75;
const BIRD_X = width * 0.25;
const BIRD_CRUISE_X = Math.floor(6 * scale);

// 使用 px/s、px/s²，避免不同帧率下手感不一致。
const GRAVITY = 1650 * scale;
const FLAP_VELOCITY = -470 * scale;

const PIPE_WIDTH = Math.floor(60 * scale);
const BASE_GAP_MIN = Math.floor(
  clamp(height * 0.24, 170 * scale, isTablet ? 230 * scale : 210 * scale),
);
const BASE_GAP_MAX = Math.floor(
  clamp(height * 0.34, 230 * scale, isTablet ? 320 * scale : 290 * scale),
);
const BASE_SPEED = 140; // 像素/秒 — 初始管道速度
const SPEED_PER_POINT = 6; // 每得 1 分加速 6px/s
const MAX_SPEED = 380; // 速度上限
const PIPE_SPAWN_INTERVAL = 2000;
const GROUND_HEIGHT = Math.floor(20 * scale);
// 限制上下柱子的最小可见高度，避免出现某一根柱子极短或极长。
const MIN_PIPE_HEIGHT = Math.floor(
  clamp(height * 0.09, 70 * scale, 100 * scale),
);
const PIPE_IMAGE_HEIGHT = Math.floor(PIPE_WIDTH * 5.4);
const MAX_PIPE_COUNT = 5;
const BEST_SCORE_KEY = "flappyBirdBestScore";
const HAPTIC_THROTTLE_MS = 70;
const SOUND_THROTTLE_MS = 50;

const TOP_PIPE_IMAGE = require("../../../assets/images/flappy/top-pipe.png");
const BOTTOM_PIPE_IMAGE = require("../../../assets/images/flappy/bottom-pipe.png");
const SOUND_CLICK = require("../../../assets/audio/dianji.mp3");

const PipePair = memo(function PipePair({ pipe, distance }) {
  const pipeAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          width +
          PIPE_WIDTH -
          (distance.value - pipe.spawnDistance) -
          PIPE_WIDTH / 2,
      },
    ],
  }));

  const gap = pipe.gap || BASE_GAP_MIN;
  const topPipeHeight = pipe.gapCenterY - gap / 2;
  const bottomPipeTop = pipe.gapCenterY + gap / 2;
  const bottomPipeHeight = height - GROUND_HEIGHT - bottomPipeTop;

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pipePair, pipeAnimStyle]}
    >
      <View
        style={[
          styles.pipeFrame,
          styles.pipeTop,
          {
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
    </Animated.View>
  );
});

export default function FlappyGame() {
  const [pipes, setPipes] = useState([]);
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);

  const rewardGivenRef = useRef(false);
  const pipeIdRef = useRef(0);
  const birdYRef = useRef(height / 2);
  const birdVelRef = useRef(0);
  const pipesRef = useRef([]);
  const scoreRef = useRef(0);
  const bestScoreRef = useRef(0);
  const gameOverRef = useRef(false);
  const gameStartedRef = useRef(false);
  const distanceRef = useRef(0);
  const lastHapticAtRef = useRef(0);
  const lastSoundAtRef = useRef(0);
  const flapRotationTimerRef = useRef(null);

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const soundRef = useRef(null);

  const birdY = useSharedValue(height / 2);
  const distance = useSharedValue(0);
  const birdCruise = useSharedValue(0);
  const birdRotation = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);
  const wingFlap = useSharedValue(0);

  useEffect(() => {
    pipesRef.current = pipes;
  }, [pipes]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    bestScoreRef.current = bestScore;
  }, [bestScore]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    gameStartedRef.current = gameStarted;
  }, [gameStarted]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(BEST_SCORE_KEY)
      .then((value) => {
        if (!mounted || value == null) return;
        const parsed = Number(value);
        if (Number.isFinite(parsed)) setBestScore(parsed);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_CLICK, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
      else sound.unloadAsync();
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
      if (flapRotationTimerRef.current)
        clearTimeout(flapRotationTimerRef.current);
    };
  }, []);

  const triggerHaptic = useCallback(() => {
    const now = Date.now();
    if (now - lastHapticAtRef.current < HAPTIC_THROTTLE_MS) return;
    lastHapticAtRef.current = now;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const playClickSound = useCallback(async () => {
    const now = Date.now();
    if (now - lastSoundAtRef.current < SOUND_THROTTLE_MS) return;
    lastSoundAtRef.current = now;

    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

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

  const persistBestScore = useCallback((value) => {
    AsyncStorage.setItem(BEST_SCORE_KEY, String(value)).catch(() => {});
  }, []);

  const stopGameTimers = useCallback(() => {
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
  }, []);

  const spawnPipe = useCallback(() => {
    const gap = BASE_GAP_MIN + Math.random() * (BASE_GAP_MAX - BASE_GAP_MIN);

    // gapCenterY 决定上下柱子的长短：
    // topPipeHeight = gapCenterY - gap / 2
    // bottomPipeHeight = height - GROUND_HEIGHT - (gapCenterY + gap / 2)
    // 这里通过 MIN_PIPE_HEIGHT 限制洞口中心的随机范围，避免出现上柱子/下柱子过短。
    const minGapCenterY = MIN_PIPE_HEIGHT + gap / 2;
    const maxGapCenterY = height - GROUND_HEIGHT - MIN_PIPE_HEIGHT - gap / 2;
    const gapCenterY =
      minGapCenterY +
      Math.random() * Math.max(1, maxGapCenterY - minGapCenterY);

    const newPipe = {
      id: pipeIdRef.current++,
      spawnDistance: distanceRef.current,
      gapCenterY,
      gap,
      passed: false,
    };

    setPipes((current) => [...current.slice(-(MAX_PIPE_COUNT - 1)), newPipe]);
  }, []);

  const endGame = useCallback(() => {
    if (gameOverRef.current) return;
    gameOverRef.current = true;
    setGameOver(true);
    stopGameTimers();
  }, [stopGameTimers]);

  const addScore = useCallback(
    (points) => {
      if (points <= 0) return;
      const newScore = scoreRef.current + points;
      scoreRef.current = newScore;
      setScore(newScore);
      scoreScale.value = withSpring(1.4, { damping: 10 }, () => {
        scoreScale.value = withSpring(1);
      });

      if (newScore > bestScoreRef.current) {
        bestScoreRef.current = newScore;
        setBestScore(newScore);
        persistBestScore(newScore);
      }
    },
    [persistBestScore, scoreScale],
  );

  const startGame = useCallback(() => {
    if (gameStartedRef.current || gameOverRef.current) return;
    gameStartedRef.current = true;
    setGameStarted(true);
    spawnPipe();
    if (!spawnTimerRef.current) {
      spawnTimerRef.current = setInterval(spawnPipe, PIPE_SPAWN_INTERVAL);
    }
  }, [spawnPipe]);

  const flap = useCallback(() => {
    if (gameOverRef.current) return;
    triggerHaptic();
    playClickSound();
    startGame();

    birdVelRef.current = FLAP_VELOCITY;
    birdRotation.value = withSpring(-30, { damping: 12 });
    if (flapRotationTimerRef.current)
      clearTimeout(flapRotationTimerRef.current);
    flapRotationTimerRef.current = setTimeout(() => {
      birdRotation.value = withSpring(0, { damping: 8 });
    }, 200);
  }, [birdRotation, playClickSound, startGame, triggerHaptic]);

  useEffect(() => {
    if (!gameStarted || gameOver) return;

    let lastTime = performance.now();

    const loop = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const newVel = birdVelRef.current + GRAVITY * dt;
      const newY = birdYRef.current + newVel * dt;

      const hitboxHalf = BIRD_HITBOX_SIZE / 2;
      if (newY + hitboxHalf >= height - GROUND_HEIGHT) {
        birdYRef.current = height - GROUND_HEIGHT - hitboxHalf;
        birdVelRef.current = 0;
        birdY.value = birdYRef.current;
        endGame();
        return;
      }
      if (newY - hitboxHalf <= 0) {
        birdYRef.current = hitboxHalf;
        birdVelRef.current = 0;
        birdY.value = birdYRef.current;
        endGame();
        return;
      }

      birdVelRef.current = newVel;
      birdYRef.current = newY;
      birdY.value = newY;

      const speed = Math.min(
        BASE_SPEED + scoreRef.current * SPEED_PER_POINT,
        MAX_SPEED,
      );
      const nextDistance = distanceRef.current + speed * dt;
      distanceRef.current = nextDistance;
      distance.value = nextDistance;

      const birdLeft = BIRD_X - hitboxHalf;
      const birdRight = BIRD_X + hitboxHalf;
      const birdTop = newY - hitboxHalf;
      const birdBottom = newY + hitboxHalf;
      let scoredPoints = 0;
      let needsPipeUpdate = false;

      const nextPipes = pipesRef.current
        .map((pipe) => {
          const pipeCenterX =
            width + PIPE_WIDTH - (nextDistance - pipe.spawnDistance);
          const pipeLeft = pipeCenterX - PIPE_WIDTH / 2;
          const pipeRight = pipeCenterX + PIPE_WIDTH / 2;
          const gap = pipe.gap || BASE_GAP_MIN;
          const topPipeBottom = pipe.gapCenterY - gap / 2;
          const bottomPipeTop = pipe.gapCenterY + gap / 2;

          if (birdRight > pipeLeft && birdLeft < pipeRight) {
            if (birdTop < topPipeBottom || birdBottom > bottomPipeTop) {
              endGame();
              return pipe;
            }
          }

          if (!pipe.passed && pipeRight < birdLeft) {
            scoredPoints += 1;
            needsPipeUpdate = true;
            return { ...pipe, passed: true };
          }

          if (pipeRight < -PIPE_WIDTH) {
            needsPipeUpdate = true;
            return null;
          }

          return pipe;
        })
        .filter(Boolean);

      if (gameOverRef.current) return;

      if (scoredPoints > 0) addScore(scoredPoints);
      if (needsPipeUpdate) setPipes(nextPipes);

      gameLoopRef.current = requestAnimationFrame(loop);
    };

    gameLoopRef.current = requestAnimationFrame(loop);
    return () => {
      if (gameLoopRef.current) {
        cancelAnimationFrame(gameLoopRef.current);
        gameLoopRef.current = null;
      }
    };
  }, [addScore, birdY, distance, endGame, gameOver, gameStarted]);

  const resetRuntimeRefs = useCallback(() => {
    birdYRef.current = height / 2;
    birdVelRef.current = 0;
    distanceRef.current = 0;
    pipesRef.current = [];
    scoreRef.current = 0;
    gameOverRef.current = false;
    gameStartedRef.current = false;
  }, []);

  const restartGame = useCallback(() => {
    rewardGivenRef.current = false;
    stopGameTimers();
    if (flapRotationTimerRef.current)
      clearTimeout(flapRotationTimerRef.current);
    resetRuntimeRefs();
    setPipes([]);
    setScore(0);
    setGameOver(false);
    setGameStarted(false);
    birdY.value = height / 2;
    distance.value = 0;
    birdCruise.value = 0;
    overlayOpacity.value = 0;
    birdRotation.value = 0;
    scoreScale.value = 1;
    wingFlap.value = 0;
  }, [
    birdCruise,
    birdRotation,
    birdY,
    distance,
    overlayOpacity,
    resetRuntimeRefs,
    scoreScale,
    stopGameTimers,
    wingFlap,
  ]);

  const handleBack = useCallback(() => {
    triggerHaptic();
    stopGameTimers();
    router.back();
  }, [stopGameTimers, triggerHaptic]);

  useEffect(() => {
    return () => stopGameTimers();
  }, [stopGameTimers]);

  // 发放奖励
  useEffect(() => {
    if (!gameOver || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward({ coins: 5, exp: 5 }).catch(() => {});
  }, [gameOver]);

  const birdAnimStyle = useAnimatedStyle(() => ({
    top: birdY.value - BIRD_SIZE / 2,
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
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="Flappy Bird"
        onBack={handleBack}
        rightContent={
          <View style={styles.gameActions}>
            <TouchableOpacity
              style={styles.gameActionBtn}
              onPress={() => {
                triggerHaptic();
                restartGame();
              }}
            >
              <Text style={styles.gameActionText}>↻ 重新开始</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <TouchableOpacity
        style={styles.gameArea}
        activeOpacity={1}
        onPress={flap}
      >
        <View style={styles.sky}>
          <View style={styles.skyBand1} />
          <View style={styles.skyBand2} />
          <View style={styles.skyBand3} />
          <View style={[styles.cloud, styles.cloud1]} />
          <View style={[styles.cloud, styles.cloud2]} />
          <View style={[styles.cloud, styles.cloud3]} />
          <View style={[styles.cloud, styles.cloud4]} />
        </View>

        {pipes.map((pipe) => (
          <PipePair key={pipe.id} pipe={pipe} distance={distance} />
        ))}

        <View style={styles.groundHitbox} pointerEvents="none" />

        <View style={styles.ground} pointerEvents="none">
          <View style={styles.grassStrip} />
          <View style={styles.groundDark} />
        </View>

        <Animated.View
          pointerEvents="none"
          style={[styles.bird, birdAnimStyle, { left: BIRD_X - BIRD_SIZE / 2 }]}
        >
          <View style={styles.birdEye} />
          <View style={styles.birdBeak} />
          <Animated.View style={[styles.birdWing, wingAnimStyle]} />
        </Animated.View>

        {!gameStarted && !gameOver && (
          <View style={styles.startHint} pointerEvents="none">
            <Text style={styles.startHintText}>点击屏幕开始</Text>
          </View>
        )}
        <Animated.Text
          style={[styles.scoreHud, scoreAnimStyle]}
          pointerEvents="none"
        >
          {score}
        </Animated.Text>
        <View style={styles.bestScoreHud} pointerEvents="none">
          {bestScore > 0 && (
            <Text style={styles.bestHudText}>最高 {bestScore}</Text>
          )}
        </View>
      </TouchableOpacity>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result="lose"
            title="游戏结束"
            onClose={restartGame}
            reward={{ coins: 5, exp: 5 }}
            stats={[
              { label: "得分", value: score },
              bestScore > 0 && { label: "最高分", value: bestScore },
            ].filter(Boolean)}
            primaryLabel="再来一局"
            onPrimaryPress={() => {
              triggerHaptic();
              restartGame();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              triggerHaptic();
              stopGameTimers();
              router.back();
            }}
          />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  gameArea: { flex: 1, overflow: "hidden" },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  scoreHud: {
    position: "absolute",
    top: 20,
    alignSelf: "center",
    fontSize: 36,
    fontWeight: "bold",
    color: "#fff",
    zIndex: 20,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  bestScoreHud: {
    position: "absolute",
    top: 62,
    alignSelf: "center",
    zIndex: 20,
  },
  bestHudText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#d7def6",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  gameActions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingBottom: 12,
  },
  gameActionBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  gameActionText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: "600",
  },
  sky: {
    ...StyleSheet.absoluteFillObject,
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
  ground: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: GROUND_HEIGHT,
    zIndex: 8,
  },
  grassStrip: {
    height: Math.floor(16 * scale),
    backgroundColor: "#7bc74d",
  },
  groundDark: {
    flex: 1,
    backgroundColor: "#764f00",
  },
  pipePair: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: PIPE_WIDTH,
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
    right: Math.floor(8 * scale),
    top: Math.floor(7 * scale),
    width: Math.max(5, Math.floor(7 * scale)),
    height: Math.max(5, Math.floor(7 * scale)),
    backgroundColor: "#fff",
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#333",
  },
  birdBeak: {
    position: "absolute",
    right: -Math.floor(4 * scale),
    top: Math.floor(12 * scale),
    width: 0,
    height: 0,
    borderTopWidth: Math.max(3, Math.floor(4 * scale)),
    borderBottomWidth: Math.max(3, Math.floor(4 * scale)),
    borderLeftWidth: Math.max(5, Math.floor(6 * scale)),
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#e74c3c",
  },
  birdWing: {
    position: "absolute",
    left: Math.floor(4 * scale),
    top: Math.floor(10 * scale),
    width: Math.max(10, Math.floor(12 * scale)),
    height: Math.max(7, Math.floor(8 * scale)),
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
});
