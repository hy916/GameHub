import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

const SOUND_EAT = require("../../../assets/audio/chi.mp3");

const { width, height } = Dimensions.get("window");
const GRID_SIZE = 20;
const BOARD_ROWS = 25;
const BTN = width >= 768 ? 80 : 64;
const TOP_H = 44 + 42 + 30;
const BOT_H = 20;
const DPAD_H = BTN * 3;
const CELL_SIZE = Math.min(
  Math.floor((width - 32) / GRID_SIZE),
  Math.floor((height - TOP_H - BOT_H - DPAD_H) / BOARD_ROWS),
);
const GRID_WIDTH = CELL_SIZE * GRID_SIZE;
const BOARD_HEIGHT = CELL_SIZE * BOARD_ROWS;

const DIR = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const DIFFICULTY = {
  easy: { label: "简单", desc: "速度较慢，适合新手", baseSpeed: 300, speedDecrement: 5, minSpeed: 60 },
  medium: { label: "中等", desc: "速度适中，有一定挑战", baseSpeed: 250, speedDecrement: 10, minSpeed: 40 },
  hard: { label: "困难", desc: "速度很快，高手来战", baseSpeed: 180, speedDecrement: 15, minSpeed: 30 },
};

const CONTROL_MODE = [
  { key: "swipe", label: "滑动控制", desc: "滑动屏幕控制方向" },
  { key: "buttons", label: "按键控制", desc: "使用方向按钮控制" },
];

// ---- 颜色方案 ----
const CLR = {
  head: "#2ecc71",
  body: "#27ae60",
  tail: "#58d68d",
  food: "#e74c3c",
  foodGlow: "#ff4757",
  boardBg: "#ecf9ec",
  boardBorder: "#c8e6c9",
  gridLine: "rgba(180,220,180,0.15)",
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

// ---- 粒子特效 ----
function DeathParticles({ x, y, size }) {
  const particles = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const angle = (Math.PI * 2 * i) / 12;
        const dist = size * (1.5 + Math.random() * 2.5);
        return {
          id: i,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          color: ["#2ecc71", "#27ae60", "#e74c3c", "#f39c12", "#fff"][i % 5],
          delay: Math.random() * 150,
        };
      }),
    [size],
  );

  const opacity = useSharedValue(1);
  const scale = useSharedValue(1);

  useEffect(() => {
    opacity.value = withTiming(0, { duration: 600 });
    scale.value = withTiming(0.3, { duration: 600 });
  }, [opacity, scale]);

  return (
    <View style={{ position: "absolute", left: x, top: y, width: 0, height: 0, zIndex: 50 }}>
      {particles.map((p) => (
        <DeathParticle key={p.id} particle={p} opacity={opacity} scale={scale} />
      ))}
    </View>
  );
}

function DeathParticle({ particle, opacity, scale }) {
  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: particle.dx * (1 - scale.value) },
      { translateY: particle.dy * (1 - scale.value) },
      { scale: scale.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: particle.color,
          left: -3,
          top: -3,
        },
        animStyle,
      ]}
    />
  );
}

// ---- 蛇段样式工具 ----
function segStyle(i, total) {
  const isHead = i === 0;
  const isTail = i === total - 1;
  const base = {
    position: "absolute",
    width: CELL_SIZE - 2,
    height: CELL_SIZE - 2,
    borderRadius: isHead ? 10 : isTail ? 6 : 8,
    backgroundColor: isHead ? CLR.head : isTail ? CLR.tail : CLR.body,
    borderTopColor: "rgba(255,255,255,0.4)",
    borderLeftColor: "rgba(255,255,255,0.25)",
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderBottomColor: "rgba(0,0,0,0.25)",
    borderRightColor: "rgba(0,0,0,0.15)",
    borderBottomWidth: 2,
    borderRightWidth: 1.5,
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 2,
    elevation: 2,
    zIndex: isHead ? 10 : total - i,
  };

  if (isHead) base.transform = [{ scale: 1.08 }];
  if (isTail) {
    base.opacity = 0.75;
    base.transform = [{ scale: 0.92 }];
  }
  // 渐变淡化：越靠近尾部越透明
  if (!isHead && !isTail) {
    const fadeRatio = i / total;
    base.opacity = 0.88 + 0.12 * (1 - fadeRatio);
  }

  return base;
}

