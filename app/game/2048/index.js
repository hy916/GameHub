import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import GameResultOverlay from "../../../components/game/GameResultOverlay";

const SOUND_POP = require("../../../assets/audio/pop.mp3");

const { width } = Dimensions.get("window");
const SIZE = 4;
const GAP = 10;
const BOARD_PAD = 24;
const CELL = Math.floor((width - BOARD_PAD * 2 - GAP * (SIZE + 1)) / SIZE);
const BOARD_W = CELL * SIZE + GAP * (SIZE + 1);

const THEME = {
  bg: "#07071f",
  card: "rgba(15, 18, 52, 0.86)",
  card2: "rgba(22, 25, 68, 0.92)",
  border: "rgba(123, 77, 255, 0.55)",
  border2: "rgba(0, 221, 255, 0.48)",
  text: "#f7f4ff",
  muted: "#aeb4e8",
  cyan: "#00e5ff",
  purple: "#8d4cff",
  pink: "#ff4fd8",
  gold: "#ffd166",
};

const COLORS = {
  0: {
    bg: "rgba(40,44,96,0.62)",
    fg: "transparent",
    glow: "rgba(141,76,255,0.12)",
  },
  2: { bg: "#1b2b6f", fg: "#e9f7ff", glow: "rgba(0,229,255,0.25)" },
  4: { bg: "#24308c", fg: "#e9f7ff", glow: "rgba(0,229,255,0.28)" },
  8: { bg: "#4d2fa3", fg: "#fff", glow: "rgba(141,76,255,0.35)" },
  16: { bg: "#6f2fb3", fg: "#fff", glow: "rgba(171,72,255,0.40)" },
  32: { bg: "#9a2cb8", fg: "#fff", glow: "rgba(255,79,216,0.40)" },
  64: { bg: "#c131b5", fg: "#fff", glow: "rgba(255,79,216,0.45)" },
  128: { bg: "#1c79bc", fg: "#fff", glow: "rgba(0,229,255,0.45)" },
  256: { bg: "#1597c8", fg: "#fff", glow: "rgba(0,229,255,0.50)" },
  512: { bg: "#13b7cf", fg: "#04121f", glow: "rgba(0,229,255,0.55)" },
  1024: { bg: "#7c4dff", fg: "#fff", glow: "rgba(141,76,255,0.55)" },
  2048: { bg: "#f5c542", fg: "#24182f", glow: "rgba(255,209,102,0.70)" },
  4096: { bg: "#ff4fd8", fg: "#fff", glow: "rgba(255,79,216,0.70)" },
  8192: { bg: "#ffffff", fg: "#171032", glow: "rgba(255,255,255,0.75)" },
};

function fontSize(v) {
  if (v < 100) return Math.floor(CELL * 0.46);
  if (v < 1000) return Math.floor(CELL * 0.36);
  if (v < 10000) return Math.floor(CELL * 0.27);
  return Math.floor(CELL * 0.21);
}

function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function addTile(board) {
  const empty = [];

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) empty.push([r, c]);
    }
  }

  if (empty.length === 0) return { board, added: null };

  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const nb = board.map((row) => [...row]);
  nb[r][c] = Math.random() < 0.9 ? 2 : 4;

  return { board: nb, added: [r, c] };
}

function initBoard() {
  const first = addTile(emptyBoard());
  return addTile(first.board).board;
}

function slideLine(line) {
  const arr = line.filter((v) => v !== 0);
  const merged = [];
  let score = 0;
  let i = 0;

  while (i < arr.length) {
    if (i + 1 < arr.length && arr[i] === arr[i + 1]) {
      const value = arr[i] * 2;
      merged.push(value);
      score += value;
      i += 2;
    } else {
      merged.push(arr[i]);
      i += 1;
    }
  }

  while (merged.length < SIZE) merged.push(0);
  return { result: merged, score };
}

