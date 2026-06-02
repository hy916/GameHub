import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Polyline } from "react-native-svg";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const DIFFICULTIES = {
  easy: {
    label: "简单",
    rows: 6,
    cols: 6,
    types: 18,
    time: 60,
    scale: 0.75, // 格子缩小25%，左右留白居中
    desc: "6x6  ·  18种图案  ·  60秒",
  },
  medium: {
    label: "中等",
    rows: 8,
    cols: 6,
    types: 24,
    time: 90,
    desc: "8x6  ·  24种图案  ·  90秒",
  },
  hard: {
    label: "困难",
    rows: 10,
    cols: 7,
    types: 35,
    time: 120,
    desc: "10x7  ·  35种图案  ·  120秒",
  },
};

const ALL_EMOJIS = [
  // Animals
  "🐶",
  "🐱",
  "🐼",
  "🐨",
  "🐯",
  "🦁",
  "🐮",
  "🐷",
  "🐸",
  "🐵",
  "🐰",
  "🦊",
  // Food
  "🍎",
  "🍊",
  "🍋",
  "🍇",
  "🍓",
  "🍒",
  "🥝",
  "🍑",
  "🍌",
  "🍉",
  "🍕",
  "🍔",
  // Sports
  "⚽",
  "🏀",
  "🏈",
  "⚾",
  "🎾",
  "🏐",
  "🏓",
  "🏸",
  // Nature
  "🌸",
  "🌺",
  "🌻",
  "🌹",
  "🌈",
  "⭐",
  "🌙",
  "🔥",
  // Objects
  "🎸",
  "🎹",
  "🎺",
  "🎵",
  "📱",
  "💻",
  "⌚",
  "📷",
];

const SOUND_POP = require("../../../assets/audio/pop.mp3");

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickEmojis(count) {
  return shuffle(ALL_EMOJIS).slice(0, count);
}

function createBoard(rows, cols, typeCount) {
  const cellCount = rows * cols;
  if (cellCount % 2 !== 0) {
    throw new Error("LinkLink boards must contain an even number of cells.");
  }
  const pairCount = cellCount / 2;
  const types = pickEmojis(Math.min(typeCount, pairCount));
  if (types.length === 0) {
    throw new Error("LinkLink boards must contain at least one tile type.");
  }
  const pool = [];
  for (let i = 0; i < pairCount; i++) {
    const emoji = types[i % types.length];
    pool.push(emoji, emoji);
  }
  const shuffled = shuffle(pool);
  const board = [];
  for (let r = 0; r < rows; r++) {
    board.push(shuffled.slice(r * cols, (r + 1) * cols));
  }
  return board;
}

function compactPath(points) {
  const withoutDuplicates = points.filter(
    (point, index) =>
      index === 0 ||
      point[0] !== points[index - 1][0] ||
      point[1] !== points[index - 1][1],
  );
  return withoutDuplicates.filter((point, index) => {
    if (index === 0 || index === withoutDuplicates.length - 1) return true;
    const previous = withoutDuplicates[index - 1];
    const next = withoutDuplicates[index + 1];
    return !(
      (previous[0] === point[0] && point[0] === next[0]) ||
      (previous[1] === point[1] && point[1] === next[1])
    );
  });
}

