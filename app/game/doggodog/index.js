import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import {
  PanResponder,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { DOGGODOG_SVG_ICONS } from "../../../components/doggodog/SvgIcons";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import {
  DOG_CONFIG,
  DOG_DIFFICULTY,
  getDogColor,
  getDogGlow,
} from "../../../constants/doggodog/config";
import { sharedStyles } from "../../../constants/gameStyles";
import { codeAudio } from "../../../utils/codeandcode/audio";
import { codeHaptics } from "../../../utils/codeandcode/haptics";
import { addGameReward } from "../../../utils/storage";

const EMPTY = -1;

const cloneGrid = (grid) => grid.map((row) => [...row]);
const inside = (r, c) =>
  r >= 0 && r < DOG_CONFIG.rows && c >= 0 && c < DOG_CONFIG.cols;

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function difficultyForLevel(level) {
  const diffIdx = Math.min(
    Math.floor((level - 1) / 3),
    DOG_DIFFICULTY.length - 1,
  );
  return DOG_DIFFICULTY[diffIdx];
}

function createGrid(level) {
  const diff = difficultyForLevel(level);
  const actualCount = Math.max(2, diff.typeCount);
  const totalPairs = DOG_CONFIG.total / 2;
  const basePairs = Math.floor(totalPairs / actualCount);
  let remaining = totalPairs - basePairs * actualCount;
  const bricks = [];

  for (let type = 0; type < actualCount; type += 1) {
    const pairs = basePairs + (type < remaining ? 1 : 0);
    for (let pair = 0; pair < pairs; pair += 1) {
      bricks.push(type, type);
    }
  }

  const pool = shuffle(bricks);
  const grid = [];
  let index = 0;
  for (let r = 0; r < DOG_CONFIG.rows; r += 1) {
    grid[r] = [];
    for (let c = 0; c < DOG_CONFIG.cols; c += 1) {
      grid[r][c] = pool[index++];
    }
  }
  return grid;
}

function canConnect(grid, r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return false;
  if (r1 === r2) {
    const lo = Math.min(c1, c2);
    const hi = Math.max(c1, c2);
    for (let c = lo + 1; c < hi; c += 1) {
      if (grid[r1][c] >= 0) return false;
    }
    return true;
  }
  if (c1 === c2) {
    const lo = Math.min(r1, r2);
    const hi = Math.max(r1, r2);
    for (let r = lo + 1; r < hi; r += 1) {
      if (grid[r][c1] >= 0) return false;
    }
    return true;
  }
  return false;
}

function findCandidates(grid, r, c) {
  const type = grid[r]?.[c];
  const result = [];
  if (type < 0) return result;

  for (let rr = 0; rr < DOG_CONFIG.rows; rr += 1) {
    for (let cc = 0; cc < DOG_CONFIG.cols; cc += 1) {
      if (rr === r && cc === c) continue;
      if (grid[rr][cc] === type && canConnect(grid, r, c, rr, cc)) {
        result.push({ r: rr, c: cc });
      }
    }
  }
  return result;
}

function findMatchForBrick(grid, r, c, type) {
  for (let rr = 0; rr < DOG_CONFIG.rows; rr += 1) {
    for (let cc = 0; cc < DOG_CONFIG.cols; cc += 1) {
      if (rr === r && cc === c) continue;
      if (grid[rr][cc] === type && canConnect(grid, r, c, rr, cc)) {
        return [
          { r, c },
          { r: rr, c: cc },
        ];
      }
    }
  }
  return null;
}

function findAnyRemovable(grid) {
  const byType = {};
  for (let r = 0; r < DOG_CONFIG.rows; r += 1) {
    for (let c = 0; c < DOG_CONFIG.cols; c += 1) {
      const type = grid[r][c];
      if (type >= 0) {
        if (!byType[type]) byType[type] = [];
        byType[type].push({ r, c });
      }
    }
  }

  for (const type in byType) {
    const list = byType[type];
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        if (canConnect(grid, list[i].r, list[i].c, list[j].r, list[j].c)) {
          return [list[i], list[j]];
        }
      }
    }
  }
  return null;
}

