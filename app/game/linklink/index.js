import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const baseScale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);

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
    types: 40,
    time: 120,
    desc: "10x7  ·  40种图案  ·  120秒",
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
  const types = pickEmojis(typeCount);
  const pool = [];
  for (const t of types) {
    pool.push(t, t);
  }
  const shuffled = shuffle(pool);
  const board = [];
  for (let r = 0; r < rows; r++) {
    board.push(shuffled.slice(r * cols, (r + 1) * cols));
  }
  return board;
}

function canConnect(board, r1, c1, r2, c2, rows, cols) {
  if (r1 === r2 && c1 === c2) return false;
  if (board[r1][c1] !== board[r2][c2]) return false;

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
      for (let y = minY; y <= maxY; y++) {
        if (grid[ax][y] !== 0) return false;
      }
      return true;
    }
    if (ay === by) {
      const minX = Math.min(ax, bx);
      const maxX = Math.max(ax, bx);
      for (let x = minX; x <= maxX; x++) {
        if (grid[x][ay] !== 0) return false;
      }
      return true;
    }
    return false;
  }

  grid[sr][sc] = 0;
  grid[er][ec] = 0;
  const result = (() => {
    // 0 turns: straight line
    if (sr === er && isLineClear(sr, sc, er, ec)) return true;
    if (sc === ec && isLineClear(sr, sc, er, ec)) return true;

    // 1 turn
    if (
      grid[sr][ec] === 0 &&
      isLineClear(sr, sc, sr, ec) &&
      isLineClear(sr, ec, er, ec)
    )
      return true;
    if (
      grid[er][sc] === 0 &&
      isLineClear(sr, sc, er, sc) &&
      isLineClear(er, sc, er, ec)
    )
      return true;

    // 2 turns: via row
    for (let x = 0; x < H; x++) {
      if (
        grid[x][sc] === 0 &&
        grid[x][ec] === 0 &&
        isLineClear(sr, sc, x, sc) &&
        isLineClear(x, sc, x, ec) &&
        isLineClear(x, ec, er, ec)
      )
        return true;
    }
    // 2 turns: via col
    for (let y = 0; y < W; y++) {
      if (
        grid[sr][y] === 0 &&
        grid[er][y] === 0 &&
        isLineClear(sr, sc, sr, y) &&
        isLineClear(sr, y, er, y) &&
        isLineClear(er, y, er, ec)
      )
        return true;
    }
    return false;
  })();
  grid[sr][sc] = 1;
  grid[er][ec] = 1;
  return result;
}

function hasAnyMatch(board, rows, cols) {
  for (let r1 = 0; r1 < rows; r1++) {
    for (let c1 = 0; c1 < cols; c1++) {
      if (!board[r1][c1]) continue;
      for (let r2 = 0; r2 < rows; r2++) {
        for (let c2 = 0; c2 < cols; c2++) {
          if (r1 === r2 && c1 === c2) continue;
          if (!board[r2][c2]) continue;
          if (canConnect(board, r1, c1, r2, c2, rows, cols)) return true;
        }
      }
    }
  }
  return false;
}

function findHintPair(board, rows, cols) {
  for (let r1 = 0; r1 < rows; r1++) {
    for (let c1 = 0; c1 < cols; c1++) {
      if (!board[r1][c1]) continue;
      for (let r2 = 0; r2 < rows; r2++) {
        for (let c2 = 0; c2 < cols; c2++) {
          if (r1 === r2 && c1 === c2) continue;
          if (!board[r2][c2]) continue;
          if (canConnect(board, r1, c1, r2, c2, rows, cols)) {
            return { r1, c1, r2, c2 };
          }
        }
      }
    }
  }
  return null;
}

function createSolvableBoard(rows, cols, typeCount) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const board = createBoard(rows, cols, typeCount);
    if (hasAnyMatch(board, rows, cols)) {
      return board;
    }
  }
  return createBoard(rows, cols, typeCount);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const BOARD_SIDE_PADDING = 15;

function getCellSize(cols) {
  const easyCfg = DIFFICULTIES.easy;
  const maxBoardW = width - BOARD_SIDE_PADDING * 2;
  const easyBaseCell = Math.floor(
    (width - BOARD_SIDE_PADDING * 2) / easyCfg.cols,
  );
  const targetCell = Math.floor(easyBaseCell * easyCfg.scale);
  const baseCell = Math.floor(maxBoardW / cols);
  return Math.min(targetCell, baseCell);
}

