import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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
import PanGestureView from "../../../components/game/PanGestureView";
import ScaledGameBoard, {
  useGameBoardScale,
} from "../../../components/game/ScaledGameBoard";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";

const SOUND_SELECT = require("../../../assets/audio/select.mp3");
const SOUND_SWOOSH = require("../../../assets/audio/sou.mp3");
const SOUND_CLEAR = require("../../../assets/audio/clear.mp3");

const { width, height } = Dimensions.get("window");
const COLS = 10;
const ROWS = 20;
const BOARD_PADDING = 16;
const MAX_BOARD_H = height * 0.68;
const CELL_SIZE = Math.min(
  Math.floor((width - BOARD_PADDING) / COLS),
  Math.floor(MAX_BOARD_H / ROWS),
);
const BOARD_WIDTH = CELL_SIZE * COLS;
const BOARD_HEIGHT = CELL_SIZE * ROWS;
const BTN = Math.min(64, Math.floor((width - 24) / 5.2));
const SCORE_TABLE = [0, 100, 300, 500, 800];
const WALL_KICKS = [0, -1, 1, -2, 2];

const DIFFICULTY = {
  easy: {
    label: "简单",
    desc: "下落较慢，适合新手",
    baseDrop: 1000,
    speedDecrement: 50,
    minDrop: 200,
  },
  medium: {
    label: "中等",
    desc: "速度适中，有一定挑战",
    baseDrop: 800,
    speedDecrement: 70,
    minDrop: 80,
  },
  hard: {
    label: "困难",
    desc: "速度很快，高手来战",
    baseDrop: 600,
    speedDecrement: 90,
    minDrop: 40,
  },
};

const PIECE_COLORS = [
  "#00f0f0", // I - cyan
  "#f0f000", // O - yellow
  "#a000f0", // T - purple
  "#00f000", // S - green
  "#f00000", // Z - red
  "#0000f0", // J - blue
  "#f0a000", // L - orange
];

const TETROMINOES = [
  { shape: [[1, 1, 1, 1]], color: 0 },
  {
    shape: [
      [1, 1],
      [1, 1],
    ],
    color: 1,
  },
  {
    shape: [
      [0, 1, 0],
      [1, 1, 1],
    ],
    color: 2,
  },
  {
    shape: [
      [0, 1, 1],
      [1, 1, 0],
    ],
    color: 3,
  },
  {
    shape: [
      [1, 1, 0],
      [0, 1, 1],
    ],
    color: 4,
  },
  {
    shape: [
      [1, 0, 0],
      [1, 1, 1],
    ],
    color: 5,
  },
  {
    shape: [
      [0, 0, 1],
      [1, 1, 1],
    ],
    color: 6,
  },
];

function rotateShape(shape) {
  const rows = shape.length;
  const cols = shape[0].length;
  const rotated = [];
  for (let c = 0; c < cols; c++) {
    const row = [];
    for (let r = rows - 1; r >= 0; r--) {
      row.push(shape[r][c]);
    }
    rotated.push(row);
  }
  return rotated;
}

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function clonePiece(piece) {
  return {
    ...piece,
    shape: piece.shape.map((r) => [...r]),
  };
}

function randomPiece() {
  const idx = Math.floor(Math.random() * TETROMINOES.length);
  return clonePiece(TETROMINOES[idx]);
}

async function replaySound(soundRef) {
  if (!soundRef.current) return;
  try {
    await soundRef.current.setPositionAsync(0);
    await soundRef.current.playAsync();
  } catch {}
}

function useLoadedSound(source, volume = 0.3) {
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    createGameSoundAsync(source, { volume })
      .then(({ sound }) => {
        if (cancelled) {
          sound.unloadAsync().catch(() => {});
          return;
        }
        soundRef.current = sound;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
    };
  }, [source, volume]);

  return soundRef;
}

