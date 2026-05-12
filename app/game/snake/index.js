import * as Haptics from "expo-haptics";
import { router } from "expo-router";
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

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const GRID_SIZE = 20;
const CELL_SIZE = Math.floor((width - 32) / GRID_SIZE);
const GRID_WIDTH = CELL_SIZE * GRID_SIZE;
const BOARD_TOP = 80;
const BOARD_HEIGHT = CELL_SIZE * 25;
const INITIAL_SPEED = 250; // 基础速度更快
const BTN = width >= 768 ? 80 : 64; // 按键加大

const DIR = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

function randomFood(snake) {
  const set = new Set(snake.map((p) => `${p.x},${p.y}`));
  for (let i = 0; i < 1000; i++) {
    const x = Math.floor(Math.random() * GRID_SIZE);
    const y = Math.floor(Math.random() * 25);
    if (!set.has(`${x},${y}`)) return { x, y };
  }
  return null;
}

export default function SnakeGame() {
  const [snake, setSnake] = useState([
    { x: 10, y: 12 },
    { x: 10, y: 13 },
    { x: 10, y: 14 },
  ]);
  const [food, setFood] = useState(() => randomFood([]));
  const [direction, setDirection] = useState(DIR.UP);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  const [showHelp, setShowHelp] = useState(false);

  const directionRef = useRef(direction);
  directionRef.current = direction;
  const snakeRef = useRef(snake);
  snakeRef.current = snake;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const loopRef = useRef(null);

  const headScale = useSharedValue(1);
  const scoreOpacity = useSharedValue(1);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver]);

  const tick = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const curDir = directionRef.current;
    const curSnake = snakeRef.current;
    const head = curSnake[0];
    const newHead = { x: head.x + curDir.x, y: head.y + curDir.y };

    // Wall collision
    if (
      newHead.x < 0 ||
      newHead.x >= GRID_SIZE ||
      newHead.y < 0 ||
      newHead.y >= 25
    ) {
      setGameOver(true);
      return;
    }

    // Self collision
    for (let i = 0; i < curSnake.length - 1; i++) {
      if (curSnake[i].x === newHead.x && curSnake[i].y === newHead.y) {
        setGameOver(true);
        return;
      }
    }

    const newSnake = [newHead, ...curSnake];

    if (newHead.x === food.x && newHead.y === food.y) {
      headScale.value = withSpring(1.3, { damping: 10 }, () => {
        headScale.value = withSpring(1);
      });
      const newScore = scoreRef.current + 10;
      setScore(newScore);
      setFood(randomFood(newSnake));
      // Speed up every 30 points
      if (newScore % 30 === 0 && speedRef.current > 40) {
        const newSpeed = Math.max(40, speedRef.current - 10);
        setSpeed(newSpeed);
      }
    } else {
      newSnake.pop();
    }

    setSnake(newSnake);
  }, [food]);

  useEffect(() => {
    if (gameOver || !gameStarted) return;
    const interval = setInterval(tick, speed);
    return () => clearInterval(interval);
  }, [tick, speed, gameOver, gameStarted]);

  const changeDirection = useCallback((newDir) => {
    const cur = directionRef.current;
    if (
      (newDir === DIR.UP && cur === DIR.DOWN) ||
      (newDir === DIR.DOWN && cur === DIR.UP) ||
      (newDir === DIR.LEFT && cur === DIR.RIGHT) ||
      (newDir === DIR.RIGHT && cur === DIR.LEFT)
    )
      return;
    if (!gameStartedRef.current) setGameStarted(true);
    setDirection(newDir);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10,
      onPanResponderRelease: (_, g) => {
        const { dx, dy } = g;
        if (Math.abs(dx) > Math.abs(dy)) {
          changeDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
        } else {
          changeDirection(dy > 0 ? DIR.DOWN : DIR.UP);
        }
      },
    }),
  ).current;

  const restartGame = useCallback(() => {
    const initSnake = [
      { x: 10, y: 12 },
      { x: 10, y: 13 },
      { x: 10, y: 14 },
    ];
    setSnake(initSnake);
    setDirection(DIR.UP);
    setScore(0);
    setSpeed(INITIAL_SPEED);
    setGameOver(false);
    setGameStarted(false);
    setFood(randomFood(initSnake));
    overlayOpacity.value = 0;
  }, []);

  const headAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: headScale.value }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    opacity: scoreOpacity.value,
    transform: [{ scale: scoreOpacity.value }],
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
        <Text style={styles.title}>贪吃蛇</Text>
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

      <View style={styles.scoreRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <Text style={styles.speedText}>
          速度：{Math.round((INITIAL_SPEED - speed) / 10 + 1)}
        </Text>
      </View>

      {!gameStarted && !gameOver && (
        <View style={styles.hintWrap}>
          <Text style={styles.hintText}>滑动屏幕开始游戏</Text>
        </View>
      )}

      <View style={styles.boardWrap} {...panResponder.panHandlers}>
        <View style={styles.board}>
          {/* Food */}
          <View
            style={[
              styles.food,
              {
                left: food.x * CELL_SIZE + 2,
                top: food.y * CELL_SIZE + 2,
                width: CELL_SIZE - 4,
                height: CELL_SIZE - 4,
              },
            ]}
          />
          {/* Snake body */}
          {snake.map((seg, i) => (
            <Animated.View
              key={`${seg.x}-${seg.y}-${i}`}
              style={[
                styles.segment,
                i === 0 && styles.head,
                i === 0 && headAnimStyle,
                {
                  left: seg.x * CELL_SIZE + 1,
                  top: seg.y * CELL_SIZE + 1,
                  width: CELL_SIZE - 2,
                  height: CELL_SIZE - 2,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* Directional buttons for precise control */}
      <View style={styles.dpad}>
        <TouchableOpacity
          style={[styles.dpadBtn, styles.dpadUp]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            changeDirection(DIR.UP);
          }}
        >
          <Text style={styles.dpadText}>▲</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.dpadBtn, styles.dpadLeft]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            changeDirection(DIR.LEFT);
          }}
        >
          <Text style={styles.dpadText}>◀</Text>
        </TouchableOpacity>
        <View style={styles.dpadCenter} />
        <TouchableOpacity
          style={[styles.dpadBtn, styles.dpadRight]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            changeDirection(DIR.RIGHT);
          }}
        >
          <Text style={styles.dpadText}>▶</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.dpadBtn, styles.dpadDown]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            changeDirection(DIR.DOWN);
          }}
        >
          <Text style={styles.dpadText}>▼</Text>
        </TouchableOpacity>
      </View>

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
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>
                滑动屏幕或点击方向键控制贪吃蛇移动。吃到红色食物得分并增长身体。撞到墙壁或自己的身体游戏结束。速度会随得分增加而加快，挑战最高分！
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
  scoreRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
    paddingVertical: 8,
  },
  scoreText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  speedText: { fontSize: 14, color: "#888" },
  hintWrap: { alignItems: "center", paddingVertical: 8 },
  hintText: { fontSize: 14, color: "#aaa", fontWeight: "600" },
  boardWrap: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  board: {
    width: GRID_WIDTH,
    height: BOARD_HEIGHT,
    backgroundColor: "#2c3e50",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#1a252f",
  },
  food: {
    position: "absolute",
    backgroundColor: "#e74c3c",
    borderRadius: 4,
  },
  segment: {
    position: "absolute",
    backgroundColor: "#27ae60",
    borderRadius: 4,
  },
  head: {
    backgroundColor: "#2ecc71",
    borderRadius: 6,
    zIndex: 2,
  },
  dpad: {
    width: BTN * 3,
    height: BTN * 3,
    alignSelf: "center",
    marginBottom: 20,
  },
  dpadBtn: {
    position: "absolute",
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    backgroundColor: "#e8e0cc",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d5cda8",
  },
  dpadUp: { top: 0, left: BTN },
  dpadLeft: { top: BTN, left: 0 },
  dpadRight: { top: BTN, left: BTN * 2 },
  dpadDown: { top: BTN * 2, left: BTN },
  dpadCenter: {
    position: "absolute",
    top: BTN,
    left: BTN,
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    backgroundColor: "#d5cda8",
  },
  dpadText: {
    fontSize: BTN >= 72 ? 26 : 22,
    color: "#666",
    fontWeight: "bold",
  },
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
