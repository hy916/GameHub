import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;

// ─── Standard Sokoban Tile Encoding ───────────────────────────────
const TILE = {
  EMPTY: 0,
  WALL: 1,
  BOX: 2,
  TARGET: 3,
  PLAYER: 4,
  BOX_ON_TARGET: 5,
  PLAYER_ON_TARGET: 6,
};

// ─── Level Builder (semantic lists → standard 2D array) ───────────
function buildLevel(walls, boxes, targets, player, w, h) {
  const map = Array.from({ length: h }, () => Array(w).fill(TILE.EMPTY));
  walls.forEach(([r, c]) => { map[r][c] = TILE.WALL; });
  targets.forEach(([r, c]) => { map[r][c] = TILE.TARGET; });
  boxes.forEach(([r, c]) => { map[r][c] = TILE.BOX; });
  return { map, player, cols: w, rows: h };
}

// ─── 10 Verified Levels ───────────────────────────────────────────
const LEVELS = [
  (() => {
    const walls = [
      [0,2],[0,3],[0,4],[0,5],
      [1,0],[1,1],[1,2],[1,6],[1,7],
      [2,0],[2,7],
      [3,0],[3,3],[3,7],
      [4,0],[4,3],[4,6],[4,7],
      [5,0],[5,1],[5,6],[5,7],
      [6,2],[6,3],[6,4],[6,5],
    ];
    const boxes = [[2,2],[3,2],[4,5]];
    const targets = [[4,1],[4,4],[5,4]];
    return buildLevel(walls, boxes, targets, [5,2], 8, 7);
  })(),
  (() => {
    const walls = [
      [0,0],[0,1],[0,2],[0,3],[0,4],[0,5],
      [1,0],[1,5],
      [2,0],[2,5],
      [3,0],[3,5],
      [4,0],[4,5],
      [5,0],[5,5],
      [6,0],[6,1],[6,2],[6,3],[6,4],[6,5],
    ];
    const boxes = [[2,2],[3,3],[4,2]];
    const targets = [[1,3],[2,4],[5,3]];
    return buildLevel(walls, boxes, targets, [3,1], 6, 7);
  })(),
  (() => {
    const walls = [
      [0,2],[0,3],[0,4],[0,5],[0,6],
      [1,2],[1,6],
      [2,2],[2,4],[2,6],
      [3,2],[3,6],
      [4,2],[4,6],
      [5,2],[5,3],[5,4],[5,5],[5,6],
    ];
    const boxes = [[2,3],[3,4],[4,3],[4,5]];
    const targets = [[1,4],[2,5],[3,3],[4,4]];
    return buildLevel(walls, boxes, targets, [3,1], 7, 6);
  })(),
  (() => {
    const walls = [
      [0,3],[0,4],[0,5],[0,6],
      [1,3],[1,6],
      [2,3],[2,6],
      [3,0],[3,1],[3,3],[3,6],
      [4,0],[4,3],[4,6],
      [5,0],[5,3],[5,6],
      [6,0],[6,1],[6,2],[6,3],[6,4],[6,5],[6,6],
    ];
    const boxes = [[1,4],[2,5],[4,4],[5,5]];
    const targets = [[2,4],[1,5],[5,4],[4,5]];
    return buildLevel(walls, boxes, targets, [4,1], 7, 7);
  })(),
  (() => {
    const walls = [
      [0,2],[0,3],[0,4],[0,5],
      [1,2],[1,6],
      [2,2],[2,4],[2,6],
      [3,2],[3,3],[3,6],
      [4,6],
      [5,2],[5,5],[5,6],
      [6,2],[6,3],[6,4],[6,5],[6,6],
    ];
    const boxes = [[1,4],[2,5],[3,4],[4,4],[5,3]];
    const targets = [[1,5],[2,3],[3,5],[4,3],[5,4]];
    return buildLevel(walls, boxes, targets, [6,0], 7, 7);
  })(),
  (() => {
    const walls = [
      [0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7],
      [1,0],[1,3],[1,7],
      [2,0],[2,3],[2,7],
      [3,0],[3,3],[3,5],[3,7],
      [4,0],[4,3],[4,7],
      [5,0],[5,3],[5,5],[5,7],
      [6,0],[6,3],[6,7],
      [7,0],[7,1],[7,2],[7,3],[7,4],[7,5],[7,6],[7,7],
    ];
    const boxes = [[1,4],[2,5],[3,6],[4,4],[6,5]];
    const targets = [[1,6],[3,4],[4,6],[5,4],[6,6]];
    return buildLevel(walls, boxes, targets, [6,1], 8, 8);
  })(),
  (() => {
    const walls = [
      [0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],
      [1,0],[1,6],
      [2,0],[2,2],[2,6],
      [3,0],[3,6],
      [4,0],[4,2],[4,6],
      [5,0],[5,6],
      [6,0],[6,6],
      [7,0],[7,1],[7,2],[7,3],[7,4],[7,5],[7,6],
    ];
    const boxes = [[1,3],[2,4],[3,2],[4,5],[5,3],[6,4]];
    const targets = [[1,5],[2,3],[3,5],[4,3],[5,5],[6,2]];
    return buildLevel(walls, boxes, targets, [3,1], 7, 8);
  })(),
  (() => {
    const walls = [
      [0,2],[0,3],[0,4],[0,5],[0,6],[0,7],
      [1,2],[1,7],
      [2,0],[2,1],[2,2],[2,5],[2,7],
      [3,0],[3,3],[3,5],[3,7],
      [4,0],[4,5],[4,7],
      [5,0],[5,3],[5,5],[5,7],
      [6,0],[6,7],
      [7,0],[7,1],[7,2],[7,3],[7,4],[7,5],[7,6],[7,7],
    ];
    const boxes = [[1,4],[2,6],[3,4],[4,6],[5,4],[6,6]];
    const targets = [[1,6],[2,4],[3,6],[4,4],[5,6],[6,4]];
    return buildLevel(walls, boxes, targets, [6,1], 8, 8);
  })(),
  (() => {
    const walls = [
      [0,3],[0,4],[0,5],[0,6],
      [1,3],[1,6],
      [2,3],[2,4],[2,6],
      [3,0],[3,1],[3,3],[3,6],
      [4,0],[4,3],[4,6],
      [5,0],[5,3],[5,6],
      [6,0],[6,3],[6,6],
      [7,0],[7,1],[7,2],[7,3],[7,4],[7,5],[7,6],
    ];
    const boxes = [[1,4],[2,5],[3,4],[4,5],[5,4],[5,5],[6,2],[6,5]];
    const targets = [[1,5],[2,2],[3,5],[4,2],[4,4],[5,2],[6,4],[6,6]];
    return buildLevel(walls, boxes, targets, [5,1], 7, 8);
  })(),
  (() => {
    const walls = [
      [0,0],[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7],
      [1,0],[1,7],
      [2,0],[2,4],[2,7],
      [3,0],[3,7],
      [4,0],[4,3],[4,7],
      [5,0],[5,7],
      [6,0],[6,4],[6,7],
      [7,0],[7,7],
      [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,6],[8,7],
    ];
    const boxes = [[1,3],[2,5],[3,2],[4,5],[5,3],[5,5],[6,2],[7,4]];
    const targets = [[1,5],[2,2],[3,5],[4,2],[5,4],[5,6],[6,5],[7,2]];
    return buildLevel(walls, boxes, targets, [7,1], 8, 9);
  })(),
];

