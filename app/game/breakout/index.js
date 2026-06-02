import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const SOUND_CLEAR = require("../../../assets/audio/clear.mp3");

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const PADDLE_WIDTH = Math.floor(80 * scale);
const PADDLE_HEIGHT = 16;
const PADDLE_Y_RATIO = 0.7;
const BALL_SIZE = Math.floor(12 * scale);
const BRICK_COLS = 7;
const BRICK_GAP = 2;
const BRICK_W = Math.floor((width - 20) / BRICK_COLS);
const BRICK_LEFT_OFFSET = (width - BRICK_W * BRICK_COLS) / 2;
const BRICK_H = 22;
const BRICK_TOP = 70;
const GAME_FPS = 90;
const GAME_STEP_MS = 1000 / GAME_FPS;
const MAX_FRAME_DELTA_MS = 50;
const MAX_PHYSICS_STEP = Math.max(3, BALL_SIZE / 2);
const MAX_BALL_SPEED = Math.max(8, 11 * scale);

const DIFFICULTIES = [
  { label: "简单", rows: 4, speed: 3, desc: "砖块较少 · 球速慢" },
  { label: "适中", rows: 6, speed: 5, desc: "标准难度" },
  { label: "困难", rows: 8, speed: 7, desc: "砖块多 · 球速快" },
];
const DIFFICULTY_KEYS = ["easy", "medium", "hard"];

const BRICK_COLORS = [
  "#ff6b6b",
  "#ff9f43",
  "#feca57",
  "#54a0ff",
  "#5f27cd",
  "#ff4578",
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getSpeed(vx, vy) {
  return Math.sqrt(vx * vx + vy * vy);
}

function createBricks(level, rows) {
  const bricks = [];
  const hpMax = Math.min(3, 1 + Math.floor(level / 2));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < BRICK_COLS; c++) {
      const hp = Math.floor(Math.random() * hpMax) + 1;
      bricks.push({
        row: r,
        col: c,
        hp,
        maxHp: hp,
        alive: true,
        color: BRICK_COLORS[r % BRICK_COLORS.length],
      });
    }
  }

  return bricks;
}