function findSlidableRemovable(grid) {
  const direct = findAnyRemovable(grid);
  if (direct) return { type: "direct", pair: direct };

  for (let r = 0; r < DOG_CONFIG.rows; r += 1) {
    for (let c = 0; c < DOG_CONFIG.cols; c += 1) {
      if (grid[r][c] < 0) continue;
      const brickType = grid[r][c];
      for (const [horizontal, dir] of [
        [true, 1],
        [true, -1],
        [false, 1],
        [false, -1],
      ]) {
        const chain = [{ r, c }];
        let nr = r + (horizontal ? 0 : dir);
        let nc = c + (horizontal ? dir : 0);
        while (inside(nr, nc) && grid[nr][nc] >= 0) {
          chain.push({ r: nr, c: nc });
          nr += horizontal ? 0 : dir;
          nc += horizontal ? dir : 0;
        }

        let maxSteps = 0;
        let tr = nr;
        let tc = nc;
        while (inside(tr, tc) && grid[tr][tc] < 0) {
          maxSteps += 1;
          tr += horizontal ? 0 : dir;
          tc += horizontal ? dir : 0;
        }

        for (let steps = 1; steps <= maxSteps; steps += 1) {
          const backup = cloneGrid(grid);
          const types = chain.map((p) => grid[p.r][p.c]);
          chain.forEach((p) => {
            grid[p.r][p.c] = EMPTY;
          });
          chain.forEach((p, i) => {
            grid[p.r + (horizontal ? 0 : dir * steps)][
              p.c + (horizontal ? dir * steps : 0)
            ] = types[i];
          });
          const movedR = r + (horizontal ? 0 : dir * steps);
          const movedC = c + (horizontal ? dir * steps : 0);
          const match = findMatchForBrick(grid, movedR, movedC, brickType);
          for (let rr = 0; rr < DOG_CONFIG.rows; rr += 1) grid[rr] = backup[rr];
          if (match) return { type: "slide", pair: match };
        }
      }
    }
  }
  return null;
}

function hasBricks(grid) {
  return grid.some((row) => row.some((type) => type >= 0));
}

function checkStatus(grid) {
  if (!hasBricks(grid)) return "won";
  if (!findSlidableRemovable(cloneGrid(grid))) return "lost";
  return "playing";
}

function makeInitialState(level = 1) {
  const grid = createGrid(level);
  return {
    grid,
    level,
    difficulty: difficultyForLevel(level),
    selected: null,
    candidates: [],
    hintPair: null,
    dragging: null,
    undoStack: [],
    redoStack: [],
    moves: 0,
    score: 0,
    status: "playing",
    message: "",
  };
}

function saveUndo(state) {
  return {
    ...state,
    undoStack: [...state.undoStack, cloneGrid(state.grid)],
    redoStack: [],
  };
}

function removePair(state, r1, c1, r2, c2) {
  const next = cloneGrid(state.grid);
  next[r1][c1] = EMPTY;
  next[r2][c2] = EMPTY;
  const status = checkStatus(next);
  return {
    ...saveUndo(state),
    grid: next,
    selected: null,
    candidates: [],
    hintPair: null,
    dragging: null,
    moves: state.moves + 1,
    score: state.score + 10,
    status,
    message:
      status === "won"
        ? "恭喜过关！"
        : status === "lost"
          ? "没有可消除的砖块了，游戏结束！"
          : "",
  };
}

function setupDragChain(grid, drag) {
  const { r, c, horizontal, dir } = drag;
  const chain = [{ r, c }];
  let nr = r;
  let nc = c;

  while (true) {
    nr += horizontal ? 0 : dir;
    nc += horizontal ? dir : 0;
    if (!inside(nr, nc)) break;
    if (grid[nr][nc] < 0) break;
    chain.push({ r: nr, c: nc });
  }

  let maxSteps = 0;
  while (inside(nr, nc) && grid[nr][nc] < 0) {
    maxSteps += 1;
    nr += horizontal ? 0 : dir;
    nc += horizontal ? dir : 0;
  }

  return { ...drag, chain, maxSteps };
}