function findConnectPath(board, r1, c1, r2, c2, rows, cols) {
  if (r1 === r2 && c1 === c2) return null;
  if (!board[r1]?.[c1] || board[r1][c1] !== board[r2]?.[c2]) return null;

  const H = rows + 2;
  const W = cols + 2;
  const grid = Array.from({ length: H }, () => Array(W).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      grid[r + 1][c + 1] = board[r][c] ? 1 : 0;
    }
  }
  const sr = r1 + 1;
  const sc = c1 + 1;
  const er = r2 + 1;
  const ec = c2 + 1;

  function isLineClear(ax, ay, bx, by) {
    if (ax === bx) {
      const minY = Math.min(ay, by);
      const maxY = Math.max(ay, by);
      for (let y = minY + 1; y < maxY; y++) {
        if (grid[ax][y] !== 0) return false;
      }
      return true;
    }
    if (ay === by) {
      const minX = Math.min(ax, bx);
      const maxX = Math.max(ax, bx);
      for (let x = minX + 1; x < maxX; x++) {
        if (grid[x][ay] !== 0) return false;
      }
      return true;
    }
    return false;
  }

  grid[sr][sc] = 0;
  grid[er][ec] = 0;
  // 0 turns: straight line
  if ((sr === er || sc === ec) && isLineClear(sr, sc, er, ec)) {
    return [
      [sr, sc],
      [er, ec],
    ];
  }

  // 1 turn
  if (
    grid[sr][ec] === 0 &&
    isLineClear(sr, sc, sr, ec) &&
    isLineClear(sr, ec, er, ec)
  ) {
    return compactPath([
      [sr, sc],
      [sr, ec],
      [er, ec],
    ]);
  }
  if (
    grid[er][sc] === 0 &&
    isLineClear(sr, sc, er, sc) &&
    isLineClear(er, sc, er, ec)
  ) {
    return compactPath([
      [sr, sc],
      [er, sc],
      [er, ec],
    ]);
  }

  // 2 turns: via row
  for (let x = 0; x < H; x++) {
    if (
      grid[x][sc] === 0 &&
      grid[x][ec] === 0 &&
      isLineClear(sr, sc, x, sc) &&
      isLineClear(x, sc, x, ec) &&
      isLineClear(x, ec, er, ec)
    ) {
      return compactPath([
        [sr, sc],
        [x, sc],
        [x, ec],
        [er, ec],
      ]);
    }
  }

  // 2 turns: via col
  for (let y = 0; y < W; y++) {
    if (
      grid[sr][y] === 0 &&
      grid[er][y] === 0 &&
      isLineClear(sr, sc, sr, y) &&
      isLineClear(sr, y, er, y) &&
      isLineClear(er, y, er, ec)
    ) {
      return compactPath([
        [sr, sc],
        [sr, y],
        [er, y],
        [er, ec],
      ]);
    }
  }

  return null;
}

function groupTilePositions(board, rows, cols) {
  const positionsByEmoji = new Map();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const emoji = board[r][c];
      if (!emoji) continue;
      const positions = positionsByEmoji.get(emoji) || [];
      positions.push([r, c]);
      positionsByEmoji.set(emoji, positions);
    }
  }
  return positionsByEmoji;
}

function findHintPair(board, rows, cols) {
  for (const positions of groupTilePositions(board, rows, cols).values()) {
    for (let i = 0; i < positions.length - 1; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const [r1, c1] = positions[i];
        const [r2, c2] = positions[j];
        const path = findConnectPath(board, r1, c1, r2, c2, rows, cols);
        if (path) {
          return { r1, c1, r2, c2, path };
        }
      }
    }
  }
  return null;
}

function hasAnyMatch(board, rows, cols) {
  return !!findHintPair(board, rows, cols);
}

function buildPairTilesFromPool(rows, cols, typeCount) {
  const pairCount = (rows * cols) / 2;
  const typePool = pickEmojis(Math.min(typeCount, pairCount));
  return shuffle(
    Array.from(
      { length: pairCount },
      (_, index) => typePool[index % typePool.length],
    ),
  );
}

function getOccupiedPositions(board, rows, cols) {
  const positions = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c]) positions.push([r, c]);
    }
  }
  return positions;
}

function isOutsideOrEmpty(board, rows, cols, r, c) {
  return r < 0 || r >= rows || c < 0 || c >= cols || !board[r][c];
}

function isFrontierCell(board, rows, cols, r, c) {
  return (
    isOutsideOrEmpty(board, rows, cols, r - 1, c) ||
    isOutsideOrEmpty(board, rows, cols, r + 1, c) ||
    isOutsideOrEmpty(board, rows, cols, r, c - 1) ||
    isOutsideOrEmpty(board, rows, cols, r, c + 1)
  );
}

function getFrontierPositions(board, rows, cols) {
  const positions = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c] && isFrontierCell(board, rows, cols, r, c)) {
        positions.push([r, c]);
      }
    }
  }
  return positions;
}

function manhattanDistance(first, second) {
  return Math.abs(first[0] - second[0]) + Math.abs(first[1] - second[1]);
}

function pathTurnCount(path) {
  return Math.max(0, path.length - 2);
}