function moveBoard(board, dir) {
  const nb = board.map((row) => [...row]);
  let totalScore = 0;
  let moved = false;

  const isRow = dir === "left" || dir === "right";
  const needsReverse = dir === "right" || dir === "down";

  for (let i = 0; i < SIZE; i++) {
    const line = isRow ? nb[i] : nb.map((row) => row[i]);
    const input = needsReverse ? [...line].reverse() : [...line];
    const { result, score } = slideLine(input);
    const final = needsReverse ? [...result].reverse() : result;

    totalScore += score;
    if (final.join(",") !== line.join(",")) moved = true;

    if (isRow) {
      nb[i] = final;
    } else {
      for (let r = 0; r < SIZE; r++) nb[r][i] = final[r];
    }
  }

  return { board: nb, score: totalScore, moved };
}

function canMove(board) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) return true;
      if (r < SIZE - 1 && board[r][c] === board[r + 1][c]) return true;
      if (c < SIZE - 1 && board[r][c] === board[r][c + 1]) return true;
    }
  }

  return false;
}

function Tile({ value, row, col }) {
  const scale = useSharedValue(0.85);
  const c = COLORS[value] || COLORS[8192];

  useEffect(() => {
    scale.value = withSpring(1, { damping: 14, stiffness: 180 });
  }, [scale, value]);

  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        st.tile,
        {
          left: GAP + col * (CELL + GAP),
          top: GAP + row * (CELL + GAP),
          width: CELL,
          height: CELL,
          backgroundColor: c.bg,
          shadowColor: c.glow,
        },
        anim,
      ]}
    >
      <Text style={[st.tileText, { color: c.fg, fontSize: fontSize(value) }]}>
        {value}
      </Text>
    </Animated.View>
  );
}