// ---- 主组件 ----
export default function SnakeGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const [screen, setScreen] = useState("game");
  const [difficulty, setDifficulty] = useState(
    DIFFICULTY[requestedDifficulty] ? requestedDifficulty : "easy",
  );
  const [controlMode, setControlMode] = useState("swipe");
  const [snake, setSnake] = useState([
    { x: 10, y: 12 }, { x: 10, y: 13 }, { x: 10, y: 14 },
  ]);
  const [food, setFood] = useState(() => randomFood([]));
  const [direction, setDirection] = useState(DIR.UP);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [speed, setSpeed] = useState(DIFFICULTY.medium.baseSpeed);
  const [showHelp, setShowHelp] = useState(false);
  const [deathPos, setDeathPos] = useState(null); // 死亡位置

  const directionRef = useRef(direction); directionRef.current = direction;
  const snakeRef = useRef(snake); snakeRef.current = snake;
  const scoreRef = useRef(score); scoreRef.current = score;
  const gameOverRef = useRef(gameOver); gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted); gameStartedRef.current = gameStarted;
  const speedRef = useRef(speed); speedRef.current = speed;
  const difficultyRef = useRef(difficulty); difficultyRef.current = difficulty;
  const controlModeRef = useRef(controlMode); controlModeRef.current = controlMode;
  const launchHandledRef = useRef(false);

  const headScale = useSharedValue(1);
  const foodScale = useSharedValue(1);
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_EAT, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playEatSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const scorePop = useSharedValue(1);
  const overlayOpacity = useSharedValue(0);

  // 食物呼吸动画
  useEffect(() => {
    foodScale.value = withRepeat(
      withSequence(
        withTiming(1.12, { duration: 600, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: 600, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
  }, [foodScale]);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const tick = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const curDir = directionRef.current;
    const curSnake = snakeRef.current;
    const head = curSnake[0];
    const newHead = { x: head.x + curDir.x, y: head.y + curDir.y };

    if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= 25) {
      setGameOver(true);
      setDeathPos({ x: head.x * CELL_SIZE, y: head.y * CELL_SIZE });
      return;
    }
    for (let i = 0; i < curSnake.length - 1; i++) {
      if (curSnake[i].x === newHead.x && curSnake[i].y === newHead.y) {
        setGameOver(true);
        setDeathPos({ x: head.x * CELL_SIZE, y: head.y * CELL_SIZE });
        return;
      }
    }

    const newSnake = [newHead, ...curSnake];

    if (newHead.x === food.x && newHead.y === food.y) {
      // 吃到食物：蛇头弹跳 + 分数弹跳
      playEatSound();
      headScale.value = withSpring(1.35, { damping: 8 }, () => {
        headScale.value = withSpring(1);
      });
      scorePop.value = withSpring(1.4, { damping: 8 }, () => {
        scorePop.value = withSpring(1);
      });
      const newScore = scoreRef.current + 10;
      setScore(newScore);
      setFood(randomFood(newSnake));
      if (newScore % 30 === 0) {
        const cfg = DIFFICULTY[difficultyRef.current];
        setSpeed((s) => Math.max(cfg.minSpeed, s - cfg.speedDecrement));
      }
    } else {
      newSnake.pop();
    }

    setSnake(newSnake);
  }, [food, headScale, scorePop, playEatSound]);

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
    ) return;
    if (!gameStartedRef.current) setGameStarted(true);
    setDirection(newDir);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10,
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

  const startGame = useCallback((diff, ctrl) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDifficulty(diff); setControlMode(ctrl); setScreen("game");
    const cfg = DIFFICULTY[diff];
    const init = [{ x: 10, y: 12 }, { x: 10, y: 13 }, { x: 10, y: 14 }];
    setSnake(init); setDirection(DIR.UP); setScore(0);
    setSpeed(cfg.baseSpeed); setGameOver(false); setGameStarted(false);
    setFood(randomFood(init)); setDeathPos(null);
    overlayOpacity.value = 0;
    difficultyRef.current = diff;
    controlModeRef.current = ctrl;
  }, [overlayOpacity]);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTY[requestedDifficulty || "easy"]
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || "easy", controlModeRef.current);
  }, [requestedDifficulty, startGame]);

  const restartGame = useCallback(() => {
    const cfg = DIFFICULTY[difficultyRef.current];
    const init = [{ x: 10, y: 12 }, { x: 10, y: 13 }, { x: 10, y: 14 }];
    setSnake(init); setDirection(DIR.UP); setScore(0);
    setSpeed(cfg.baseSpeed); setGameOver(false); setGameStarted(false);
    setFood(randomFood(init)); setDeathPos(null);
    overlayOpacity.value = 0;
  }, [overlayOpacity]);

  const headAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: headScale.value }],
  }));

  const foodAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: foodScale.value }],
  }));

  const scorePopStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scorePop.value }],
  }));

  // ============ 选择界面 ============
  if (screen === "select") {
    const diffBadgeColors = {
      easy: { bg: "#e8f5e9", text: "#2e7d32" },
      medium: { bg: "#fff8e1", text: "#e65100" },
      hard: { bg: "#fce4ec", text: "#c62828" },
    };
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
            <Text style={styles.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={styles.title}>贪吃蛇</Text>
          <TouchableOpacity style={ss.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={ss.helpBtnText}>?</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={st.selectScroll} contentContainerStyle={st.selectContent}>
          <Text style={st.selectSectionTitle}>选择操控</Text>
          <View style={st.modeToggleRow}>
            {CONTROL_MODE.map((m) => (
              <TouchableOpacity key={m.key} style={[st.modeToggleBtn, controlMode === m.key && st.modeToggleBtnActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setControlMode(m.key); }} activeOpacity={0.7}>
                <Text style={[st.modeToggleText, controlMode === m.key && st.modeToggleTextActive]}>
                  {m.key === "swipe" ? "👆 滑动控制" : "🔘 按键控制"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={st.selectSectionTitle}>选择难度</Text>
          {Object.entries(DIFFICULTY).map(([key, val]) => {
            const badge = diffBadgeColors[key];
            return (
              <TouchableOpacity key={key} style={[st.selectCard, difficulty === key && st.selectCardActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDifficulty(key); }} activeOpacity={0.7}>
                <View style={{ flex: 1 }}>
                  <Text style={st.selectCardTitle}>{val.label}</Text>
                  <Text style={st.selectCardDesc}>{val.desc}</Text>
                </View>
                <View style={[st.diffBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[st.diffBadgeText, { color: badge.text }]}>{val.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity style={st.startGameBtn} onPress={() => startGame(difficulty, controlMode)} activeOpacity={0.7}>
            <Text style={st.startGameBtnText}>确认选择</Text>
          </TouchableOpacity>
        </ScrollView>
        <Modal visible={showHelp} transparent animationType="fade">
          <View style={ss.helpOverlay}><View style={ss.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={ss.helpTitle}>玩法介绍</Text>
              <Text style={ss.helpText}>选择操控方式和难度后开始游戏。滑动屏幕或点击方向键控制贪吃蛇移动。吃到食物得分并增长身体。撞到墙壁或自己的身体游戏结束。速度会随得分增加而加快，挑战最高分！</Text>
            </ScrollView>
            <TouchableOpacity style={ss.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={ss.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View></View>
        </Modal>
      </SafeAreaView>
    );
  }

  // ============ 游戏界面 ============
  const cfg = DIFFICULTY[difficulty];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>贪吃蛇</Text>
        <TouchableOpacity style={ss.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={ss.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scoreRow}>
        <Animated.Text style={[styles.scoreText, scorePopStyle]}>得分：{score}</Animated.Text>
        <View style={[styles.diffChip, { backgroundColor: difficulty === "easy" ? "#e8f5e9" : difficulty === "medium" ? "#fff8e1" : "#fce4ec" }]}>
          <Text style={[styles.diffChipText, { color: difficulty === "easy" ? "#2e7d32" : difficulty === "medium" ? "#e65100" : "#c62828" }]}>{cfg.label}</Text>
        </View>
        <Text style={styles.speedText}>速度：{Math.round((cfg.baseSpeed - speed) / cfg.speedDecrement + 1)}</Text>
      </View>

      <View style={styles.boardWrap} {...(controlMode === "swipe" ? panResponder.panHandlers : {})}>
        <View style={styles.board}>
          {/* 浅网格线 */}
          {Array.from({ length: GRID_SIZE + 1 }, (_, i) => (
            <View key={`gv-${i}`} style={[styles.gridV, { left: i * CELL_SIZE }]} />
          ))}
          {Array.from({ length: BOARD_ROWS + 1 }, (_, i) => (
            <View key={`gh-${i}`} style={[styles.gridH, { top: i * CELL_SIZE }]} />
          ))}

          {/* 食物 */}
          <Animated.View style={[styles.food, foodAnimStyle, { left: food.x * CELL_SIZE + 2, top: food.y * CELL_SIZE + 2 }]} />

          {/* 蛇身 */}
          {snake.map((seg, i) => {
            const isHead = i === 0;
            return (
              <Animated.View
                key={`${seg.x}-${seg.y}-${i}`}
                style={[
                  segStyle(i, snake.length),
                  isHead && headAnimStyle,
                  { left: seg.x * CELL_SIZE + 1, top: seg.y * CELL_SIZE + 1 },
                ]}
              >
                {isHead && (
                  <>
                    <View style={[styles.eye, { left: CELL_SIZE * 0.22, top: CELL_SIZE * 0.22 }]} />
                    <View style={[styles.eye, { right: CELL_SIZE * 0.22, top: CELL_SIZE * 0.22 }]} />
                  </>
                )}
              </Animated.View>
            );
          })}

          {/* 死亡粒子 */}
          {gameOver && deathPos && <DeathParticles x={deathPos.x + CELL_SIZE / 2} y={deathPos.y + CELL_SIZE / 2} size={CELL_SIZE} />}
        </View>
      </View>

      {/* 方向键 -> 拟态风格 */}
      {controlMode === "buttons" && (
        <View style={styles.dpad}>
          <TouchableOpacity style={[styles.dpadBtn, styles.dpadUp]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); changeDirection(DIR.UP); }}>
            <Text style={styles.dpadText}>▲</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.dpadBtn, styles.dpadLeft]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); changeDirection(DIR.LEFT); }}>
            <Text style={styles.dpadText}>◀</Text>
          </TouchableOpacity>
          <View style={styles.dpadCenter} />
          <TouchableOpacity style={[styles.dpadBtn, styles.dpadRight]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); changeDirection(DIR.RIGHT); }}>
            <Text style={styles.dpadText}>▶</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.dpadBtn, styles.dpadDown]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); changeDirection(DIR.DOWN); }}>
            <Text style={styles.dpadText}>▼</Text>
          </TouchableOpacity>
        </View>
      )}

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>最终得分：{score}</Text>
            <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.overlayBtn2} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={styles.overlayBtn2Text}>返回列表</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={ss.helpOverlay}><View style={ss.helpCard}>
          <ScrollView style={{ maxHeight: height * 0.6 }}>
            <Text style={ss.helpTitle}>玩法介绍</Text>
            <Text style={ss.helpText}>滑动屏幕或点击方向键控制贪吃蛇移动。吃到食物得分并增长身体。撞到墙壁或自己的身体游戏结束。速度会随得分增加而加快，挑战最高分！</Text>
          </ScrollView>
          <TouchableOpacity style={ss.helpCloseBtn} onPress={() => setShowHelp(false)}>
            <Text style={ss.helpCloseText}>知道了</Text>
          </TouchableOpacity>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

// ---- 样式 ----
const ss = StyleSheet.create({
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#ddd", justifyContent: "center", alignItems: "center" },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  helpCard: { backgroundColor: "#fff", borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: "bold", color: "#333", textAlign: "center", marginBottom: 12 },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: "#42a5f5", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f0f8f0" },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, marginTop: 10 },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#2e7d32" },
  restartBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#42a5f5", justifyContent: "center", alignItems: "center" },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  scoreRow: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 20, paddingVertical: 8 },
  scoreText: { fontSize: 18, fontWeight: "bold", color: "#e74c3c" },
  speedText: { fontSize: 14, color: "#888" },
  boardWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  board: {
    width: GRID_WIDTH, height: BOARD_HEIGHT,
    backgroundColor: CLR.boardBg, borderRadius: 14,
    overflow: "hidden", borderWidth: 3, borderColor: CLR.boardBorder,
  },
  gridV: {
    position: "absolute", top: 0, width: StyleSheet.hairlineWidth,
    height: BOARD_HEIGHT, backgroundColor: CLR.gridLine,
  },
  gridH: {
    position: "absolute", left: 0, height: StyleSheet.hairlineWidth,
    width: GRID_WIDTH, backgroundColor: CLR.gridLine,
  },
  food: {
    position: "absolute", width: CELL_SIZE - 4, height: CELL_SIZE - 4,
    backgroundColor: CLR.food, borderRadius: 12,
    borderTopWidth: 3, borderTopColor: "rgba(255,255,255,0.5)",
    borderBottomWidth: 2, borderBottomColor: "rgba(180,0,0,0.3)",
    shadowColor: CLR.foodGlow, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6, shadowRadius: 6, elevation: 4,
  },
  eye: {
    position: "absolute", width: CELL_SIZE * 0.16, height: CELL_SIZE * 0.16,
    borderRadius: 99, backgroundColor: "#fff",
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3, shadowRadius: 1,
  },
  dpad: { width: BTN * 3, height: BTN * 3, alignSelf: "center", marginBottom: 20 },
  dpadBtn: {
    position: "absolute", width: BTN - 8, height: BTN - 8,
    borderRadius: (BTN - 8) / 2,
    backgroundColor: "#e8f5e9",
    justifyContent: "center", alignItems: "center",
    shadowColor: "#8b9a8b",
    shadowOffset: { width: -2, height: -2 },
    shadowOpacity: 0.6, shadowRadius: 4,
    elevation: 6,
    borderWidth: 1.5, borderColor: "#c8e6c9",
  },
  dpadUp: { top: 4, left: BTN + 4 - (BTN - 8) / 2 },
  dpadLeft: { top: BTN + 4 - (BTN - 8) / 2, left: 4 },
  dpadRight: { top: BTN + 4 - (BTN - 8) / 2, left: BTN * 2 + 4 - (BTN - 8) / 2 },
  dpadDown: { top: BTN * 2 + 4 - (BTN - 8) / 2, left: BTN + 4 - (BTN - 8) / 2 },
  dpadCenter: {
    position: "absolute", top: BTN + 4 - (BTN - 8) / 2, left: BTN + 4 - (BTN - 8) / 2,
    width: BTN - 8, height: BTN - 8, borderRadius: (BTN - 8) / 2,
    backgroundColor: "#d5e8d5",
    shadowColor: "#666", shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.3, shadowRadius: 2, elevation: 2,
  },
  dpadText: { fontSize: BTN >= 72 ? 26 : 22, color: "#4a7c59", fontWeight: "bold" },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", zIndex: 100 },
  overlayCard: { backgroundColor: "#fff", borderRadius: 24, padding: 36, alignItems: "center", minWidth: 260, shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 16, elevation: 10 },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: "bold", color: "#333", marginBottom: 8 },
  overlayScore: { fontSize: 18, color: "#ff4578", fontWeight: "600", marginBottom: 24 },
  overlayBtn: { backgroundColor: "#42a5f5", paddingHorizontal: 32, paddingVertical: 12, borderRadius: 24, marginBottom: 10 },
  overlayBtnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: "#888", fontSize: 14 },
  overlayBtn2: { backgroundColor: "#fff", paddingHorizontal: 32, paddingVertical: 12, borderRadius: 24, marginBottom: 10, borderWidth: 1.5, borderColor: "#42a5f5" },
  overlayBtn2Text: { color: "#42a5f5", fontSize: 16, fontWeight: "600" },
  diffChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  diffChipText: { fontSize: 11, fontWeight: "700" },
});

