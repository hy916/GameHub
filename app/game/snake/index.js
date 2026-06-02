import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";

const SOUND_EAT = require("../../../assets/audio/chi.mp3");

const GRID_SIZE = 20;
const BOARD_ROWS = 25;
const TOP_H = 44 + 42 + 16;
const BOT_H = 8;
const BOARD_SAFE_PADDING = 12;
const BOARD_BORDER_WIDTH = 3;

const DIR = {
  UP: { key: "UP", x: 0, y: -1 },
  DOWN: { key: "DOWN", x: 0, y: 1 },
  LEFT: { key: "LEFT", x: -1, y: 0 },
  RIGHT: { key: "RIGHT", x: 1, y: 0 },
};

const OPPOSITE_DIR = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};

const DIFFICULTY = {
  easy: {
    label: "简单",
    desc: "速度较慢，适合新手",
    baseSpeed: 300,
    speedDecrement: 5,
    minSpeed: 60,
  },
  medium: {
    label: "中等",
    desc: "速度适中，有一定挑战",
    baseSpeed: 250,
    speedDecrement: 10,
    minSpeed: 40,
  },
  hard: {
    label: "困难",
    desc: "速度很快，高手来战",
    baseSpeed: 180,
    speedDecrement: 15,
    minSpeed: 30,
  },
};

const CLR = {
  head: "#2ecc71",
  body: "#27ae60",
  tail: "#58d68d",
  food: "#e74c3c",
  foodGlow: "#ff4757",
  gridLine: "rgba(180,220,180,0.15)",
};

function normalizeDifficulty(value) {
  return DIFFICULTY[value] ? value : "easy";
}

function createInitialSnake() {
  return [
    { x: 10, y: 12 },
    { x: 10, y: 13 },
    { x: 10, y: 14 },
  ];
}

function createBoardMetrics(width, height) {
  // 只按“实际可用区域”计算，格子大小必须是整数；棋盘内容宽度永远等于 cellSize * GRID_SIZE。
  // 外层边框单独包裹，不参与格子布局，避免右侧最后一列被边框/overflow 裁成半格。
  const availableWidth = Math.max(0, width - BOARD_SAFE_PADDING * 2);
  const availableHeight = Math.max(0, height - BOARD_SAFE_PADDING * 2);
  const cellSize = Math.max(
    8,
    Math.min(
      Math.floor(availableWidth / GRID_SIZE),
      Math.floor(availableHeight / BOARD_ROWS),
    ),
  );

  return {
    cellSize,
    gridWidth: cellSize * GRID_SIZE,
    boardHeight: cellSize * BOARD_ROWS,
    outerWidth: cellSize * GRID_SIZE + BOARD_BORDER_WIDTH * 2,
    outerHeight: cellSize * BOARD_ROWS + BOARD_BORDER_WIDTH * 2,
  };
}

function randomFood(snake) {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const emptyCells = [];

  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!occupied.has(`${x},${y}`)) emptyCells.push({ x, y });
    }
  }

  if (emptyCells.length === 0) return null;
  return emptyCells[Math.floor(Math.random() * emptyCells.length)];
}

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

  return (
    <View
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 0,
        height: 0,
        zIndex: 50,
      }}
    >
      {particles.map((p) => (
        <DeathParticle key={p.id} particle={p} />
      ))}
    </View>
  );
}

