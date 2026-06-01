import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const { width } = Dimensions.get("window");
const BTN = width >= 768 ? 72 : 56;
const PAD = 8;

const DIFFICULTY = {
  easy: {
    label: "简单",
    size: 9,
    hints: 5,
    generator: "dfs",
    desc: "9×9 迷宫 · 5次提示",
  },
  medium: {
    label: "中等",
    size: 15,
    hints: 3,
    generator: "prim",
    desc: "15×15 迷宫 · 分叉死胡同更多 · 3次提示",
  },
  hard: {
    label: "困难",
    size: 21,
    hints: 1,
    generator: "prim",
    desc: "21×21 迷宫 · 大量死胡同 · 1次提示",
  },
};

const DIRS = [
  [-1, 0, 0, 2],
  [0, 1, 1, 3],
  [1, 0, 2, 0],
  [0, -1, 3, 1],
];

function createCells(size) {
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      walls: [true, true, true, true],
      visited: false,
    })),
  );
}

function generateDfsMaze(size) {
  const cells = createCells(size);
  const stack = [];
  cells[0][0].visited = true;
  stack.push(cells[0][0]);

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbors = [];

    for (const [dr, dc, wi, owi] of DIRS) {
      const nr = current.y + dr;
      const nc = current.x + dc;
      if (
        nr >= 0 &&
        nr < size &&
        nc >= 0 &&
        nc < size &&
        !cells[nr][nc].visited
      ) {
        neighbors.push([cells[nr][nc], wi, owi]);
      }
    }

    if (neighbors.length > 0) {
      const [next, wi, owi] =
        neighbors[Math.floor(Math.random() * neighbors.length)];
      current.walls[wi] = false;
      next.walls[owi] = false;
      next.visited = true;
      stack.push(next);
    } else {
      stack.pop();
    }
  }

  return cells;
}

// 随机 Prim 会生成更密集的分叉和死胡同，适合中等/困难。
function generatePrimMaze(size) {
  const cells = createCells(size);
  const frontier = [];

  const addFrontier = (r, c) => {
    for (const [dr, dc, wi, owi] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (
        nr >= 0 &&
        nr < size &&
        nc >= 0 &&
        nc < size &&
        !cells[nr][nc].visited
      ) {
        frontier.push({ r: nr, c: nc, fromR: r, fromC: c, wi, owi });
      }
    }
  };

  cells[0][0].visited = true;
  addFrontier(0, 0);

  while (frontier.length > 0) {
    const index = Math.floor(Math.random() * frontier.length);
    const item = frontier.splice(index, 1)[0];
    const cell = cells[item.r][item.c];

    if (cell.visited) continue;

    cell.visited = true;
    cells[item.fromR][item.fromC].walls[item.wi] = false;
    cell.walls[item.owi] = false;
    addFrontier(item.r, item.c);
  }

  return cells;
}

function generateMaze(size, generator = "dfs") {
  return generator === "prim" ? generatePrimMaze(size) : generateDfsMaze(size);
}

// ─── Pathfinding ──────────────────────────────────────────────────

function heuristic(r1, c1, r2, c2) {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
}