function buildDragFromDelta(grid, r, c, dx, dy, step, lockedDrag = null) {
  if (grid[r]?.[c] < 0) return null;
  if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return null;

  const base =
    lockedDrag?.r === r && lockedDrag?.c === c
      ? setupDragChain(grid, {
          r,
          c,
          horizontal: lockedDrag.horizontal,
          dir: lockedDrag.dir,
        })
      : setupDragChain(grid, {
          r,
          c,
          horizontal: Math.abs(dx) >= Math.abs(dy),
          dir:
            Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : -1) : dy > 0 ? 1 : -1,
        });
  let offset = base.horizontal ? dx : dy;
  const maxPx = base.maxSteps * step;

  offset =
    base.dir > 0
      ? Math.max(0, Math.min(maxPx, offset))
      : Math.min(0, Math.max(-maxPx, offset));

  return { ...base, offset, steps: Math.round(offset / step) };
}

function reducer(state, action) {
  if (action.type === "restart") return makeInitialState(state.level);
  if (action.type === "next")
    return makeInitialState(Math.min(state.level + 1, DOG_CONFIG.maxLevel));
  if (action.type === "prev")
    return makeInitialState(Math.max(1, state.level - 1));

  if (action.type === "undo") {
    if (!state.undoStack.length) return state;
    const redoStack = [...state.redoStack, cloneGrid(state.grid)];
    const grid = state.undoStack[state.undoStack.length - 1];
    return {
      ...state,
      grid,
      selected: null,
      candidates: [],
      hintPair: null,
      dragging: null,
      undoStack: state.undoStack.slice(0, -1),
      redoStack,
      status: "playing",
      message: "",
    };
  }

  if (action.type === "redo") {
    if (!state.redoStack.length) return state;
    const undoStack = [...state.undoStack, cloneGrid(state.grid)];
    const grid = state.redoStack[state.redoStack.length - 1];
    return {
      ...state,
      grid,
      selected: null,
      candidates: [],
      hintPair: null,
      dragging: null,
      undoStack,
      redoStack: state.redoStack.slice(0, -1),
      status: checkStatus(grid),
      message: "",
    };
  }

  if (state.status !== "playing") return state;

  if (action.type === "hint") {
    const result = findSlidableRemovable(cloneGrid(state.grid));
    if (!result) {
      return { ...state, message: "没有可消除的砖块了！", status: "lost" };
    }
    return { ...state, selected: null, candidates: [], hintPair: result.pair };
  }

  if (action.type === "clearHint") {
    return { ...state, hintPair: null };
  }

  if (action.type === "click") {
    const { r, c } = action;
    if (state.grid[r]?.[c] < 0) return state;
    if (
      state.selected &&
      state.candidates.some((cd) => cd.r === r && cd.c === c)
    ) {
      return removePair(state, state.selected.r, state.selected.c, r, c);
    }
    if (state.selected && state.selected.r === r && state.selected.c === c) {
      return { ...state, selected: null, candidates: [], hintPair: null };
    }
    const candidates = findCandidates(state.grid, r, c);
    if (candidates.length === 1) {
      return removePair(state, r, c, candidates[0].r, candidates[0].c);
    }
    return { ...state, selected: { r, c }, candidates, hintPair: null };
  }

  if (action.type === "drag") {
    const { r, c, dx, dy, cell } = action;
    const drag = buildDragFromDelta(
      state.grid,
      r,
      c,
      dx,
      dy,
      cell,
      state.dragging,
    );
    if (!drag) return state;
    if (
      state.dragging?.r === drag.r &&
      state.dragging?.c === drag.c &&
      state.dragging.horizontal === drag.horizontal &&
      state.dragging.dir === drag.dir &&
      state.dragging.offset === drag.offset
    ) {
      return state;
    }
    return { ...state, dragging: drag, hintPair: null };
  }

  if (action.type === "release") {
    const drag =
      typeof action.dx === "number" && typeof action.dy === "number"
        ? buildDragFromDelta(
            state.grid,
            action.r,
            action.c,
            action.dx,
            action.dy,
            action.cell,
            state.dragging,
          ) || state.dragging
        : state.dragging;
    if (!drag) return state;
    if (!drag.steps) return { ...state, dragging: null };

    const backup = cloneGrid(state.grid);
    const grid = cloneGrid(state.grid);
    const types = drag.chain.map((p) => grid[p.r][p.c]);
    drag.chain.forEach((p) => {
      grid[p.r][p.c] = EMPTY;
    });
    const newPositions = drag.chain.map((p) => ({
      r: p.r + (drag.horizontal ? 0 : drag.steps),
      c: p.c + (drag.horizontal ? drag.steps : 0),
    }));
    newPositions.forEach((p, i) => {
      grid[p.r][p.c] = types[i];
    });

    const dragged = newPositions[0];
    const pair = findMatchForBrick(grid, dragged.r, dragged.c, types[0]);
    if (!pair) {
      return { ...state, grid: backup, dragging: null };
    }

    const movedState = {
      ...state,
      grid,
      dragging: null,
      selected: null,
      candidates: [],
      hintPair: null,
    };
    return removePair(movedState, pair[0].r, pair[0].c, pair[1].r, pair[1].c);
  }

  return state;
}

