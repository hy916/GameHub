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

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import GameHeader from "../../../components/game/GameHeader";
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
  const [difficulty, setDifficulty] = useState(DIFFICULTIES[initialDifficultyIndex]);
  const [paddleX, setPaddleX] = useState(width / 2 - PADDLE_WIDTH / 2);
  const [bricks, setBricks] = useState([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [running, setRunning] = useState(false);
  const rewardGivenRef = useRef(false);

  const diffRef = useRef(difficulty);
  diffRef.current = difficulty;
  const launchHandledRef = useRef(false);

  const ballRef = useRef({
    x: width / 2,
    y: height * PADDLE_Y_RATIO - 30,
    vx: 0,
    vy: 0,
  });
  const ballX = useSharedValue(width / 2);
  const ballY = useSharedValue(height * PADDLE_Y_RATIO - 30);
  const overlayOpacity = useSharedValue(0);
  const paddleScale = useSharedValue(1);
  const ballScale = useSharedValue(1);

  const initBall = useCallback((speed) => {
    ballRef.current.x = width / 2;
    ballRef.current.y = height * PADDLE_Y_RATIO - 30;
    ballRef.current.vx = speed * (Math.random() > 0.5 ? 1 : -1);
    ballRef.current.vy = -speed;
    ballX.value = width / 2;
    ballY.value = height * PADDLE_Y_RATIO - 30;
  }, [ballX, ballY]);

  const startGame = useCallback((diff) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDifficulty(diff);
    setScore(0);
    setLives(3);
    setLevel(1);
    setGameOver(false);
    setGameWon(false);
    setRunning(false);
    setBricks(createBricks(1, diff.rows));
    setPaddleX(width / 2 - PADDLE_WIDTH / 2);
    initBall(diff.speed);
    overlayOpacity.value = 0;
  }, [initBall, overlayOpacity]);

  useEffect(() => {
    if (launchHandledRef.current) return;
    const index = DIFFICULTY_KEYS.indexOf(requestedDifficulty || "easy");
    if (index === -1) return;
    launchHandledRef.current = true;
    startGame(DIFFICULTIES[index]);
  }, [requestedDifficulty, startGame]);

  const paddleXRef = useRef(paddleX);
  paddleXRef.current = paddleX;
  const bricksRef = useRef(bricks);
  bricksRef.current = bricks;
  const livesRef = useRef(lives);
  livesRef.current = lives;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const levelRef = useRef(level);
  levelRef.current = level;
  const runningRef = useRef(running);
  runningRef.current = running;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;

  const loopRef = useRef(null);
  const clearSoundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_CLEAR, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) clearSoundRef.current = sound;
    });
    return () => { cancelled = true; if (clearSoundRef.current) clearSoundRef.current.unloadAsync(); };
  }, []);

  const playClearSound = useCallback(() => {
    if (clearSoundRef.current) {
      try { clearSoundRef.current.setPositionAsync(0); clearSoundRef.current.playAsync(); } catch {}
    }
  }, []);

  useEffect(() => {
    if (gameOver || gameWon)
      overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, gameWon, overlayOpacity]);

  const gameLoop = useCallback(() => {
    if (!runningRef.current) return;

    const ball = ballRef.current;
    const curPaddleX = paddleXRef.current;
    const curBricks = bricksRef.current;
    const paddleY = height * PADDLE_Y_RATIO;

    // Move ball
    ball.x += ball.vx;
    ball.y += ball.vy;

    // Wall bounces
    if (ball.x <= BALL_SIZE / 2) {
      ball.x = BALL_SIZE / 2;
      ball.vx = Math.abs(ball.vx);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (ball.x >= width - BALL_SIZE / 2) {
      ball.x = width - BALL_SIZE / 2;
      ball.vx = -Math.abs(ball.vx);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (ball.y <= BALL_SIZE / 2) {
      ball.y = BALL_SIZE / 2;
      ball.vy = Math.abs(ball.vy);
    }

    // Paddle collision
    if (
      ball.vy > 0 &&
      ball.y + BALL_SIZE / 2 >= paddleY &&
      ball.y + BALL_SIZE / 2 <= paddleY + PADDLE_HEIGHT + 5 &&
      ball.x >= curPaddleX &&
      ball.x <= curPaddleX + PADDLE_WIDTH
    ) {
      const hitPos = (ball.x - curPaddleX) / PADDLE_WIDTH;
      const angle = (hitPos - 0.5) * Math.PI * 0.7;
      const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      ball.y = paddleY - BALL_SIZE / 2;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      paddleScale.value = withSpring(1.1, { damping: 10 }, () => {
        paddleScale.value = withSpring(1);
      });
    }

    // Brick collision
    let brickHit = false;
    const newBricks = curBricks.map((b) => ({ ...b }));
    for (let i = 0; i < newBricks.length; i++) {
      const b = newBricks[i];
      if (!b.alive) continue;
      const bx = BRICK_LEFT_OFFSET + b.col * BRICK_W;
      const by = BRICK_TOP + b.row * BRICK_H;

      if (
        ball.x + BALL_SIZE / 2 > bx &&
        ball.x - BALL_SIZE / 2 < bx + BRICK_W &&
        ball.y + BALL_SIZE / 2 > by &&
        ball.y - BALL_SIZE / 2 < by + BRICK_H
      ) {
        b.hp--;
        if (b.hp <= 0) { b.alive = false; playClearSound(); }
        brickHit = true;

        // Determine bounce direction
        const overlapLeft = ball.x + BALL_SIZE / 2 - bx;
        const overlapRight = bx + BRICK_W - (ball.x - BALL_SIZE / 2);
        const overlapTop = ball.y + BALL_SIZE / 2 - by;
        const overlapBottom = by + BRICK_H - (ball.y - BALL_SIZE / 2);
        const minH = Math.min(overlapLeft, overlapRight);
        const minV = Math.min(overlapTop, overlapBottom);

        if (minH < minV) {
          ball.vx = -ball.vx;
        } else {
          ball.vy = -ball.vy;
        }

        const newScore = scoreRef.current + 10;
        setScore(newScore);
        ballScale.value = withSpring(1.3, { damping: 10 }, () => {
          ballScale.value = withSpring(1);
        });
        break;
      }
    }
    if (brickHit) {
      setBricks(newBricks);
      const remaining = newBricks.filter((b) => b.alive);
      if (remaining.length === 0) {
        const curDiff = diffRef.current;
        setLevel((l) => l + 1);
        const newBrickSet = createBricks(levelRef.current + 1, curDiff.rows);
        setBricks(newBrickSet);
        setRunning(false);
        initBall(curDiff.speed);
        setPaddleX(width / 2 - PADDLE_WIDTH / 2);
        setGameWon(true);
      }
    }

    // Miss ball
    if (ball.y > height) {
      const newLives = livesRef.current - 1;
      setLives(newLives);
      if (newLives <= 0) {
        setGameOver(true);
        setRunning(false);
      } else {
        setRunning(false);
        initBall(diffRef.current.speed);
      }
    }

    ballX.value = ball.x;
    ballY.value = ball.y;
  }, [ballScale, ballX, ballY, initBall, paddleScale, playClearSound]);

  useEffect(() => {
    const interval = 1000 / GAME_FPS;
    loopRef.current = setInterval(gameLoop, interval);
    return () => {
      if (loopRef.current) clearInterval(loopRef.current);
    };
  }, [gameLoop]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        const newX = Math.max(
          0,
          Math.min(width - PADDLE_WIDTH, g.moveX - PADDLE_WIDTH / 2),
        );
        setPaddleX(newX);
      },
      onPanResponderRelease: () => {
        if (!running && !gameOver && lives > 0) {
          setRunning(true);
        }
      },
    }),
  ).current;

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  // 发放奖励
  useEffect(() => {
    if ((!gameOver && !gameWon) || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const coins = gameWon ? 10 : 5;
    const exp = gameWon ? 10 : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [gameOver, gameWon]);

  const restartGame = useCallback(() => {
    rewardGivenRef.current = false;
    const curDiff = difficulty;
    if (!curDiff) return;
    setScore(0);
    setLives(3);
    setLevel(1);
    setGameOver(false);
    setGameWon(false);
    setRunning(false);
    setBricks(createBricks(1, curDiff.rows));
    setPaddleX(width / 2 - PADDLE_WIDTH / 2);
    initBall(curDiff.speed);
    overlayOpacity.value = 0;
  }, [difficulty, initBall, overlayOpacity]);

  const nextLevel = useCallback(() => {
    const curDiff = difficulty;
    if (!curDiff) return;
    setGameWon(false);
    setRunning(false);
    setPaddleX(width / 2 - PADDLE_WIDTH / 2);
    initBall(curDiff.speed);
    overlayOpacity.value = 0;
  }, [difficulty, initBall, overlayOpacity]);

  const ballAnimStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: ballX.value - BALL_SIZE / 2,
    top: ballY.value - BALL_SIZE / 2,
    width: BALL_SIZE,
    height: BALL_SIZE,
    transform: [{ scale: ballScale.value }],
  }));

  const paddleAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: paddleScale.value }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ballScale.value === 1 ? 1 : ballScale.value }],
  }));

  // 难度选择界面
  if (!difficulty) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader title="打砖块" onBack={handleBack} />
        <View style={s.modeWrap}>
          <Text style={s.modeTitle}>选择难度</Text>
          {DIFFICULTIES.map((d) => (
            <TouchableOpacity
              key={d.label}
              style={s.modeBtn}
              onPress={() => startGame(d)}
              activeOpacity={0.7}
            >
              <Text style={s.modeLabel}>{d.label}</Text>
              <Text style={s.modeDesc}>{d.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader title={`打砖块 ${difficulty.label}`} onBack={handleBack} />

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <Text style={styles.levelText}>Lv.{level}</Text>
        <Text style={styles.livesText}>{"❤️".repeat(Math.max(0, lives))}</Text>
        <View style={styles.infoActions}>
          <TouchableOpacity style={s.gameActionBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
            <Text style={s.gameActionText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* Bricks */}
        {bricks.map((b, i) =>
          b.alive ? (
            <View
              key={i}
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

        {/* Ball */}
        <Animated.View style={[styles.ball, ballAnimStyle]} />

        {/* Paddle */}
        <Animated.View
          style={[
            styles.paddle,
            paddleAnimStyle,
            { left: paddleX, top: height * PADDLE_Y_RATIO },
          ]}
        />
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
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              restartGame();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              nextLevel();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  modeWrap: { flex: 1, paddingHorizontal: 24, paddingTop: 50 },
  modeTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginBottom: 30,
  },
  modeBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.card,
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modeLabel: { fontSize: 20, fontWeight: "700", color: "#fff" },
  modeDesc: { fontSize: 14, color: "#d7def6", fontWeight: "500" },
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
    fontSize: 14,
    fontWeight: "800",
  },
});

const styles = StyleSheet.create({
  container: sharedStyles.container,
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    paddingVertical: 6,
  },
  infoActions: {
    flexDirection: "row",
    gap: 8,
    marginLeft: 8,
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
    shadowColor: "#ff4578",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 5,
  },
  paddle: {
    position: "absolute",
    width: PADDLE_WIDTH,
    height: PADDLE_HEIGHT,
    backgroundColor: "#42a5f5",
    borderRadius: PADDLE_HEIGHT / 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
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
});
