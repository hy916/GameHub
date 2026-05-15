import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  getBrickclearDaily,
  getBrickclearFloor,
  saveBrickclearDaily,
  saveBrickclearFloor,
} from "../../../utils/storage";

const { width, height } = Dimensions.get("window");
const GAP = 2;
const MAX_CHAIN = 3;
const BEST_SCORE_KEY = "@gamehub/brickclear_best_score";

const TILE_TYPES = [
  "🥕",
  "🪓",
  "🧶",
  "🌶️",
  "🍄",
  "🌽",
  "🍆",
  "🧄",
  "🥔",
  "🍅",
  "🍋",
  "🍇",
  "🍎",
  "🍊",
  "🍓",
  "🥝",
  "🧀",
  "🥨",
  "🍞",
  "🥐",
  "⚽",
  "🎲",
  "🎯",
  "🎹",
  "🎸",
  "🔔",
  "💎",
  "⭐",
  "🔥",
  "🌙",
];

const TILE_COLORS = [
  "#F97373",
  "#F6B453",
  "#FFD85A",
  "#77C66E",
  "#36B8A7",
  "#4DA3FF",
  "#8B7FCA",
  "#D56CCF",
  "#FF7EA8",
  "#A5B45B",
];

const TOOL_LIST = [
  { key: "shuffle", label: "洗牌", icon: "↭" },
  { key: "hint", label: "提示", icon: "?" },
  { key: "refresh", label: "刷新", icon: "↻" },
  { key: "revive", label: "复活", icon: "+" },
];

const CHAIN_MULTIPLIERS = [1, 1.5, 2, 3];

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getBoardSize(floor) {
  if (floor >= 100) return 16;
  if (floor >= 50) return 14;
  return 12;
}

function getStepLimit(floor, size) {
  return size * 7 + Math.min(60, floor + 8);
}

function getTypeCount(floor, totalLayers) {
  const byFloor = 20 + Math.floor(floor / 12);
  const bySpace = Math.floor(totalLayers / 2);
  return Math.max(12, Math.min(30, byFloor, bySpace, TILE_TYPES.length));
}

function makeCell(layers = [], lock = false) {
  return { layers, lock };
}

function makeEmptyCell() {
  return { layers: [], lock: false };
}

function cloneCell(cell) {
  return { layers: [...cell.layers], lock: cell.lock };
}

function cloneBoard(board) {
  return board.map((row) => row.map(cloneCell));
}

function topType(cell) {
  return cell.layers[cell.layers.length - 1] || null;
}

function isEmpty(cell) {
  return cell.layers.length === 0;
}

function isSlideBlocker(cell) {
  return !isEmpty(cell) && (cell.lock || cell.layers.length > 1);
}

function sameCell(a, b) {
  if (a.lock !== b.lock || a.layers.length !== b.layers.length) return false;
  for (let i = 0; i < a.layers.length; i++) {
    if (a.layers[i] !== b.layers[i]) return false;
  }
  return true;
}

function sameBoard(a, b) {
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a.length; c++) {
      if (!sameCell(a[r][c], b[r][c])) return false;
    }
  }
  return true;
}

function createTypePool(totalLayers, floor) {
  const typeCount = getTypeCount(floor, totalLayers);
  const types = shuffleArray(TILE_TYPES).slice(0, typeCount);
  const pool = [];

  for (const type of types) {
    pool.push(type, type);
  }

  while (pool.length < totalLayers) {
    const type = types[Math.floor(Math.random() * types.length)];
    pool.push(type, type);
  }

  return shuffleArray(pool.slice(0, totalLayers));
}