export default function BreakoutGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficultyIndex = Math.max(
    DIFFICULTY_KEYS.indexOf(requestedDifficulty || "easy"),
    0,
  );

  const [difficulty, setDifficulty] = useState(
    DIFFICULTIES[initialDifficultyIndex],
  );
  const [bricks, setBricks] = useState([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [running, setRunning] = useState(false);

  const launchHandledRef = useRef(false);
  const animationFrameRef = useRef(null);
  const lastFrameTimeRef = useRef(null);
  const clearSoundRef = useRef(null);
  const rewardedLevelsRef = useRef(new Set());
  const gameOverRewardGivenRef = useRef(false);
  const lastHapticTimeRef = useRef(0);
  const scoreUpdateFrameRef = useRef(null);
  const aliveBricksRef = useRef(0);

  const ballRef = useRef({
    x: width / 2,
    y: height * PADDLE_Y_RATIO - 30,
    vx: 0,
    vy: 0,
  });

  const diffRef = useRef(difficulty);
  const bricksRef = useRef(bricks);
  const scoreRef = useRef(score);
  const livesRef = useRef(lives);
  const levelRef = useRef(level);
  const runningRef = useRef(running);
  const gameOverRef = useRef(gameOver);
  const gameWonRef = useRef(gameWon);
  const paddleXRef = useRef(width / 2 - PADDLE_WIDTH / 2);

  diffRef.current = difficulty;
  bricksRef.current = bricks;
  livesRef.current = lives;
  levelRef.current = level;
  runningRef.current = running;
  gameOverRef.current = gameOver;
  gameWonRef.current = gameWon;

  const ballX = useSharedValue(width / 2);
  const ballY = useSharedValue(height * PADDLE_Y_RATIO - 30);
  const paddleX = useSharedValue(width / 2 - PADDLE_WIDTH / 2);
  const overlayOpacity = useSharedValue(0);
  const paddleScale = useSharedValue(1);
  const ballScale = useSharedValue(1);

  const triggerHaptic = useCallback(() => {
    const now = Date.now();
    if (now - lastHapticTimeRef.current < 100) return;

    lastHapticTimeRef.current = now;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const scheduleScoreUpdate = useCallback(() => {
    if (scoreUpdateFrameRef.current != null) return;

    scoreUpdateFrameRef.current = requestAnimationFrame(() => {
      scoreUpdateFrameRef.current = null;
      setScore(scoreRef.current);
    });
  }, []);

  const setPaddlePosition = useCallback(
    (x) => {
      const clampedX = clamp(x, 0, width - PADDLE_WIDTH);
      paddleXRef.current = clampedX;
      paddleX.value = clampedX;
    },
    [paddleX],
  );

  const initBall = useCallback(
    (speed) => {
      const safeSpeed = clamp(speed, 1, MAX_BALL_SPEED);
      ballRef.current.x = width / 2;
      ballRef.current.y = height * PADDLE_Y_RATIO - 30;
      ballRef.current.vx = safeSpeed * (Math.random() > 0.5 ? 1 : -1);
      ballRef.current.vy = -safeSpeed;
      ballX.value = ballRef.current.x;
      ballY.value = ballRef.current.y;
    },
    [ballX, ballY],
  );

  const resetRound = useCallback(
    (diff, nextLevel = 1) => {
      setRunning(false);
      setGameOver(false);
      setGameWon(false);
      const nextBricks = createBricks(nextLevel, diff.rows);
      aliveBricksRef.current = nextBricks.length;
      bricksRef.current = nextBricks;
      setBricks(nextBricks);
      setPaddlePosition(width / 2 - PADDLE_WIDTH / 2);
      initBall(diff.speed);
      overlayOpacity.value = 0;
      lastFrameTimeRef.current = null;
    },
    [initBall, overlayOpacity, setPaddlePosition],
  );

  const startGame = useCallback(
    (diff) => {
      triggerHaptic();
      rewardedLevelsRef.current = new Set();
      gameOverRewardGivenRef.current = false;
      setDifficulty(diff);
      setScore(0);
      scoreRef.current = 0;
      setLives(3);
      livesRef.current = 3;
      setLevel(1);
      levelRef.current = 1;
      resetRound(diff, 1);
    },
    [resetRound, triggerHaptic],
  );

  useEffect(() => {
    if (launchHandledRef.current) return;
    const index = DIFFICULTY_KEYS.indexOf(requestedDifficulty || "easy");
    if (index === -1) return;
    launchHandledRef.current = true;
    startGame(DIFFICULTIES[index]);
  }, [requestedDifficulty, startGame]);

  useEffect(() => {
    let cancelled = false;

    Audio.Sound.createAsync(SOUND_CLEAR, { volume: 0.3 })
      .then(({ sound }) => {
        if (!cancelled) clearSoundRef.current = sound;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (clearSoundRef.current) clearSoundRef.current.unloadAsync();
    };
  }, []);

  const playClearSound = useCallback(() => {
    if (!clearSoundRef.current) return;

    try {
      clearSoundRef.current.setPositionAsync(0);
      clearSoundRef.current.playAsync();
    } catch {}
  }, []);

  useEffect(() => {
    if (gameOver || gameWon) {
      overlayOpacity.value = withTiming(1, { duration: 300 });
    }
  }, [gameOver, gameWon, overlayOpacity]);

  const finishLevel = useCallback(() => {
    setRunning(false);
    runningRef.current = false;
    setGameWon(true);
    gameWonRef.current = true;
    initBall(diffRef.current.speed);
    setPaddlePosition(width / 2 - PADDLE_WIDTH / 2);
  }, [initBall, setPaddlePosition]);

  const loseLife = useCallback(() => {
    const newLives = livesRef.current - 1;
    livesRef.current = newLives;
    setLives(newLives);
    setRunning(false);
    runningRef.current = false;

    if (newLives <= 0) {
      setGameOver(true);
      gameOverRef.current = true;
      return;
    }

    initBall(diffRef.current.speed);
  }, [initBall]);

  const runPhysicsStep = useCallback(
    (dtScale) => {
      if (!runningRef.current || gameOverRef.current || gameWonRef.current) {
        return;
      }

      const ball = ballRef.current;
      const paddleY = height * PADDLE_Y_RATIO;

      ball.x += ball.vx * dtScale;
      ball.y += ball.vy * dtScale;

      if (ball.x <= BALL_SIZE / 2) {
        ball.x = BALL_SIZE / 2;
        ball.vx = Math.abs(ball.vx);
        triggerHaptic();
      } else if (ball.x >= width - BALL_SIZE / 2) {
        ball.x = width - BALL_SIZE / 2;
        ball.vx = -Math.abs(ball.vx);
        triggerHaptic();
      }

      if (ball.y <= BALL_SIZE / 2) {
        ball.y = BALL_SIZE / 2;
        ball.vy = Math.abs(ball.vy);
      }

      if (
        ball.vy > 0 &&
        ball.y + BALL_SIZE / 2 >= paddleY &&
        ball.y - BALL_SIZE / 2 <= paddleY + PADDLE_HEIGHT &&
        ball.x + BALL_SIZE / 2 >= paddleXRef.current &&
        ball.x - BALL_SIZE / 2 <= paddleXRef.current + PADDLE_WIDTH
      ) {
        const hitPos = clamp(
          (ball.x - paddleXRef.current) / PADDLE_WIDTH,
          0,
          1,
        );
        const angle = (hitPos - 0.5) * Math.PI * 0.7;
        const speed = clamp(getSpeed(ball.vx, ball.vy), 1, MAX_BALL_SPEED);

        ball.vx = Math.sin(angle) * speed;
        ball.vy = -Math.cos(angle) * speed;
        ball.y = paddleY - BALL_SIZE / 2;

        triggerHaptic();
        paddleScale.value = withSpring(1.1, { damping: 10 }, () => {
          paddleScale.value = withSpring(1);
        });
      }

      const currentBricks = bricksRef.current;
      let nextBricks = null;

      for (let i = 0; i < currentBricks.length; i++) {
        const brick = currentBricks[i];
        if (!brick.alive) continue;

        const bx = BRICK_LEFT_OFFSET + brick.col * BRICK_W;
        const by = BRICK_TOP + brick.row * BRICK_H;

        if (
          ball.x + BALL_SIZE / 2 > bx &&
          ball.x - BALL_SIZE / 2 < bx + BRICK_W &&
          ball.y + BALL_SIZE / 2 > by &&
          ball.y - BALL_SIZE / 2 < by + BRICK_H
        ) {
          nextBricks = [...currentBricks];
          const updatedBrick = { ...brick, hp: brick.hp - 1 };

          if (updatedBrick.hp <= 0) {
            updatedBrick.alive = false;
            aliveBricksRef.current = Math.max(0, aliveBricksRef.current - 1);
            playClearSound();
          }

          nextBricks[i] = updatedBrick;

          const overlapLeft = ball.x + BALL_SIZE / 2 - bx;
          const overlapRight = bx + BRICK_W - (ball.x - BALL_SIZE / 2);
          const overlapTop = ball.y + BALL_SIZE / 2 - by;
          const overlapBottom = by + BRICK_H - (ball.y - BALL_SIZE / 2);
          const minH = Math.min(overlapLeft, overlapRight);
          const minV = Math.min(overlapTop, overlapBottom);

          if (minH < minV) {
            ball.vx = -ball.vx;
            ball.x += Math.sign(ball.vx) * Math.max(1, minH);
          } else {
            ball.vy = -ball.vy;
            ball.y += Math.sign(ball.vy) * Math.max(1, minV);
          }

          scoreRef.current += 10;
          scheduleScoreUpdate();

          ballScale.value = withSpring(1.2, { damping: 12 }, () => {
            ballScale.value = withSpring(1);
          });
          break;
        }
      }

      if (nextBricks) {
        bricksRef.current = nextBricks;
        setBricks(nextBricks);

        if (aliveBricksRef.current <= 0) {
          finishLevel();
        }
      }

      if (ball.y - BALL_SIZE / 2 > height) {
        loseLife();
      }

      ballX.value = ball.x;
      ballY.value = ball.y;
    },
    [
      ballScale,
      ballX,
      ballY,
      finishLevel,
      loseLife,
      paddleScale,
      playClearSound,
      scheduleScoreUpdate,
      triggerHaptic,
    ],
  );

  const gameLoop = useCallback(
    (timestamp) => {
      if (lastFrameTimeRef.current == null) {
        lastFrameTimeRef.current = timestamp;
      }

      const rawDelta = timestamp - lastFrameTimeRef.current;
      const deltaMs = clamp(rawDelta, 0, MAX_FRAME_DELTA_MS);
      lastFrameTimeRef.current = timestamp;

      if (runningRef.current) {
        const ball = ballRef.current;
        const moveDistance =
          getSpeed(ball.vx, ball.vy) * (deltaMs / GAME_STEP_MS);
        const subSteps = Math.max(
          1,
          Math.ceil(moveDistance / MAX_PHYSICS_STEP),
        );
        const stepScale = deltaMs / GAME_STEP_MS / subSteps;

        for (let i = 0; i < subSteps; i++) {
          runPhysicsStep(stepScale);
          if (!runningRef.current) break;
        }
      }

      animationFrameRef.current = requestAnimationFrame(gameLoop);
    },
    [runPhysicsStep],
  );

  useEffect(() => {
    animationFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (animationFrameRef.current != null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (scoreUpdateFrameRef.current != null) {
        cancelAnimationFrame(scoreUpdateFrameRef.current);
        scoreUpdateFrameRef.current = null;
      }
    };
  }, [gameLoop]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        setPaddlePosition(g.moveX - PADDLE_WIDTH / 2);
      },
      onPanResponderRelease: () => {
        if (
          !runningRef.current &&
          !gameOverRef.current &&
          !gameWonRef.current &&
          livesRef.current > 0
        ) {
          lastFrameTimeRef.current = null;
          runningRef.current = true;
          setRunning(true);
        }
      },
    }),
  ).current;

  const handleBack = useCallback(() => {
    triggerHaptic();
    router.back();
  }, [triggerHaptic]);

  useEffect(() => {
    if (gameWon && !rewardedLevelsRef.current.has(level)) {
      rewardedLevelsRef.current.add(level);
      addGameReward({ coins: 10, exp: 10 }).catch(() => {});
      return;
    }

    if (gameOver && !gameOverRewardGivenRef.current) {
      gameOverRewardGivenRef.current = true;
      addGameReward({ coins: 5, exp: 5 }).catch(() => {});
    }
  }, [gameOver, gameWon, level]);

  const restartGame = useCallback(() => {
    const curDiff = diffRef.current;
    if (!curDiff) return;

    rewardedLevelsRef.current = new Set();
    gameOverRewardGivenRef.current = false;
    setScore(0);
    scoreRef.current = 0;
    setLives(3);
    livesRef.current = 3;
    setLevel(1);
    levelRef.current = 1;
    resetRound(curDiff, 1);
  }, [resetRound]);

  const nextLevel = useCallback(() => {
    const curDiff = diffRef.current;
    if (!curDiff) return;

    const upcomingLevel = levelRef.current + 1;
    setLevel(upcomingLevel);
    levelRef.current = upcomingLevel;
    resetRound(curDiff, upcomingLevel);
  }, [resetRound]);

  const ballAnimStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: ballX.value - BALL_SIZE / 2,
    top: ballY.value - BALL_SIZE / 2,
    width: BALL_SIZE,
    height: BALL_SIZE,
    transform: [{ scale: ballScale.value }],
  }));

  const paddleAnimStyle = useAnimatedStyle(() => ({
    left: paddleX.value,
    top: height * PADDLE_Y_RATIO,
    transform: [{ scaleX: paddleScale.value }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ballScale.value === 1 ? 1 : ballScale.value }],
  }));

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title={`打砖块 ${difficulty.label}`}
        onBack={handleBack}
        rightContent={
          <TouchableOpacity
            style={styles.gameActionBtn}
            onPress={() => {
              triggerHaptic();
              restartGame();
            }}
          >
            <Text style={styles.gameActionText}>↻</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <Text style={styles.levelText}>第{level}关</Text>
        <Text style={styles.livesText}>{"❤️".repeat(Math.max(0, lives))}</Text>
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {bricks.map((b, i) =>
          b.alive ? (
            <View
              key={`${b.row}-${b.col}-${i}`}
              style={[
                styles.brick,
                {
                  left: BRICK_LEFT_OFFSET + b.col * BRICK_W,
                  top: BRICK_TOP + b.row * BRICK_H,
                  width: BRICK_W - BRICK_GAP,
                  height: BRICK_H - BRICK_GAP,
                  backgroundColor: b.color,
                  opacity: 0.4 + (b.hp / b.maxHp) * 0.6,
                },
              ]}
            >
              {b.maxHp > 1 && <Text style={styles.brickHp}>{b.hp}</Text>}
            </View>
          ) : null,
        )}

        <Animated.View style={[styles.ball, ballAnimStyle]} />
        <Animated.View style={[styles.paddle, paddleAnimStyle]} />
      </View>

      {!running && !gameOver && !gameWon && (
        <View style={styles.tapHint}>
          <Text style={styles.tapHintText}>拖动球拍，松开发射</Text>
        </View>
      )}

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result="lose"
            title="游戏结束"
            onClose={() => setGameOver(false)}
            reward={{ coins: 5, exp: 5 }}
            stats={[{ label: "最终得分", value: score }]}
            primaryLabel="再来一局"
            onPrimaryPress={() => {
              triggerHaptic();
              restartGame();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              triggerHaptic();
              router.back();
            }}
          />
        </Animated.View>
      )}

      {gameWon && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result="win"
            title={`第${level}关通过！`}
            onClose={() => setGameWon(false)}
            reward={{ coins: 10, exp: 10 }}
            stats={[{ label: "得分", value: score }]}
            primaryLabel="下一关"
            onPrimaryPress={() => {
              triggerHaptic();
              nextLevel();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              triggerHaptic();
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
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 18, fontWeight: "bold", color: "#ff647a" },
  levelText: { fontSize: 14, fontWeight: "600", color: "#39e7ff" },
  livesText: { fontSize: 16 },
  gameArea: { flex: 1 },
  brick: {
    position: "absolute",
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  brickHp: { fontSize: 10, fontWeight: "bold", color: "#fff" },
  ball: {
    backgroundColor: "#fff",
    borderRadius: BALL_SIZE / 2,
    borderWidth: 2,
    borderColor: "#ff4578",
  },
  paddle: {
    position: "absolute",
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
    backgroundColor: "#42a5f5",
    borderRadius: PADDLE_HEIGHT / 2,
  },
  tapHint: {
    position: "absolute",
    bottom: 40,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  tapHintText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  gameActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(139,154,190,0.2)",
    justifyContent: "center",
    alignItems: "center",
  },
  gameActionText: {
    color: COLORS.textMuted,
    fontSize: 26,
    fontWeight: "800",
  },
});
