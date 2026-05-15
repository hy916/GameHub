import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPopstarMaxLevel, savePopstarMaxLevel } from '@/utils/storage';

const { width: SW, height: SH } = Dimensions.get('window');
const GAP = 2;
const PAD = 12;

const STAR_COLORS = ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#FF922B', '#CC5DE8'];
const COLOR_NAMES = ['红', '黄', '绿', '蓝', '橙', '紫'];
const STAR_IMAGES = [
  require('../../../assets/balls/star_red.png'),
  require('../../../assets/balls/star_yellow.png'),
  require('../../../assets/balls/star_green.png'),
  require('../../../assets/balls/star_blue.png'),
  require('../../../assets/balls/star_orange.png'),
  require('../../../assets/balls/star_purple.png'),
];
const SOUND_SELECT = require('../../../assets/audio/select.mp3');
const SOUND_CLEAR = require('../../../assets/audio/clear.mp3');

const LEVELS = [
  { id: 1, target: 800,  label: '第一关', rows: 8,  cols: 10, colors: 4, desc: '8×10' },
  { id: 2, target: 1500, label: '第二关', rows: 9,  cols: 10, colors: 4, desc: '9×10' },
  { id: 3, target: 2500, label: '第三关', rows: 10, cols: 10, colors: 5, desc: '10×10' },
  { id: 4, target: 4000, label: '第四关', rows: 11, cols: 10, colors: 5, desc: '11×10' },
  { id: 5, target: 6000, label: '第五关', rows: 12, cols: 10, colors: 6, desc: '12×10' },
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
    for (let c = 0; c < cols; c++)
      b[r][c] = randomStar(numColors);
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
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc] === color)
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
    for (let c = 0; c < cols; c++)
      if (board[r][c] !== null) count++;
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
  const afterGravity = Array.from({ length: rows }, () => Array(cols).fill(null));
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
      for (let r = 0; r < rows; r++)
        result[r][newC] = afterGravity[r][c];
      newC++;
    }
  }
  return result;
}

