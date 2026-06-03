import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const ROWS = 8;
const COLS = 8;
const FRUITS = ["🍎", "🍊", "🍋", "🍇", "🍓", "🍑"];
const FRUIT_BACKGROUNDS = [
  "rgba(255, 87, 105, 0.35)",
  "rgba(255, 166, 64, 0.35)",
  "rgba(255, 225, 80, 0.35)",
  "rgba(151, 107, 255, 0.35)",
  "rgba(255, 82, 150, 0.35)",
  "rgba(255, 145, 112, 0.35)",
];
const SPECIAL_BACKGROUNDS = {
  bomb: "rgba(255, 73, 73, 0.48)",
  lineH: "rgba(57, 231, 255, 0.45)",
  lineV: "rgba(78, 255, 166, 0.45)",
  rainbow: "rgba(255, 255, 255, 0.42)",
};
const F_COUNT = FRUITS.length;
const SOUND_POP = require("../../../assets/audio/pop.mp3");
const REWARD = { coins: 5, exp: 5 };
const SCORE_PER_FRUIT = 15;
const SWIPE_THRESHOLD = 18;
const INVALID_SWAP_DELAY = 160;
const MATCH_DELAY = 130;
const DROP_DELAY = 150;

const LEVELS = [
  { level: 1, target: 500, moves: 24 },
  { level: 2, target: 900, moves: 24 },
  { level: 3, target: 1400, moves: 25 },
  { level: 4, target: 2000, moves: 26 },
  { level: 5, target: 2800, moves: 28 },
];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomFruit() {
  return Math.floor(Math.random() * F_COUNT);
}

function makeTile(fruit = randomFruit(), special = null) {
  return {
    id: `${Date.now()}-${Math.random()}`,
    fruit,
    special,
  };
}

function cloneBoard(board) {
  return board.map((row) => row.map((tile) => (tile ? { ...tile } : null)));
}

function keyOf(r, c) {
  return `${r},${c}`;
}

function parseKey(key) {
  const [r, c] = key.split(",").map(Number);
  return { r, c };
}

function isInsideBoard(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function createBoardWithoutInitialMatches() {
  const board = [];

  for (let r = 0; r < ROWS; r++) {
    board.push([]);
    for (let c = 0; c < COLS; c++) {
      let fruit;
      do {
        fruit = randomFruit();
      } while (
        (c >= 2 &&
          board[r][c - 1].fruit === fruit &&
          board[r][c - 2].fruit === fruit) ||
        (r >= 2 &&
          board[r - 1][c].fruit === fruit &&
          board[r - 2][c].fruit === fruit)
      );
      board[r].push(makeTile(fruit));
    }
  }

  return board;
}

function swapCells(board, a, b) {
  const next = cloneBoard(board);
  [next[a.r][a.c], next[b.r][b.c]] = [next[b.r][b.c], next[a.r][a.c]];
  return next;
}

function getMatchGroups(board) {
  const groups = [];

  for (let r = 0; r < ROWS; r++) {
    let c = 0;
    while (c < COLS) {
      const tile = board[r][c];
      if (!tile) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < COLS && board[r][end]?.fruit === tile.fruit) end++;
      if (end - c >= 3) {
        const cells = [];
        for (let i = c; i < end; i++) cells.push({ r, c: i });
        groups.push({ direction: "H", fruit: tile.fruit, cells });
      }
      c = end;
    }
  }

  for (let c = 0; c < COLS; c++) {
    let r = 0;
    while (r < ROWS) {
      const tile = board[r][c];
      if (!tile) {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < ROWS && board[end][c]?.fruit === tile.fruit) end++;
      if (end - r >= 3) {
        const cells = [];
        for (let i = r; i < end; i++) cells.push({ r: i, c });
        groups.push({ direction: "V", fruit: tile.fruit, cells });
      }
      r = end;
    }
  }

  return groups;
}

function getMatchedKeys(groups) {
  const keys = new Set();
  groups.forEach((group) =>
    group.cells.forEach((cell) => keys.add(keyOf(cell.r, cell.c))),
  );
  return keys;
}