function createBoard(floor) {
  const size = getBoardSize(floor);
  const midA = Math.floor(size / 2) - 1;
  const midB = Math.floor(size / 2);
  const emptyTarget = Math.round(size * size * 0.3);
  const emptyKeys = new Set();

  for (let r = 1; r < size - 1; r++) {
    for (let c = 1; c < size - 1; c++) {
      if (r === midA || r === midB || c === midA || c === midB) {
        emptyKeys.add(`${r},${c}`);
      }
    }
  }

  const innerKeys = [];
  for (let r = 1; r < size - 1; r++) {
    for (let c = 1; c < size - 1; c++) {
      const key = `${r},${c}`;
      if (!emptyKeys.has(key)) innerKeys.push(key);
    }
  }

  for (const key of shuffleArray(innerKeys)) {
    if (emptyKeys.size >= emptyTarget) break;
    emptyKeys.add(key);
  }

  const specs = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const edge = r === 0 || c === 0 || r === size - 1 || c === size - 1;
      const empty = !edge && emptyKeys.has(`${r},${c}`);
      if (empty) continue;

      let stack = 1;
      if (!edge) {
        const hardStack = floor >= 70 && Math.random() > 0.9;
        const midStack = floor >= 20 && Math.random() > 0.8;
        stack = hardStack ? 3 : midStack ? 2 : 1;
      }
      specs.push({ r, c, edge, stack });
    }
  }

  let totalLayers = specs.reduce((sum, spec) => sum + spec.stack, 0);
  if (totalLayers % 2 === 1) {
    const target =
      specs.find((spec) => !spec.edge && spec.stack < 3) ||
      specs.find((spec) => spec.stack < 3);
    if (target) {
      target.stack += 1;
      totalLayers += 1;
    }
  }

  const pool = createTypePool(totalLayers, floor);
  let poolIndex = 0;
  const board = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => makeEmptyCell()),
  );

  for (const spec of specs) {
    const layers = [];
    for (let i = 0; i < spec.stack; i++) {
      layers.push(pool[poolIndex++]);
    }
    board[spec.r][spec.c] = makeCell(layers, spec.edge);
  }

  return board;
}

function createInitialBoard(floor) {
  for (let i = 0; i < 60; i++) {
    const board = createBoard(floor);
    if (findEliminationGroups(board).length > 0 || findHelpfulSlide(board)) {
      return board;
    }
  }
  return createBoard(floor);
}

function countRemainingLayers(board) {
  let count = 0;
  for (const row of board) {
    for (const cell of row) {
      count += cell.layers.length;
    }
  }
  return count;
}

function createTools() {
  return { shuffle: 1, hint: 1, refresh: 1, revive: 1 };
}

function totalTools(tools) {
  return tools.shuffle + tools.hint + tools.refresh + tools.revive;
}

function usableToolsForStall(tools) {
  return tools.shuffle + tools.hint + tools.refresh;
}

function parentFind(parent, key) {
  if (parent[key] !== key) parent[key] = parentFind(parent, parent[key]);
  return parent[key];
}

function parentUnion(parent, a, b) {
  const pa = parentFind(parent, a);
  const pb = parentFind(parent, b);
  if (pa !== pb) parent[pb] = pa;
}

function posKey(row, col) {
  return `${row},${col}`;
}

function keyToPos(key) {
  const [row, col] = key.split(",").map(Number);
  return { row, col };
}

function findEliminationGroups(board) {
  const size = board.length;
  const parent = {};
  const pairs = [];
  const directions = [
    [0, 1],
    [1, 0],
  ];

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const type = topType(board[row][col]);
      if (!type) continue;

      for (const [dr, dc] of directions) {
        let nr = row + dr;
        let nc = col + dc;
        while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const nextType = topType(board[nr][nc]);
          if (nextType) {
            if (nextType === type) {
              const a = posKey(row, col);
              const b = posKey(nr, nc);
              parent[a] = parent[a] || a;
              parent[b] = parent[b] || b;
              pairs.push([a, b]);
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    }
  }

  for (const [a, b] of pairs) parentUnion(parent, a, b);

  const grouped = {};
  for (const key of Object.keys(parent)) {
    const root = parentFind(parent, key);
    if (!grouped[root]) grouped[root] = [];
    grouped[root].push(keyToPos(key));
  }

  return Object.values(grouped).filter((group) => group.length >= 2);
}

function clearLine(board, a, b) {
  if (!a || !b) return false;
  if (a.row === b.row && a.col === b.col) return false;
  const type = topType(board[a.row][a.col]);
  if (!type || type !== topType(board[b.row][b.col])) return false;

  if (a.row === b.row) {
    const min = Math.min(a.col, b.col) + 1;
    const max = Math.max(a.col, b.col);
    for (let col = min; col < max; col++) {
      if (!isEmpty(board[a.row][col])) return false;
    }
    return true;
  }

  if (a.col === b.col) {
    const min = Math.min(a.row, b.row) + 1;
    const max = Math.max(a.row, b.row);
    for (let row = min; row < max; row++) {
      if (!isEmpty(board[row][a.col])) return false;
    }
    return true;
  }

  return false;
}

function uniquePositions(positions) {
  const seen = new Set();
  const result = [];
  for (const pos of positions) {
    const key = posKey(pos.row, pos.col);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(pos);
  }
  return result;
}

function flattenGroups(groups) {
  return uniquePositions(groups.flat());
}

function removeTopLayers(board, positions) {
  const next = cloneBoard(board);
  let removed = 0;

  for (const { row, col } of uniquePositions(positions)) {
    const cell = next[row]?.[col];
    if (!cell || cell.layers.length === 0) continue;
    cell.layers.pop();
    removed += 1;
    if (cell.layers.length === 0) {
      next[row][col] = makeEmptyCell();
    }
  }

  return { board: next, removed };
}

function applyGravity(board) {
  const size = board.length;
  const next = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => makeEmptyCell()),
  );

  for (let col = 0; col < size; col++) {
    let row = 0;
    while (row < size) {
      if (isSlideBlocker(board[row][col])) {
        next[row][col] = cloneCell(board[row][col]);
        row += 1;
        continue;
      }

      const start = row;
      while (row < size && !isSlideBlocker(board[row][col])) row += 1;
      const end = row - 1;
      const movers = [];

      for (let r = start; r <= end; r++) {
        if (!isEmpty(board[r][col])) movers.push(cloneCell(board[r][col]));
      }

      let writeRow = end - movers.length + 1;
      for (const cell of movers) {
        next[writeRow][col] = cell;
        writeRow += 1;
      }
    }
  }

  return next;
}

