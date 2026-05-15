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

// 0 = 空地, 1 = 墙壁, 2 = 目标点, 3 = 玩家, 4 = 箱子,
// 5 = 箱子在目标点上, 6 = 玩家在目标点上
const TILE = {
  EMPTY: 0,
  WALL: 1,
  TARGET: 2,
  PLAYER: 3,
  BOX: 4,
  BOX_ON_TARGET: 5,
  PLAYER_ON_TARGET: 6,
};

const DIRECTIONS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const SWIPE_MIN_DISTANCE = 18;
const SWIPE_AXIS_LOCK_RATIO = 1.8;

const LEVEL_LAYOUTS = [
  {
    name: '第 1 关 · 单箱入门',
    rows: [
      '#####',
      '#@$.#',
      '#####',
    ],
  },
  {
    name: '第 2 关 · 双箱直线',
    rows: [
      '#######',
      '#@ $. #',
      '#  $. #',
      '#######',
    ],
  },
  {
    name: '第 3 关 · 双箱走廊',
    rows: [
      '########',
      '#@     #',
      '#  $ . #',
      '#  $ . #',
      '#      #',
      '########',
    ],
  },
  {
    name: '第 4 关 · 三箱并行',
    rows: [
      '#########',
      '#@      #',
      '#  $  . #',
      '#  $  . #',
      '#  $  . #',
      '#########',
    ],
  },
  {
    name: '第 5 关 · 三箱隔墙',
    rows: [
      '#########',
      '#@      #',
      '#  $ .  #',
      '# ## ## #',
      '#  $ .  #',
      '#  $ .  #',
      '#########',
    ],
  },
  {
    name: '第 6 关 · 四箱仓库',
    rows: [
      '##########',
      '#@       #',
      '#  $   . #',
      '#  $   . #',
      '#  $   . #',
      '#  $   . #',
      '##########',
    ],
  },
  {
    name: '第 7 关 · 四箱转角',
    rows: [
      '##########',
      '#@       #',
      '#  $  .  #',
      '#  $  .  #',
      '#  ##    #',
      '#  $  .  #',
      '#  $  .  #',
      '##########',
    ],
  },
  {
    name: '第 8 关 · 五箱长廊',
    rows: [
      '###########',
      '#@        #',
      '#  $   .  #',
      '#  $   .  #',
      '#  $   .  #',
      '#  $   .  #',
      '#  $   .  #',
      '###########',
    ],
  },
  {
    name: '第 9 关 · 五箱分区',
    rows: [
      '###########',
      '#@        #',
      '#  $  .   #',
      '#  $  .   #',
      '# ### ### #',
      '#  $  .   #',
      '#  $  .   #',
      '#  $  .   #',
      '###########',
    ],
  },
  {
    name: '第 10 关 · 五箱终局',
    rows: [
      '############',
      '#@         #',
      '#  $  .    #',
      '#  $  .    #',
      '#  $  .    #',
      '#  ## ##   #',
      '#  $  .    #',
      '#  $  .    #',
      '############',
    ],
  },
];

const LEVELS = LEVEL_LAYOUTS.map(createLevelFromLayout);

function createLevelFromLayout(level, levelIdx) {
  const cols = level.rows[0]?.length ?? 0;
  let player = null;
  let boxCount = 0;
  let targetCount = 0;

  if (cols === 0 || level.rows.some((row) => row.length !== cols)) {
    throw new Error(`Sokoban level ${levelIdx + 1} must be a rectangular map`);
  }

  const map = level.rows.map((row, rowIdx) =>
    row.split('').map((char, colIdx) => {
      switch (char) {
        case '#':
          return TILE.WALL;
        case '.':
          targetCount += 1;
          return TILE.TARGET;
        case '@':
          player = [rowIdx, colIdx];
          return TILE.PLAYER;
        case '+':
          player = [rowIdx, colIdx];
          targetCount += 1;
          return TILE.PLAYER_ON_TARGET;
        case '$':
          boxCount += 1;
          return TILE.BOX;
        case '*':
          boxCount += 1;
          targetCount += 1;
          return TILE.BOX_ON_TARGET;
        case ' ':
          return TILE.EMPTY;
        default:
          throw new Error(`Sokoban level ${levelIdx + 1} has invalid tile "${char}" at ${rowIdx},${colIdx}`);
      }
    })
  );

  assertMapIsSealed(map, levelIdx);

  if (!player) {
    throw new Error(`Sokoban level ${levelIdx + 1} is missing player`);
  }
  if (boxCount !== targetCount) {
    throw new Error(`Sokoban level ${levelIdx + 1} has ${boxCount} boxes but ${targetCount} targets`);
  }

  return {
    ...level,
    map,
    cols,
    rowsCount: map.length,
    boxCount,
  };
}

