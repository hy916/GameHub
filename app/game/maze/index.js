import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
const BTN = width >= 768 ? 72 : 56;
const PAD = 8;

const DIFFICULTY = {
  easy: { label: "简单", size: 9, hints: 5, desc: "9×9 迷宫 · 5次提示" },
  medium: { label: "中等", size: 15, hints: 3, desc: "15×15 迷宫 · 3次提示" },
  hard: { label: "困难", size: 21, hints: 1, desc: "21×21 迷宫 · 1次提示" },
};

// ─── Maze Generation (DFS - iterative) ────────────────────────────
// Each cell: { x, y, walls: [top, right, bottom, left], visited }

function generateMaze(size) {
  const cells = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({
      x,
      y,
      walls: [true, true, true, true],
      visited: false,
    })),
  );

  const stack = [];
  cells[0][0].visited = true;
  stack.push(cells[0][0]);

  // [dr, dc, wallToRemove, oppositeWallToRemove]
  const dirs = [
    [-1, 0, 0, 2], // up:    remove top wall of current, bottom wall of neighbor
    [0, 1, 1, 3], // right: remove right wall of current, left wall of neighbor
    [1, 0, 2, 0], // down:  remove bottom wall of current, top wall of neighbor
    [0, -1, 3, 1], // left:  remove left wall of current, right wall of neighbor
  ];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const neighbors = [];

    for (const [dr, dc, wi, owi] of dirs) {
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

  // [dr, dc, wallIndex]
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
  const [showHint, setShowHint] = useState(false);
  const [hintsLeft, setHintsLeft] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const timerRef = useRef(null);
  const launchHandledRef = useRef(false);
  const posRef = useRef([0, 0]);
  const wonRef = useRef(false);

  const size = difficulty ? DIFFICULTY[difficulty].size : 0;
  const TILE = size > 0 ? Math.floor((width - PAD * 2 - 4) / size) : 0;
  const wallThick = Math.max(1, Math.floor(TILE * 0.08));

  const initGame = useCallback((diff) => {
    const s = DIFFICULTY[diff].size;
    const newMaze = generateMaze(s);
    setMaze(newMaze);
    setPlayerPos([0, 0]);
    posRef.current = [0, 0];
    setTime(0);
    setSteps(0);
    setWon(false);
    wonRef.current = false;
    setShowHint(false);
    setHintsLeft(DIFFICULTY[diff].hints);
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

  // A* hint path
  const hintPathSet = useMemo(() => {
    if (!showHint || !maze || won) return new Set();
    const [pr, pc] = playerPos;
    const end = size - 1;
    const path = aStarPath(maze, pr, pc, end, end, size);
    if (!path) return new Set();
    return new Set(path.map(([r, c]) => `${r},${c}`));
  }, [showHint, maze, playerPos, won, size]);

  // Collision detection using wall data
  const canMove = useCallback(
    (r, c, dr, dc) => {
      if (!maze) return false;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return false;
      if (dr === -1 && maze[r][c].walls[0]) return false; // top wall
      if (dr === 1 && maze[r][c].walls[2]) return false; // bottom wall
      if (dc === -1 && maze[r][c].walls[3]) return false; // left wall
      if (dc === 1 && maze[r][c].walls[1]) return false; // right wall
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
        if (timerRef.current) clearInterval(timerRef.current);
      }
    },
    [maze, canMove, size],
  );

  const moveRef = useRef(move);
  moveRef.current = move;

  const swipeRef = useRef(null);

  const handleHint = () => {
    if (hintsLeft <= 0 || won || showHint) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowHint(true);
    setHintsLeft((h) => h - 1);
  };

  const formatTime = (t) => {
    const m = Math.floor(t / 60);
    const s = t % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const goBack = () => {
    setMaze(null);
    if (timerRef.current) clearInterval(timerRef.current);
    router.back();
  };

  // ── Difficulty Selection ───────────────────────────────────

  if (!difficulty) {
    return (
      <SafeAreaView style={st.container} edges={["top"]}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>迷宫闯关</Text>
          <View style={{ width: 36 }} />
        </View>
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

  // ── Game View ──────────────────────────────────────────────

  return (
    <SafeAreaView style={st.container} edges={["top"]}>
      {/* Top bar */}
      <View style={st.topBar}>
        <TouchableOpacity onPress={goBack}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>迷宫 · {DIFFICULTY[difficulty].label}</Text>
        <View style={st.topActions}>
          <TouchableOpacity
            style={[st.hintBtn, (hintsLeft <= 0 || showHint) && st.hintBtnOff]}
            onPress={handleHint}
          >
            <Text style={st.hintText}>💡{hintsLeft}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={st.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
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
      </View>

      {/* Info bar */}
      <View style={st.infoRow}>
        <Text style={st.infoText}>⏱ {formatTime(time)}</Text>
        <Text style={st.infoText}>👣 {steps}步</Text>
        {showHint && (
          <Text style={[st.infoText, { color: "#e65100" }]}>💡 提示中</Text>
        )}
      </View>

      {/* Maze board */}
      <View style={st.boardWrap}>
        <View
          style={[
            st.board,
            {
              width: TILE * size + wallThick * 2,
              height: TILE * size + wallThick * 2,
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
          {maze &&
            Array.from({ length: size }, (_, r) =>
              Array.from({ length: size }, (_, c) => {
                const cell = maze[r][c];
                const isPlayer = r === playerPos[0] && c === playerPos[1];
                const isExit = r === size - 1 && c === size - 1;
                const onHint = hintPathSet.has(`${r},${c}`) && !isPlayer;

                return (
                  <View
                    key={`${r}-${c}`}
                    style={[
                      st.cell,
                      {
                        top: r * TILE + wallThick,
                        left: c * TILE + wallThick,
                        width: TILE,
                        height: TILE,
                      },
                      onHint && st.hintCell,
                      isExit && !isPlayer && st.exitCell,
                      isPlayer && st.playerCell,
                    ]}
                  >
                    {/* Wall line on each existing wall */}
                    {cell.walls[0] && (
                      <View style={[st.wallH, { top: 0, height: wallThick }]} />
                    )}
                    {cell.walls[1] && (
                      <View
                        style={[st.wallV, { right: 0, width: wallThick }]}
                      />
                    )}
                    {cell.walls[2] && (
                      <View
                        style={[st.wallH, { bottom: 0, height: wallThick }]}
                      />
                    )}
                    {cell.walls[3] && (
                      <View style={[st.wallV, { left: 0, width: wallThick }]} />
                    )}

                    {/* Player dot */}
                    {isPlayer && (
                      <View
                        style={[
                          st.playerDot,
                          {
                            width: TILE * 0.5,
                            height: TILE * 0.5,
                            borderRadius: TILE * 0.25,
                          },
                        ]}
                      />
                    )}

                    {/* Exit flag */}
                    {isExit && !isPlayer && (
                      <Text style={[st.exitIcon, { fontSize: TILE * 0.5 }]}>
                        🏁
                      </Text>
                    )}
                  </View>
                );
              }),
            )}
        </View>
      </View>

      {/* D-pad */}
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

      {/* Win overlay */}
      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>成功逃出迷宫！</Text>
            <Text style={st.overlaySubtitle}>
              ⏱ {formatTime(time)} | 👣 {steps}步
            </Text>
            <TouchableOpacity
              style={st.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                initGame(difficulty);
              }}
            >
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={goBack}>
              <Text style={st.overlayBackText}>返回列表</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Help modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>
                迷宫采用
                DFS（深度优先搜索）算法随机生成，每次迷宫唯一且必定可解。
                {"\n\n"}
                操控方式：滑动屏幕或点击方向键控制红点移动，黑线为墙壁不可穿越。
                {"\n\n"}
                从左上角起点出发，到达右下角终点即为胜利。
                {"\n\n"}
                💡 提示功能使用 A*
                寻路算法计算最短路径，高亮路线持续到下一步移动。
                {"\n\n"}
                难度选择：
                {"\n"} · 简单： 9×9 迷宫， 5次提示
                {"\n"} · 中等：15×15 迷宫， 3次提示
                {"\n"} · 困难：21×21 迷宫， 1次提示
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={st.helpCloseBtn}
              onPress={() => setShowHelp(false)}
            >
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fdf6e3" },

  // Top bar
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  topActions: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#333" },

  // Hint & action buttons
  hintBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "#fff3e0",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#ffcc80",
  },
  hintBtnOff: { opacity: 0.45 },
  hintText: { fontSize: 14, fontWeight: "700", color: "#e65100" },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },

  // Info bar
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 6,
  },
  infoText: { fontSize: 15, fontWeight: "600", color: "#555" },

  // Board
  boardWrap: { alignItems: "center", marginTop: 4 },
  board: {
    position: "relative",
    borderColor: "#4e342e",
    backgroundColor: "#faf8f0",
  },

  // Cells
  cell: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  hintCell: {
    backgroundColor: "rgba(255, 183, 77, 0.35)",
  },
  exitCell: {
    backgroundColor: "#c8e6c9",
  },
  playerCell: {
    backgroundColor: "#e3f2fd",
  },

  // Wall lines
  wallH: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: "#4e342e",
  },
  wallV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: "#4e342e",
  },

  // Player & exit markers
  playerDot: {
    backgroundColor: "#f44336",
    borderWidth: 1.5,
    borderColor: "#b71c1c",
    zIndex: 10,
  },
  exitIcon: {
    zIndex: 5,
  },

  // D-pad
  controls: { alignItems: "center", marginTop: 10 },
  drow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
    marginBottom: 4,
  },
  dirBtn: {
    backgroundColor: "#e8e0cc",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ccc",
  },
  dirText: { color: "#333" },

  // Difficulty selection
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
    color: "#333",
    marginBottom: 24,
  },
  diffBtn: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    borderWidth: 2,
    borderColor: "#ddd",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  diffLabel: {
    fontSize: 22,
    fontWeight: "700",
    color: "#333",
    marginBottom: 4,
  },
  diffDesc: { fontSize: 14, color: "#888" },

  // Win overlay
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
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  overlaySubtitle: { fontSize: 16, color: "#666", marginBottom: 16 },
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

  // Help modal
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
    width: isTablet ? 500 : undefined,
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
