import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  getPopstarMaxLevel,
  savePopstarMaxLevel,
} from "../../../utils/storage";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";

const GAP = 2;
const PAD = 12;
const MODE = { LEVEL: "level", ENDLESS: "endless" };
const ENDLESS_COLS = 10;
const ENDLESS_COLORS = 5;
const ENDLESS_SIDE_MARGIN = 10;
const ENDLESS_VERTICAL_CHROME = 44 + 42 + 44;

const STAR_IMAGES = [
  require("./img/star_red.png"),
  require("./img/star_yellow.png"),
  require("./img/star_green.png"),
  require("./img/star_blue.png"),
  require("./img/star_orange.png"),
  require("./img/star_purple.png"),
];
const SOUND_SELECT = require("../../../assets/audio/select.mp3");
const SOUND_CLEAR = require("../../../assets/audio/clear.mp3");

const LEVELS = [
  {
    id: 1,
    target: 800,
    label: "第一关",
    rows: 8,
    cols: 10,
    colors: 4,
    desc: "8×10",
  },
  {
    id: 2,
    target: 1500,
    label: "第二关",
    rows: 9,
    cols: 10,
    colors: 4,
    desc: "9×10",
  },
  {
    id: 3,
    target: 2500,
    label: "第三关",
    rows: 10,
    cols: 10,
    colors: 5,
    desc: "10×10",
  },
  {
    id: 4,
    target: 4000,
    label: "第四关",
    rows: 11,
    cols: 10,
    colors: 5,
    desc: "11×10",
  },
  {
    id: 5,
    target: 6000,
    label: "第五关",
    rows: 12,
    cols: 10,
    colors: 6,
    desc: "12×10",
  },
];

// ---- 工具函数 ----
function getDims(board) {
  return { rows: board.length, cols: board[0]?.length || 0 };
}

function randomStar(numColors) {
  return Math.floor(Math.random() * numColors);
}

function createBoard(rows, cols, numColors) {
  const b = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) b[r][c] = randomStar(numColors);
  return b;
}

function boardWithMoves(rows, cols, numColors) {
  for (let i = 0; i < 100; i++) {
    const b = createBoard(rows, cols, numColors);
    if (findAllGroups(b).length > 0) return b;
  }
  return createBoard(rows, cols, numColors);
}

// BFS 找到同色连通块
function findGroup(board, r, c) {
  const color = board[r][c];
  if (color === null) return [];
  const { rows, cols } = getDims(board);
  const visited = new Set();
  const group = [];
  const stack = [[r, c]];
  while (stack.length > 0) {
    const [cr, cc] = stack.pop();
    const key = `${cr},${cc}`;
    if (visited.has(key)) continue;
    visited.add(key);
    group.push([cr, cc]);
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (
        nr >= 0 &&
        nr < rows &&
        nc >= 0 &&
        nc < cols &&
        board[nr][nc] === color
      )
        stack.push([nr, nc]);
    }
  }
  return group;
}

// 找到所有 >=2 的同色连通块
function findAllGroups(board) {
  const { rows, cols } = getDims(board);
  const visited = new Set();
  const groups = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c] === null) continue;
      const key = `${r},${c}`;
      if (visited.has(key)) continue;
      const group = findGroup(board, r, c);
      group.forEach(([gr, gc]) => visited.add(`${gr},${gc}`));
      if (group.length >= 2) groups.push(group);
    }
  }
  return groups;
}

// 计算剩余星星数
function countRemaining(board) {
  const { rows, cols } = getDims(board);
  let count = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (board[r][c] !== null) count++;
  return count;
}

// 消除分数：n² × 5
function elimScore(n) {
  return n * n * 5;
}

// 终局奖励
function calcBonus(remaining) {
  if (remaining > 10) return 0;
  if (remaining === 0) return 2000;
  return 2000 - remaining * 5;
}

// 重力下落 + 列左移
function applyGravity(board) {
  const { rows, cols } = getDims(board);
  // Step 1: 每列下落
  const afterGravity = Array.from({ length: rows }, () =>
    Array(cols).fill(null),
  );
  for (let c = 0; c < cols; c++) {
    let wr = rows - 1;
    for (let r = rows - 1; r >= 0; r--) {
      if (board[r][c] !== null) {
        afterGravity[wr][c] = board[r][c];
        wr--;
      }
    }
  }
  // Step 2: 空列左移
  const result = Array.from({ length: rows }, () => Array(cols).fill(null));
  let newC = 0;
  for (let c = 0; c < cols; c++) {
    if (afterGravity[rows - 1][c] !== null) {
      for (let r = 0; r < rows; r++) result[r][newC] = afterGravity[r][c];
      newC++;
    }
  }
  return result;
}