function aStarPath(cells, sr, sc, er, ec, size) {
  const open = [{ r: sr, c: sc, g: 0, f: heuristic(sr, sc, er, ec) }];
  const closed = new Set();
  const gScore = Array.from({ length: size }, () => Array(size).fill(Infinity));
  const prev = Array.from({ length: size }, () => Array(size).fill(null));
  gScore[sr][sc] = 0;

  const dirs = [
    [-1, 0, 0],
    [0, 1, 1],
    [1, 0, 2],
    [0, -1, 3],
  ];

  while (open.length > 0) {
    open.sort((a, b) => b.f - a.f);
    const { r, c, g } = open.pop();

    if (r === er && c === ec) {
      const path = [];
      let cr = er;
      let cc = ec;
      while (cr !== sr || cc !== sc) {
        path.push([cr, cc]);
        [cr, cc] = prev[cr][cc];
      }
      path.push([sr, sc]);
      return path.reverse();
    }

    const key = `${r},${c}`;
    if (closed.has(key)) continue;
    closed.add(key);

    for (const [dr, dc, wi] of dirs) {
      if (cells[r][c].walls[wi]) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;

      const ng = g + 1;
      if (ng < gScore[nr][nc]) {
        gScore[nr][nc] = ng;
        prev[nr][nc] = [r, c];
        open.push({
          r: nr,
          c: nc,
          g: ng,
          f: ng + heuristic(nr, nc, er, ec),
        });
      }
    }
  }

  return null;
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const MazeWalls = memo(function MazeWalls({
  maze,
  size,
  tile,
  wallThick,
  hintPathSet,
}) {
  if (!maze) return null;

  return Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => {
      const cell = maze[r][c];
      const isExit = r === size - 1 && c === size - 1;
      const onHint = hintPathSet.has(`${r},${c}`);

      return (
        <View
          key={`${r}-${c}`}
          style={[
            st.cell,
            {
              top: r * tile + wallThick,
              left: c * tile + wallThick,
              width: tile,
              height: tile,
            },
            onHint && st.hintCell,
            isExit && st.exitCell,
          ]}
        >
          {cell.walls[0] && (
            <View style={[st.wallH, { top: 0, height: wallThick }]} />
          )}
          {cell.walls[1] && (
            <View style={[st.wallV, { right: 0, width: wallThick }]} />
          )}
          {cell.walls[2] && (
            <View style={[st.wallH, { bottom: 0, height: wallThick }]} />
          )}
          {cell.walls[3] && (
            <View style={[st.wallV, { left: 0, width: wallThick }]} />
          )}
          {isExit && (
            <Text style={[st.exitIcon, { fontSize: tile * 0.5 }]}>🏁</Text>
          )}
        </View>
      );
    }),
  );
});

function PlayerLayer({ playerPos, tile, wallThick }) {
  const [r, c] = playerPos;
  const dotSize = tile * 0.5;

  return (
    <View
      pointerEvents="none"
      style={[
        st.playerLayer,
        {
          top: r * tile + wallThick,
          left: c * tile + wallThick,
          width: tile,
          height: tile,
        },
      ]}
    >
      <View
        style={[
          st.playerDot,
          {
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
          },
        ]}
      />
    </View>
  );
}