// ---- 覆盖层组件 ----
function ResultOverlay({ type, score, bonus, remaining, level, isLast, onNext, onRetry, onBack }) {
  const won = type === 'won';
  return (
    <View style={oy.overlay}>
      <View style={oy.card}>
        <Text style={oy.emoji}>{won ? '🎉' : '😞'}</Text>
        <Text style={oy.title}>
          {won ? (isLast ? '全部通关！' : '恭喜过关！') : '游戏结束'}
        </Text>
        {won && <Text style={oy.label}>{level.label} 完成</Text>}
        <View style={oy.scoreRow}>
          <Text style={oy.scoreLabel}>得分</Text>
          <Text style={oy.scoreVal}>{score}</Text>
        </View>
        {bonus > 0 && (
          <View style={oy.bonusRow}>
            <Text style={oy.bonusLabel}>终局奖励</Text>
            <Text style={oy.bonusVal}>+{bonus}</Text>
          </View>
        )}
        <Text style={oy.remain}>剩余星星：{remaining} 个</Text>
        {won && !isLast && (
          <TouchableOpacity style={oy.btn} onPress={onNext}>
            <Text style={oy.btnText}>下一关 ▶</Text>
          </TouchableOpacity>
        )}
        {!won && (
          <TouchableOpacity style={oy.btn} onPress={onRetry}>
            <Text style={oy.btnText}>再试一次</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={oy.backBtn} onPress={onBack}>
          <Text style={oy.backText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const oy = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    minWidth: 270,
  },
  emoji: { fontSize: 48, marginBottom: 10 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 6 },
  label: { fontSize: 14, color: '#888', marginBottom: 12 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  scoreLabel: { fontSize: 15, color: '#666' },
  scoreVal: { fontSize: 32, fontWeight: 'bold', color: '#FF6B6B' },
  bonusRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 4 },
  bonusLabel: { fontSize: 13, color: '#6BCB77' },
  bonusVal: { fontSize: 20, fontWeight: 'bold', color: '#6BCB77' },
  remain: { fontSize: 13, color: '#aaa', marginBottom: 18 },
  btn: {
    backgroundColor: '#4D96FF',
    paddingHorizontal: 36,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 8,
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  backBtn: { paddingVertical: 8 },
  backText: { color: '#888', fontSize: 14 },
});

// ---- 主组件 ----
export default function PopStarGame() {
  const initialLevel = LEVELS[0];
  const [board, setBoard] = useState(() =>
    boardWithMoves(initialLevel.rows, initialLevel.cols, initialLevel.colors)
  );
  const [score, setScore] = useState(0);
  const [levelIdx, setLevelIdx] = useState(0);
  const [maxUnlocked, setMaxUnlocked] = useState(0);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('playing');
  const [hammerN, setHammerN] = useState(3);
  const [refreshN, setRefreshN] = useState(2);
  const [rainbowN, setRainbowN] = useState(1);
  const [tool, setTool] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [finalRemaining, setFinalRemaining] = useState(0);

  const selectSound = useRef(null);
  const clearSound = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound: s1 } = await Audio.Sound.createAsync(SOUND_SELECT, { volume: 0.4 });
        selectSound.current = s1;
      } catch {}
      try {
        const { sound: s2 } = await Audio.Sound.createAsync(SOUND_CLEAR, { volume: 0.5 });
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
      try { await selectSound.current.replayAsync(); } catch {}
    }
  }, []);

  const playClear = useCallback(async () => {
    if (clearSound.current) {
      try { await clearSound.current.replayAsync(); } catch {}
    }
  }, []);

  const level = LEVELS[levelIdx];
  const levelRows = level.rows;
  const levelCols = level.cols;
  const numColors = level.colors;
  const remaining = useMemo(() => countRemaining(board), [board]);
  const groups = useMemo(() => findAllGroups(board), [board]);

  // 动态计算格子大小
  const cell = useMemo(
    () => Math.floor((SW - PAD * 2 - GAP * (levelCols - 1)) / levelCols),
    [levelCols]
  );
  const boardW = cell * levelCols + GAP * (levelCols - 1) + PAD * 2;
  const boardH = cell * levelRows + GAP * (levelRows - 1) + PAD * 2 + 4;

  // 加载进度
  useEffect(() => {
    getPopstarMaxLevel().then((maxLv) => {
      const unlocked = Math.min(maxLv + 1, LEVELS.length - 1);
      if (unlocked > 0) {
        setMaxUnlocked(unlocked);
        setLevelIdx(unlocked);
      }
      initLevel(unlocked > 0 ? unlocked : 0);
    });
  }, []);

  function initLevel(lv) {
    const l = LEVELS[lv];
    const b = boardWithMoves(l.rows, l.cols, l.colors);
    setBoard(b);
    setScore(0);
    setSelected(null);
    setStatus('playing');
    setTool(null);
    setHammerN(3);
    setRefreshN(2);
    setRainbowN(1);
    setBonus(0);
    setFinalRemaining(0);
  }

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    initLevel(levelIdx);
  }, [levelIdx]);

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
          setStatus('won');
          unlockNext();
        } else {
          setStatus('lost');
        }
      }, 400);
    } else if (newScore >= level.target) {
      setTimeout(() => {
        setBonus(0);
        setFinalRemaining(rem);
        setStatus('won');
        unlockNext();
      }, 400);
    }
  }, [selected, board, score, level, unlockNext, playClear]);

  // 点击格子
  const handleCell = useCallback((r, c) => {
    if (status !== 'playing') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // 锤子模式
    if (tool === 'hammer') {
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
              setStatus('won');
              unlockNext();
            } else {
              setStatus('lost');
            }
            return final;
          });
        }, 400);
      } else if (score >= level.target) {
        setTimeout(() => {
          setBonus(0);
          setFinalRemaining(rem);
          setStatus('won');
          unlockNext();
        }, 400);
      }
      return;
    }

    // 彩虹模式
    if (tool === 'rainbow') {
      const color = board[r][c];
      if (color === null) return;
      const otherColors = [];
      for (let i = 0; i < numColors; i++)
        if (i !== color) otherColors.push(i);
      const newColor = otherColors[Math.floor(Math.random() * otherColors.length)];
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
              setStatus('won');
              unlockNext();
            } else {
              setStatus('lost');
            }
            return final;
          });
        }, 400);
      } else if (score >= level.target) {
        setTimeout(() => {
          setBonus(0);
          setFinalRemaining(rem);
          setStatus('won');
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
  }, [status, tool, board, score, level, levelIdx, maxUnlocked, hammerN, numColors, selected, eliminate, playSelect, playClear]);

  const useHammer = () => {
    if (hammerN <= 0 || status !== 'playing') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTool(tool === 'hammer' ? null : 'hammer');
    setSelected(null);
  };

  const useRefresh = () => {
    if (refreshN <= 0 || status !== 'playing') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const b = boardWithMoves(levelRows, levelCols, numColors);
    setBoard(b);
    setSelected(null);
    setTool(null);
    setRefreshN((n) => n - 1);
  };

  const useRainbow = () => {
    if (rainbowN <= 0 || status !== 'playing') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTool(tool === 'rainbow' ? null : 'rainbow');
    setSelected(null);
  };

  const selSet = useMemo(() => {
    if (!selected) return null;
    return new Set(selected.map(([sr, sc]) => `${sr},${sc}`));
  }, [selected]);

  const progress = Math.min(score / level.target, 1);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* 顶部栏 */}
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <View style={st.topMid}>
          <Text style={st.title}>消灭星星</Text>
          <Text style={st.lvText}>{level.label} · {level.desc}</Text>
        </View>
        <View style={st.topAct}>
          <TouchableOpacity style={st.helpBtn} onPress={() => setShowHelp(true)}>
            <Text style={st.helpBtnT}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.rstBtn} onPress={restart}>
            <Text style={st.rstBtnT}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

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
          {tool === 'hammer'
            ? '🔨 锤子模式：点击消除单个星星'
            : tool === 'rainbow'
              ? '🌈 彩虹模式：点击星星替换该颜色'
              : selected
                ? `已选 ${selected.length} 个同色星星 · 可得 ${elimScore(selected.length)} 分`
                : groups.length === 0
                  ? '无可消除的星星'
                  : '点击同色相连的星星（≥2个）'}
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
                    tool === 'hammer' && !isEmpty && st.cellHammer,
                    tool === 'rainbow' && !isEmpty && st.cellRainbow,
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
            })
          )}
        </View>
      </View>

      {/* 道具栏 */}
      <View style={st.toolBar}>
        <TouchableOpacity
          style={[st.toolBtn, tool === 'hammer' && st.toolActive, hammerN === 0 && st.toolDisabled]}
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
          style={[st.toolBtn, tool === 'rainbow' && st.toolActive, rainbowN === 0 && st.toolDisabled]}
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
          style={[st.lvBtn, (levelIdx === 0 || status !== 'playing') && st.lvBtnDisabled]}
          onPress={() => goLevel(levelIdx - 1)}
          disabled={levelIdx === 0 || status !== 'playing'}
        >
          <Text style={st.lvBtnText}>◀ 上一关</Text>
        </TouchableOpacity>

        <Text style={st.lvIndicator}>
          第 {levelIdx + 1}/{LEVELS.length} 关
        </Text>

        <TouchableOpacity
          style={[st.lvBtn, (levelIdx >= maxUnlocked || status !== 'playing') && st.lvBtnLocked]}
          onPress={() => goLevel(levelIdx + 1)}
          disabled={levelIdx >= maxUnlocked || status !== 'playing'}
        >
          <Text style={st.lvBtnText}>
            {levelIdx >= maxUnlocked ? '🔒 未解锁' : status !== 'playing' ? '---' : '下一关 ▶'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 结果覆盖层 */}
      {(status === 'won' || status === 'lost') && (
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
        />
      )}

      {/* 帮助弹窗 */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.hOverlay}>
          <View style={st.hCard}>
            <ScrollView style={{ maxHeight: SH * 0.6 }}>
              <Text style={st.hTitle}>消灭星星 · 玩法介绍</Text>
              <Text style={st.hText}>
                {'【基本规则】\n'}
                棋盘从 8×10 到 12×10，越往后行数越多，布满 4~6 种颜色星星。{'\n'}
                点击 2 个及以上横竖相邻、同色相连的星星即可消除。{'\n'}
                消除后上方星星下落补空；整列空了，左右列自动靠拢。{'\n'}
                每关有目标分数，达到即通关；无可消除时结算。{'\n\n'}
                {'【计分规则】\n'}
                单次得分 = 消除数量² × 5{'\n'}
                例：消 2 个=20 分；消 5 个=125 分；消 10 个=500 分{'\n\n'}
                {'终局奖励（无可消除后）：\n'}
                剩 {'>'}10 个：奖励 0{'\n'}
                剩 ≤10 个：奖励 = 2000 − 剩余数×5{'\n'}
                剩 0 个：奖励 2000 分（满分奖励）{'\n\n'}
                {'【高分技巧】\n'}
                1. 优先消大色块：分是平方增长{'\n'}
                2. 从下往上消：底部先消，上层下落更易连成大片{'\n'}
                3. 控残星、冲奖励：后期少消小孤块，力争剩≤10个拿满奖励{'\n\n'}
                {'【道具】\n'}
                🔨 锤子：消除单个任意星星{'\n'}
                🔀 刷新：重排全场星星{'\n'}
                🌈 彩虹星：将场上某颜色全部替换为另一颜色{'\n\n'}
                {'共 5 关，通关后可解锁下一关。关卡越往后棋盘越大。'}
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.hClose} onPress={() => setShowHelp(false)}>
              <Text style={st.hCloseT}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ---- 样式 ----