function getSpecialToCreate(groups, preferredCell) {
  const byCell = new Map();
  groups.forEach((group) => {
    group.cells.forEach((cell) => {
      const key = keyOf(cell.r, cell.c);
      const list = byCell.get(key) || [];
      list.push(group);
      byCell.set(key, list);
    });
  });

  let comboCell = null;
  byCell.forEach((list, key) => {
    if (!comboCell && list.length >= 2) comboCell = parseKey(key);
  });

  if (comboCell) {
    const group = byCell.get(keyOf(comboCell.r, comboCell.c))[0];
    return {
      cell: preferredCell || comboCell,
      fruit: group.fruit,
      special: "bomb",
    };
  }

  const longest = groups.reduce(
    (best, group) =>
      !best || group.cells.length > best.cells.length ? group : best,
    null,
  );

  if (!longest || longest.cells.length < 4) return null;

  const containsPreferred =
    preferredCell &&
    longest.cells.some(
      (cell) => cell.r === preferredCell.r && cell.c === preferredCell.c,
    );
  const cell = containsPreferred
    ? preferredCell
    : longest.cells[Math.floor(longest.cells.length / 2)];

  if (longest.cells.length >= 5) {
    return { cell, fruit: longest.fruit, special: "rainbow" };
  }

  return {
    cell,
    fruit: longest.fruit,
    special: longest.direction === "H" ? "lineH" : "lineV",
  };
}

function addSpecialEffectKeys(board, keys) {
  const expanded = new Set(keys);

  keys.forEach((key) => {
    const { r, c } = parseKey(key);
    const tile = board[r][c];
    if (!tile?.special) return;

    if (tile.special === "lineH") {
      for (let i = 0; i < COLS; i++) expanded.add(keyOf(r, i));
    } else if (tile.special === "lineV") {
      for (let i = 0; i < ROWS; i++) expanded.add(keyOf(i, c));
    } else if (tile.special === "bomb") {
      for (let rr = r - 1; rr <= r + 1; rr++) {
        for (let cc = c - 1; cc <= c + 1; cc++) {
          if (isInsideBoard(rr, cc)) expanded.add(keyOf(rr, cc));
        }
      }
    }
  });

  return expanded;
}

function clearAndApplyGravity(board, keys, specialToCreate) {
  const next = cloneBoard(board);

  keys.forEach((key) => {
    const { r, c } = parseKey(key);
    next[r][c] = null;
  });

  if (
    specialToCreate &&
    isInsideBoard(specialToCreate.cell.r, specialToCreate.cell.c)
  ) {
    const { r, c } = specialToCreate.cell;
    next[r][c] = makeTile(specialToCreate.fruit, specialToCreate.special);
  }

  for (let c = 0; c < COLS; c++) {
    let writeRow = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (next[r][c]) {
        next[writeRow][c] = next[r][c];
        if (writeRow !== r) next[r][c] = null;
        writeRow--;
      }
    }
    while (writeRow >= 0) {
      next[writeRow][c] = makeTile();
      writeRow--;
    }
  }

  return next;
}

function canSwapCreateMatch(board, a, b) {
  if (!isInsideBoard(a.r, a.c) || !isInsideBoard(b.r, b.c)) return false;
  const dr = Math.abs(a.r - b.r);
  const dc = Math.abs(a.c - b.c);
  if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) return false;

  const tileA = board[a.r][a.c];
  const tileB = board[b.r][b.c];
  if (tileA?.special === "rainbow" || tileB?.special === "rainbow") return true;

  return getMatchGroups(swapCells(board, a, b)).length > 0;
}

function hasValidMove(board) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (
        canSwapCreateMatch(board, { r, c }, { r, c: c + 1 }) ||
        canSwapCreateMatch(board, { r, c }, { r: r + 1, c })
      ) {
        return true;
      }
    }
  }
  return false;
}