export default function DogGoDogGame() {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    makeInitialState(1),
  );
  const rewardGivenRef = useRef(false);
  const { width } = useWindowDimensions();
  const boardWidth = Math.min(width - 16, 420);
  const gap = boardWidth >= 330 ? 2 : 1;
  const pad = boardWidth >= 330 ? 4 : 2;
  const cell = Math.floor(
    (boardWidth - pad * 2 - (DOG_CONFIG.cols - 1) * gap) / DOG_CONFIG.cols,
  );
  const brick = cell - 4;
  const step = cell + gap;
  const realBoardWidth =
    pad * 2 + DOG_CONFIG.cols * cell + (DOG_CONFIG.cols - 1) * gap;
  const realBoardHeight =
    pad * 2 + DOG_CONFIG.rows * cell + (DOG_CONFIG.rows - 1) * gap;
  useEffect(() => {
    codeAudio.init();
    return () => codeAudio.dispose();
  }, []);

  // 发放奖励
  useEffect(() => {
    if (state.status === "playing") {
      rewardGivenRef.current = false;
      return;
    }
    if (rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const isWin = state.status === "won";
    const coins = isWin ? 10 : 5;
    const exp = isWin ? 10 : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [state.status]);

  useEffect(() => {
    if (!state.hintPair) return undefined;
    const timer = setTimeout(() => dispatch({ type: "clearHint" }), 3000);
    return () => clearTimeout(timer);
  }, [state.hintPair]);

  const activeCount = useMemo(
    () => state.grid.flat().filter((type) => type >= 0).length,
    [state.grid],
  );
  const draggingKeys = useMemo(
    () =>
      new Set(
        state.dragging?.chain.map((item) => `${item.r}-${item.c}`) ?? [],
      ),
    [state.dragging?.chain],
  );
  const candidateKeys = useMemo(
    () => new Set(state.candidates.map((item) => `${item.r}-${item.c}`)),
    [state.candidates],
  );
  const hintKeys = useMemo(
    () => new Set(state.hintPair?.map((item) => `${item.r}-${item.c}`) ?? []),
    [state.hintPair],
  );
  const handleFeedback = useCallback(() => {
    codeAudio.play("tap");
    codeHaptics.tap();
  }, []);

  return (
    <View style={sharedStyles.container}>
      <SafeAreaView style={styles.safe}>
        <GameHeader
          title="狗了个狗"
          onBack={() => router.back()}
          rightContent={
            <Pressable
              onPress={() => dispatch({ type: "restart" })}
              style={styles.iconButton}
            >
              <Ionicons name="refresh" size={20} color="#FDE68A" />
            </Pressable>
          }
        />
        <Text style={styles.subtitle}>
          关卡 {state.level} · 难度 {state.difficulty.name}
        </Text>

        <View style={styles.scoreRow}>
          <Stat label="剩余" value={activeCount} />
          <Stat label="得分" value={state.score} />
          <Stat label="步数" value={state.moves} />
        </View>

        <View
          style={[
            styles.board,
            { width: realBoardWidth, height: realBoardHeight, padding: pad },
          ]}
        >
          <StaticBoardCells cell={cell} pad={pad} step={step} />
          {state.grid.map((row, r) =>
            row.map((type, c) => {
              if (type < 0) return null;
              const key = `${r}-${c}`;
              const Icon = DOGGODOG_SVG_ICONS[type % DOGGODOG_SVG_ICONS.length];
              const dragging = draggingKeys.has(key);
              const selected =
                state.selected?.r === r && state.selected?.c === c;
              return (
                <Brick
                  key={`${r}-${c}-${type}`}
                  r={r}
                  c={c}
                  type={type}
                  step={step}
                  brick={brick}
                  left={pad + c * step + (cell - brick) / 2}
                  top={pad + r * step + (cell - brick) / 2}
                  translateX={
                    dragging && state.dragging?.horizontal
                      ? state.dragging.offset
                      : 0
                  }
                  translateY={
                    dragging && !state.dragging?.horizontal
                      ? state.dragging.offset
                      : 0
                  }
                  selected={selected}
                  candidate={candidateKeys.has(key)}
                  hint={hintKeys.has(key)}
                  dispatch={dispatch}
                  onFeedback={handleFeedback}
                  Icon={Icon}
                />
              );
            }),
          )}
        </View>

        <View style={styles.toolRow}>
          <Tool
            icon="play-skip-back"
            label="上一关"
            onPress={() => dispatch({ type: "prev" })}
            disabled={state.level <= 1}
          />
          <Tool
            icon="bulb"
            label="提示"
            onPress={() => dispatch({ type: "hint" })}
          />
          <Tool
            icon="play-skip-forward"
            label="下一关"
            onPress={() => dispatch({ type: "next" })}
          />
        </View>
        <View style={styles.toolRow}>
          <Tool
            icon="return-down-back"
            label="撤回"
            onPress={() => dispatch({ type: "undo" })}
            disabled={!state.undoStack.length}
          />
          <Tool
            icon="return-down-forward"
            label="取消撤回"
            onPress={() => dispatch({ type: "redo" })}
            disabled={!state.redoStack.length}
          />
        </View>

        <GameResultOverlay
          visible={state.status !== "playing"}
          onClose={() => dispatch({ type: "restart" })}
          result={state.status === "won" ? "win" : "lose"}
          title={
            state.message ||
            (state.status === "won" ? "恭喜过关！" : "游戏结束")
          }
          reward={{
            coins: state.status === "won" ? 10 : 5,
            exp: state.status === "won" ? 10 : 5,
          }}
          stats={[
            { label: "关卡", value: state.level },
            { label: "分数", value: state.score },
            { label: "步数", value: state.moves },
          ]}
          primaryLabel={state.status === "won" ? "下一关" : "重新开始"}
          onPrimaryPress={() =>
            dispatch({ type: state.status === "won" ? "next" : "restart" })
          }
          secondaryLabel="返回游戏库"
          onSecondaryPress={() => router.back()}
        />
      </SafeAreaView>
    </View>
  );
}

const StaticBoardCells = React.memo(function StaticBoardCells({
  cell,
  pad,
  step,
}) {
  return Array.from({ length: DOG_CONFIG.rows * DOG_CONFIG.cols }).map(
    (_, index) => (
      <View
        key={`cell-${index}`}
        style={[
          styles.cell,
          {
            width: cell,
            height: cell,
            left: pad + (index % DOG_CONFIG.cols) * step,
            top: pad + Math.floor(index / DOG_CONFIG.cols) * step,
          },
        ]}
      />
    ),
  );
});

const Brick = React.memo(function Brick({
  r,
  c,
  type,
  step,
  brick,
  left,
  top,
  translateX,
  translateY,
  selected,
  candidate,
  hint,
  dispatch,
  onFeedback,
  Icon,
}) {
  const moved = useRef(false);
  const dragFrame = useRef(null);
  const pendingDrag = useRef(null);

  useEffect(
    () => () => {
      if (dragFrame.current !== null) {
        cancelAnimationFrame(dragFrame.current);
      }
    },
    [],
  );

  const panResponder = useMemo(
    () => {
      const cancelQueuedDrag = () => {
        if (dragFrame.current !== null) {
          cancelAnimationFrame(dragFrame.current);
          dragFrame.current = null;
        }
        pendingDrag.current = null;
      };
      const queueDrag = (pan) => {
        pendingDrag.current = {
          type: "drag",
          r,
          c,
          dx: pan.dx,
          dy: pan.dy,
          cell: step,
        };
        if (dragFrame.current !== null) return;
        dragFrame.current = requestAnimationFrame(() => {
          dragFrame.current = null;
          const action = pendingDrag.current;
          pendingDrag.current = null;
          if (action) dispatch(action);
        });
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          cancelQueuedDrag();
          moved.current = false;
        },
        onPanResponderMove: (_, pan) => {
          if (Math.abs(pan.dx) >= 6 || Math.abs(pan.dy) >= 6) {
            moved.current = true;
            queueDrag(pan);
          }
        },
        onPanResponderRelease: (_, pan) => {
          cancelQueuedDrag();
          if (moved.current) {
            dispatch({
              type: "release",
              r,
              c,
              dx: pan.dx,
              dy: pan.dy,
              cell: step,
            });
          } else {
            dispatch({ type: "click", r, c });
          }
          onFeedback();
        },
        onPanResponderTerminate: (_, pan) => {
          cancelQueuedDrag();
          dispatch({
            type: "release",
            r,
            c,
            dx: pan.dx,
            dy: pan.dy,
            cell: step,
          });
        },
      });
    },
    [c, dispatch, onFeedback, r, step],
  );

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.brick,
        {
          width: brick,
          height: brick,
          left,
          top,
          transform: [{ translateX }, { translateY }],
          backgroundColor: getDogColor(type),
          shadowColor: hint
            ? "#FDE68A"
            : candidate
              ? "#2ecc71"
              : getDogGlow(type),
          shadowOpacity: hint || candidate || selected ? 0.9 : 0.45,
          shadowRadius: hint || candidate || selected ? 12 : 7,
          borderColor: selected
            ? "#fff"
            : candidate
              ? "#2ecc71"
              : hint
                ? "#FDE68A"
                : "rgba(255,255,255,0.18)",
        },
      ]}
    >
      <Icon
        size={Math.max(14, brick * 0.62)}
        color="#fff"
        accent={getDogGlow(type)}
      />
    </View>
  );
});