const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a2e' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  backText: { fontSize: 16, color: '#4D96FF', fontWeight: '600' },
  topMid: { alignItems: 'center' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#FFD93D' },
  lvText: { fontSize: 12, color: '#aaa', marginTop: 2 },
  topAct: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rstBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#4D96FF',
    justifyContent: 'center', alignItems: 'center',
  },
  rstBtnT: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  helpBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#333', justifyContent: 'center', alignItems: 'center',
  },
  helpBtnT: { fontSize: 16, fontWeight: '800', color: '#aaa' },

  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 6,
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 8,
    backgroundColor: '#333',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFD93D',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 13,
    color: '#FFD93D',
    fontWeight: '600',
    minWidth: 80,
    textAlign: 'right',
  },

  hintRow: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 16,
  },
  hintText: {
    fontSize: 13,
    color: '#888',
    textAlign: 'center',
  },

  boardWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  board: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    position: 'relative',
  },
  cell: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cellSelected: {
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 20,
    shadowColor: '#fff',
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
    transform: [{ scale: 1.08 }],
  },
  cellHammer: {
    borderWidth: 2,
    borderColor: '#FFD93D',
    borderStyle: 'dashed',
  },
  cellRainbow: {
    borderWidth: 2,
    borderColor: '#fff',
  },

  toolBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 8,
  },
  toolBtn: {
    alignItems: 'center',
    backgroundColor: '#2a2a3e',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 16,
    minWidth: 72,
  },
  toolActive: {
    backgroundColor: '#4D96FF',
  },
  toolDisabled: {
    opacity: 0.3,
  },
  toolIcon: { fontSize: 22 },
  toolLabel: { fontSize: 12, color: '#aaa', marginTop: 2 },
  toolCount: { fontSize: 12, color: '#FFD93D', fontWeight: '600' },

  levelNav: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 16,
    gap: 12,
  },
  lvBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#4D96FF',
    borderRadius: 20,
  },
  lvBtnDisabled: { backgroundColor: '#333' },
  lvBtnLocked: { backgroundColor: '#333' },
  lvBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  lvIndicator: { fontSize: 14, color: '#aaa', fontWeight: '600' },

  hOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: SH * 0.7,
    borderWidth: 1,
    borderColor: '#333',
  },
  hTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFD93D',
    textAlign: 'center',
    marginBottom: 14,
  },
  hText: { fontSize: 14, color: '#ccc', lineHeight: 22 },
  hClose: {
    marginTop: 16,
    backgroundColor: '#4D96FF',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  hCloseT: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