function createPlayableBoard() {
  for (let i = 0; i < 100; i++) {
    const board = createBoardWithoutInitialMatches();
    if (hasValidMove(board)) return board;
  }
  return createBoardWithoutInitialMatches();
}

function getStars(score, target) {
  if (score >= target * 1.5) return 3;
  if (score >= target * 1.2) return 2;
  if (score >= target) return 1;
  return 0;
}

function getCellFromLocation(x, y, cell) {
  const c = Math.floor(x / cell);
  const r = Math.floor(y / cell);
  if (!isInsideBoard(r, c)) return null;
  return { r, c };
}

function getTargetBySwipe(start, dx, dy) {
  if (!start || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD)
    return null;
  if (Math.abs(dx) > Math.abs(dy)) {
    return { r: start.r, c: start.c + (dx > 0 ? 1 : -1) };
  }
  return { r: start.r + (dy > 0 ? 1 : -1), c: start.c };
}

function getTileLabel(tile) {
  if (!tile) return "";
  if (tile.special === "rainbow") return "🌈";
  if (tile.special === "bomb") return "💣";
  if (tile.special === "lineH") return `${FRUITS[tile.fruit]}↔`;
  if (tile.special === "lineV") return `${FRUITS[tile.fruit]}↕`;
  return FRUITS[tile.fruit];
}

function getTileBackground(tile) {
  if (!tile) return "rgba(13, 15, 33, 0.92)";
  return tile.special
    ? SPECIAL_BACKGROUNDS[tile.special]
    : FRUIT_BACKGROUNDS[tile.fruit];
}

function ResultOverlay({
  result,
  score,
  target,
  level,
  maxChain,
  movesLeft,
  onRestart,
  onNextLevel,
  onBack,
}) {
  const won = result === "win";
  const stars = getStars(score, target);

  return (
    <GameResultOverlay
      result={won ? "win" : "lose"}
      title={won ? `第 ${level} 关完成` : "挑战失败"}
      onClose={won ? onNextLevel : onRestart}
      reward={won ? REWARD : { coins: 0, exp: 0 }}
      stats={[
        { label: "得分", value: `${score}/${target}` },
        { label: "星级", value: won ? "⭐".repeat(stars) : "0" },
        { label: "剩余步数", value: movesLeft },
        { label: "最长连锁", value: maxChain },
      ]}
      primaryLabel={won ? "下一关" : "重试本关"}
      onPrimaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (won) onNextLevel();
        else onRestart();
      }}
      secondaryLabel="返回首页"
      onSecondaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onBack();
      }}
    />
  );
}