function assertMapIsSealed(map, levelIdx) {
  const lastRow = map.length - 1;
  const lastCol = map[0].length - 1;

  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < map[row].length; col++) {
      const isOuterEdge = row === 0 || row === lastRow || col === 0 || col === lastCol;
      if (isOuterEdge && map[row][col] !== TILE.WALL) {
        throw new Error(`Sokoban level ${levelIdx + 1} has an open boundary at ${row},${col}`);
      }
    }
  }
}

function cloneMap(map) {
  return map.map((row) => [...row]);
}

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function findPlayer(map) {
  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < map[row].length; col++) {
      if (map[row][col] === TILE.PLAYER || map[row][col] === TILE.PLAYER_ON_TARGET) {
        return [row, col];
      }
    }
  }
  return null;
}

function isInside(map, row, col) {
  return row >= 0 && row < map.length && col >= 0 && col < map[row].length;
}

function getTile(map, row, col) {
  return isInside(map, row, col) ? map[row][col] : TILE.WALL;
}

function isCardinalStep(dr, dc) {
  return Math.abs(dr) + Math.abs(dc) === 1;
}

function isBox(tile) {
  return tile === TILE.BOX || tile === TILE.BOX_ON_TARGET;
}

function isWalkable(tile) {
  return tile === TILE.EMPTY || tile === TILE.TARGET;
}

function restorePlayerCell(tile) {
  return tile === TILE.PLAYER_ON_TARGET ? TILE.TARGET : TILE.EMPTY;
}

function restoreBoxCell(tile) {
  return tile === TILE.BOX_ON_TARGET ? TILE.TARGET : TILE.EMPTY;
}

function placePlayer(tile) {
  return tile === TILE.TARGET ? TILE.PLAYER_ON_TARGET : TILE.PLAYER;
}

function placeBox(tile) {
  return tile === TILE.TARGET ? TILE.BOX_ON_TARGET : TILE.BOX;
}

function countBoxesOnTargets(map) {
  let count = 0;
  for (const row of map) {
    for (const tile of row) {
      if (tile === TILE.BOX_ON_TARGET) count += 1;
    }
  }
  return count;
}

function isLevelComplete(map) {
  for (const row of map) {
    for (const tile of row) {
      if (tile === TILE.BOX) return false;
    }
  }
  return true;
}

function isWall(map, row, col) {
  return !isInside(map, row, col) || map[row][col] === TILE.WALL;
}

function hasCornerDeadlock(map) {
  for (let row = 0; row < map.length; row++) {
    for (let col = 0; col < map[row].length; col++) {
      if (map[row][col] !== TILE.BOX) continue;
      const verticalWall = isWall(map, row - 1, col) || isWall(map, row + 1, col);
      const horizontalWall = isWall(map, row, col - 1) || isWall(map, row, col + 1);
      if (verticalWall && horizontalWall) return true;
    }
  }
  return false;
}

function movePlayer(map, dr, dc) {
  if (!isCardinalStep(dr, dc)) return null;

  const player = findPlayer(map);
  if (!player) return null;

  const [playerRow, playerCol] = player;
  const nextRow = playerRow + dr;
  const nextCol = playerCol + dc;

  const nextTile = getTile(map, nextRow, nextCol);
  if (nextTile === TILE.WALL) return null;

  if (isWalkable(nextTile)) {
    const nextMap = cloneMap(map);
    nextMap[playerRow][playerCol] = restorePlayerCell(map[playerRow][playerCol]);
    nextMap[nextRow][nextCol] = placePlayer(nextTile);
    return { map: nextMap, pushed: false };
  }

  if (!isBox(nextTile)) return null;

  const boxNextRow = nextRow + dr;
  const boxNextCol = nextCol + dc;

  const boxNextTile = getTile(map, boxNextRow, boxNextCol);
  if (!isWalkable(boxNextTile)) return null;

  const nextMap = cloneMap(map);
  nextMap[boxNextRow][boxNextCol] = placeBox(boxNextTile);
  nextMap[playerRow][playerCol] = restorePlayerCell(map[playerRow][playerCol]);
  nextMap[nextRow][nextCol] = placePlayer(restoreBoxCell(nextTile));

  return { map: nextMap, pushed: true };
}