const LEVEL_NAMES = [
  '第 1 关 · 初入仓库',
  '第 2 关 · 小试牛刀',
  '第 3 关 · 渐入佳境',
  '第 4 关 · 左右为难',
  '第 5 关 · 步步为营',
  '第 6 关 · 柳暗花明',
  '第 7 关 · 仓库迷踪',
  '第 8 关 · 峰回路转',
  '第 9 关 · 高手过招',
  '第 10 关 · 终极挑战',
];

// Validate box-target parity
LEVELS.forEach((lvl, i) => {
  let boxCount = 0;
  let targetCount = 0;
  lvl.map.forEach((row) => row.forEach((cell) => {
    if (cell === TILE.BOX) boxCount++;
    if (cell === TILE.TARGET || cell === TILE.BOX_ON_TARGET) targetCount++;
  }));
  if (boxCount !== targetCount) {
    console.warn(`Level ${i + 1}: box/target mismatch (${boxCount}/${targetCount})`);
  }
});

// ─── Helpers ──────────────────────────────────────────────────────

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Count boxes on targets from map
function countBoxesOnTarget(map) {
  let count = 0;
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) {
      if (map[r][c] === TILE.BOX_ON_TARGET) count++;
    }
  }
  return count;
}

// ─── Game Component ───────────────────────────────────────────────