// 无限模式仅按列下落，并从顶部补满空位。
function refillFromTop(board, numColors) {
  const { rows, cols } = getDims(board);
  const result = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (let c = 0; c < cols; c++) {
    let wr = rows - 1;
    for (let r = rows - 1; r >= 0; r--) {
      if (board[r][c] !== null) {
        result[wr][c] = board[r][c];
        wr--;
      }
    }
    while (wr >= 0) {
      result[wr][c] = randomStar(numColors);
      wr--;
    }
  }
  return findAllGroups(result).length > 0
    ? result
    : boardWithMoves(rows, cols, numColors);
}

// ---- 覆盖层组件 ----
function ResultOverlay({
  type,
  score,
  bonus,
  remaining,
  level,
  isLast,
  onNext,
  onRetry,
  onBack,
  onClose,
}) {
  const won = type === "won";
  return (
    <GameResultOverlay
      result={won ? "win" : "lose"}
      title={won ? (isLast ? "全部通关！" : "恭喜过关！") : "游戏结束"}
      onClose={onClose}
      reward={{ coins: won ? 10 : 5, exp: won ? 10 : 5 }}
      persistReward
      subtitle={won ? `${level.label} 完成` : undefined}
      stats={[
        { label: "得分", value: score },
        bonus > 0 && { label: "终局奖励", value: `+${bonus}` },
        { label: "剩余星星", value: `${remaining} 个` },
      ].filter(Boolean)}
      primaryLabel={won && !isLast ? "下一关" : won ? undefined : "再试一次"}
      onPrimaryPress={won && !isLast ? onNext : won ? undefined : onRetry}
      secondaryLabel="返回首页"
      onSecondaryPress={onBack}
    />
  );
}

