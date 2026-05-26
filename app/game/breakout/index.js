import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  PanResponder,
  ScrollView,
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
  const [showHelp, setShowHelp] = useState(false);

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

  const restartGame = useCallback(() => {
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
          <Text style={styles.title}>打砖块</Text>
          <View style={{ width: 50 }} />
        </View>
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
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setDifficulty(null);
          }}
        >
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>打砖块 {difficulty.label}</Text>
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

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <Text style={styles.levelText}>Lv.{level}</Text>
        <Text style={styles.livesText}>{"❤️".repeat(Math.max(0, lives))}</Text>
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
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>最终得分：{score}</Text>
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

      {gameWon && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>第{level}关通过！</Text>
            <Text style={styles.overlayScore}>得分：{score}</Text>
            <TouchableOpacity
              style={styles.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                nextLevel();
              }}
            >
              <Text style={styles.overlayBtnText}>下一关</Text>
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
                拖拽屏幕左右移动球拍反弹小球。击碎砖块得分，砖块上的数字表示剩余击打次数。小球落到底部会失去一条命。清空所有砖块进入下一关，挑战更高难度！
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
  modeWrap: { flex: 1, paddingHorizontal: 24, paddingTop: 50 },
  modeTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 30,
  },
  modeBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(66,165,245,0.1)",
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(66,165,245,0.2)",
  },
  modeLabel: { fontSize: 20, fontWeight: "700", color: "#333" },
  modeDesc: { fontSize: 14, color: "#888", fontWeight: "500" },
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
  title: { fontSize: 20, fontWeight: "bold", color: "#333" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  levelText: { fontSize: 14, fontWeight: "600", color: "#42a5f5" },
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
    marginBottom: 24,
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