// ─── Game Component ───────────────────────────────────────────────

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = DIFFICULTY[requestedDifficulty]
    ? requestedDifficulty
    : "easy";
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [maze, setMaze] = useState(null);
  const [playerPos, setPlayerPos] = useState([0, 0]);
  const [time, setTime] = useState(0);
  const [steps, setSteps] = useState(0);
  const [won, setWon] = useState(false);
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const rewardGivenRef = useRef(false);
  const timerRef = useRef(null);
  const launchHandledRef = useRef(false);
  const posRef = useRef([0, 0]);
  const wonRef = useRef(false);
  const swipeRef = useRef(null);

  const size = difficulty ? DIFFICULTY[difficulty].size : 0;
  const tile = size > 0 ? Math.floor((width - PAD * 2 - 4) / size) : 0;
  const wallThick = Math.max(1, Math.floor(tile * 0.08));

  useEffect(() => {
    if (!won || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward({ coins: 10, exp: 10 }).catch(() => {});
  }, [won]);

  const initGame = useCallback((diff) => {
    rewardGivenRef.current = false;
    const config = DIFFICULTY[diff];
    const newMaze = generateMaze(config.size, config.generator);

    setMaze(newMaze);
    setPlayerPos([0, 0]);
    posRef.current = [0, 0];
    setTime(0);
    setSteps(0);
    setWon(false);
    wonRef.current = false;
    setShowResultOverlay(false);
    setShowHint(false);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (!wonRef.current) setTime((t) => t + 1);
    }, 1000);
  }, []);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !initialDifficulty ||
      !DIFFICULTY[initialDifficulty]
    ) {
      return;
    }
    launchHandledRef.current = true;
    setDifficulty(initialDifficulty);
    initGame(initialDifficulty);
  }, [initialDifficulty, initGame]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    posRef.current = playerPos;
  }, [playerPos]);

  const hintPathSet = useMemo(() => {
    if (!showHint || !maze || won) return new Set();
    const [pr, pc] = playerPos;
    const end = size - 1;
    const path = aStarPath(maze, pr, pc, end, end, size);
    if (!path) return new Set();
    return new Set(path.map(([r, c]) => `${r},${c}`));
  }, [showHint, maze, playerPos, won, size]);

  const canMove = useCallback(
    (r, c, dr, dc) => {
      if (!maze) return false;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return false;
      if (dr === -1 && maze[r][c].walls[0]) return false;
      if (dr === 1 && maze[r][c].walls[2]) return false;
      if (dc === -1 && maze[r][c].walls[3]) return false;
      if (dc === 1 && maze[r][c].walls[1]) return false;
      return true;
    },
    [maze, size],
  );

  const move = useCallback(
    (dr, dc) => {
      if (wonRef.current || !maze) return;
      if (dr === 0 && dc === 0) return;
      if (dr !== 0 && dc !== 0) return;

      const [pr, pc] = posRef.current;
      if (!canMove(pr, pc, dr, dc)) return;

      const nr = pr + dr;
      const nc = pc + dc;
      posRef.current = [nr, nc];
      setPlayerPos([nr, nc]);
      setSteps((s) => s + 1);
      setShowHint(false);

      if (nr === size - 1 && nc === size - 1) {
        setWon(true);
        wonRef.current = true;
        setShowHint(false);
        setShowResultOverlay(true);
        if (timerRef.current) clearInterval(timerRef.current);
      }
    },
    [maze, canMove, size],
  );

  const moveRef = useRef(move);
  moveRef.current = move;

  const goBack = useCallback(() => {
    setMaze(null);
    if (timerRef.current) clearInterval(timerRef.current);
    router.back();
  }, []);

  if (!difficulty) {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader title="迷宫闯关" onBack={() => router.back()} />
        <View style={st.diffContainer}>
          <Text style={st.diffTitle}>选择难度</Text>
          {Object.entries(DIFFICULTY).map(([key, val]) => (
            <TouchableOpacity
              key={key}
              style={st.diffBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setDifficulty(key);
                initGame(key);
              }}
            >
              <Text style={st.diffLabel}>{val.label}</Text>
              <Text style={st.diffDesc}>{val.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader
        title={`迷宫 · ${DIFFICULTY[difficulty].label}`}
        onBack={goBack}
        rightContent={
          <View style={st.topActions}>
            <TouchableOpacity
              style={st.restartBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                initGame(difficulty);
              }}
            >
              <Text style={st.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={st.infoRow}>
        <Text style={st.infoText}>⏱ {formatTime(time)}</Text>
        <Text style={st.infoText}>👣 {steps}步</Text>
        {showHint && (
          <Text style={[st.infoText, st.hintingText]}>💡 提示中</Text>
        )}
      </View>

      <View style={st.boardWrap}>
        <View
          style={[
            st.board,
            {
              width: tile * size + wallThick * 2,
              height: tile * size + wallThick * 2,
              borderWidth: wallThick * 2,
            },
          ]}
          onTouchStart={(e) => {
            const t = e.nativeEvent.touches?.[0];
            if (t) swipeRef.current = { x: t.pageX, y: t.pageY };
          }}
          onTouchEnd={(e) => {
            if (!swipeRef.current) return;
            const t = e.nativeEvent.changedTouches?.[0];
            if (!t) {
              swipeRef.current = null;
              return;
            }
            const dx = t.pageX - swipeRef.current.x;
            const dy = t.pageY - swipeRef.current.y;
            const absDx = Math.abs(dx);
            const absDy = Math.abs(dy);
            if (Math.max(absDx, absDy) > 15) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (absDx > absDy) {
                moveRef.current(0, dx > 0 ? 1 : -1);
              } else {
                moveRef.current(dy > 0 ? 1 : -1, 0);
              }
            }
            swipeRef.current = null;
          }}
        >
          <MazeWalls
            maze={maze}
            size={size}
            tile={tile}
            wallThick={wallThick}
            hintPathSet={hintPathSet}
          />
          {maze && (
            <PlayerLayer
              playerPos={playerPos}
              tile={tile}
              wallThick={wallThick}
            />
          )}
        </View>
      </View>

      <View style={st.controls}>
        <View style={st.drow}>
          <View style={{ width: BTN }} />
          <TouchableOpacity
            style={[
              st.dirBtn,
              { width: BTN, height: BTN, borderRadius: BTN / 4 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              move(-1, 0);
            }}
          >
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▲</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
        </View>
        <View style={st.drow}>
          <TouchableOpacity
            style={[
              st.dirBtn,
              { width: BTN, height: BTN, borderRadius: BTN / 4 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              move(0, -1);
            }}
          >
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>◀</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
          <TouchableOpacity
            style={[
              st.dirBtn,
              { width: BTN, height: BTN, borderRadius: BTN / 4 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              move(0, 1);
            }}
          >
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▶</Text>
          </TouchableOpacity>
        </View>
        <View style={st.drow}>
          <View style={{ width: BTN }} />
          <TouchableOpacity
            style={[
              st.dirBtn,
              { width: BTN, height: BTN, borderRadius: BTN / 4 },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              move(1, 0);
            }}
          >
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▼</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
        </View>
      </View>

      <GameResultOverlay
        visible={showResultOverlay}
        onClose={() => setShowResultOverlay(false)}
        result="win"
        title="成功逃出迷宫！"
        reward={{ coins: 10, exp: 10 }}
        stats={[
          { label: "用时", value: formatTime(time) },
          { label: "步数", value: `${steps}步` },
        ]}
        primaryLabel="再来一局"
        onPrimaryPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          initGame(difficulty);
        }}
        secondaryLabel="返回列表"
        onSecondaryPress={goBack}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,

  topActions: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },

  hintBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "rgba(234, 179, 8, 0.15)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(234, 179, 8, 0.4)",
  },
  hintBtnOff: { opacity: 0.45 },
  hintBtnText: { fontSize: 14, fontWeight: "700", color: "#facc15" },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,

  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 6,
  },
  infoText: sharedStyles.infoText,
  hintingText: { color: "#facc15" },

  boardWrap: { alignItems: "center", marginTop: 4 },
  board: {
    position: "relative",
    borderColor: "#8b9abe",
    backgroundColor: "rgba(13, 15, 33, 0.92)",
  },

  cell: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  hintCell: {
    backgroundColor: "rgba(250, 204, 21, 0.25)",
  },
  exitCell: {
    backgroundColor: "rgba(34, 197, 94, 0.18)",
  },

  wallH: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: "#8b9abe",
  },
  wallV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: "#8b9abe",
  },

  playerLayer: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(57, 231, 255, 0.12)",
    zIndex: 10,
  },
  playerDot: {
    backgroundColor: "#f44336",
    borderWidth: 1.5,
    borderColor: "#b71c1c",
  },
  exitIcon: {
    zIndex: 5,
  },

  controls: { alignItems: "center", marginTop: 10 },
  drow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
    marginBottom: 4,
  },
  dirBtn: {
    backgroundColor: COLORS.card,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dirText: { color: "#fff" },

  diffContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    gap: 16,
  },
  diffTitle: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 24,
  },
  diffBtn: {
    width: "100%",
    backgroundColor: COLORS.cardAlt,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  diffLabel: {
    fontSize: 22,
    fontWeight: "700",
    color: "#fff",
    marginBottom: 4,
  },
  diffDesc: { fontSize: 14, color: "#d7def6", textAlign: "center" },
});