function weightedPick(candidates) {
  const weights = candidates.map(({ distance, path }) => {
    // Prefer pairs that look like real LinkLink moves instead of face-to-face
    // pairs. Adjacent pairs are still legal, but they should be rare.
    const adjacentPenalty = distance <= 1 ? 0.03 : 1;
    return adjacentPenalty * (1 + distance * 2 + pathTurnCount(path) * 6);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let pick = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function choosePeelPair(board, rows, cols) {
  const occupied = getOccupiedPositions(board, rows, cols);
  if (occupied.length < 2) return null;

  // A solvable LinkLink board can always be peeled from the outside/empty area.
  // Checking only frontier cells keeps generation bounded and fast.
  const frontier = shuffle(getFrontierPositions(board, rows, cols));
  const pools =
    frontier.length >= 2 ? [frontier, shuffle(occupied)] : [shuffle(occupied)];

  for (const pool of pools) {
    const candidates = [];

    for (let i = 0; i < pool.length - 1; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const [r1, c1] = pool[i];
        const [r2, c2] = pool[j];
        const path = findConnectPath(board, r1, c1, r2, c2, rows, cols);
        if (!path) continue;

        candidates.push({
          first: pool[i],
          second: pool[j],
          path,
          distance: manhattanDistance(pool[i], pool[j]),
        });

        // Do not exhaustively score thousands of legal pairs. Once we have a
        // healthy random sample, weightedPick gives enough variety.
        if (candidates.length >= 48) return weightedPick(candidates);
      }
    }

    if (candidates.length > 0) return weightedPick(candidates);
  }

  return null;
}

function buildGuaranteedSolutionSlots(rows, cols) {
  const cellCount = rows * cols;
  if (cellCount % 2 !== 0) {
    throw new Error("LinkLink boards must contain an even number of cells.");
  }

  // Mask board: every occupied cell uses the same token so findConnectPath can
  // validate pure geometry. We peel pairs from the full board and record the
  // exact legal removal order. Removing cells is monotonic: it only opens more
  // paths, never blocks them, so the final emoji board is guaranteed solvable.
  const mask = Array.from({ length: rows }, () => Array(cols).fill("__tile__"));
  const solutionSlots = [];

  while (solutionSlots.length < cellCount / 2) {
    const chosen = choosePeelPair(mask, rows, cols);
    if (!chosen) {
      throw new Error("Failed to peel a guaranteed-solvable LinkLink board.");
    }

    const [r1, c1] = chosen.first;
    const [r2, c2] = chosen.second;
    mask[r1][c1] = null;
    mask[r2][c2] = null;
    solutionSlots.push({ first: chosen.first, second: chosen.second });
  }

  return solutionSlots;
}

function createGuaranteedSolvableBoard(rows, cols, typeCount) {
  const pairTiles = buildPairTilesFromPool(rows, cols, typeCount);
  const solutionSlots = buildGuaranteedSolutionSlots(rows, cols);
  const board = Array.from({ length: rows }, () => Array(cols).fill(null));

  // Randomize tile identities independently from the geometric solution. The
  // board has a proven complete solution, but the visible layout is not a row
  // sweep and does not require auto-shuffle.
  const tiles = shuffle(pairTiles);
  for (let i = 0; i < tiles.length; i++) {
    const { first, second } = solutionSlots[i];
    board[first[0]][first[1]] = tiles[i];
    board[second[0]][second[1]] = tiles[i];
  }

  return board;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const BOARD_SIDE_PADDING = 15;
const CELL_MARGIN = 2;
const MATCH_LINE_DURATION = 280;
const MATCH_LINE_OUTSET = 10;

function getCellSize(cols, windowWidth) {
  const easyCfg = DIFFICULTIES.easy;
  const maxBoardW = windowWidth - BOARD_SIDE_PADDING * 2;
  const cellMarginSpace = CELL_MARGIN * 2;
  const easyBaseStep = Math.floor(maxBoardW / easyCfg.cols);
  const targetCell = Math.floor(easyBaseStep * easyCfg.scale) - cellMarginSpace;
  const availableCell = Math.floor(maxBoardW / cols) - cellMarginSpace;
  return Math.max(1, Math.min(targetCell, availableCell));
}

function getLineCoordinate(index, count, cellStep) {
  if (index === 0) return 0;
  if (index === count + 1) return count * cellStep + MATCH_LINE_OUTSET * 2;
  return MATCH_LINE_OUTSET + (index - 0.5) * cellStep;
}

function ConnectionLine({ path, rows, cols, cellStep }) {
  if (!path) return null;
  const lineWidth = cols * cellStep + MATCH_LINE_OUTSET * 2;
  const lineHeight = rows * cellStep + MATCH_LINE_OUTSET * 2;
  const points = path
    .map(
      ([row, col]) =>
        `${getLineCoordinate(col, cols, cellStep)},${getLineCoordinate(row, rows, cellStep)}`,
    )
    .join(" ");

  return (
    <View
      style={[
        styles.connectionLayer,
        {
          left: -MATCH_LINE_OUTSET,
          top: -MATCH_LINE_OUTSET,
          width: lineWidth,
          height: lineHeight,
        },
      ]}
    >
      <Svg width={lineWidth} height={lineHeight}>
        <Polyline
          points={points}
          fill="none"
          stroke="rgba(57, 231, 255, 0.28)"
          strokeWidth={Math.max(8, cellStep * 0.2)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Polyline
          points={points}
          fill="none"
          stroke="#8ff5ff"
          strokeWidth={Math.max(3, cellStep * 0.07)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

function GameOverOverlay({ result, score, onRestart, onBack, onClose }) {
  const isWin = result === "win";
  const title = isWin
    ? "恭喜通关！"
    : result === "timeout"
      ? "时间到！"
      : "无法消除！";
  const subtitle = isWin
    ? "你太厉害了！"
    : result === "timeout"
      ? "时间已经用完了"
      : "没有可以消除的方块了";

  return (
    <GameResultOverlay
      result={isWin ? "win" : "lose"}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      reward={{ coins: isWin ? 10 : 5, exp: isWin ? 10 : 5 }}
      stats={[{ label: "得分", value: score }]}
      primaryLabel="再来一局"
      onPrimaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onRestart();
      }}
      secondaryLabel="返回列表"
      onSecondaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onBack();
      }}
    />
  );
}

export default function Game() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;
  const baseScale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const [difficulty, setDifficulty] = useState(
    DIFFICULTIES[requestedDifficulty] ? requestedDifficulty : null,
  );
  const [board, setBoard] = useState(null);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [hintPair, setHintPair] = useState(null);
  const [matchPath, setMatchPath] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [gameOver, setGameOver] = useState(null);
  const [timeLeft, setTimeLeft] = useState(60);
  const [gameKey, setGameKey] = useState(0);
  const soundRef = useRef(null);
  const hintTimerRef = useRef(null);
  const matchTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const rewardGivenRef = useRef(false);
  const timeRef = useRef(0);
  const gameOverRef = useRef(null);

  const config = difficulty ? DIFFICULTIES[difficulty] : null;
  const cellSize = config ? getCellSize(config.cols, width) : 0;
  const cellStep = cellSize + CELL_MARGIN * 2;
  const boardWidth = config ? cellStep * config.cols : 0;
  const boardHeight = config ? cellStep * config.rows : 0;

  const clearTimer = useCallback((timerRef) => {
    if (!timerRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const showStatusMessage = useCallback(
    (message) => {
      clearTimer(noticeTimerRef);
      setStatusMessage(message);
      noticeTimerRef.current = setTimeout(() => {
        noticeTimerRef.current = null;
        setStatusMessage("");
      }, 1600);
    },
    [clearTimer],
  );

  // Keep timeRef in sync so callbacks always read the latest time
  useEffect(() => {
    timeRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    return () => {
      clearTimer(hintTimerRef);
      clearTimer(matchTimerRef);
      clearTimer(noticeTimerRef);
    };
  }, [clearTimer]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  // Timer
  useEffect(() => {
    if (!difficulty) return undefined;
    const cfg = DIFFICULTIES[difficulty];
    setTimeLeft(cfg.time);

    const timer = setInterval(() => {
      if (gameOverRef.current) {
        clearInterval(timer);
        return;
      }

      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [difficulty, gameKey]);

  // Detect timeout
  useEffect(() => {
    if (timeLeft <= 0 && difficulty && !gameOver) {
      if (matchPath) return;
      setGameOver("timeout");
    }
  }, [timeLeft, difficulty, gameOver, matchPath]);

  useEffect(() => {
    if (!gameOver || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const isWin = gameOver === "win";
    addGameReward({
      coins: isWin ? 10 : 5,
      exp: isWin ? 10 : 5,
    }).catch(() => {});
  }, [gameOver]);

  // Load pop sound
  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, {
          volume: 0.3,
        });
        soundRef.current = sound;
      } catch {}
    })();
    return () => {
      soundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  // Initialise / reset board
  useEffect(() => {
    if (!difficulty) return;
    const cfg = DIFFICULTIES[difficulty];
    clearTimer(hintTimerRef);
    clearTimer(matchTimerRef);
    clearTimer(noticeTimerRef);
    setBoard(createGuaranteedSolvableBoard(cfg.rows, cfg.cols, cfg.types));
    setSelected(null);
    setScore(0);
    setHintPair(null);
    setMatchPath(null);
    setStatusMessage("");
    setGameOver(null);
    rewardGivenRef.current = false;
  }, [clearTimer, difficulty, gameKey]);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.replayAsync();
      } catch {}
    }
  }, []);

  const checkGameOver = useCallback(
    (b) => {
      if (!config) return;
      const remaining = b.flat().filter((v) => v !== null).length;
      if (remaining === 0) {
        const bonus = Math.max(0, timeRef.current) * 10;
        setScore((prev) => prev + bonus);
        setGameOver("win");
        return;
      }
      if (!hasAnyMatch(b, config.rows, config.cols)) {
        // A generated board should always have at least one legal move until it is cleared.
        // Do not auto-shuffle here; surfacing this means the generator or board state is wrong.
        showStatusMessage("棋盘生成异常：当前无可消除组合");
        setGameOver("nomoves");
      }
    },
    [config, showStatusMessage],
  );

  const handlePress = useCallback(
    (r, c) => {
      if (
        !board ||
        !config ||
        !board[r][c] ||
        gameOver ||
        matchPath ||
        timeRef.current <= 0
      )
        return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      clearTimer(hintTimerRef);
      setHintPair(null);

      if (!selected) {
        setSelected({ r, c });
        return;
      }

      if (selected.r === r && selected.c === c) {
        setSelected(null);
        return;
      }

      const path = findConnectPath(
        board,
        selected.r,
        selected.c,
        r,
        c,
        config.rows,
        config.cols,
      );
      if (path) {
        playSound();
        const newBoard = board.map((row) => [...row]);
        newBoard[selected.r][selected.c] = null;
        newBoard[r][c] = null;
        setBoard(newBoard);
        setScore((prev) => prev + 100);
        setSelected(null);
        setMatchPath(path);
        clearTimer(matchTimerRef);
        matchTimerRef.current = setTimeout(() => {
          matchTimerRef.current = null;
          setMatchPath(null);
          checkGameOver(newBoard);
        }, MATCH_LINE_DURATION);
      } else {
        setSelected({ r, c });
      }
    },
    [
      board,
      selected,
      gameOver,
      matchPath,
      clearTimer,
      playSound,
      config,
      checkGameOver,
    ],
  );

  const handleHint = useCallback(() => {
    if (!board || !config || gameOver) return;
    if (score < 50) return;
    const pair = findHintPair(board, config.rows, config.cols);
    if (pair) {
      setScore((prev) => prev - 50);
      setHintPair(pair);
      clearTimer(hintTimerRef);
      hintTimerRef.current = setTimeout(() => {
        hintTimerRef.current = null;
        setHintPair(null);
      }, 1500);
    }
  }, [board, config, gameOver, score, clearTimer]);

  const restart = useCallback(() => {
    clearTimer(hintTimerRef);
    clearTimer(matchTimerRef);
    clearTimer(noticeTimerRef);
    setHintPair(null);
    setMatchPath(null);
    setStatusMessage("");
    setGameKey((prev) => prev + 1);
  }, [clearTimer]);

  const startGame = useCallback((diff) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDifficulty(diff);
    setGameKey((prev) => prev + 1);
  }, []);

  const backToMenu = useCallback(() => {
    clearTimer(hintTimerRef);
    clearTimer(matchTimerRef);
    clearTimer(noticeTimerRef);
    setGameOver(null);
    setHintPair(null);
    setMatchPath(null);
    router.back();
  }, [clearTimer]);

  const isHinted = (r, c) => {
    if (!hintPair) return false;
    return (
      (hintPair.r1 === r && hintPair.c1 === c) ||
      (hintPair.r2 === r && hintPair.c2 === c)
    );
  };

  // ── Difficulty selection ──
  if (!difficulty) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader
          title="连连看"
          onBack={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        />
        <View style={styles.menuContent}>
          <Text style={styles.menuEmoji}>{"🔗"}</Text>
          <Text style={[styles.menuTitle, { fontSize: 32 * baseScale }]}>
            连连看
          </Text>
          <Text style={[styles.menuSubtitle, { fontSize: 16 * baseScale }]}>
            选择难度
          </Text>
          {Object.entries(DIFFICULTIES).map(([key, diff]) => (
            <Pressable
              key={key}
              style={styles.diffBtn}
              onPress={() => startGame(key)}
            >
              <Text style={styles.diffLabel}>{diff.label}</Text>
              <Text style={styles.diffDesc}>{diff.desc}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  // ── Game screen ──
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      {/* Top bar */}
      <GameHeader
        title="连连看"
        onBack={backToMenu}
        rightContent={
          <View style={styles.topActions}>
            <Pressable
              style={[styles.hintBtn, score < 50 && styles.hintBtnDisabled]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                handleHint();
              }}
              disabled={score < 50 || !!gameOver}
            >
              <Text style={styles.hintText}>{"💡"}</Text>
            </Pressable>
            <Pressable
              style={styles.restartBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                restart();
              }}
            >
              <Text style={styles.restartIcon}>{"↻"}</Text>
            </Pressable>
          </View>
        }
      />
      <View style={styles.topCenter}>
        <Text style={[styles.timerText, timeLeft <= 10 && styles.timerDanger]}>
          {formatTime(timeLeft)}
        </Text>
        <Text style={styles.scoreText}>得分：{score}</Text>
        {statusMessage ? (
          <Text style={styles.statusMessage}>{statusMessage}</Text>
        ) : null}
      </View>

      {/* Board */}
      <View style={styles.boardWrap}>
        <View
          style={[
            styles.boardInner,
            { width: boardWidth, height: boardHeight },
          ]}
        >
          {board &&
            board.map((row, r) => (
              <View key={r} style={styles.row}>
                {row.map((emoji, c) => {
                  if (!emoji) {
                    return (
                      <View
                        key={c}
                        style={[
                          styles.cell,
                          { width: cellSize, height: cellSize },
                        ]}
                      />
                    );
                  }
                  const sel = selected && selected.r === r && selected.c === c;
                  const hinted = isHinted(r, c);
                  return (
                    <Pressable
                      key={c}
                      onPress={() => handlePress(r, c)}
                      style={[
                        styles.cell,
                        { width: cellSize, height: cellSize },
                        sel && styles.cellSelected,
                        hinted && styles.cellHinted,
                      ]}
                    >
                      <Text
                        style={[styles.emoji, { fontSize: cellSize * 0.55 }]}
                      >
                        {emoji}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          <ConnectionLine
            path={matchPath}
            rows={config.rows}
            cols={config.cols}
            cellStep={cellStep}
          />
        </View>
      </View>

      {/* Game-over overlay */}
      {gameOver && (
        <GameOverOverlay
          result={gameOver}
          score={score}
          onRestart={restart}
          onBack={backToMenu}
          onClose={restart}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,

  /* ── Menu ── */
  menuContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  menuEmoji: { fontSize: 64, marginBottom: 12 },
  menuTitle: {
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 4,
  },
  menuSubtitle: {
    color: "#d7def6",
    marginBottom: 32,
  },
  diffBtn: {
    backgroundColor: "rgba(13, 15, 33, 0.92)",
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    marginBottom: 12,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.5)",
  },
  diffLabel: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 4,
  },
  diffDesc: { fontSize: 13, color: "#d7def6" },

  /* ── Top bar ── */
  topCenter: { alignItems: "center", paddingVertical: 4 },
  timerText: { fontSize: 18, fontWeight: "bold", color: "#fff" },
  timerDanger: { color: "#ff647a" },
  scoreText: { fontSize: 16, fontWeight: "bold", color: "#39e7ff" },
  statusMessage: {
    marginTop: 2,
    color: "#facc15",
    fontSize: 12,
    fontWeight: "600",
  },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  hintBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  hintBtnDisabled: { opacity: 0.4 },
  hintText: { fontSize: 18 },
  restartBtn: sharedStyles.refreshBtn,
  restartIcon: sharedStyles.refreshBtnText,

  /* ── Board ── */
  boardWrap: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
  },
  boardInner: {
    alignSelf: "center",
    position: "relative",
  },
  row: { flexDirection: "row" },
  cell: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(13, 15, 33, 0.92)",
    margin: CELL_MARGIN,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.2)",
  },
  cellSelected: {
    backgroundColor: "rgba(57,231,255,0.15)",
    borderWidth: 2,
    borderColor: "#39e7ff",
  },
  cellHinted: {
    backgroundColor: "rgba(255,100,122,0.15)",
    borderWidth: 2,
    borderColor: "#ff647a",
  },
  emoji: {},
  connectionLayer: {
    position: "absolute",
    zIndex: 10,
    pointerEvents: "none",
  },
});