export default function TetrisGame() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isTablet = Math.min(screenWidth, screenHeight) >= 600;
  const boardScale = useGameBoardScale(BOARD_WIDTH, BOARD_HEIGHT, {
    reservedHeight: 140,
    horizontalPadding: 24,
    minScale: 0.75,
    maxScale: isTablet ? 1.32 : 1,
  });
  const { difficulty: difficultyParam, control: controlParam } =
    useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const requestedControl = Array.isArray(controlParam)
    ? controlParam[0]
    : controlParam;

  const [difficulty, setDifficulty] = useState(
    DIFFICULTY[requestedDifficulty] ? requestedDifficulty : "easy",
  );
  const [controlMode, setControlMode] = useState(
    requestedControl === "buttons" ? "buttons" : "swipe",
  );
  const [board, setBoard] = useState(createBoard);
  const [piece, setPiece] = useState(null);
  const [piecePos, setPiecePos] = useState({ row: 0, col: 3 });
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lines, setLines] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [nextPiece, setNextPiece] = useState(null);

  const boardRef = useRef(board);
  boardRef.current = board;
  const pieceRef = useRef(piece);
  pieceRef.current = piece;
  const piecePosRef = useRef(piecePos);
  piecePosRef.current = piecePos;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const nextPieceRef = useRef(nextPiece);
  nextPieceRef.current = nextPiece;
  const launchHandledRef = useRef(false);

  const selectSoundRef = useLoadedSound(SOUND_SELECT);
  const swooshSoundRef = useLoadedSound(SOUND_SWOOSH);
  const clearSoundRef = useLoadedSound(SOUND_CLEAR);

  const rowClearAnim = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const cfg = DIFFICULTY[difficulty];
  const dropSpeed = Math.max(
    cfg.minDrop,
    cfg.baseDrop - (level - 1) * cfg.speedDecrement,
  );

  useEffect(() => {
    if (gameOver) {
      overlayOpacity.value = withTiming(1, { duration: 300 });
    }
  }, [gameOver, overlayOpacity]);

  const playRotateSound = useCallback(
    () => replaySound(selectSoundRef),
    [selectSoundRef],
  );
  const playSwooshSound = useCallback(
    () => replaySound(swooshSoundRef),
    [swooshSoundRef],
  );
  const playClearSound = useCallback(
    () => replaySound(clearSoundRef),
    [clearSoundRef],
  );

  const collides = useCallback((boardToCheck, shape, posRow, posCol) => {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = posRow + r;
        const bc = posCol + c;
        if (bc < 0 || bc >= COLS || br >= ROWS) return true;
        if (br < 0) continue;
        if (boardToCheck[br][bc] !== null) return true;
      }
    }
    return false;
  }, []);

  const spawnPiece = useCallback(() => {
    const p = nextPieceRef.current || randomPiece();
    const upcoming = randomPiece();
    const col = Math.floor((COLS - p.shape[0].length) / 2);
    const curBoard = boardRef.current;

    if (collides(curBoard, p.shape, 0, col)) {
      setGameOver(true);
      setPiece(null);
      setNextPiece(upcoming);
      return null;
    }

    setPiece(p);
    setPiecePos({ row: 0, col });
    setNextPiece(upcoming);
    return p;
  }, [collides]);

  const applyClearedRows = useCallback(
    (boardToClean) => {
      let cleared = 0;
      const cleaned = [];

      for (let r = 0; r < ROWS; r++) {
        if (boardToClean[r].every((cell) => cell !== null)) {
          cleared++;
        } else {
          cleaned.push(boardToClean[r]);
        }
      }

      while (cleaned.length < ROWS) {
        cleaned.unshift(Array(COLS).fill(null));
      }

      if (cleared > 0) {
        playClearSound();
        rowClearAnim.value = withSpring(1, { damping: 10 }, () => {
          rowClearAnim.value = 0;
        });
      }

      const newLines = linesRef.current + cleared;
      const newLevel = Math.floor(newLines / 10) + 1;
      const newScore = scoreRef.current + SCORE_TABLE[cleared] * newLevel;

      setBoard(cleaned);
      setLines(newLines);
      setLevel(newLevel);
      setScore(newScore);
    },
    [playClearSound, rowClearAnim],
  );

  const lockPieceAt = useCallback(
    (row, col) => {
      const curPiece = pieceRef.current;
      if (!curPiece) return;

      const newBoard = boardRef.current.map((boardRow) => [...boardRow]);

      for (let r = 0; r < curPiece.shape.length; r++) {
        for (let c = 0; c < curPiece.shape[r].length; c++) {
          if (!curPiece.shape[r][c]) continue;
          const br = row + r;
          const bc = col + c;

          if (br < 0) {
            setGameOver(true);
            setPiece(null);
            return;
          }

          if (br < ROWS && bc >= 0 && bc < COLS) {
            newBoard[br][bc] = curPiece.color;
          }
        }
      }

      applyClearedRows(newBoard);
      spawnPiece();
    },
    [applyClearedRows, spawnPiece],
  );

  const moveDown = useCallback(() => {
    if (gameOverRef.current || pausedRef.current) return;
    const curBoard = boardRef.current;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    if (!curPiece) return;

    if (!collides(curBoard, curPiece.shape, pos.row + 1, pos.col)) {
      setPiecePos((p) => ({ ...p, row: p.row + 1 }));
    } else {
      lockPieceAt(pos.row, pos.col);
    }
  }, [collides, lockPieceAt]);

  const moveLeft = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const pos = piecePosRef.current;
    if (
      !collides(boardRef.current, pieceRef.current.shape, pos.row, pos.col - 1)
    ) {
      setPiecePos((p) => ({ ...p, col: p.col - 1 }));
    }
  }, [collides]);

  const moveRight = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const pos = piecePosRef.current;
    if (
      !collides(boardRef.current, pieceRef.current.shape, pos.row, pos.col + 1)
    ) {
      setPiecePos((p) => ({ ...p, col: p.col + 1 }));
    }
  }, [collides]);

  const rotate = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    const rotated = rotateShape(curPiece.shape);

    for (const offset of WALL_KICKS) {
      if (!collides(boardRef.current, rotated, pos.row, pos.col + offset)) {
        setPiece((p) => ({ ...p, shape: rotated }));
        if (offset !== 0) {
          setPiecePos((p) => ({ ...p, col: p.col + offset }));
        }
        playRotateSound();
        return;
      }
    }
  }, [collides, playRotateSound]);

  const hardDrop = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    playSwooshSound();

    const curBoard = boardRef.current;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    let row = pos.row;

    while (!collides(curBoard, curPiece.shape, row + 1, pos.col)) {
      row++;
    }

    setPiecePos((p) => ({ ...p, row }));
    lockPieceAt(row, pos.col);
  }, [collides, lockPieceAt, playSwooshSound]);

  const swipeHandlers = useMemo(
    () => ({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 15 || Math.abs(g.dy) > 15,
      onPanResponderRelease: (_, g) => {
        const { dx, dy } = g;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          rotate();
        } else if (Math.abs(dy) > Math.abs(dx) && dy > 40) {
          hardDrop();
        } else if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) moveRight();
          else moveLeft();
        }
      },
    }),
    [hardDrop, moveLeft, moveRight, rotate],
  );

  const startGame = useCallback(
    (diff = difficulty, ctrl = controlMode) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const firstPiece = randomPiece();
      const firstCol = Math.floor((COLS - firstPiece.shape[0].length) / 2);

      setDifficulty(DIFFICULTY[diff] ? diff : "easy");
      setControlMode(ctrl === "buttons" ? "buttons" : "swipe");
      setBoard(createBoard());
      setScore(0);
      setLevel(1);
      setLines(0);
      setGameOver(false);
      setPaused(false);
      overlayOpacity.value = 0;
      setNextPiece(randomPiece());
      setPiece(firstPiece);
      setPiecePos({ row: 0, col: firstCol });
    },
    [controlMode, difficulty, overlayOpacity],
  );

  const restartGame = useCallback(() => {
    startGame(difficulty, controlMode);
  }, [controlMode, difficulty, startGame]);

  useEffect(() => {
    if (launchHandledRef.current) return;
    launchHandledRef.current = true;
    startGame(
      DIFFICULTY[requestedDifficulty] ? requestedDifficulty : "easy",
      requestedControl === "buttons" ? "buttons" : "swipe",
    );
  }, [requestedControl, requestedDifficulty, startGame]);

  useEffect(() => {
    if (gameOver || paused) return;
    const interval = setInterval(moveDown, dropSpeed);
    return () => clearInterval(interval);
  }, [moveDown, dropSpeed, gameOver, paused]);

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  const togglePause = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPaused((value) => !value);
  }, []);

  const rowAnimStyle = useAnimatedStyle(() => ({
    opacity: rowClearAnim.value * 0.5 + 0.5,
  }));

  const renderBoard = () => {
    const cells = [];

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        cells.push(
          <View
            key={`${r}-${c}`}
            style={[
              styles.cell,
              board[r][c] !== null && {
                backgroundColor: PIECE_COLORS[board[r][c]],
              },
            ]}
          />,
        );
      }
    }

    if (piece && !gameOver) {
      for (let r = 0; r < piece.shape.length; r++) {
        for (let c = 0; c < piece.shape[r].length; c++) {
          if (!piece.shape[r][c]) continue;
          const br = piecePos.row + r;
          const bc = piecePos.col + c;
          if (br < 0 || br >= ROWS || bc < 0 || bc >= COLS) continue;
          const idx = br * COLS + bc;
          cells[idx] = (
            <View
              key={`${br}-${bc}`}
              style={[
                styles.cell,
                { backgroundColor: PIECE_COLORS[piece.color] },
              ]}
            />
          );
        }
      }
    }

    return cells;
  };

  const renderNextPiece = () => {
    if (!nextPiece) return null;
    const size = Math.max(12, Math.floor(CELL_SIZE * 0.42));

    return (
      <View style={styles.nextWrap}>
        {nextPiece.shape.map((row, r) => (
          <View key={r} style={styles.nextRow}>
            {row.map((cell, c) => (
              <View
                key={c}
                style={[
                  styles.nextCell,
                  {
                    width: size,
                    height: size,
                    backgroundColor: cell
                      ? PIECE_COLORS[nextPiece.color]
                      : "transparent",
                  },
                ]}
              />
            ))}
          </View>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="俄罗斯方块"
        onBack={handleBack}
        onRestart={restartGame}
      />

      <View style={styles.infoRow}>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>分数</Text>
          <Text style={styles.infoChipValue}>{score}</Text>
        </View>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>等级</Text>
          <Text style={styles.infoChipValue}>{level}</Text>
        </View>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>行数</Text>
          <Text style={styles.infoChipValue}>{lines}</Text>
        </View>
        <View style={[styles.infoChip, styles.nextChip]}>
          {renderNextPiece()}
        </View>
        <TouchableOpacity style={styles.pauseActionBtn} onPress={togglePause}>
          <Text style={styles.gameActionText}>{paused ? "▶" : "Ⅱ"}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.boardArea}>
        <PanGestureView
          style={styles.boardWrap}
          enabled={controlMode === "swipe"}
          handlers={swipeHandlers}
        >
          <ScaledGameBoard
            width={BOARD_WIDTH}
            height={BOARD_HEIGHT}
            scale={boardScale}
          >
            <Animated.View style={[styles.board, rowAnimStyle]}>
              {renderBoard()}
            </Animated.View>
          </ScaledGameBoard>
          {paused && !gameOver && (
            <View style={styles.pauseMask}>
              <Text style={styles.pauseText}>已暂停</Text>
            </View>
          )}
        </PanGestureView>
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result="lose"
            title="游戏结束"
            onClose={restartGame}
            reward={{ coins: 5, exp: 5 }}
            persistReward
            stats={[{ label: "最终得分", value: score }]}
            primaryLabel="再来一局"
            onPrimaryPress={restartGame}
            secondaryLabel="返回首页"
            onSecondaryPress={handleBack}
          />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
    minHeight: 64,
  },
  infoChip: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 46,
  },
  nextChip: {
    minWidth: 82,
  },
  infoChipLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: "600",
    marginBottom: 2,
  },
  infoChipValue: {
    fontSize: 15,
    fontWeight: "bold",
    color: COLORS.text,
  },
  boardArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: BOARD_PADDING / 2,
  },
  boardWrap: {
    position: "relative",
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(139,154,190,0.3)",
  },
  board: {
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    backgroundColor: "#1a1a2e",
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.05)",
  },
  nextWrap: {
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  nextRow: {
    flexDirection: "row",
  },
  nextCell: {
    borderRadius: 2,
    margin: 1,
  },
  controls: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Math.floor(BTN * 0.16),
    paddingTop: 4,
    paddingBottom: 12,
    paddingHorizontal: 8,
  },
  ctrlBtn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    backgroundColor: COLORS.card,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ctrlText: {
    fontSize: Math.floor(BTN * 0.42),
    color: "#d7def6",
    fontWeight: "bold",
  },
  dropBtn: {
    backgroundColor: "#ff647a",
  },
  pauseActionBtn: sharedStyles.sudokuActionButton,
  gameActionBtn: {
    minWidth: 42,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    alignItems: "center",
  },
  gameActionText: {
    minWidth: 20,
    textAlign: "center",
    color: COLORS.textMuted,
    fontSize: 22,
    fontWeight: "900",
  },
  pauseMask: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  pauseText: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "bold",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
});