export default function Game2048() {
  const [board, setBoard] = useState(initBoard);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);

  const boardRef = useRef(board);
  const scoreRef = useRef(score);
  const bestRef = useRef(best);
  const gameOverRef = useRef(gameOver);
  const wonRef = useRef(won);
  const keepPlayingRef = useRef(keepPlaying);
  const soundRef = useRef(null);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);
  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);
  useEffect(() => {
    wonRef.current = won;
  }, [won]);
  useEffect(() => {
    keepPlayingRef.current = keepPlaying;
  }, [keepPlaying]);

  useEffect(() => {
    let cancelled = false;
    let soundObj = null;

    Audio.Sound.createAsync(SOUND_POP, { volume: 0.32 })
      .then(({ sound }) => {
        soundObj = sound;
        if (!cancelled) soundRef.current = sound;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (soundObj) soundObj.unloadAsync().catch(() => {});
    };
  }, []);

  const playMergeSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;

    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const doMove = useCallback(
    (dir) => {
      if (gameOverRef.current || (wonRef.current && !keepPlayingRef.current)) {
        return;
      }

      const {
        board: movedBoard,
        score: add,
        moved,
      } = moveBoard(boardRef.current, dir);
      if (!moved) return;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (add > 0) playMergeSound();

      const { board: nextBoard } = addTile(movedBoard);
      const nextScore = scoreRef.current + add;

      setBoard(nextBoard);
      setScore(nextScore);

      if (nextScore > bestRef.current) setBest(nextScore);

      const has2048 = nextBoard.some((row) => row.some((v) => v >= 2048));
      if (has2048 && !wonRef.current && !keepPlayingRef.current) {
        setWon(true);
        return;
      }

      if (!canMove(nextBoard)) setGameOver(true);
    },
    [playMergeSound],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
        onPanResponderRelease: (_, g) => {
          const { dx, dy } = g;
          if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;

          const dir =
            Math.abs(dx) > Math.abs(dy)
              ? dx > 0
                ? "right"
                : "left"
              : dy > 0
                ? "down"
                : "up";

          doMove(dir);
        },
      }),
    [doMove],
  );

  const restart = useCallback(() => {
    setBoard(initBoard());
    setScore(0);
    setGameOver(false);
    setWon(false);
    setKeepPlaying(false);
  }, []);

  return (
    <SafeAreaView style={st.container} edges={["top"]}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>‹ 返回</Text>
        </TouchableOpacity>

        <Text style={st.title}>2048</Text>

        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.header}>
        <View style={st.scoreBox}>
          <Text style={st.scoreLbl}>得分</Text>
          <Text style={st.scoreVal}>{score}</Text>
        </View>

        <View style={st.scoreBox}>
          <Text style={st.scoreLbl}>最高</Text>
          <Text style={st.scoreVal}>{best}</Text>
        </View>
      </View>

      <View style={st.boardWrap} {...panResponder.panHandlers}>
        <View style={st.boardBg}>
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <View
              key={`bg-${i}`}
              style={[
                st.bgCell,
                {
                  left: GAP + (i % SIZE) * (CELL + GAP),
                  top: GAP + Math.floor(i / SIZE) * (CELL + GAP),
                  width: CELL,
                  height: CELL,
                },
              ]}
            />
          ))}

          <View style={st.boardFg} pointerEvents="none">
            {board.map((row, ri) =>
              row.map((v, ci) =>
                v !== 0 ? (
                  <Tile key={`${ri}-${ci}-${v}`} value={v} row={ri} col={ci} />
                ) : null,
              ),
            )}
          </View>
        </View>
      </View>
      <GameResultOverlay
        visible={gameOver || (won && !keepPlaying)}
        result={won && !keepPlaying ? "win" : "lose"}
        title={won && !keepPlaying ? "达成 2048！" : "游戏结束"}
        stats={[
          { label: "得分", value: score },
          { label: "最高", value: best },
        ]}
        actions={[
          won &&
            !keepPlaying && {
              label: "继续挑战",
              onPress: () => {
                setKeepPlaying(true);
                setWon(false);
              },
            },
          {
            label: "再来一局",
            onPress: restart,
            variant: won && !keepPlaying ? "secondary" : undefined,
          },
          {
            label: "返回游戏库",
            onPress: () => router.back(),
            variant: "ghost",
          },
        ].filter(Boolean)}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.bg,
  },

  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    marginTop: 8,
  },

  backText: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: "700",
  },

  title: {
    color: THEME.text,
    fontSize: 30,
    fontWeight: "900",
  },

  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: THEME.purple,
    justifyContent: "center",
    alignItems: "center",
  },

  restartText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
  },

  header: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 14,
  },

  scoreBox: {
    minWidth: 112,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: THEME.card2,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: "center",
  },

  scoreLbl: {
    fontSize: 11,
    color: THEME.muted,
    fontWeight: "800",
  },

  scoreVal: {
    fontSize: 24,
    color: THEME.text,
    fontWeight: "900",
  },

  boardWrap: {
    alignItems: "center",
    marginTop: 12,
  },

  boardBg: {
    width: BOARD_W,
    height: BOARD_W,
    borderRadius: 20,
    position: "relative",
    overflow: "hidden",
    backgroundColor: "rgba(10, 13, 44, 0.94)",
    borderWidth: 1,
    borderColor: THEME.border,
  },

  bgCell: {
    position: "absolute",
    backgroundColor: "rgba(38, 42, 99, 0.70)",
    borderRadius: 14,
  },

  boardFg: {
    position: "absolute",
    top: 0,
    left: 0,
    width: BOARD_W,
    height: BOARD_W,
  },

  tile: {
    position: "absolute",
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    elevation: 8,
  },

  tileText: {
    fontWeight: "900",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(4, 5, 20, 0.76)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
    paddingHorizontal: 28,
  },
  ovCard: {
    width: "100%",
    maxWidth: 330,
    backgroundColor: "rgba(16, 19, 54, 0.96)",
    borderRadius: 28,
    padding: 30,
    alignItems: "center",
    borderWidth: 1,
    borderColor: THEME.border2,
  },
  ovEmoji: {
    fontSize: 52,
    marginBottom: 10,
  },
  ovTitle: {
    fontSize: 23,
    fontWeight: "900",
    color: THEME.text,
    marginBottom: 6,
  },
  ovSub: {
    fontSize: 16,
    color: THEME.muted,
    marginBottom: 20,
    fontWeight: "700",
  },
  ovBtn: {
    minWidth: 160,
    backgroundColor: THEME.purple,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 22,
    marginBottom: 10,
    alignItems: "center",
  },
  ovBtnGold: {
    backgroundColor: THEME.gold,
  },
  ovBtnT: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: "900",
  },
  ovBtnGoldText: {
    color: "#211932",
  },
  ovBack: {
    paddingVertical: 6,
  },
  ovBackT: {
    color: THEME.cyan,
    fontSize: 14,
    fontWeight: "800",
  },
});