function resolveBoard(board, firstPositions = null) {
  let working = cloneBoard(board);
  let score = 0;
  let removed = 0;
  let chains = 0;

  for (let pass = 0; pass <= MAX_CHAIN; pass++) {
    const targets =
      pass === 0 && firstPositions
        ? uniquePositions(firstPositions)
        : flattenGroups(findEliminationGroups(working));

    if (targets.length === 0) break;

    const result = removeTopLayers(working, targets);
    working = applyGravity(result.board);
    removed += result.removed;
    chains = pass;
    score += Math.round(result.removed * 10 * CHAIN_MULTIPLIERS[pass]);
  }

  return { board: working, score, removed, chains };
}

function slideRow(board, row, direction) {
  const size = board.length;
  const next = cloneBoard(board);
  let col = 0;

  while (col < size) {
    if (isSlideBlocker(board[row][col])) {
      next[row][col] = cloneCell(board[row][col]);
      col += 1;
      continue;
    }

    const start = col;
    while (col < size && !isSlideBlocker(board[row][col])) col += 1;
    const end = col - 1;
    const movers = [];

    for (let c = start; c <= end; c++) {
      if (!isEmpty(board[row][c])) movers.push(cloneCell(board[row][c]));
      next[row][c] = makeEmptyCell();
    }

    if (direction === "left") {
      for (let i = 0; i < movers.length; i++) {
        next[row][start + i] = movers[i];
      }
    } else {
      const first = end - movers.length + 1;
      for (let i = 0; i < movers.length; i++) {
        next[row][first + i] = movers[i];
      }
    }
  }

  return { board: next, moved: !sameBoard(board, next) };
}

function findHelpfulSlide(board) {
  const size = board.length;
  for (let row = 0; row < size; row++) {
    for (const direction of ["left", "right"]) {
      const result = slideRow(board, row, direction);
      if (!result.moved) continue;
      const groups = findEliminationGroups(result.board);
      if (groups.length > 0) return { row, direction, group: groups[0] };
    }
  }
  return null;
}

function outOfActions(board) {
  return findEliminationGroups(board).length === 0 && !findHelpfulSlide(board);
}

function shouldFail(board, tools) {
  return outOfActions(board) && usableToolsForStall(tools) === 0;
}

function shuffleMovableBricks(board) {
  const next = cloneBoard(board);
  const positions = [];
  const cells = [];

  for (let row = 0; row < next.length; row++) {
    for (let col = 0; col < next.length; col++) {
      const cell = next[row][col];
      if (!cell.lock && cell.layers.length === 1) {
        positions.push({ row, col });
        cells.push(cloneCell(cell));
      }
    }
  }

  const shuffled = shuffleArray(cells);
  positions.forEach(({ row, col }, index) => {
    next[row][col] = shuffled[index];
  });

  return next;
}

function ensureBoardHasAction(board, floor) {
  if (!outOfActions(board)) return board;
  return createInitialBoard(floor);
}

function tileColor(type) {
  const index = TILE_TYPES.indexOf(type);
  return TILE_COLORS[Math.max(0, index) % TILE_COLORS.length];
}

function toolLabel(key) {
  return TOOL_LIST.find((tool) => tool.key === key)?.label || "";
}