function DeathParticle({ particle }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      particle.delay,
      withTiming(1, { duration: 600 }),
    );
  }, [particle.delay, progress]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [
      { translateX: particle.dx * progress.value },
      { translateY: particle.dy * progress.value },
      { scale: 1 - 0.7 * progress.value },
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

function getSegmentStyle(i, total, cellSize) {
  const isHead = i === 0;
  const isTail = i === total - 1;
  const base = {
    position: "absolute",
    width: cellSize - 2,
    height: cellSize - 2,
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
  if (!isHead && !isTail) {
    const fadeRatio = i / total;
    base.opacity = 0.88 + 0.12 * (1 - fadeRatio);
  }

  return base;
}

export default function SnakeGame() {
  const windowSize = useWindowDimensions();
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = normalizeDifficulty(requestedDifficulty);

  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [snake, setSnake] = useState(() => createInitialSnake());
  const [food, setFood] = useState(() => randomFood(createInitialSnake()));
  const [direction, setDirection] = useState(DIR.UP);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [speed, setSpeed] = useState(DIFFICULTY[initialDifficulty].baseSpeed);
  const [deathPos, setDeathPos] = useState(null);
  const [boardArea, setBoardArea] = useState({
    width: windowSize.width,
    height: Math.max(0, windowSize.height - TOP_H - BOT_H),
  });

  const board = useMemo(
    () => createBoardMetrics(boardArea.width, boardArea.height),
    [boardArea],
  );

  const handleBoardWrapLayout = useCallback((event) => {
    const { width: layoutWidth, height: layoutHeight } =
      event.nativeEvent.layout;
    setBoardArea((prev) => {
      const nextWidth = Math.floor(layoutWidth);
      const nextHeight = Math.floor(layoutHeight);
      if (prev.width === nextWidth && prev.height === nextHeight) return prev;
      return { width: nextWidth, height: nextHeight };
    });
  }, []);

  const directionRef = useRef(direction);
  const snakeRef = useRef(snake);
  const foodRef = useRef(food);
  const scoreRef = useRef(score);
  const gameOverRef = useRef(gameOver);
  const gameWonRef = useRef(gameWon);
  const gameStartedRef = useRef(gameStarted);
  const difficultyRef = useRef(difficulty);

  useEffect(() => {
    directionRef.current = direction;
    snakeRef.current = snake;
    foodRef.current = food;
    scoreRef.current = score;
    gameOverRef.current = gameOver;
    gameWonRef.current = gameWon;
    gameStartedRef.current = gameStarted;
    difficultyRef.current = difficulty;
  }, [
    direction,
    snake,
    food,
    score,
    gameOver,
    gameWon,
    gameStarted,
    difficulty,
  ]);

  const headScale = useSharedValue(1);
  const foodScale = useSharedValue(1);
  const scorePop = useSharedValue(1);
  const overlayOpacity = useSharedValue(0);
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    Audio.Sound.createAsync(SOUND_EAT, { volume: 0.3 })
      .then(({ sound }) => {
        if (cancelled) {
          sound.unloadAsync();
          return;
        }
        soundRef.current = sound;
      })
      .catch(() => {
        soundRef.current = null;
      });

    return () => {
      cancelled = true;
      const sound = soundRef.current;
      soundRef.current = null;
      if (sound) sound.unloadAsync().catch(() => {});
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
    if (gameOver || gameWon)
      overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, gameWon, overlayOpacity]);

  const resetGame = useCallback(
    (nextDifficulty = difficultyRef.current) => {
      const safeDifficulty = normalizeDifficulty(nextDifficulty);
      const init = createInitialSnake();
      setDifficulty(safeDifficulty);
      setSnake(init);
      setDirection(DIR.UP);
      setScore(0);
      setSpeed(DIFFICULTY[safeDifficulty].baseSpeed);
      setGameOver(false);
      setGameWon(false);
      setGameStarted(false);
      setFood(randomFood(init));
      setDeathPos(null);
      overlayOpacity.value = 0;
      difficultyRef.current = safeDifficulty;
    },
    [overlayOpacity],
  );

  useEffect(() => {
    resetGame(initialDifficulty);
  }, [initialDifficulty, resetGame]);

  const finishGame = useCallback(
    (head, won = false) => {
      setGameStarted(false);
      if (won) {
        setGameWon(true);
      } else {
        setGameOver(true);
        setDeathPos({ x: head.x * board.cellSize, y: head.y * board.cellSize });
      }
    },
    [board.cellSize],
  );

  const tick = useCallback(() => {
    if (gameOverRef.current || gameWonRef.current || !gameStartedRef.current)
      return;

    const curDir = directionRef.current;
    const curSnake = snakeRef.current;
    const curFood = foodRef.current;
    const head = curSnake[0];
    const newHead = { x: head.x + curDir.x, y: head.y + curDir.y };

    if (
      newHead.x < 0 ||
      newHead.x >= GRID_SIZE ||
      newHead.y < 0 ||
      newHead.y >= BOARD_ROWS
    ) {
      finishGame(head);
      return;
    }

    const willEat =
      !!curFood && newHead.x === curFood.x && newHead.y === curFood.y;
    const bodyToCheck = willEat ? curSnake : curSnake.slice(0, -1);
    if (bodyToCheck.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
      finishGame(head);
      return;
    }

    const newSnake = [newHead, ...curSnake];
    if (!willEat) newSnake.pop();

    if (willEat) {
      playEatSound();
      headScale.value = withSpring(1.35, { damping: 8 }, () => {
        headScale.value = withSpring(1);
      });
      scorePop.value = withSpring(1.4, { damping: 8 }, () => {
        scorePop.value = withSpring(1);
      });

      const newScore = scoreRef.current + 10;
      const nextFood = randomFood(newSnake);
      setScore(newScore);
      setFood(nextFood);

      if (!nextFood) {
        setSnake(newSnake);
        finishGame(newHead, true);
        return;
      }

      if (newScore % 30 === 0) {
        const cfg = DIFFICULTY[difficultyRef.current];
        setSpeed((currentSpeed) =>
          Math.max(cfg.minSpeed, currentSpeed - cfg.speedDecrement),
        );
      }
    }

    setSnake(newSnake);
  }, [finishGame, headScale, playEatSound, scorePop]);

  useEffect(() => {
    if (gameOver || gameWon || !gameStarted) return undefined;
    const interval = setInterval(tick, speed);
    return () => clearInterval(interval);
  }, [tick, speed, gameOver, gameWon, gameStarted]);

  const changeDirection = useCallback((newDir) => {
    const cur = directionRef.current;
    if (OPPOSITE_DIR[newDir.key] === cur.key) return;
    if (
      !gameStartedRef.current &&
      !gameOverRef.current &&
      !gameWonRef.current
    ) {
      setGameStarted(true);
    }
    setDirection(newDir);
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 10 || Math.abs(g.dy) > 10,
        onPanResponderRelease: (_, g) => {
          const { dx, dy } = g;
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            changeDirection(dx > 0 ? DIR.RIGHT : DIR.LEFT);
          } else {
            changeDirection(dy > 0 ? DIR.DOWN : DIR.UP);
          }
        },
      }),
    [changeDirection],
  );

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  const handleRestart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    resetGame(difficultyRef.current);
  }, [resetGame]);

  const headAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: headScale.value }],
  }));

  const foodAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: foodScale.value }],
  }));

  const scorePopStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scorePop.value }],
  }));

  const cfg = DIFFICULTY[difficulty];
  const speedLevel = Math.max(
    1,
    Math.round((cfg.baseSpeed - speed) / cfg.speedDecrement + 1),
  );
  const dynamicStyles = useMemo(() => createDynamicStyles(board), [board]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="贪吃蛇"
        onBack={handleBack}
        rightContent={
          <TouchableOpacity
            style={styles.gameActionBtn}
            onPress={handleRestart}
          >
            <Text style={styles.gameActionText}>↻</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.scoreRow}>
        <Animated.Text style={[styles.scoreText, scorePopStyle]}>
          得分：{score}
        </Animated.Text>
        <View
          style={[
            styles.diffChip,
            {
              backgroundColor:
                difficulty === "easy"
                  ? "#e8f5e9"
                  : difficulty === "medium"
                    ? "#fff8e1"
                    : "#fce4ec",
            },
          ]}
        >
          <Text
            style={[
              styles.diffChipText,
              {
                color:
                  difficulty === "easy"
                    ? "#2e7d32"
                    : difficulty === "medium"
                      ? "#e65100"
                      : "#c62828",
              },
            ]}
          >
            {cfg.label}
          </Text>
        </View>
        <Text style={styles.speedText}>速度：{speedLevel}</Text>
      </View>

      <View
        style={styles.boardWrap}
        onLayout={handleBoardWrapLayout}
        {...panResponder.panHandlers}
      >
        <View style={[styles.boardFrame, dynamicStyles.boardFrame]}>
          <View style={[styles.board, dynamicStyles.board]}>
            {Array.from({ length: GRID_SIZE - 1 }, (_, i) => (
              <View
                key={`gv-${i}`}
                style={[
                  styles.gridV,
                  dynamicStyles.gridV,
                  { left: (i + 1) * board.cellSize },
                ]}
              />
            ))}
            {Array.from({ length: BOARD_ROWS - 1 }, (_, i) => (
              <View
                key={`gh-${i}`}
                style={[
                  styles.gridH,
                  dynamicStyles.gridH,
                  { top: (i + 1) * board.cellSize },
                ]}
              />
            ))}

            {food && (
              <Animated.View
                style={[
                  styles.food,
                  dynamicStyles.food,
                  foodAnimStyle,
                  {
                    left: food.x * board.cellSize + 2,
                    top: food.y * board.cellSize + 2,
                  },
                ]}
              />
            )}

            {snake.map((seg, i) => {
              const isHead = i === 0;
              return (
                <Animated.View
                  key={`${seg.x}-${seg.y}-${i}`}
                  style={[
                    getSegmentStyle(i, snake.length, board.cellSize),
                    isHead && headAnimStyle,
                    {
                      left: seg.x * board.cellSize + 1,
                      top: seg.y * board.cellSize + 1,
                    },
                  ]}
                >
                  {isHead && (
                    <>
                      <View
                        style={[
                          styles.eye,
                          dynamicStyles.eye,
                          {
                            left: board.cellSize * 0.22,
                            top: board.cellSize * 0.22,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.eye,
                          dynamicStyles.eye,
                          {
                            right: board.cellSize * 0.22,
                            top: board.cellSize * 0.22,
                          },
                        ]}
                      />
                    </>
                  )}
                </Animated.View>
              );
            })}

            {gameOver && deathPos && (
              <DeathParticles
                x={deathPos.x + board.cellSize / 2}
                y={deathPos.y + board.cellSize / 2}
                size={board.cellSize}
              />
            )}
          </View>
        </View>
      </View>

      {(gameOver || gameWon) && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result={gameWon ? "win" : "lose"}
            title={gameWon ? "通关成功" : "游戏结束"}
            onClose={handleRestart}
            reward={{ coins: gameWon ? 20 : 5, exp: gameWon ? 20 : 5 }}
            stats={[{ label: "最终得分", value: score }]}
            primaryLabel="再来一局"
            onPrimaryPress={handleRestart}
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

function createDynamicStyles({
  cellSize,
  gridWidth,
  boardHeight,
  outerWidth,
  outerHeight,
}) {
  return StyleSheet.create({
    boardFrame: {
      width: outerWidth,
      height: outerHeight,
    },
    board: {
      width: gridWidth,
      height: boardHeight,
    },
    gridV: {
      height: boardHeight,
    },
    gridH: {
      width: gridWidth,
    },
    food: {
      width: cellSize - 4,
      height: cellSize - 4,
      borderRadius: Math.max(6, cellSize / 2),
    },
    eye: {
      width: cellSize * 0.16,
      height: cellSize * 0.16,
    },
  });
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  scoreRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
    paddingVertical: 8,
  },
  scoreText: { fontSize: 18, fontWeight: "bold", color: "#ff647a" },
  speedText: { fontSize: 14, color: "#d7def6" },
  boardWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: BOARD_SAFE_PADDING,
  },
  boardFrame: {
    borderRadius: 1,
    borderWidth: BOARD_BORDER_WIDTH,
    borderColor: "rgba(139,154,190,0.3)",
    overflow: "hidden",
    backgroundColor: "#0a0a1a",
  },
  board: {
    position: "absolute",
    left: BOARD_BORDER_WIDTH - 3,
    top: BOARD_BORDER_WIDTH,
    backgroundColor: "#0a0a1a",
    overflow: "hidden",
  },
  gridV: {
    position: "absolute",
    top: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: CLR.gridLine,
  },
  gridH: {
    position: "absolute",
    left: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: CLR.gridLine,
  },
  food: {
    position: "absolute",
    backgroundColor: CLR.food,
    borderTopWidth: 3,
    borderTopColor: "rgba(255,255,255,0.5)",
    borderBottomWidth: 2,
    borderBottomColor: "rgba(180,0,0,0.3)",
    shadowColor: CLR.foodGlow,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 4,
  },
  eye: {
    position: "absolute",
    borderRadius: 99,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 1,
  },
  gameActions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingBottom: 16,
  },
  gameActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  gameActionText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  diffChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  diffChipText: { fontSize: 11, fontWeight: "700" },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
});