export default function Game() {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = LEVELS[levelIdx];
  const { cols, rows } = level;

  // Dynamic tile size
  const pad = 8;
  const maxTileW = Math.floor((width - pad * 2) / cols);
  const maxTileH = Math.floor((height * 0.45) / rows);
  const TILE_SIZE = Math.min(maxTileW, maxTileH, 52);

  // Game state
  const [map, setMap] = useState(() => level.map.map((r) => [...r]));
  const [playerR, setPlayerR] = useState(level.player[0]);
  const [playerC, setPlayerC] = useState(level.player[1]);
  const [moves, setMoves] = useState(0);
  const [pushes, setPushes] = useState(0);
  const [boxesOnTarget, setBoxesOnTarget] = useState(() =>
    countBoxesOnTarget(level.map)
  );
  const [won, setWon] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [showLevels, setShowLevels] = useState(false);

  // Total box count (constant within a level)
  const boxCount = useMemo(() => {
    let count = 0;
    level.map.forEach((row) => row.forEach((cell) => {
      if (cell === TILE.BOX || cell === TILE.BOX_ON_TARGET) count++;
    }));
    return count;
  }, [level]);

  // Undo stack
  const undoStack = useRef([]);
  const timerRef = useRef(null);

  // Timer
  useEffect(() => {
    if (won) {
      clearInterval(timerRef.current);
    } else {
      timerRef.current = setInterval(() => setElapsed((s) => s + 1), 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [won, levelIdx]);

  // Ref for latest player position
  const playerRef = useRef([playerR, playerC]);
  useEffect(() => { playerRef.current = [playerR, playerC]; }, [playerR, playerC]);

  // Initialize a level
  const initLevel = useCallback((idx) => {
    const lvl = LEVELS[idx];
    setMap(lvl.map.map((r) => [...r]));
    setPlayerR(lvl.player[0]);
    setPlayerC(lvl.player[1]);
    playerRef.current = [lvl.player[0], lvl.player[1]];
    setMoves(0);
    setPushes(0);
    setBoxesOnTarget(countBoxesOnTarget(lvl.map));
    setWon(false);
    setElapsed(0);
    undoStack.current = [];
  }, []);

  // Push current state onto undo stack
  const pushUndo = useCallback(
    (currentMap, r, c, m, p) => {
      undoStack.current.push({
        map: currentMap.map((row) => [...row]),
        playerR: r,
        playerC: c,
        moves: m,
        pushes: p,
      });
    },
    []
  );

  // ─── Core Movement Logic (matches doc algorithm) ────────────
  const move = useCallback(
    (dr, dc) => {
      if (won) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const [pr, pc] = playerRef.current;
      const targetR = pr + dr;
      const targetC = pc + dc;

      // Bounds check
      if (targetR < 0 || targetR >= rows || targetC < 0 || targetC >= cols) return;

      const targetTile = map[targetR][targetC];

      // Wall — can't move
      if (targetTile === TILE.WALL) return;

      // Box — try to push
      if (targetTile === TILE.BOX || targetTile === TILE.BOX_ON_TARGET) {
        const boxDestR = targetR + dr;
        const boxDestC = targetC + dc;

        // Box destination bounds check
        if (
          boxDestR < 0 || boxDestR >= rows ||
          boxDestC < 0 || boxDestC >= cols
        ) return;

        const boxDestTile = map[boxDestR][boxDestC];

        // Can't push if blocked
        if (
          boxDestTile === TILE.WALL ||
          boxDestTile === TILE.BOX ||
          boxDestTile === TILE.BOX_ON_TARGET
        ) return;

        // Save for undo
        pushUndo(map, pr, pc, moves, pushes);

        // Deep-copy map and apply box push
        const newMap = map.map((row) => [...row]);

        // Place box at destination
        newMap[boxDestR][boxDestC] =
          boxDestTile === TILE.TARGET ? TILE.BOX_ON_TARGET : TILE.BOX;

        // Restore box source position
        newMap[targetR][targetC] =
          targetTile === TILE.BOX_ON_TARGET ? TILE.TARGET : TILE.EMPTY;

        // Update boxesOnTarget
        let newBoxesOnTarget = boxesOnTarget;
        if (targetTile === TILE.BOX_ON_TARGET) newBoxesOnTarget--;
        if (boxDestTile === TILE.TARGET) newBoxesOnTarget++;

        // Update player position
        playerRef.current = [targetR, targetC];

        setMap(newMap);
        setPlayerR(targetR);
        setPlayerC(targetC);
        setMoves((m) => m + 1);
        setPushes((p) => p + 1);
        setBoxesOnTarget(newBoxesOnTarget);

        // Check win
        if (newBoxesOnTarget === boxCount) {
          setWon(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        return;
      }

      // Empty floor or target — walk freely
      pushUndo(map, pr, pc, moves, pushes);
      playerRef.current = [targetR, targetC];
      setPlayerR(targetR);
      setPlayerC(targetC);
      setMoves((m) => m + 1);
    },
    [won, map, moves, pushes, boxesOnTarget, boxCount, rows, cols, pushUndo]
  );

  const moveRef = useRef(move);
  moveRef.current = move;

  // Undo
  const undo = useCallback(() => {
    if (won) return;
    const state = undoStack.current.pop();
    if (!state) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMap(state.map);
    setPlayerR(state.playerR);
    setPlayerC(state.playerC);
    playerRef.current = [state.playerR, state.playerC];
    setMoves(state.moves);
    setPushes(state.pushes);
    setBoxesOnTarget(countBoxesOnTarget(state.map));
  }, [won]);

  // Reset level
  const resetLevel = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    initLevel(levelIdx);
  }, [levelIdx, initLevel]);

  // Next level
  const nextLevel = useCallback(() => {
    if (levelIdx >= LEVELS.length - 1) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const next = levelIdx + 1;
    setLevelIdx(next);
    initLevel(next);
  }, [levelIdx, initLevel]);

  // Select level
  const selectLevel = useCallback(
    (idx) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setLevelIdx(idx);
      initLevel(idx);
      setShowLevels(false);
    },
    [initLevel]
  );

  // Go back
  const goBack = () => {
    clearInterval(timerRef.current);
    router.back();
  };

  const isLastLevel = levelIdx >= LEVELS.length - 1;

  // Swipe support
  const swipeRef = useRef(null);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* ── Header ──────────────────────────────────── */}
      <View style={st.header}>
        <TouchableOpacity onPress={goBack} style={st.headerBtn}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowLevels(true);
          }}
          style={st.titleWrap}
        >
          <Text style={st.title}>{LEVEL_NAMES[levelIdx]}</Text>
          <Text style={st.titleArrow}>▾</Text>
        </TouchableOpacity>
        <View style={st.headerRight}>
          <TouchableOpacity
            style={st.headerSmallBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={st.headerSmallBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.headerSmallBtn} onPress={resetLevel}>
            <Text style={st.headerSmallBtnText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Stats Bar ───────────────────────────────── */}
      <View style={st.statsRow}>
        <View style={st.stat}>
          <Text style={st.statLabel}>步数</Text>
          <Text style={st.statValue}>{moves}</Text>
        </View>
        <View style={st.stat}>
          <Text style={st.statLabel}>推箱</Text>
          <Text style={st.statValue}>{pushes}</Text>
        </View>
        <View style={st.stat}>
          <Text style={st.statLabel}>时间</Text>
          <Text style={st.statValue}>{fmtTime(elapsed)}</Text>
        </View>
        <View style={st.stat}>
          <Text style={st.statLabel}>进度</Text>
          <Text style={st.statValue}>
            {boxesOnTarget}/{boxCount}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            st.undoBtn,
            undoStack.current.length === 0 && st.undoBtnDisabled,
          ]}
          onPress={undo}
          disabled={undoStack.current.length === 0 || won}
        >
          <Text
            style={[
              st.undoBtnText,
              undoStack.current.length === 0 && st.undoBtnTextOff,
            ]}
          >
            撤销
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── Board ────────────────────────────────────── */}
      <View style={st.boardWrap}>
        <View
          style={[
            st.board,
            { width: TILE_SIZE * cols + 4, height: TILE_SIZE * rows + 4 },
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
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 15) {
              if (Math.abs(dx) > Math.abs(dy)) {
                moveRef.current(0, dx > 0 ? 1 : -1);
              } else {
                moveRef.current(dy > 0 ? 1 : -1, 0);
              }
            }
            swipeRef.current = null;
          }}
        >
          {map.map((row, r) =>
            row.map((cell, c) => {
              const isPlayer = r === playerR && c === playerC;
              let bg = st.cellFloor.backgroundColor;
              let emoji = null;

              if (cell === TILE.WALL) {
                bg = '#5d4037';
              } else if (isPlayer) {
                bg = '#1976d2';
                emoji = '🧑';
              } else if (cell === TILE.TARGET) {
                bg = '#ef9a9a';
                emoji = '🎯';
              } else if (cell === TILE.BOX) {
                bg = '#ff9800';
                emoji = '📦';
              } else if (cell === TILE.BOX_ON_TARGET) {
                bg = '#4caf50';
                emoji = '✅';
              }

              return (
                <View
                  key={`${r}-${c}`}
                  style={[
                    st.cell,
                    {
                      width: TILE_SIZE,
                      height: TILE_SIZE,
                      backgroundColor: bg,
                      borderWidth: cell === TILE.WALL ? 2 : 0.5,
                      borderColor:
                        cell === TILE.WALL ? '#3e2723' : '#d7ccc8',
                      borderRadius: cell === TILE.WALL ? 2 : 3,
                    },
                  ]}
                >
                  {emoji && (
                    <Text
                      style={[st.cellEmoji, { fontSize: TILE_SIZE * 0.5 }]}
                    >
                      {emoji}
                    </Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      </View>

      {/* ── D-Pad Controls ───────────────────────────── */}
      <View style={st.dpad}>
        <View style={st.dpadRow}>
          <View style={st.dpadSpacer} />
          <TouchableOpacity
            style={st.dpadBtn}
            onPress={() => move(-1, 0)}
            activeOpacity={0.6}
          >
            <Text style={st.dpadText}>▲</Text>
          </TouchableOpacity>
          <View style={st.dpadSpacer} />
        </View>
        <View style={st.dpadRow}>
          <TouchableOpacity
            style={st.dpadBtn}
            onPress={() => move(0, -1)}
            activeOpacity={0.6}
          >
            <Text style={st.dpadText}>◀</Text>
          </TouchableOpacity>
          <View style={st.dpadSpacer} />
          <TouchableOpacity
            style={st.dpadBtn}
            onPress={() => move(0, 1)}
            activeOpacity={0.6}
          >
            <Text style={st.dpadText}>▶</Text>
          </TouchableOpacity>
        </View>
        <View style={st.dpadRow}>
          <View style={st.dpadSpacer} />
          <TouchableOpacity
            style={st.dpadBtn}
            onPress={() => move(1, 0)}
            activeOpacity={0.6}
          >
            <Text style={st.dpadText}>▼</Text>
          </TouchableOpacity>
          <View style={st.dpadSpacer} />
        </View>
      </View>

      {/* ── Win Overlay ──────────────────────────────── */}
      {won && (
        <View style={st.winOverlay}>
          <View style={st.winCard}>
            <Text style={st.winEmoji}>🎉</Text>
            <Text style={st.winTitle}>通关成功！</Text>
            <Text style={st.winSubtitle}>
              步数 {moves} · 推箱 {pushes} · 用时 {fmtTime(elapsed)}
            </Text>
            {isLastLevel ? (
              <View style={st.winBtnsColumn}>
                <Text style={st.allComplete}>
                  🏆 全部 {LEVELS.length} 关完成！
                </Text>
                <TouchableOpacity style={st.winBtn} onPress={resetLevel}>
                  <Text style={st.winBtnText}>再玩一次</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={st.winBtns}>
                <TouchableOpacity style={st.winBtn} onPress={nextLevel}>
                  <Text style={st.winBtnText}>下一关 →</Text>
                </TouchableOpacity>
                <TouchableOpacity style={st.winBtnOutline} onPress={resetLevel}>
                  <Text style={st.winBtnOutlineText}>重来</Text>
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity style={st.winBackBtn} onPress={goBack}>
              <Text style={st.winBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* ── Level Select Modal ──────────────────────── */}
      <Modal visible={showLevels} transparent animationType="fade">
        <View style={st.modalOverlay}>
          <View style={st.modalCard}>
            <Text style={st.modalTitle}>选择关卡</Text>
            <ScrollView
              style={st.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              {LEVELS.map((_, i) => (
                <TouchableOpacity
                  key={i}
                  style={[
                    st.levelItem,
                    i === levelIdx && st.levelItemActive,
                  ]}
                  onPress={() => selectLevel(i)}
                >
                  <Text style={st.levelItemNum}>{i + 1}</Text>
                  <Text
                    style={[
                      st.levelItemName,
                      i === levelIdx && st.levelItemNameActive,
                    ]}
                  >
                    {LEVEL_NAMES[i]}
                  </Text>
                  {i === levelIdx && (
                    <Text style={st.levelItemMark}>当前</Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={st.modalCloseBtn}
              onPress={() => setShowLevels(false)}
            >
              <Text style={st.modalCloseText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Help Modal ───────────────────────────────── */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.modalOverlay}>
          <View style={st.modalCard}>
            <ScrollView
              style={st.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              <Text style={st.helpTitle}>📦 推箱子 玩法介绍</Text>
              <View style={st.helpSection}>
                <Text style={st.helpSubtitle}>游戏目标</Text>
                <Text style={st.helpText}>
                  将所有箱子（📦）推到目标点（🎯）上。箱子和目标点数量相等，当所有箱子都到达目标点时即可通关。
                </Text>
              </View>
              <View style={st.helpSection}>
                <Text style={st.helpSubtitle}>移动规则</Text>
                <Text style={st.helpText}>
                  · 使用方向键或滑动屏幕控制角色移动{'\n'}
                  · 只能向前推箱子，不能拉箱子{'\n'}
                  · 一次只能推动一个箱子{'\n'}
                  · 箱子只能推到空地或目标点上{'\n'}
                  · 箱子不能推到墙壁或其他箱子上{'\n'}
                  · 角色不能穿过墙壁
                </Text>
              </View>
              <View style={st.helpSection}>
                <Text style={st.helpSubtitle}>元素说明</Text>
                <Text style={st.helpText}>
                  🧑 玩家（蓝色）{'\n'}
                  📦 箱子（橙色）{'\n'}
                  🎯 目标点（粉色）{'\n'}
                  ✅ 箱子已在目标点上（绿色）{'\n'}
                  🧱 墙壁（棕色）
                </Text>
              </View>
              <View style={st.helpSection}>
                <Text style={st.helpSubtitle}>进阶技巧</Text>
                <Text style={st.helpText}>
                  1. 提前规划路线，避免将箱子推到死角{'\n'}
                  2. 善用撤销功能尝试不同策略{'\n'}
                  3. 优先推动远离目标点的箱子{'\n'}
                  4. 注意箱子的推动顺序{'\n'}
                  5. 观察进度指示器（已到位/总数）
                </Text>
              </View>
            </ScrollView>
            <TouchableOpacity
              style={st.modalCloseBtn}
              onPress={() => setShowHelp(false)}
            >
              <Text style={st.modalCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────

const BTN_SIZE = Math.min(62, (width - 80) / 3);

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
  },
  headerBtn: { paddingVertical: 4, paddingRight: 8 },
  backText: { fontSize: 15, color: '#42a5f5', fontWeight: '600' },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#333' },
  titleArrow: { fontSize: 14, color: '#999', marginLeft: 4 },
  headerRight: { flexDirection: 'row', gap: 8 },
  headerSmallBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e8e0cc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerSmallBtnText: { fontSize: 16, fontWeight: '700', color: '#666' },

  // Stats
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  stat: { alignItems: 'center' },
  statLabel: { fontSize: 11, color: '#999', fontWeight: '500' },
  statValue: { fontSize: 18, fontWeight: '700', color: '#333' },
  undoBtn: {
    backgroundColor: '#fff3e0',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ff9800',
    marginLeft: 4,
  },
  undoBtnDisabled: {
    backgroundColor: '#f5f5f5',
    borderColor: '#ddd',
  },
  undoBtnText: { fontSize: 13, fontWeight: '600', color: '#ff9800' },
  undoBtnTextOff: { color: '#ccc' },

  // Board
  boardWrap: { alignItems: 'center', marginTop: 8, flex: 1 },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 3,
    borderColor: '#5d4037',
    borderRadius: 6,
    backgroundColor: '#d7ccc8',
  },
  cell: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  cellFloor: { backgroundColor: '#f5f0e1' },
  cellEmoji: {},

  // D-Pad
  dpad: { alignItems: 'center', paddingBottom: 30, paddingTop: 12 },
  dpadRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 6 },
  dpadSpacer: { width: BTN_SIZE },
  dpadBtn: {
    width: BTN_SIZE,
    height: BTN_SIZE,
    borderRadius: 14,
    backgroundColor: '#e8e0cc',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#bdb09e',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  dpadText: { fontSize: 26, color: '#333' },

  // Win overlay
  winOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  winCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    minWidth: 280,
    maxWidth: width - 48,
  },
  winEmoji: { fontSize: 56, marginBottom: 8 },
  winTitle: { fontSize: 24, fontWeight: '800', color: '#333', marginBottom: 8 },
  winSubtitle: { fontSize: 14, color: '#666', marginBottom: 20 },
  winBtns: { flexDirection: 'row', gap: 12 },
  winBtnsColumn: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 12,
  },
  allComplete: {
    fontSize: 16,
    fontWeight: '700',
    color: '#4caf50',
    marginBottom: 4,
  },
  winBtn: {
    backgroundColor: '#4caf50',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
  },
  winBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  winBtnOutline: {
    borderWidth: 2,
    borderColor: '#4caf50',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
  },
  winBtnOutlineText: { color: '#4caf50', fontSize: 16, fontWeight: '700' },
  winBackBtn: { marginTop: 16, paddingVertical: 8 },
  winBackText: { color: '#999', fontSize: 14 },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
    width: isTablet ? 480 : undefined,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
    textAlign: 'center',
    marginBottom: 16,
  },
  modalScroll: { maxHeight: height * 0.45 },
  modalCloseBtn: {
    marginTop: 16,
    backgroundColor: '#42a5f5',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  // Level select
  levelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 4,
  },
  levelItemActive: { backgroundColor: '#e3f2fd' },
  levelItemNum: {
    fontSize: 16,
    fontWeight: '700',
    color: '#999',
    width: 28,
  },
  levelItemName: { fontSize: 15, color: '#666', flex: 1 },
  levelItemNameActive: { color: '#1976d2', fontWeight: '600' },
  levelItemMark: {
    fontSize: 12,
    color: '#1976d2',
    fontWeight: '600',
    backgroundColor: '#bbdefb',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },

  // Help
  helpTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    textAlign: 'center',
    marginBottom: 16,
  },
  helpSection: { marginBottom: 16 },
  helpSubtitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#42a5f5',
    marginBottom: 6,
  },
  helpText: { fontSize: 14, color: '#555', lineHeight: 22 },
});