function Tool({ icon, label, onPress, disabled }) {
  return (
    <Pressable
      style={[styles.toolButton, disabled && styles.toolDisabled]}
      onPress={onPress}
      disabled={disabled}
    >
      <Ionicons
        name={icon}
        size={16}
        color={disabled ? "#64708f" : "#7DD3FC"}
      />
      <Text style={[styles.toolText, disabled && styles.toolTextDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingHorizontal: 8 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(7, 13, 37, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.2)",
  },
  headerCopy: { flex: 1, alignItems: "center" },
  title: { color: "#fff", fontSize: 24, fontWeight: "900" },
  subtitle: { color: "rgba(255,255,255,0.64)", fontSize: 12, marginTop: 3 },
  scoreRow: { flexDirection: "row", gap: 8, marginTop: 4, marginBottom: 8 },
  stat: {
    flex: 1,
    padding: 8,
    borderRadius: 12,
    backgroundColor: "rgba(7, 13, 37, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.16)",
  },
  statLabel: { color: "rgba(255,255,255,0.58)", fontSize: 11 },
  statValue: { color: "#fff", fontSize: 18, fontWeight: "900", marginTop: 2 },
  board: {
    alignSelf: "center",
    borderRadius: 10,
    backgroundColor: "#16213e",
    shadowColor: "#e94560",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    overflow: "hidden",
  },
  cell: {
    position: "absolute",
    backgroundColor: "#0f3460",
    borderRadius: 3,
  },
  brick: {
    position: "absolute",
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  toolRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  toolButton: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f3460",
    borderWidth: 1,
    borderColor: "rgba(160, 160, 192, 0.7)",
  },
  toolDisabled: { opacity: 0.4 },
  toolText: { color: "#dce6ff", fontSize: 12, fontWeight: "800" },
  toolTextDisabled: { color: "#64708f" },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  modalCard: {
    width: "100%",
    maxWidth: 320,
    padding: 20,
    borderRadius: 18,
    backgroundColor: "rgba(15,52,96,0.96)",
    borderWidth: 2,
    borderColor: "#e94560",
  },
  modalTitle: { fontSize: 24, fontWeight: "900", textAlign: "center" },
  winText: { color: "#FDE68A" },
  failText: { color: "#ff6b7d" },
  modalButton: {
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
    backgroundColor: "#e94560",
  },
  modalButtonText: { color: "#fff", fontSize: 15, fontWeight: "900" },
});