// ---- 主组件 ----
export default function PopStarGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const gameMode = requestedMode === MODE.ENDLESS ? MODE.ENDLESS : MODE.LEVEL;
  const isEndless = gameMode === MODE.ENDLESS;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const endlessBoardW = windowWidth - ENDLESS_SIDE_MARGIN * 2;
  const endlessCell = Math.max(1, endlessBoardW / ENDLESS_COLS);
  const endlessAvailableH =
    windowHeight - insets.top - insets.bottom - ENDLESS_VERTICAL_CHROME;
  const endlessRows = Math.max(1, Math.floor(endlessAvailableH / endlessCell));
  const endlessBoardH = endlessRows * endlessCell;
  const initialLevel = LEVELS[0];
  const [board, setBoard] = useState(() =>
    isEndless
      ? boardWithMoves(endlessRows, ENDLESS_COLS, ENDLESS_COLORS)
      : boardWithMoves(
          initialLevel.rows,
          initialLevel.cols,
          initialLevel.colors,
        ),
  );
  const [score, setScore] = useState(0);
  const [levelIdx, setLevelIdx] = useState(0);
  const [maxUnlocked, setMaxUnlocked] = useState(0);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState("playing");
  const [hammerN, setHammerN] = useState(3);
  const [refreshN, setRefreshN] = useState(2);
  const [rainbowN, setRainbowN] = useState(1);
  const [tool, setTool] = useState(null);
  const [bonus, setBonus] = useState(0);
  const [finalRemaining, setFinalRemaining] = useState(0);

  const selectSound = useRef(null);
  const clearSound = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound: s1 } = await createGameSoundAsync(SOUND_SELECT, {
          volume: 0.4,
        });
        selectSound.current = s1;
      } catch {}
      try {
        const { sound: s2 } = await createGameSoundAsync(SOUND_CLEAR, {
          volume: 0.5,
        });
        clearSound.current = s2;
      } catch {}
    })();
    return () => {
      if (selectSound.current) selectSound.current.unloadAsync();
      if (clearSound.current) clearSound.current.unloadAsync();
    };
  }, []);

  const playSelect = useCallback(async () => {
    if (selectSound.current) {
      try {
        await selectSound.current.replayAsync();
      } catch {}
    }
  }, []);

  const playClear = useCallback(async () => {
    if (clearSound.current) {
      try {
        await clearSound.current.replayAsync();
      } catch {}
    }
  }, []);

  const level = LEVELS[levelIdx];
  const levelRows = level.rows;
  const levelCols = level.cols;
  const numColors = level.colors;
  const groups = useMemo(() => findAllGroups(board), [board]);

  // 动态计算格子大小
  const cell = useMemo(() => {
    const maxBoardW = windowWidth - 24;
    const maxBoardH = windowHeight - insets.top - insets.bottom - 210;
    const byWidth = (maxBoardW - PAD * 2 - GAP * (levelCols - 1)) / levelCols;
    const byHeight = (maxBoardH - PAD * 2 - GAP * (levelRows - 1)) / levelRows;
    return Math.max(24, Math.floor(Math.min(byWidth, byHeight)));
  }, [
    insets.bottom,
    insets.top,
    levelCols,
    levelRows,
    windowHeight,
    windowWidth,
  ]);
  const boardW = cell * levelCols + GAP * (levelCols - 1) + PAD * 2;
  const boardH = cell * levelRows + GAP * (levelRows - 1) + PAD * 2 + 4;

  // 加载进度
  useEffect(() => {
    if (isEndless) return;
    getPopstarMaxLevel().then((maxLv) => {
      const unlocked = Math.min(maxLv + 1, LEVELS.length - 1);
      if (unlocked > 0) {
        setMaxUnlocked(unlocked);
        setLevelIdx(unlocked);
      }
      initLevel(unlocked > 0 ? unlocked : 0);
    });
  }, [isEndless]);

  useEffect(() => {
    if (!isEndless) return;
    setBoard((current) => {
      const { rows, cols } = getDims(current);
      if (rows === endlessRows && cols === ENDLESS_COLS) return current;
      return boardWithMoves(endlessRows, ENDLESS_COLS, ENDLESS_COLORS);
    });
  }, [endlessRows, isEndless]);

  function initLevel(lv) {
    const l = LEVELS[lv];
    const b = boardWithMoves(l.rows, l.cols, l.colors);
    setBoard(b);
    setScore(0);
    setSelected(null);
    setStatus("playing");
    setTool(null);
    setHammerN(3);
    setRefreshN(2);
    setRainbowN(1);
    setBonus(0);
    setFinalRemaining(0);
  }

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isEndless) {
      setBoard(boardWithMoves(endlessRows, ENDLESS_COLS, ENDLESS_COLORS));
      setScore(0);
      setSelected(null);
      setStatus("playing");
      return;
    }
    initLevel(levelIdx);
  }, [endlessRows, isEndless, levelIdx]);

  const goLevel = useCallback((newLv) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLevelIdx(newLv);
    initLevel(newLv);
  }, []);

  const unlockNext = useCallback(() => {
    if (levelIdx >= maxUnlocked) {
      const newMax = Math.min(levelIdx + 1, LEVELS.length - 1);
      setMaxUnlocked(newMax);
      savePopstarMaxLevel(levelIdx);
    }
  }, [levelIdx, maxUnlocked]);

  // 消除选中块
  const eliminate = useCallback(() => {
    if (!selected || selected.length < 2) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playClear();

    const gain = elimScore(selected.length);
    const newScore = score + gain;

    const newBoard = board.map((row) => [...row]);
    selected.forEach(([r, c]) => {
      newBoard[r][c] = null;
    });

    const afterGravity = applyGravity(newBoard);
    const rem = countRemaining(afterGravity);
    const grps = findAllGroups(afterGravity);

    setBoard(afterGravity);
    setScore(newScore);
    setSelected(null);

    if (grps.length === 0) {
      const b = calcBonus(rem);
      setTimeout(() => {
        setBonus(b);
        setFinalRemaining(rem);
        setScore(newScore + b);
        if (newScore + b >= level.target) {
          setStatus("won");
          unlockNext();
        } else {
          setStatus("lost");
        }
      }, 400);
    } else if (newScore >= level.target) {
      setTimeout(() => {
        setBonus(0);
        setFinalRemaining(rem);
        setStatus("won");
        unlockNext();
      }, 400);
    }
  }, [selected, board, score, level, unlockNext, playClear]);

  const eliminateEndless = useCallback(
    (group) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playClear();
      const newBoard = board.map((row) => [...row]);
      group.forEach(([r, c]) => {
        newBoard[r][c] = null;
      });
      setBoard(refillFromTop(newBoard, ENDLESS_COLORS));
      setScore((current) => current + elimScore(group.length));
    },
    [board, playClear],
  );

  // 点击格子
  const handleCell = useCallback(
    (r, c) => {
      if (status !== "playing") return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (isEndless) {
        const group = findGroup(board, r, c);
        if (group.length >= 2) eliminateEndless(group);
        return;
      }

      // 锤子模式
      if (tool === "hammer") {
        if (board[r][c] === null) return;
        const newBoard = board.map((row) => [...row]);
        newBoard[r][c] = null;
        const after = applyGravity(newBoard);
        const grps = findAllGroups(after);
        const rem = countRemaining(after);
        setBoard(after);
        setHammerN((n) => n - 1);
        if (hammerN <= 1) setTool(null);
        playClear();

        if (grps.length === 0) {
          const b = calcBonus(rem);
          setTimeout(() => {
            setBonus(b);
            setFinalRemaining(rem);
            setScore((s) => {
              const final = s + b;
              if (final >= level.target) {
                setStatus("won");
                unlockNext();
              } else {
                setStatus("lost");
              }
              return final;
            });
          }, 400);
        } else if (score >= level.target) {
          setTimeout(() => {
            setBonus(0);
            setFinalRemaining(rem);
            setStatus("won");
            unlockNext();
          }, 400);
        }
        return;
      }

      // 彩虹模式
      if (tool === "rainbow") {
        const color = board[r][c];
        if (color === null) return;
        const otherColors = [];
        for (let i = 0; i < numColors; i++)
          if (i !== color) otherColors.push(i);
        const newColor =
          otherColors[Math.floor(Math.random() * otherColors.length)];
        const newBoard = board.map((row) => [...row]);
        const { rows: bRows, cols: bCols } = getDims(newBoard);
        for (let rr = 0; rr < bRows; rr++)
          for (let cc = 0; cc < bCols; cc++)
            if (newBoard[rr][cc] === color) newBoard[rr][cc] = newColor;
        const grps = findAllGroups(newBoard);
        const rem = countRemaining(newBoard);
        setBoard(newBoard);
        setRainbowN((n) => n - 1);
        setTool(null);
        setSelected(null);

        if (grps.length === 0) {
          const b = calcBonus(rem);
          setTimeout(() => {
            setBonus(b);
            setFinalRemaining(rem);
            setScore((s) => {
              const final = s + b;
              if (final >= level.target) {
                setStatus("won");
                unlockNext();
              } else {
                setStatus("lost");
              }
              return final;
            });
          }, 400);
        } else if (score >= level.target) {
          setTimeout(() => {
            setBonus(0);
            setFinalRemaining(rem);
            setStatus("won");
            unlockNext();
          }, 400);
        }
        return;
      }

      // 正常模式
      if (board[r][c] === null) return;
      const group = findGroup(board, r, c);
      if (group.length < 2) {
        setSelected(null);
        return;
      }

      if (selected) {
        const selKeys = new Set(selected.map(([sr, sc]) => `${sr},${sc}`));
        if (selKeys.has(`${r},${c}`)) {
          eliminate();
          return;
        }
      }
      setSelected(group);
      setTool(null);
      playSelect();
    },
    [
      status,
      isEndless,
      tool,
      board,
      score,
      level,
      hammerN,
      numColors,
      selected,
      eliminate,
      eliminateEndless,
      unlockNext,
      playSelect,
      playClear,
    ],
  );

  const useHammer = () => {
    if (hammerN <= 0 || status !== "playing") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTool(tool === "hammer" ? null : "hammer");
    setSelected(null);
  };

  const useRefresh = () => {
    if (refreshN <= 0 || status !== "playing") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const b = boardWithMoves(levelRows, levelCols, numColors);
    setBoard(b);
    setSelected(null);
    setTool(null);
    setRefreshN((n) => n - 1);
  };

  const useRainbow = () => {
    if (rainbowN <= 0 || status !== "playing") return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTool(tool === "rainbow" ? null : "rainbow");
    setSelected(null);
  };

  const selSet = useMemo(() => {
    if (!selected) return null;
    return new Set(selected.map(([sr, sc]) => `${sr},${sc}`));
  }, [selected]);

  const progress = Math.min(score / level.target, 1);

  if (isEndless) {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader
          title="消灭星星 · 无限模式"
          onBack={() => router.back()}
          onRestart={restart}
        />
        <View style={st.endlessScoreBar}>
          <Text style={st.endlessModeText}>点击即消 · 顶部补满</Text>
          <Text style={st.endlessScoreText}>得分 {score}</Text>
        </View>
        <View style={st.endlessBoardWrap}>
          <View
            style={[
              st.endlessBoard,
              { width: endlessBoardW, height: endlessBoardH },
            ]}
          >
            {board.map((row, r) =>
              row.map((star, c) => (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  onPress={() => handleCell(r, c)}
                  activeOpacity={0.55}
                  style={[
                    st.cell,
                    {
                      left: c * endlessCell,
                      top: r * endlessCell,
                      width: endlessCell,
                      height: endlessCell,
                    },
                  ]}
                >
                  <Image
                    source={STAR_IMAGES[star]}
                    style={{ width: endlessCell, height: endlessCell }}
                    resizeMode="contain"
                  />
                </TouchableOpacity>
              )),
            )}
          </View>
        </View>
        <View pointerEvents="none" style={st.endlessHint}>
          <Text style={st.endlessHintText}>
            点击 2 个或以上相连星星直接消除
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      {/* 顶部栏 */}
      <GameHeader
        title="消灭星星"
        onBack={() => router.back()}
        onRestart={restart}
      />
      <Text style={st.lvText}>
        {level.label} · {level.desc}
      </Text>

      {/* 目标分数进度条 */}
      <View style={st.progressWrap}>
        <View style={st.progressBar}>
          <View style={[st.progressFill, { width: `${progress * 100}%` }]} />
        </View>
        <Text style={st.progressText}>
          {score} / {level.target}
        </Text>
      </View>

      {/* 提示信息 */}
      <View style={st.hintRow}>
        <Text style={st.hintText}>
          {tool === "hammer"
            ? "🔨 锤子模式：点击消除单个星星"
            : tool === "rainbow"
              ? "🌈 彩虹模式：点击星星替换该颜色"
              : selected
                ? `已选 ${selected.length} 个同色星星 · 可得 ${elimScore(selected.length)} 分`
                : groups.length === 0
                  ? "无可消除的星星"
                  : "点击同色相连的星星（≥2个）"}
        </Text>
      </View>

      {/* 游戏面板 */}
      <View style={st.boardWrap}>
        <View style={[st.board, { width: boardW, height: boardH }]}>
          {board.map((row, r) =>
            row.map((star, c) => {
              const inSel = selSet && selSet.has(`${r},${c}`);
              const isEmpty = star === null;
              return (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  onPress={() => handleCell(r, c)}
                  activeOpacity={isEmpty ? 1 : 0.6}
                  disabled={isEmpty}
                  style={[
                    st.cell,
                    {
                      left: c * (cell + GAP) + PAD,
                      top: r * (cell + GAP) + PAD,
                      width: cell,
                      height: cell,
                    },
                    inSel && st.cellSelected,
                    tool === "hammer" && !isEmpty && st.cellHammer,
                    tool === "rainbow" && !isEmpty && st.cellRainbow,
                  ]}
                >
                  {!isEmpty && (
                    <Image
                      source={STAR_IMAGES[star]}
                      style={{ width: cell, height: cell }}
                      resizeMode="contain"
                    />
                  )}
                </TouchableOpacity>
              );
            }),
          )}
        </View>
      </View>

      {/* 道具栏 */}
      <View style={st.toolBar}>
        <TouchableOpacity
          style={[
            st.toolBtn,
            tool === "hammer" && st.toolActive,
            hammerN === 0 && st.toolDisabled,
          ]}
          onPress={useHammer}
          disabled={hammerN === 0}
        >
          <Text style={st.toolIcon}>🔨</Text>
          <Text style={st.toolLabel}>锤子</Text>
          <Text style={st.toolCount}>×{hammerN}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[st.toolBtn, refreshN === 0 && st.toolDisabled]}
          onPress={useRefresh}
          disabled={refreshN === 0}
        >
          <Text style={st.toolIcon}>🔀</Text>
          <Text style={st.toolLabel}>刷新</Text>
          <Text style={st.toolCount}>×{refreshN}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            st.toolBtn,
            tool === "rainbow" && st.toolActive,
            rainbowN === 0 && st.toolDisabled,
          ]}
          onPress={useRainbow}
          disabled={rainbowN === 0}
        >
          <Text style={st.toolIcon}>🌈</Text>
          <Text style={st.toolLabel}>彩虹</Text>
          <Text style={st.toolCount}>×{rainbowN}</Text>
        </TouchableOpacity>
      </View>

      {/* 关卡切换按钮 */}
      <View style={st.levelNav}>
        <TouchableOpacity
          style={[
            st.lvBtn,
            (levelIdx === 0 || status !== "playing") && st.lvBtnDisabled,
          ]}
          onPress={() => goLevel(levelIdx - 1)}
          disabled={levelIdx === 0 || status !== "playing"}
        >
          <Text style={st.lvBtnText}>◀ 上一关</Text>
        </TouchableOpacity>

        <Text style={st.lvIndicator}>
          第 {levelIdx + 1}/{LEVELS.length} 关
        </Text>

        <TouchableOpacity
          style={[
            st.lvBtn,
            (levelIdx >= maxUnlocked || status !== "playing") && st.lvBtnLocked,
          ]}
          onPress={() => goLevel(levelIdx + 1)}
          disabled={levelIdx >= maxUnlocked || status !== "playing"}
        >
          <Text style={st.lvBtnText}>
            {levelIdx >= maxUnlocked
              ? "🔒 未解锁"
              : status !== "playing"
                ? "---"
                : "下一关 ▶"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 结果覆盖层 */}
      {(status === "won" || status === "lost") && (
        <ResultOverlay
          type={status}
          score={score}
          bonus={bonus}
          remaining={finalRemaining}
          level={level}
          isLast={levelIdx === LEVELS.length - 1}
          onNext={() => goLevel(levelIdx + 1)}
          onRetry={restart}
          onBack={() => router.back()}
          onClose={() => setStatus("playing")}
        />
      )}
    </SafeAreaView>
  );
}