const st = StyleSheet.create({
  selectScroll: { flex: 1 },
  selectContent: { padding: 20, paddingBottom: 40 },
  selectSectionTitle: { fontSize: 18, fontWeight: "700", color: "#333", textAlign: "center", marginBottom: 14, marginTop: 4 },
  modeToggleRow: { flexDirection: "row", marginBottom: 28, backgroundColor: "#e8f5e9", borderRadius: 14, padding: 4, marginHorizontal: 20 },
  modeToggleBtn: { flex: 1, paddingVertical: 12, borderRadius: 11, alignItems: "center" },
  modeToggleBtnActive: { backgroundColor: "#fff", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  modeToggleText: { fontSize: 15, fontWeight: "600", color: "#888" },
  modeToggleTextActive: { color: "#333" },
  selectCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 16, padding: 18, marginBottom: 12, borderWidth: 1, borderColor: "#e0d8c8", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  selectCardActive: { borderColor: "#42a5f5", backgroundColor: "#e3f2fd" },
  selectCardTitle: { fontSize: 18, fontWeight: "700", color: "#333" },
  selectCardDesc: { fontSize: 13, color: "#888", marginTop: 4 },
  diffBadge: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 },
  diffBadgeText: { fontSize: 12, fontWeight: "700" },
  startGameBtn: { backgroundColor: "#4CAF50", marginHorizontal: 20, paddingVertical: 16, borderRadius: 24, alignItems: "center", marginTop: 20, shadowColor: "#4CAF50", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  startGameBtnText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
});