function GameOverOverlay({ result, score, onRestart, onBack }) {
  const isWin = result === "win";
  const emoji = isWin ? "🎉" : result === "timeout" ? "⏰" : "😵";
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
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{emoji}</Text>
        <Text style={styles.overlayTitle}>{title}</Text>
        <Text style={styles.overlaySubtitle}>{subtitle}</Text>
        <Text style={styles.overlayScore}>得分：{score}</Text>
        <TouchableOpacity
          style={styles.overlayBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onRestart();
          }}
        >
          <Text style={styles.overlayBtnText}>再来一局</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.overlayBackBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onBack();
          }}
        >
          <Text style={styles.overlayBackText}>返回列表</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const [difficulty, setDifficulty] = useState(
    DIFFICULTIES[requestedDifficulty] ? requestedDifficulty : "easy",
  );
  const [board, setBoard] = useState(null);
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [hintPair, setHintPair] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [timeLeft, setTimeLeft] = useState(60);
  const [gameKey, setGameKey] = useState(0);
  const soundRef = useRef(null);
  const launchHandledRef = useRef(false);
  const timeRef = useRef(0);

  const config = difficulty ? DIFFICULTIES[difficulty] : null;
  const cellSize = config ? getCellSize(config.cols) : 0;

  // Keep timeRef in sync so callbacks always read the latest time
  useEffect(() => {
    timeRef.current = timeLeft;
  }, [timeLeft]);

  // Timer
  useEffect(() => {
    if (!difficulty || gameOver) return;
    const cfg = DIFFICULTIES[difficulty];
    setTimeLeft(cfg.time);
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [difficulty, gameKey, gameOver]);

  // Detect timeout
  useEffect(() => {
    if (timeLeft <= 0 && difficulty && !gameOver) {
      setGameOver("timeout");
    }
  }, [timeLeft, difficulty, gameOver]);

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
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  // Initialise / reset board
  useEffect(() => {
    if (!difficulty) return;
    const cfg = DIFFICULTIES[difficulty];
    setBoard(createSolvableBoard(cfg.rows, cfg.cols, cfg.types));
    setSelected(null);
    setScore(0);
    setHintPair(null);
    setGameOver(null);
  }, [difficulty, gameKey]);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.replayAsync();
      } catch {}
    }
  }, []);

  // 洗牌：保持剩余棋子类型不变，重新随机排列位置，确保有解
  const reshuffleBoard = useCallback(
    (b) => {
      // 收集所有剩余棋子
      const tiles = [];
      for (let r = 0; r < config.rows; r++)
        for (let c = 0; c < config.cols; c++) if (b[r][c]) tiles.push(b[r][c]);

      for (let attempt = 0; attempt < 200; attempt++) {
        const nb = Array.from({ length: config.rows }, () =>
          Array(config.cols).fill(null),
        );
        const shuffled = [...tiles];
        // Fisher-Yates
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        let idx = 0;
        for (let r = 0; r < config.rows; r++)
          for (let c = 0; c < config.cols; c++)
            if (idx < shuffled.length) nb[r][c] = shuffled[idx++];

        if (hasAnyMatch(nb, config.rows, config.cols)) return nb;
      }
      // 极端情况：洗不出来 → 结束游戏
      return null;
    },
    [config],
  );

  const checkGameOver = useCallback(
    (b) => {
      if (!config) return;
      const remaining = b.flat().filter((v) => v !== null).length;
      if (remaining === 0) {
        const bonus = timeRef.current * 10;
        setScore((prev) => prev + bonus);
        setGameOver("win");
        return;
      }
      if (!hasAnyMatch(b, config.rows, config.cols)) {
        // 无可消除 → 自动洗牌
        const newBoard = reshuffleBoard(b);
        if (newBoard) {
          setBoard(newBoard);
          setSelected(null);
          setHintPair(null);
        } else {
          setGameOver("nomoves");
        }
      }
    },
    [config, reshuffleBoard],
  );

  const handlePress = useCallback(
    (r, c) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (!board || !config || !board[r][c] || gameOver) return;
      setHintPair(null);

      if (!selected) {
        setSelected({ r, c });
        return;
      }

      if (selected.r === r && selected.c === c) {
        setSelected(null);
        return;
      }

      if (
        canConnect(
          board,
          selected.r,
          selected.c,
          r,
          c,
          config.rows,
          config.cols,
        )
      ) {
        playSound();
        const newBoard = board.map((row) => [...row]);
        newBoard[selected.r][selected.c] = null;
        newBoard[r][c] = null;
        setBoard(newBoard);
        setScore((prev) => prev + 100);
        setSelected(null);
        setTimeout(() => checkGameOver(newBoard), 100);
      } else {
        setSelected({ r, c });
      }
    },
    [board, selected, gameOver, playSound, config, checkGameOver],
  );

  const handleHint = useCallback(() => {
    if (!board || !config || gameOver) return;
    if (score < 50) return;
    const pair = findHintPair(board, config.rows, config.cols);
    if (pair) {
      setScore((prev) => prev - 50);
      setHintPair(pair);
      setTimeout(() => setHintPair(null), 1500);
    }
  }, [board, config, gameOver, score]);

  const restart = useCallback(() => {
    setGameKey((prev) => prev + 1);
  }, []);

  const startGame = useCallback((diff) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDifficulty(diff);
    setGameKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTIES[requestedDifficulty || "easy"]
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || "easy");
  }, [requestedDifficulty, startGame]);

  const backToMenu = useCallback(() => {
    setGameOver(null);
    setHintPair(null);
    router.back();
  }, []);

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
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.menuTop}>
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          >
            <Text style={styles.backText}>{"← 返回"}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.menuContent}>
          <Text style={styles.menuEmoji}>{"🔗"}</Text>
          <Text style={styles.menuTitle}>连连看</Text>
          <Text style={styles.menuSubtitle}>选择难度</Text>
          {Object.entries(DIFFICULTIES).map(([key, diff]) => (
            <TouchableOpacity
              key={key}
              style={styles.diffBtn}
              onPress={() => startGame(key)}
              activeOpacity={0.7}
            >
              <Text style={styles.diffLabel}>{diff.label}</Text>
              <Text style={styles.diffDesc}>{diff.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  // ── Game screen ──
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={backToMenu}>
          <Text style={styles.backText}>{"← 返回"}</Text>
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text
            style={[styles.timerText, timeLeft <= 10 && styles.timerDanger]}
          >
            {formatTime(timeLeft)}
          </Text>
          <Text style={styles.scoreText}>得分：{score}</Text>
        </View>
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.smallBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={styles.smallBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.hintBtn, score < 50 && styles.hintBtnDisabled]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              handleHint();
            }}
            disabled={score < 50 || !!gameOver}
          >
            <Text style={styles.hintText}>{"💡"}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.restartBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              restart();
            }}
          >
            <Text style={styles.restartIcon}>{"↻"}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Board */}
      <View style={styles.boardWrap}>
        <View style={[styles.boardInner, { width: cellSize * config.cols }]}>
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
                    <TouchableOpacity
                      key={c}
                      onPress={() => handlePress(r, c)}
                      activeOpacity={0.7}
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
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
        </View>
      </View>

      {/* Game-over overlay */}
      {gameOver && (
        <GameOverOverlay
          result={gameOver}
          score={score}
          onRestart={restart}
          onBack={backToMenu}
        />
      )}

      {/* Help modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                点击两个相同图案的方块，如果它们之间能用不超过两个拐角的直线连接，即可消除。
                {"\n\n"}
                难度说明：{"\n"}
                {"  "}简单：6x6 棋盘，60秒{"\n"}
                {"  "}中等：6x8 棋盘，90秒{"\n"}
                {"  "}困难：8x10 棋盘，120秒{"\n\n"}
                得分规则：{"\n"}
                {"  "}消除一对 +100 分{"\n"}
                {"  "}使用提示 -50 分{"\n"}
                {"  "}通关时间奖励：剩余每秒 +10 分{"\n\n"}
                提示按钮（💡）会高亮显示一对可消除的方块（消耗50分）。在限定时间内消除所有方块即可通关！
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={styles.helpCloseBtn}
              onPress={() => setShowHelp(false)}
            >
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fdf6e3" },

  /* ── Menu ── */
  menuTop: {
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  menuContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  menuEmoji: { fontSize: 64, marginBottom: 12 },
  menuTitle: {
    fontSize: 32 * baseScale,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  menuSubtitle: {
    fontSize: 16 * baseScale,
    color: "#888",
    marginBottom: 32,
  },
  diffBtn: {
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    marginBottom: 12,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  diffLabel: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  diffDesc: { fontSize: 13, color: "#888" },

  /* ── Top bar ── */
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  topCenter: { alignItems: "center" },
  timerText: { fontSize: 18, fontWeight: "bold", color: "#333" },
  timerDanger: { color: "#ff4578" },
  scoreText: { fontSize: 16, fontWeight: "bold", color: "#ff4578" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  smallBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  smallBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  hintBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#e8e0cc",
    justifyContent: "center",
    alignItems: "center",
  },
  hintBtnDisabled: { opacity: 0.4 },
  hintText: { fontSize: 18 },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartIcon: { color: "#fff", fontSize: 20, fontWeight: "bold" },

  /* ── Board ── */
  boardWrap: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
  },
  boardInner: {
    alignSelf: "center",
  },
  row: { flexDirection: "row" },
  cell: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.8)",
    margin: 2,
    borderRadius: 8,
  },
  cellSelected: {
    backgroundColor: "rgba(66,165,245,0.3)",
    borderWidth: 2,
    borderColor: "#42a5f5",
  },
  cellHinted: {
    backgroundColor: "rgba(255,69,120,0.2)",
    borderWidth: 2,
    borderColor: "#ff4578",
  },
  emoji: {},

  /* ── Game-over overlay ── */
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
    marginBottom: 4,
  },
  overlaySubtitle: {
    fontSize: 14,
    color: "#888",
    marginBottom: 12,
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

  /* ── Help modal ── */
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