export default function Game() {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = LEVELS[levelIdx];
  const [map, setMap] = useState(() => cloneMap(level.map));
  const [moves, setMoves] = useState(0);
  const [pushes, setPushes] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [won, setWon] = useState(false);
  const [deadlocked, setDeadlocked] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showLevels, setShowLevels] = useState(false);

  const undoStack = useRef([]);
  const swipeRef = useRef(null);

  const tileSize = useMemo(() => {
    const horizontal = Math.floor((width - 24) / level.cols);
    const vertical = Math.floor((height * 0.45) / level.rowsCount);
    return Math.min(horizontal, vertical, 52);
  }, [level.cols, level.rowsCount]);

  const boxesOnTargets = useMemo(() => countBoxesOnTargets(map), [map]);
  const canUndo = undoStack.current.length > 0 && !won;
  const isLastLevel = levelIdx === LEVELS.length - 1;

  useEffect(() => {
    if (won) return undefined;
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [won, levelIdx]);

  const loadLevel = useCallback((idx) => {
    const nextLevel = LEVELS[idx];
    setMap(cloneMap(nextLevel.map));
    setMoves(0);
    setPushes(0);
    setElapsed(0);
    setWon(false);
    setDeadlocked(false);
    undoStack.current = [];
  }, []);

  const resetLevel = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    loadLevel(levelIdx);
  }, [levelIdx, loadLevel]);

  const selectLevel = useCallback((idx) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLevelIdx(idx);
    loadLevel(idx);
    setShowLevels(false);
  }, [loadLevel]);

  const goNextLevel = useCallback(() => {
    if (isLastLevel) return;
    const nextIdx = levelIdx + 1;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setLevelIdx(nextIdx);
    loadLevel(nextIdx);
  }, [isLastLevel, levelIdx, loadLevel]);

  const applyMove = useCallback((dr, dc) => {
    if (won || !isCardinalStep(dr, dc)) return;
    const result = movePlayer(map, dr, dc);
    if (!result) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    undoStack.current.push({
      map: cloneMap(map),
      moves,
      pushes,
      elapsed,
      deadlocked,
    });

    const complete = isLevelComplete(result.map);
    setMap(result.map);
    setMoves((value) => value + 1);
    setPushes((value) => value + (result.pushed ? 1 : 0));
    setDeadlocked(!complete && hasCornerDeadlock(result.map));

    if (complete) {
      setWon(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [deadlocked, elapsed, map, moves, pushes, won]);

  const moveRef = useRef(applyMove);
  moveRef.current = applyMove;

  const undo = useCallback(() => {
    if (!canUndo) return;
    const state = undoStack.current.pop();
    if (!state) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMap(state.map);
    setMoves(state.moves);
    setPushes(state.pushes);
    setElapsed(state.elapsed);
    setDeadlocked(state.deadlocked);
  }, [canUndo]);

  const goBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  const handleSwipeStart = useCallback((event) => {
    const touch = event.nativeEvent.touches?.[0];
    if (touch) swipeRef.current = { x: touch.pageX, y: touch.pageY };
  }, []);

  const handleSwipeEnd = useCallback((event) => {
    if (!swipeRef.current) return;
    const touch = event.nativeEvent.changedTouches?.[0];
    if (!touch) {
      swipeRef.current = null;
      return;
    }

    const dx = touch.pageX - swipeRef.current.x;
    const dy = touch.pageY - swipeRef.current.y;
    swipeRef.current = null;

    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) <= SWIPE_MIN_DISTANCE) return;

    if (absX > absY * SWIPE_AXIS_LOCK_RATIO) {
      moveRef.current(...(dx > 0 ? DIRECTIONS.right : DIRECTIONS.left));
    } else if (absY > absX * SWIPE_AXIS_LOCK_RATIO) {
      moveRef.current(...(dy > 0 ? DIRECTIONS.down : DIRECTIONS.up));
    }
  }, []);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.header}>
        <TouchableOpacity onPress={goBack} style={st.headerBtn}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={st.titleWrap}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowLevels(true);
          }}
        >
          <Text style={st.title}>{level.name}</Text>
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
          <Text style={st.statValue}>{boxesOnTargets}/{level.boxCount}</Text>
        </View>
        <TouchableOpacity
          style={[st.undoBtn, !canUndo && st.undoBtnDisabled]}
          onPress={undo}
          disabled={!canUndo}
        >
          <Text style={[st.undoBtnText, !canUndo && st.undoBtnTextOff]}>撤销</Text>
        </TouchableOpacity>
      </View>

      {deadlocked && (
        <View style={st.deadlockBanner}>
          <Text style={st.deadlockText}>箱子可能已卡入墙角，建议撤销或重置本关</Text>
        </View>
      )}

      <View style={st.boardWrap}>
        <View
          style={[
            st.board,
            { width: tileSize * level.cols + 4, height: tileSize * level.rowsCount + 4 },
          ]}
          onTouchStart={handleSwipeStart}
          onTouchEnd={handleSwipeEnd}
        >
          {map.map((row, rowIdx) =>
            row.map((tile, colIdx) => (
              <TileCell
                key={`${rowIdx}-${colIdx}`}
                tile={tile}
                size={tileSize}
              />
            ))
          )}
        </View>
      </View>

      <View style={st.dpad}>
        <View style={st.dpadRow}>
          <View style={st.dpadSpacer} />
          <ControlButton label="▲" onPress={() => applyMove(...DIRECTIONS.up)} />
          <View style={st.dpadSpacer} />
        </View>
        <View style={st.dpadRow}>
          <ControlButton label="◀" onPress={() => applyMove(...DIRECTIONS.left)} />
          <View style={st.dpadSpacer} />
          <ControlButton label="▶" onPress={() => applyMove(...DIRECTIONS.right)} />
        </View>
        <View style={st.dpadRow}>
          <View style={st.dpadSpacer} />
          <ControlButton label="▼" onPress={() => applyMove(...DIRECTIONS.down)} />
          <View style={st.dpadSpacer} />
        </View>
      </View>

      {won && (
        <View style={st.winOverlay}>
          <View style={st.winCard}>
            <Text style={st.winEmoji}>🎉</Text>
            <Text style={st.winTitle}>{isLastLevel ? '全部通关！' : '通关成功！'}</Text>
            <Text style={st.winSubtitle}>
              步数 {moves} · 推箱 {pushes} · 用时 {fmtTime(elapsed)}
            </Text>
            {isLastLevel ? (
              <TouchableOpacity style={st.winBtn} onPress={resetLevel}>
                <Text style={st.winBtnText}>再玩一次</Text>
              </TouchableOpacity>
            ) : (
              <View style={st.winBtns}>
                <TouchableOpacity style={st.winBtn} onPress={goNextLevel}>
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

      <Modal visible={showLevels} transparent animationType="fade">
        <View style={st.modalOverlay}>
          <View style={st.modalCard}>
            <Text style={st.modalTitle}>选择关卡</Text>
            <ScrollView style={st.modalScroll} showsVerticalScrollIndicator={false}>
              {LEVELS.map((item, idx) => (
                <TouchableOpacity
                  key={item.name}
                  style={[st.levelItem, idx === levelIdx && st.levelItemActive]}
                  onPress={() => selectLevel(idx)}
                >
                  <Text style={st.levelItemNum}>{idx + 1}</Text>
                  <View style={st.levelItemCopy}>
                    <Text style={[st.levelItemName, idx === levelIdx && st.levelItemNameActive]}>
                      {item.name}
                    </Text>
                    <Text style={st.levelItemMeta}>{item.boxCount} 个箱子</Text>
                  </View>
                  {idx === levelIdx && <Text style={st.levelItemMark}>当前</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={st.modalCloseBtn} onPress={() => setShowLevels(false)}>
              <Text style={st.modalCloseText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.modalOverlay}>
          <View style={st.modalCard}>
            <ScrollView style={st.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={st.helpTitle}>📦 推箱子玩法</Text>
              <HelpSection
                title="目标"
                text={`把所有箱子推到目标点。当前关卡共有 ${level.boxCount} 个箱子，进度达到 ${level.boxCount}/${level.boxCount} 即可通关。`}
              />
              <HelpSection
                title="移动规则"
                text={'玩家只能上下左右移动一格。遇到墙壁不能移动，遇到箱子时，只有箱子后方是空地或目标点才可以推动。'}
              />
              <HelpSection
                title="推箱规则"
                text={'一次只能推动一个箱子，不能连环推，也不能把箱子推进墙壁或另一个箱子里。'}
              />
              <HelpSection
                title="死局处理"
                text={'箱子被推入非目标墙角时通常无法再归位。游戏会提示可能死局，你可以撤销一步或重置本关。'}
              />
              <HelpSection
                title="图例"
                text={'🧑 玩家  ·  📦 箱子  ·  🎯 目标点  ·  ✅ 已归位箱子  ·  棕色方块是墙壁'}
              />
            </ScrollView>
            <TouchableOpacity style={st.modalCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.modalCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ControlButton({ label, onPress }) {
  return (
    <TouchableOpacity style={st.dpadBtn} onPress={onPress} activeOpacity={0.65}>
      <Text style={st.dpadText}>{label}</Text>
    </TouchableOpacity>
  );
}

function TileCell({ tile, size }) {
  const info = getTileInfo(tile);
  return (
    <View
      style={[
        st.cell,
        {
          width: size,
          height: size,
          backgroundColor: info.backgroundColor,
          borderWidth: tile === TILE.WALL ? 2 : 0.5,
          borderColor: tile === TILE.WALL ? '#3e2723' : '#d7ccc8',
          borderRadius: tile === TILE.WALL ? 2 : 3,
        },
      ]}
    >
      {info.label && (
        <Text style={[st.cellEmoji, { fontSize: size * 0.5 }]}>
          {info.label}
        </Text>
      )}
    </View>
  );
}

function getTileInfo(tile) {
  switch (tile) {
    case TILE.WALL:
      return { backgroundColor: '#5d4037', label: null };
    case TILE.TARGET:
      return { backgroundColor: '#ef9a9a', label: '🎯' };
    case TILE.PLAYER:
      return { backgroundColor: '#1976d2', label: '🧑' };
    case TILE.PLAYER_ON_TARGET:
      return { backgroundColor: '#5c9ded', label: '🧑' };
    case TILE.BOX:
      return { backgroundColor: '#ff9800', label: '📦' };
    case TILE.BOX_ON_TARGET:
      return { backgroundColor: '#4caf50', label: '✅' };
    default:
      return { backgroundColor: '#f5f0e1', label: null };
  }
}

function HelpSection({ title, text }) {
  return (
    <View style={st.helpSection}>
      <Text style={st.helpSubtitle}>{title}</Text>
      <Text style={st.helpText}>{text}</Text>
    </View>
  );
}

const BTN_SIZE = Math.min(62, (width - 80) / 3);

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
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
    paddingHorizontal: 8,
    flex: 1,
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#333' },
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
  headerSmallBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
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
  statValue: { fontSize: 18, fontWeight: '800', color: '#333' },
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
  undoBtnText: { fontSize: 13, fontWeight: '700', color: '#ff9800' },
  undoBtnTextOff: { color: '#ccc' },
  deadlockBanner: {
    marginHorizontal: 16,
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#fff3cd',
    borderWidth: 1,
    borderColor: '#f0c36d',
  },
  deadlockText: { color: '#8a6d3b', fontSize: 13, textAlign: 'center', fontWeight: '600' },
  boardWrap: { alignItems: 'center', marginTop: 8, flex: 1, justifyContent: 'center' },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderWidth: 3,
    borderColor: '#5d4037',
    borderRadius: 6,
    backgroundColor: '#d7ccc8',
  },
  cell: { justifyContent: 'center', alignItems: 'center' },
  cellEmoji: {},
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
  winOverlay: {
    ...StyleSheet.absoluteFillObject,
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
  winBtn: {
    backgroundColor: '#4caf50',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
  },
  winBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  winBtnOutline: {
    borderWidth: 2,
    borderColor: '#4caf50',
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
  },
  winBtnOutlineText: { color: '#4caf50', fontSize: 16, fontWeight: '800' },
  winBackBtn: { marginTop: 16, paddingVertical: 8 },
  winBackText: { color: '#999', fontSize: 14 },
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
    fontWeight: '800',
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
  modalCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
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
    fontWeight: '800',
    color: '#999',
    width: 28,
  },
  levelItemCopy: { flex: 1 },
  levelItemName: { fontSize: 15, color: '#666' },
  levelItemNameActive: { color: '#1976d2', fontWeight: '700' },
  levelItemMeta: { fontSize: 12, color: '#aaa', marginTop: 2 },
  levelItemMark: {
    fontSize: 12,
    color: '#1976d2',
    fontWeight: '700',
    backgroundColor: '#bbdefb',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  helpTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#333',
    textAlign: 'center',
    marginBottom: 16,
  },
  helpSection: { marginBottom: 16 },
  helpSubtitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#42a5f5',
    marginBottom: 6,
  },
  helpText: { fontSize: 14, color: '#555', lineHeight: 22 },
});