function ResultOverlay({
  status,
  floor,
  score,
  passBonus,
  tools,
  onNext,
  onRetry,
  onBack,
  onRevive,
}) {
  const won = status === "won";

  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{won ? "🎉" : "😵"}</Text>
        <Text style={styles.overlayTitle}>
          {won ? "恭喜通关" : "挑战失败"}
        </Text>
        <Text style={styles.overlaySub}>
          {won ? `第 ${floor} 层已清空` : "盘面已无可用消除路线"}
        </Text>

        <View style={styles.overlayScoreRow}>
          <Text style={styles.overlayScoreLabel}>得分</Text>
          <Text style={styles.overlayScoreValue}>{score}</Text>
        </View>

        {won && (
          <Text style={styles.overlayBonus}>楼层奖励 +{passBonus}</Text>
        )}

        {won ? (
          <TouchableOpacity style={styles.primaryButton} onPress={onNext}>
            <Text style={styles.primaryButtonText}>继续挑战</Text>
          </TouchableOpacity>
        ) : (
          <>
            {tools.revive > 0 && (
              <TouchableOpacity style={styles.primaryButton} onPress={onRevive}>
                <Text style={styles.primaryButtonText}>使用复活卡</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.primaryButton} onPress={onRetry}>
              <Text style={styles.primaryButtonText}>重新开始</Text>
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity style={styles.ghostButton} onPress={onBack}>
          <Text style={styles.ghostButtonText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function BrickClearGame() {
  const [floor, setFloor] = useState(1);
  const [board, setBoard] = useState(() => createInitialBoard(1));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [steps, setSteps] = useState(0);
  const [tools, setTools] = useState(() => createTools());
  const [status, setStatus] = useState("playing");
  const [selected, setSelected] = useState(null);
  const [hintCells, setHintCells] = useState([]);
  const [message, setMessage] = useState("左右滑动任意一行，制造同图案直线消除");
  const [showHelp, setShowHelp] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [secretText, setSecretText] = useState("");
  const [dailyClaimed, setDailyClaimed] = useState(false);
  const [passBonus, setPassBonus] = useState(0);

  const boardRef = useRef(board);
  const scoreRef = useRef(score);
  const bestRef = useRef(best);
  const stepsRef = useRef(steps);
  const floorRef = useRef(floor);
  const toolsRef = useRef(tools);
  const statusRef = useRef(status);

  boardRef.current = board;
  scoreRef.current = score;
  bestRef.current = best;
  stepsRef.current = steps;
  floorRef.current = floor;
  toolsRef.current = tools;
  statusRef.current = status;

  const size = getBoardSize(floor);
  const boardMax = Math.min(width - 24, height * 0.56);
  const cellSize = Math.floor((boardMax - GAP * (size - 1)) / size);
  const boardSize = cellSize * size + GAP * (size - 1);
  const stepLimit = getStepLimit(floor, size);

  const hintSet = useMemo(
    () => new Set(hintCells.map((cell) => posKey(cell.row, cell.col))),
    [hintCells],
  );

  const selectedKey = selected ? posKey(selected.row, selected.col) : "";

  const startGame = useCallback((nextFloor = floorRef.current) => {
    const nextBoard = createInitialBoard(nextFloor);
    setFloor(nextFloor);
    setBoard(nextBoard);
    setScore(0);
    setSteps(0);
    setTools(createTools());
    setStatus("playing");
    setSelected(null);
    setHintCells([]);
    setPassBonus(0);
    setMessage("左右滑动任意一行，制造同图案直线消除");
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [savedFloor, rawBest, daily] = await Promise.all([
          getBrickclearFloor(),
          AsyncStorage.getItem(BEST_SCORE_KEY),
          getBrickclearDaily(),
        ]);
        if (!alive) return;

        const safeFloor = Number.isFinite(savedFloor) ? savedFloor : 1;
        const savedBest = rawBest ? parseInt(rawBest, 10) : 0;
        setBest(Number.isNaN(savedBest) ? 0 : savedBest);
        setDailyClaimed(daily?.date === todayKey() && daily?.claimed);
        startGame(Math.max(1, safeFloor));
      } catch {
        if (alive) startGame(1);
      }
    })();

    return () => {
      alive = false;
    };
  }, [startGame]);

  const saveBestIfNeeded = useCallback(async (nextScore) => {
    if (nextScore <= bestRef.current) return;
    bestRef.current = nextScore;
    setBest(nextScore);
    try {
      await AsyncStorage.setItem(BEST_SCORE_KEY, String(nextScore));
    } catch {}
  }, []);

  const commitOutcome = useCallback(
    async (nextBoard, addScore, nextSteps, nextTools, nextMessage) => {
      const baseScore = scoreRef.current + addScore;
      const remainingLayers = countRemainingLayers(nextBoard);
      let finalScore = baseScore;
      let nextStatus = "playing";
      let bonus = 0;
      let finalMessage = nextMessage;

      if (remainingLayers === 0) {
        const stepBonus =
          Math.max(getStepLimit(floorRef.current, nextBoard.length) - nextSteps, 0) *
          50;
        const toolBonus = totalTools(nextTools) * 200;
        bonus = 1000 + stepBonus + toolBonus;
        finalScore += bonus;
        nextStatus = "won";
        finalMessage = `第 ${floorRef.current} 层清空，奖励 +${bonus}`;
        try {
          await saveBrickclearFloor(floorRef.current + 1);
        } catch {}
      } else if (shouldFail(nextBoard, nextTools)) {
        nextStatus = "failed";
        finalMessage = "没有可消除组合，道具也用完了";
      } else if (outOfActions(nextBoard)) {
        finalMessage = "暂时没有路线，可以考虑洗牌或刷新";
      }

      setBoard(nextBoard);
      setScore(finalScore);
      setSteps(nextSteps);
      setStatus(nextStatus);
      setTools(nextTools);
      setHintCells([]);
      setPassBonus(bonus);
      setMessage(finalMessage);
      await saveBestIfNeeded(finalScore);
    },
    [saveBestIfNeeded],
  );

  const playLightHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const playSuccessHaptic = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
  }, []);

  const handleSwipe = useCallback(
    async (row, direction) => {
      if (statusRef.current !== "playing") return;

      const moved = slideRow(boardRef.current, row, direction);
      if (!moved.moved) {
        playLightHaptic();
        setMessage("这一行被锁定砖或堆叠砖挡住了");
        return;
      }

      playLightHaptic();
      setSelected(null);
      const resolved = resolveBoard(moved.board);
      const nextSteps = stepsRef.current + 1;
      const dirText = direction === "left" ? "左" : "右";
      const msg =
        resolved.removed > 0
          ? `第 ${row + 1} 行向${dirText}滑动，消除 ${resolved.removed} 块`
          : `第 ${row + 1} 行向${dirText}滑动`;
      await commitOutcome(
        resolved.board,
        resolved.score,
        nextSteps,
        toolsRef.current,
        resolved.chains > 0 ? `${msg}，连锁 ${resolved.chains} 层` : msg,
      );
    },
    [commitOutcome, playLightHaptic],
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 12 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
      onPanResponderRelease: (evt, gesture) => {
        if (Math.abs(gesture.dx) < 18) return;
        const row = Math.floor(evt.nativeEvent.locationY / (cellSize + GAP));
        if (row < 0 || row >= boardRef.current.length) return;
        handleSwipe(row, gesture.dx > 0 ? "right" : "left");
      },
    }),
  ).current;

  const handleCellPress = useCallback(
    async (row, col) => {
      if (statusRef.current !== "playing") return;
      const currentBoard = boardRef.current;
      const cell = currentBoard[row][col];
      if (isEmpty(cell)) return;

      playLightHaptic();
      const current = { row, col };

      if (!selected) {
        setSelected(current);
        setMessage("已选中砖块，再点同图案且无遮挡的砖块即可消除");
        return;
      }

      if (selected.row === row && selected.col === col) {
        setSelected(null);
        setMessage("已取消选择");
        return;
      }

      if (clearLine(currentBoard, selected, current)) {
        playSuccessHaptic();
        setSelected(null);
        const resolved = resolveBoard(currentBoard, [selected, current]);
        const nextSteps = stepsRef.current + 1;
        const msg =
          resolved.chains > 0
            ? `手动消除 ${resolved.removed} 块，连锁 ${resolved.chains} 层`
            : `手动消除 ${resolved.removed} 块`;
        await commitOutcome(
          resolved.board,
          resolved.score,
          nextSteps,
          toolsRef.current,
          msg,
        );
      } else {
        setSelected(current);
        setMessage("这两个砖块不在无遮挡直线上，已切换选择");
      }
    },
    [commitOutcome, playLightHaptic, playSuccessHaptic, selected],
  );

  const handleToolPress = useCallback(
    async (key) => {
      if (key === "revive" && statusRef.current !== "failed") {
        setMessage("复活卡在失败后使用");
        return;
      }

      if (key !== "revive" && statusRef.current !== "playing") return;

      const currentTools = toolsRef.current;
      if (currentTools[key] <= 0) {
        setMessage(`${toolLabel(key)}次数用完了`);
        return;
      }

      playLightHaptic();
      const nextTools = { ...currentTools, [key]: currentTools[key] - 1 };

      if (key === "shuffle") {
        const nextBoard = shuffleMovableBricks(boardRef.current);
        await commitOutcome(
          nextBoard,
          0,
          stepsRef.current,
          nextTools,
          "已重新洗牌可滑动砖块",
        );
        return;
      }

      if (key === "refresh") {
        const nextBoard = createInitialBoard(floorRef.current);
        await commitOutcome(
          nextBoard,
          0,
          stepsRef.current,
          nextTools,
          "已刷新当前楼层盘面",
        );
        return;
      }

      if (key === "hint") {
        const groups = findEliminationGroups(boardRef.current);
        setTools(nextTools);
        if (groups.length > 0) {
          setHintCells(groups[0]);
          setMessage("已高亮一组可消除砖块");
          return;
        }

        const suggestion = findHelpfulSlide(boardRef.current);
        if (suggestion) {
          const moved = slideRow(
            boardRef.current,
            suggestion.row,
            suggestion.direction,
          );
          const resolved = resolveBoard(moved.board);
          await commitOutcome(
            resolved.board,
            resolved.score,
            stepsRef.current + 1,
            nextTools,
            `提示已滑动第 ${suggestion.row + 1} 行`,
          );
          return;
        }

        await commitOutcome(
          boardRef.current,
          0,
          stepsRef.current,
          nextTools,
          "没有找到可提示路线",
        );
        return;
      }

      if (key === "revive") {
        const revived = ensureBoardHasAction(
          shuffleMovableBricks(boardRef.current),
          floorRef.current,
        );
        setTools(nextTools);
        setBoard(revived);
        setStatus("playing");
        setSelected(null);
        setHintCells([]);
        setMessage("复活成功，继续搬砖");
      }
    },
    [commitOutcome, playLightHaptic],
  );

  const claimSecretBonus = useCallback(async () => {
    const value = secretText.trim();
    if (dailyClaimed) {
      setMessage("今天的口令奖励已经领过了");
      setShowSecret(false);
      setSecretText("");
      return;
    }

    if (value !== "爸爸") {
      setMessage("口令不对，再想想");
      return;
    }

    const nextTools = {};
    for (const key of Object.keys(toolsRef.current)) {
      nextTools[key] = Math.min(2, toolsRef.current[key] + 1);
    }

    setTools(nextTools);
    setDailyClaimed(true);
    setShowSecret(false);
    setSecretText("");
    setMessage("口令正确，道具次数已补充");
    try {
      await saveBrickclearDaily({ date: todayKey(), claimed: true });
    } catch {}
  }, [dailyClaimed, secretText]);

  const nextFloor = useCallback(async () => {
    const target = floorRef.current + 1;
    try {
      await saveBrickclearFloor(target);
    } catch {}
    startGame(target);
  }, [startGame]);

  const restart = useCallback(() => {
    playLightHaptic();
    startGame(floorRef.current);
  }, [playLightHaptic, startGame]);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => {
            playLightHaptic();
            router.back();
          }}
        >
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>

        <Text style={styles.title}>砖了个砖</Text>

        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={() => {
              playLightHaptic();
              setShowHelp(true);
            }}
          >
            <Text style={styles.circleButtonText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.circleButton} onPress={restart}>
            <Text style={styles.circleButtonText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.stats}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>楼层</Text>
          <Text style={styles.statValue}>{floor}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>得分</Text>
          <Text style={styles.statValue}>{score}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>最高</Text>
          <Text style={styles.statValue}>{best}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>步数</Text>
          <Text style={styles.statValue}>
            {steps}/{stepLimit}
          </Text>
        </View>
      </View>

      <View style={styles.boardWrap}>
        <View
          style={[
            styles.board,
            { width: boardSize, height: boardSize },
          ]}
          {...panResponder.panHandlers}
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const type = topType(cell);
              const key = posKey(r, c);
              const locked = cell.lock && type;
              const stacked = cell.layers.length > 1;
              const highlighted = hintSet.has(key);
              const chosen = selectedKey === key;

              return (
                <TouchableOpacity
                  key={key}
                  activeOpacity={0.78}
                  onPress={() => handleCellPress(r, c)}
                  style={[
                    styles.cell,
                    {
                      left: c * (cellSize + GAP),
                      top: r * (cellSize + GAP),
                      width: cellSize,
                      height: cellSize,
                    },
                    !type && styles.emptyCell,
                    type && {
                      backgroundColor: locked
                        ? "#D8DDE6"
                        : stacked
                          ? "#FFF0B8"
                          : "#FFFFFF",
                      borderColor: tileColor(type),
                    },
                    highlighted && styles.hintCell,
                    chosen && styles.selectedCell,
                  ]}
                >
                  {type && (
                    <>
                      <Text
                        style={[
                          styles.tileText,
                          {
                            fontSize: Math.max(14, Math.floor(cellSize * 0.46)),
                            opacity: locked ? 0.7 : 1,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {type}
                      </Text>
                      {stacked && (
                        <View style={styles.stackBadge}>
                          <Text style={styles.stackText}>{cell.layers.length}</Text>
                        </View>
                      )}
                    </>
                  )}
                </TouchableOpacity>
              );
            }),
          )}
        </View>
      </View>

      <Text style={styles.message} numberOfLines={1}>
        {message}
      </Text>

      <View style={styles.toolBar}>
        {TOOL_LIST.map((tool) => {
          const disabled =
            tools[tool.key] <= 0 ||
            (tool.key === "revive" && status !== "failed") ||
            (tool.key !== "revive" && status !== "playing");
          return (
            <TouchableOpacity
              key={tool.key}
              style={[styles.toolButton, disabled && styles.toolDisabled]}
              activeOpacity={0.76}
              onPress={() => handleToolPress(tool.key)}
            >
              <Text style={styles.toolIcon}>{tool.icon}</Text>
              <Text style={styles.toolText}>{tool.label}</Text>
              <Text style={styles.toolCount}>x{tools[tool.key]}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.bottomActions}>
        <TouchableOpacity
          style={styles.secretButton}
          onPress={() => {
            playLightHaptic();
            setShowSecret(true);
          }}
        >
          <Text style={styles.secretButtonText}>口令补给</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartButton} onPress={restart}>
          <Text style={styles.restartButtonText}>重开本层</Text>
        </TouchableOpacity>
      </View>

      {(status === "won" || status === "failed") && (
        <ResultOverlay
          status={status}
          floor={floor}
          score={score}
          passBonus={passBonus}
          tools={tools}
          onNext={nextFloor}
          onRetry={restart}
          onBack={() => router.back()}
          onRevive={() => handleToolPress("revive")}
        />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.modalShade}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.58 }}>
              <Text style={styles.helpTitle}>玩法规则</Text>
              <Text style={styles.helpText}>
                横向滑动棋盘任意一行，行内可滑动砖会向空白边界平移。灰色边缘砖固定，带数字角标的堆叠砖会先露出上层。
              </Text>
              <Text style={styles.helpText}>
                2 个及以上同图案砖块只要处在同一行或同一列，且中间没有任何砖块阻挡，就会在滑动后自动消除。也可以先后点击两块符合条件的砖手动消除。
              </Text>
              <Text style={styles.helpText}>
                消除会扩大空白区域，并触发最多 3 层连锁。清空所有砖块即可通关当前楼层。
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setShowHelp(false)}
            >
              <Text style={styles.modalButtonText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showSecret} transparent animationType="fade">
        <View style={styles.modalShade}>
          <View style={styles.secretCard}>
            <Text style={styles.helpTitle}>口令补给</Text>
            <TextInput
              style={styles.secretInput}
              value={secretText}
              onChangeText={setSecretText}
              placeholder="输入两个字口令"
              placeholderTextColor="#A7ADB8"
              autoFocus
            />
            <TouchableOpacity style={styles.modalButton} onPress={claimSecretBonus}>
              <Text style={styles.modalButtonText}>
                {dailyClaimed ? "今日已领取" : "领取道具"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalGhostButton}
              onPress={() => {
                setShowSecret(false);
                setSecretText("");
              }}
            >
              <Text style={styles.modalGhostText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F2EA",
  },
  topBar: {
    minHeight: 52,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backText: {
    width: 72,
    color: "#2D7DD2",
    fontSize: 16,
    fontWeight: "700",
  },
  title: {
    color: "#2D2A32",
    fontSize: 22,
    fontWeight: "900",
  },
  topActions: {
    width: 72,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  circleButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#2D7DD2",
    alignItems: "center",
    justifyContent: "center",
  },
  circleButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  stats: {
    marginHorizontal: 14,
    marginBottom: 8,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(45,42,50,0.08)",
  },
  statItem: {
    minWidth: 68,
    alignItems: "center",
  },
  statLabel: {
    color: "#77737D",
    fontSize: 12,
    fontWeight: "700",
  },
  statValue: {
    marginTop: 2,
    color: "#2D2A32",
    fontSize: 18,
    fontWeight: "900",
  },
  boardWrap: {
    flex: 1,
    minHeight: 320,
    justifyContent: "center",
    alignItems: "center",
  },
  board: {
    position: "relative",
    backgroundColor: "#DCE8E4",
    borderWidth: 3,
    borderColor: "#2D7DD2",
    borderRadius: 8,
  },
  cell: {
    position: "absolute",
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  emptyCell: {
    backgroundColor: "rgba(255,255,255,0.24)",
    borderColor: "rgba(255,255,255,0.24)",
  },
  selectedCell: {
    borderColor: "#FF4F79",
    borderWidth: 3,
  },
  hintCell: {
    borderColor: "#FFB84D",
    borderWidth: 3,
    backgroundColor: "#FFF7D1",
  },
  tileText: {
    textAlign: "center",
  },
  stackBadge: {
    position: "absolute",
    right: 1,
    top: 1,
    minWidth: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#2D2A32",
    alignItems: "center",
    justifyContent: "center",
  },
  stackText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
  },
  message: {
    marginHorizontal: 16,
    marginBottom: 8,
    color: "#5B5663",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  toolBar: {
    paddingHorizontal: 14,
    flexDirection: "row",
    gap: 8,
  },
  toolButton: {
    flex: 1,
    minHeight: 66,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(45,42,50,0.08)",
  },
  toolDisabled: {
    opacity: 0.38,
  },
  toolIcon: {
    color: "#2D7DD2",
    fontSize: 24,
    fontWeight: "900",
    lineHeight: 26,
  },
  toolText: {
    color: "#2D2A32",
    fontSize: 12,
    fontWeight: "800",
  },
  toolCount: {
    color: "#FF4F79",
    fontSize: 11,
    fontWeight: "900",
  },
  bottomActions: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 16,
    flexDirection: "row",
    gap: 10,
  },
  secretButton: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    backgroundColor: "#2D7DD2",
    alignItems: "center",
    justifyContent: "center",
  },
  secretButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  restartButton: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    backgroundColor: "#3D405B",
    alignItems: "center",
    justifyContent: "center",
  },
  restartButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(45,42,50,0.58)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
  },
  overlayCard: {
    width: Math.min(width - 48, 320),
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    padding: 24,
    alignItems: "center",
  },
  overlayEmoji: {
    fontSize: 44,
    marginBottom: 8,
  },
  overlayTitle: {
    color: "#2D2A32",
    fontSize: 24,
    fontWeight: "900",
    marginBottom: 4,
  },
  overlaySub: {
    color: "#77737D",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 14,
  },
  overlayScoreRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    marginBottom: 4,
  },
  overlayScoreLabel: {
    color: "#77737D",
    fontSize: 14,
    fontWeight: "800",
  },
  overlayScoreValue: {
    color: "#FF4F79",
    fontSize: 32,
    fontWeight: "900",
  },
  overlayBonus: {
    color: "#2FAF76",
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 16,
  },
  primaryButton: {
    width: "100%",
    height: 44,
    borderRadius: 8,
    backgroundColor: "#2D7DD2",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  ghostButton: {
    paddingTop: 14,
    paddingHorizontal: 16,
  },
  ghostButtonText: {
    color: "#77737D",
    fontSize: 14,
    fontWeight: "800",
  },
  modalShade: {
    flex: 1,
    backgroundColor: "rgba(45,42,50,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  helpCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    padding: 22,
  },
  secretCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    padding: 22,
  },
  helpTitle: {
    color: "#2D2A32",
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: 12,
  },
  helpText: {
    color: "#5B5663",
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 23,
    marginBottom: 12,
  },
  modalButton: {
    height: 44,
    borderRadius: 8,
    backgroundColor: "#2D7DD2",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  modalButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  modalGhostButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 14,
  },
  modalGhostText: {
    color: "#77737D",
    fontSize: 14,
    fontWeight: "800",
  },
  secretInput: {
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D8DDE6",
    paddingHorizontal: 14,
    color: "#2D2A32",
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    backgroundColor: "#F7F8FA",
  },
});