// ---- 样式 ----
const st = StyleSheet.create({
  container: sharedStyles.container,
  endlessScoreBar: {
    minHeight: 42,
    paddingHorizontal: ENDLESS_SIDE_MARGIN + 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  endlessBoardWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  endlessBoard: {
    position: "relative",
    backgroundColor: "#050611",
    overflow: "hidden",
  },
  endlessModeText: {
    color: "#d7def6",
    fontSize: 12,
    fontWeight: "700",
  },
  endlessScoreText: {
    color: "#FFD93D",
    fontSize: 16,
    fontWeight: "900",
  },
  endlessHint: {
    alignItems: "center",
    paddingTop: 6,
    paddingBottom: 10,
  },
  endlessHintText: {
    color: "#d7def6",
    fontSize: 12,
    fontWeight: "700",
  },
  lvText: { fontSize: 12, color: "#d7def6", marginTop: 2, textAlign: "center" },
  topAct: { flexDirection: "row", alignItems: "center", gap: 8 },
  rstBtn: sharedStyles.refreshBtn,
  rstBtnT: sharedStyles.refreshBtnText,

  progressWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 6,
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: "#333",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#FFD93D",
    borderRadius: 4,
  },
  progressText: {
    fontSize: 13,
    color: "#FFD93D",
    fontWeight: "600",
    minWidth: 80,
    textAlign: "right",
  },

  hintRow: {
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 16,
  },
  hintText: {
    fontSize: 13,
    color: "#d7def6",
    textAlign: "center",
  },

  boardWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  board: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 16,
    position: "relative",
  },
  cell: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
  },
  cellSelected: {
    borderWidth: 3,
    borderColor: "#fff",
    borderRadius: 20,
    shadowColor: "#fff",
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
    transform: [{ scale: 1.08 }],
  },
  cellHammer: {
    borderWidth: 2,
    borderColor: "#FFD93D",
    borderStyle: "dashed",
  },
  cellRainbow: {
    borderWidth: 2,
    borderColor: "#fff",
  },

  toolBar: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 8,
  },
  toolBtn: {
    alignItems: "center",
    backgroundColor: "#2a2a3e",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
    minWidth: 72,
  },
  toolActive: {
    backgroundColor: "#4D96FF",
  },
  toolDisabled: {
    opacity: 0.3,
  },
  toolIcon: { fontSize: 22 },
  toolLabel: { fontSize: 12, color: "#aaa", marginTop: 2 },
  toolCount: { fontSize: 12, color: "#FFD93D", fontWeight: "600" },

  levelNav: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 16,
    gap: 12,
  },
  lvBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#4D96FF",
    borderRadius: 20,
  },
  lvBtnDisabled: { backgroundColor: "#333" },
  lvBtnLocked: { backgroundColor: "#333" },
  lvBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  lvIndicator: { fontSize: 14, color: "#aaa", fontWeight: "600" },
});