export default function FruitCrushGame() {
  const { width, height } = useWindowDimensions();
  const [levelIndex, setLevelIndex] = useState(0);
  const levelConfig = LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
  const cell = useMemo(() => {
    const boardLimit = Math.max(240, Math.min(width - 32, height - 240));
    return Math.floor(boardLimit / COLS);
  }, [height, width]);
  const boardSize = cell * COLS;
  const [board, setBoard] = useState(() => createPlayableBoard());
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(levelConfig.moves);
  const [maxChain, setMaxChain] = useState(0);
  const [combo, setCombo] = useState(0);
  const [matchedKeys, setMatchedKeys] = useState(new Set());
  const [hintText, setHintText] = useState("");
  const [animating, setAnimating] = useState(false);
  const [gameResult, setGameResult] = useState(null);

  const boardRef = useRef(board);
  const scoreRef = useRef(score);
  const movesRef = useRef(movesLeft);
  const animatingRef = useRef(animating);
  const gameResultRef = useRef(gameResult);
  const rewardGivenRef = useRef(false);
  const soundRef = useRef(null);
  const swipeStartRef = useRef(null);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    movesRef.current = movesLeft;
  }, [movesLeft]);
  useEffect(() => {
    animatingRef.current = animating;
  }, [animating]);
  useEffect(() => {
    gameResultRef.current = gameResult;
  }, [gameResult]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, {
          volume: 0.35,
        });
        if (mounted) soundRef.current = sound;
        else await sound.unloadAsync();
      } catch (error) {
        console.warn("Failed to load pop sound:", error);
      }
    })();

    return () => {
      mounted = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
    };
  }, []);

  const playSound = useCallback(async () => {
    try {
      await soundRef.current?.replayAsync();
    } catch (error) {
      console.warn("Failed to play pop sound:", error);
    }
  }, []);

  const finishLevel = useCallback(
    (finalScore, finalMoves) => {
      if (gameResultRef.current) return;
      if (finalScore >= levelConfig.target) {
        setGameResult("win");
        return;
      }
      if (finalMoves <= 0) {
        setGameResult("lose");
      }
    },
    [levelConfig.target],
  );

  const resolveBoard = useCallback(
    async (startBoard, preferredCell = null) => {
      let current = cloneBoard(startBoard);
      let chain = 0;
      let gained = 0;

      while (true) {
        const groups = getMatchGroups(current);
        if (groups.length === 0) break;

        chain++;
        setCombo(chain);

        let keys = getMatchedKeys(groups);
        keys = addSpecialEffectKeys(current, keys);
        const specialToCreate =
          chain === 1 ? getSpecialToCreate(groups, preferredCell) : null;
        const clearCount = Math.max(0, keys.size - (specialToCreate ? 1 : 0));
        gained += clearCount * SCORE_PER_FRUIT * chain;

        setMatchedKeys(keys);
        await playSound();
        await delay(MATCH_DELAY);
        current = clearAndApplyGravity(current, keys, specialToCreate);
        setBoard(current);
        boardRef.current = current;
        setMatchedKeys(new Set());
        await delay(DROP_DELAY);
      }

      setCombo(0);

      if (!hasValidMove(current)) {
        setHintText("没有可走步，已自动洗牌");
        await delay(350);
        current = createPlayableBoard();
        setBoard(current);
        boardRef.current = current;
        await delay(250);
        setHintText("");
      }

      if (chain > 0) {
        setMaxChain((prev) => Math.max(prev, chain));
        let finalScore = scoreRef.current;
        setScore((prev) => {
          finalScore = prev + gained;
          scoreRef.current = finalScore;
          return finalScore;
        });
        return { chain, gained, finalScore };
      }

      return { chain: 0, gained: 0, finalScore: scoreRef.current };
    },
    [playSound],
  );

  const triggerRainbow = useCallback(
    async (swappedBoard, rainbowCell, targetCell) => {
      const targetTile = swappedBoard[targetCell.r]?.[targetCell.c];
      const fruitToClear = targetTile?.fruit;
      if (fruitToClear === undefined) return { finalScore: scoreRef.current };

      let keys = new Set([keyOf(rainbowCell.r, rainbowCell.c)]);
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (swappedBoard[r][c]?.fruit === fruitToClear) keys.add(keyOf(r, c));
        }
      }

      setCombo(1);
      setMatchedKeys(keys);
      await playSound();
      await delay(MATCH_DELAY);
      let current = clearAndApplyGravity(swappedBoard, keys, null);
      setBoard(current);
      boardRef.current = current;
      setMatchedKeys(new Set());
      await delay(DROP_DELAY);

      const gained = keys.size * SCORE_PER_FRUIT;
      let finalScore = scoreRef.current;
      setScore((prev) => {
        finalScore = prev + gained;
        scoreRef.current = finalScore;
        return finalScore;
      });
      setMaxChain((prev) => Math.max(prev, 1));
      const result = await resolveBoard(current);
      return { finalScore: result.finalScore };
    },
    [playSound, resolveBoard],
  );

  const tryMove = useCallback(
    async (from, to) => {
      if (animatingRef.current || gameResultRef.current) return;
      if (!from || !to || !isInsideBoard(to.r, to.c)) return;
      const dr = Math.abs(from.r - to.r);
      const dc = Math.abs(from.c - to.c);
      if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) return;

      const current = boardRef.current;
      const swapped = swapCells(current, from, to);
      const fromTile = current[from.r][from.c];
      const toTile = current[to.r][to.c];
      const valid =
        fromTile?.special === "rainbow" ||
        toTile?.special === "rainbow" ||
        getMatchGroups(swapped).length > 0;

      setSelected(null);
      setAnimating(true);
      animatingRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setBoard(swapped);
      boardRef.current = swapped;

      if (!valid) {
        await delay(INVALID_SWAP_DELAY);
        setBoard(current);
        boardRef.current = current;
        setAnimating(false);
        animatingRef.current = false;
        return;
      }

      let finalMoves = movesRef.current;
      setMovesLeft((prev) => {
        finalMoves = Math.max(0, prev - 1);
        movesRef.current = finalMoves;
        return finalMoves;
      });

      let result;
      if (fromTile?.special === "rainbow") {
        result = await triggerRainbow(swapped, to, from);
      } else if (toTile?.special === "rainbow") {
        result = await triggerRainbow(swapped, from, to);
      } else {
        result = await resolveBoard(swapped, to);
      }

      setAnimating(false);
      animatingRef.current = false;
      finishLevel(result.finalScore, finalMoves);
    },
    [finishLevel, resolveBoard, triggerRainbow],
  );

  const handleTap = useCallback(
    (cell) => {
      if (animatingRef.current || gameResultRef.current || !cell) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (!selected) {
        setSelected(cell);
        return;
      }

      if (selected.r === cell.r && selected.c === cell.c) {
        setSelected(null);
        return;
      }

      const dr = Math.abs(selected.r - cell.r);
      const dc = Math.abs(selected.c - cell.c);
      if ((dr === 1 && dc === 0) || (dr === 0 && dc === 1)) {
        tryMove(selected, cell);
      } else {
        setSelected(cell);
      }
    },
    [selected, tryMove],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > 4 || Math.abs(gestureState.dy) > 4,
        onPanResponderGrant: (event) => {
          const { locationX, locationY } = event.nativeEvent;
          swipeStartRef.current = getCellFromLocation(
            locationX,
            locationY,
            cell,
          );
        },
        onPanResponderRelease: (event, gestureState) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          if (!start) return;

          const target = getTargetBySwipe(
            start,
            gestureState.dx,
            gestureState.dy,
          );
          if (target && isInsideBoard(target.r, target.c)) {
            tryMove(start, target);
            return;
          }

          const { locationX, locationY } = event.nativeEvent;
          handleTap(getCellFromLocation(locationX, locationY, cell));
        },
        onPanResponderTerminate: () => {
          swipeStartRef.current = null;
        },
      }),
    [cell, handleTap, tryMove],
  );

  useEffect(() => {
    if (gameResult !== "win" || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward(REWARD).catch(() => {});
  }, [gameResult]);

  const resetLevel = useCallback(
    (nextLevelIndex = levelIndex) => {
      const config = LEVELS[Math.min(nextLevelIndex, LEVELS.length - 1)];
      rewardGivenRef.current = false;
      const freshBoard = createPlayableBoard();
      setLevelIndex(nextLevelIndex);
      setBoard(freshBoard);
      boardRef.current = freshBoard;
      setSelected(null);
      setScore(0);
      scoreRef.current = 0;
      setMovesLeft(config.moves);
      movesRef.current = config.moves;
      setMaxChain(0);
      setCombo(0);
      setMatchedKeys(new Set());
      setHintText("");
      setAnimating(false);
      animatingRef.current = false;
      setGameResult(null);
      gameResultRef.current = null;
    },
    [levelIndex],
  );

  const nextLevel = useCallback(() => {
    resetLevel(Math.min(levelIndex + 1, LEVELS.length - 1));
  }, [levelIndex, resetLevel]);

  const progress = Math.min(100, (score / levelConfig.target) * 100);
  const stars = getStars(score, levelConfig.target);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="水果消除"
        onBack={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
        onRestart={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          resetLevel();
        }}
      />

      <View style={styles.statusWrap}>
        <View style={styles.statusRow}>
          <Text style={styles.levelText}>第 {levelConfig.level} 关</Text>
          <Text style={styles.movesText}>剩余 {movesLeft} 步</Text>
        </View>
        <Text style={styles.scoreText}>
          {score}/{levelConfig.target}
        </Text>
        <View style={styles.progressBar}>
          <View style={[styles.progress, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.starText}>
          {stars > 0 ? "⭐".repeat(stars) : "冲击三星"}
        </Text>
      </View>

      <View style={styles.boardWrap}>
        {!!hintText && <Text style={styles.hintText}>{hintText}</Text>}
        {combo > 1 && <Text style={styles.comboText}>COMBO ×{combo}</Text>}

        <View
          style={[styles.board, { width: boardSize, height: boardSize }]}
          {...panResponder.panHandlers}
        >
          {board.map((row, r) =>
            row.map((tile, c) => {
              if (!tile) return null;
              const selectedCell = selected?.r === r && selected?.c === c;
              const matched = matchedKeys.has(keyOf(r, c));
              return (
                <View
                  key={tile.id}
                  pointerEvents="none"
                  style={[
                    styles.cell,
                    {
                      left: c * cell + 3,
                      top: r * cell + 3,
                      width: cell - 6,
                      height: cell - 6,
                      backgroundColor: getTileBackground(tile),
                      opacity: matched ? 0.25 : 1,
                      transform: [{ scale: matched ? 0.72 : 1 }],
                    },
                    selectedCell && styles.cellSelected,
                    tile.special && styles.specialCell,
                  ]}
                >
                  <Text
                    style={[
                      styles.fruitText,
                      { fontSize: cell * 0.46 },
                      tile.special && styles.specialText,
                      tile.special && { fontSize: cell * 0.38 },
                    ]}
                  >
                    {getTileLabel(tile)}
                  </Text>
                </View>
              );
            }),
          )}
        </View>
      </View>

      {gameResult && (
        <ResultOverlay
          result={gameResult}
          score={score}
          target={levelConfig.target}
          level={levelConfig.level}
          maxChain={maxChain}
          movesLeft={movesLeft}
          onRestart={() => resetLevel()}
          onNextLevel={nextLevel}
          onBack={() => router.back()}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  restartBtn: sharedStyles.refreshBtn,
  restartIcon: sharedStyles.refreshBtnText,
  statusWrap: {
    alignItems: "center",
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 18,
  },
  statusRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  levelText: { fontSize: 15, fontWeight: "800", color: "#fff" },
  movesText: { fontSize: 14, fontWeight: "700", color: "#ffcf5c" },
  scoreText: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#39e7ff",
    textAlign: "center",
    marginTop: 2,
  },
  progressBar: {
    width: 150,
    height: 7,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 4,
    marginTop: 5,
    overflow: "hidden",
  },
  progress: { height: "100%", backgroundColor: "#39e7ff", borderRadius: 4 },
  starText: { color: "#ffd35a", fontSize: 12, fontWeight: "700", marginTop: 4 },
  boardWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  hintText: {
    position: "absolute",
    top: 20,
    zIndex: 10,
    color: "#fff",
    fontWeight: "800",
    backgroundColor: "rgba(0,0,0,0.38)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  comboText: {
    position: "absolute",
    top: 58,
    zIndex: 10,
    color: "#ffec7a",
    fontSize: 24,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  board: {
    borderRadius: 14,
    backgroundColor: "rgba(13, 18, 43, 0.5)",
    position: "relative",
    borderWidth: 1,
    borderColor: "rgba(74, 91, 152, 0.3)",
    overflow: "hidden",
  },
  cell: {
    position: "absolute",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 5,
    elevation: 2,
  },
  cellSelected: {
    borderWidth: 2,
    borderColor: "#fff",
    shadowColor: "#39e7ff",
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 5,
  },
  specialCell: {
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.65)",
  },
  fruitText: {},
  specialText: { fontWeight: "900" },
});
