import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

const SOUND_MOVE = require('../../../assets/audio/yinxiao.mp3');

const { width, height } = Dimensions.get('window');
const COLS = 4;
const ROWS = 5;
const PAD = 4;
const MAX_BOARD_H = height * 0.62;
const CELL = Math.min(
  Math.floor((width - PAD * 2) / COLS),
  Math.floor(MAX_BOARD_H / ROWS),
);
const BOARD_W = CELL * COLS;
const BOARD_H = CELL * ROWS;
const DRAG_THRESHOLD = 8;

const LAYOUTS = [
  {
    key: 'hengdao',
    name: '横刀立马',
    difficulty: '困难',
    blocks: [
      { id: 'cao', name: '曹操', row: 0, col: 1, w: 2, h: 2, color: '#c62828' },
      { id: 'guanyu', name: '关羽', row: 2, col: 1, w: 2, h: 1, color: '#2e7d32' },
      { id: 'zhangfei', name: '张飞', row: 0, col: 0, w: 1, h: 2, color: '#1565c0' },
      { id: 'zhaoyun', name: '赵云', row: 0, col: 3, w: 1, h: 2, color: '#6a1b9a' },
      { id: 'machao', name: '马超', row: 2, col: 0, w: 1, h: 2, color: '#e65100' },
      { id: 'huangzhong', name: '黄忠', row: 2, col: 3, w: 1, h: 2, color: '#00838f' },
      { id: 'b1', name: '兵', row: 4, col: 0, w: 1, h: 1, color: '#7cb342' },
      { id: 'b2', name: '兵', row: 4, col: 1, w: 1, h: 1, color: '#7cb342' },
      { id: 'b3', name: '兵', row: 4, col: 2, w: 1, h: 1, color: '#7cb342' },
      { id: 'b4', name: '兵', row: 4, col: 3, w: 1, h: 1, color: '#7cb342' },
    ],
  },
  {
    key: 'cengceng',
    name: '层层设防',
    difficulty: '困难',
    blocks: [
      { id: 'cao', name: '曹操', row: 1, col: 1, w: 2, h: 2, color: '#c62828' },
      { id: 'guanyu', name: '关羽', row: 0, col: 1, w: 2, h: 1, color: '#2e7d32' },
      { id: 'zhangfei', name: '张飞', row: 0, col: 0, w: 1, h: 2, color: '#1565c0' },
      { id: 'zhaoyun', name: '赵云', row: 2, col: 3, w: 1, h: 2, color: '#6a1b9a' },
      { id: 'machao', name: '马超', row: 0, col: 3, w: 1, h: 2, color: '#e65100' },
      { id: 'huangzhong', name: '黄忠', row: 2, col: 0, w: 1, h: 2, color: '#00838f' },
      { id: 'b1', name: '兵', row: 4, col: 3, w: 1, h: 1, color: '#7cb342' },
      { id: 'b2', name: '兵', row: 3, col: 1, w: 1, h: 1, color: '#7cb342' },
      { id: 'b3', name: '兵', row: 4, col: 0, w: 1, h: 1, color: '#7cb342' },
      { id: 'b4', name: '兵', row: 4, col: 2, w: 1, h: 1, color: '#7cb342' },
    ],
  },
  {
    key: 'chachi',
    name: '插翅难飞',
    difficulty: '中等',
    blocks: [
      { id: 'cao', name: '曹操', row: 0, col: 1, w: 2, h: 2, color: '#c62828' },
      { id: 'guanyu', name: '关羽', row: 2, col: 1, w: 2, h: 1, color: '#2e7d32' },
      { id: 'zhangfei', name: '张飞', row: 0, col: 0, w: 1, h: 2, color: '#1565c0' },
      { id: 'zhaoyun', name: '赵云', row: 2, col: 3, w: 1, h: 2, color: '#6a1b9a' },
      { id: 'machao', name: '马超', row: 0, col: 3, w: 1, h: 2, color: '#e65100' },
      { id: 'huangzhong', name: '黄忠', row: 2, col: 0, w: 1, h: 2, color: '#00838f' },
      { id: 'b1', name: '兵', row: 4, col: 3, w: 1, h: 1, color: '#7cb342' },
      { id: 'b2', name: '兵', row: 3, col: 1, w: 1, h: 1, color: '#7cb342' },
      { id: 'b3', name: '兵', row: 4, col: 0, w: 1, h: 1, color: '#7cb342' },
      { id: 'b4', name: '兵', row: 4, col: 2, w: 1, h: 1, color: '#7cb342' },
    ],
  },
  {
    key: 'jinzai',
    name: '近在咫尺',
    difficulty: '简单',
    blocks: [
      { id: 'cao', name: '曹操', row: 0, col: 1, w: 2, h: 2, color: '#c62828' },
      { id: 'guanyu', name: '关羽', row: 3, col: 1, w: 2, h: 1, color: '#2e7d32' },
      { id: 'zhangfei', name: '张飞', row: 0, col: 0, w: 1, h: 2, color: '#1565c0' },
      { id: 'zhaoyun', name: '赵云', row: 2, col: 3, w: 1, h: 2, color: '#6a1b9a' },
      { id: 'machao', name: '马超', row: 0, col: 3, w: 1, h: 2, color: '#e65100' },
      { id: 'huangzhong', name: '黄忠', row: 2, col: 0, w: 1, h: 2, color: '#00838f' },
      { id: 'b1', name: '兵', row: 4, col: 0, w: 1, h: 1, color: '#7cb342' },
      { id: 'b2', name: '兵', row: 4, col: 1, w: 1, h: 1, color: '#7cb342' },
      { id: 'b3', name: '兵', row: 4, col: 2, w: 1, h: 1, color: '#7cb342' },
      { id: 'b4', name: '兵', row: 4, col: 3, w: 1, h: 1, color: '#7cb342' },
    ],
  },
];

function getMaxSlide(blocks, blockId, dr, dc) {
  const block = blocks.find(b => b.id === blockId);
  if (!block) return 0;
  const others = blocks.filter(b => b.id !== blockId);
  let steps = 0;
  let row = block.row;
  let col = block.col;
  while (true) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr + block.h > ROWS || nc < 0 || nc + block.w > COLS) break;
    let blocked = false;
    for (const o of others) {
      if (nr < o.row + o.h && nr + block.h > o.row &&
          nc < o.col + o.w && nc + block.w > o.col) {
        blocked = true;
        break;
      }
    }
    if (blocked) break;
    steps++;
    row = nr;
    col = nc;
  }
  return steps;
}

// ---- BFS 求解器（用于提示） ----
function encodeState(blocks) {
  return blocks.map(b => `${b.id}:${b.row},${b.col}`).join('|');
}

function cloneBlocks(blocks) {
  return blocks.map(b => ({ ...b }));
}

function applyMove(blocks, blockId, dr, dc, steps) {
  return blocks.map(b =>
    b.id !== blockId ? b : { ...b, row: b.row + dr * steps, col: b.col + dc * steps }
  );
}

function isGoal(blocks) {
  const cao = blocks.find(b => b.id === 'cao');
  return cao && cao.row === 3 && cao.col === 1;
}

const DIR_NAMES = { '-1,0': '上', '1,0': '下', '0,-1': '左', '0,1': '右' };

function solve(initialBlocks) {
  if (isGoal(initialBlocks)) return null;
  const startKey = encodeState(initialBlocks);
  const visited = new Set([startKey]);
  const queue = [{ blocks: initialBlocks, firstMove: null }];
  const startTime = Date.now();

  while (queue.length > 0) {
    if (Date.now() - startTime > 5000) break;

    const { blocks: cur, firstMove } = queue.shift();

    for (const block of cur) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const maxSteps = getMaxSlide(cur, block.id, dr, dc);
        for (let steps = 1; steps <= maxSteps; steps++) {
          const newBlocks = applyMove(cur, block.id, dr, dc, steps);
          const key = encodeState(newBlocks);
          if (visited.has(key)) continue;
          visited.add(key);

          const fm = firstMove || { blockId: block.id, name: block.name, dr, dc, steps };

          if (isGoal(newBlocks)) return fm;

          queue.push({ blocks: newBlocks, firstMove: fm });
        }
      }
    }
  }
  return null;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function KlotskiGame() {
  const [layoutIdx, setLayoutIdx] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [moves, setMoves] = useState(0);
  const [time, setTime] = useState(0);
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintResult, setHintResult] = useState(null);
  const [dragOffset, setDragOffset] = useState(null);

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const wonRef = useRef(won);
  wonRef.current = won;
  const dragRef = useRef(null);
  const timerRef = useRef(null);
  const historyRef = useRef([]);
  const boardRef = useRef(null);
  const boardPosRef = useRef({ left: 0, top: 0 });
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_MOVE, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playMoveSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  // Timer
  useEffect(() => {
    if (moves > 0 && !won && !timerRef.current) {
      timerRef.current = setInterval(() => setTime(t => t + 1), 1000);
    }
    if (won && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
  }, [moves, won]);

  const selectLayout = useCallback((idx) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLayoutIdx(idx);
    setBlocks(LAYOUTS[idx].blocks.map(b => ({ ...b })));
    setMoves(0);
    setTime(0);
    setWon(false);
    setDragOffset(null);
    dragRef.current = null;
    historyRef.current = [];
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  const restart = useCallback(() => {
    if (layoutIdx === null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBlocks(LAYOUTS[layoutIdx].blocks.map(b => ({ ...b })));
    setMoves(0);
    setTime(0);
    setWon(false);
    setDragOffset(null);
    dragRef.current = null;
    historyRef.current = [];
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, [layoutIdx]);

  const undo = useCallback(() => {
    if (wonRef.current || historyRef.current.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const last = historyRef.current.pop();
    setBlocks(prev => prev.map(b => {
      if (b.id !== last.blockId) return b;
      return { ...b, row: last.fromRow, col: last.fromCol };
    }));
    setMoves(m => m - 1);
  }, []);

  const getHint = useCallback(() => {
    if (wonRef.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHintLoading(true);
    setHintResult(null);
    const curBlocks = blocksRef.current;
    // 用 setTimeout 让 loading 状态先渲染
    setTimeout(() => {
      const result = solve(curBlocks);
      setHintLoading(false);
      if (result) {
        const dir = DIR_NAMES[`${result.dr},${result.dc}`];
        setHintResult({ name: result.name, dir, steps: result.steps, blockId: result.blockId });
      } else {
        setHintResult('none');
      }
    }, 100);
  }, []);

  const handleTouchStart = useCallback((e) => {
    if (wonRef.current) return;
    const t = e.nativeEvent.touches;
    if (!t || t.length !== 1) return;
    const x = t[0].pageX - boardPosRef.current.left;
    const y = t[0].pageY - boardPosRef.current.top;
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const curBlocks = blocksRef.current;
    const block = curBlocks.find(b =>
      row >= b.row && row < b.row + b.h && col >= b.col && col < b.col + b.w
    );
    if (!block) return;
    dragRef.current = {
      blockId: block.id,
      startRow: block.row,
      startCol: block.col,
      curRow: block.row,
      curCol: block.col,
      touchStartX: t[0].pageX,
      touchStartY: t[0].pageY,
      locked: null,
    };
    setDragOffset({ blockId: block.id, dx: 0, dy: 0 });
  }, []);

  const handleTouchMove = useCallback((e) => {
    const ds = dragRef.current;
    if (!ds || wonRef.current) return;
    const t = e.nativeEvent.touches;
    if (!t || t.length !== 1) return;
    const totalDx = t[0].pageX - ds.touchStartX;
    const totalDy = t[0].pageY - ds.touchStartY;

    let locked = ds.locked;
    if (!locked) {
      if (Math.abs(totalDx) > DRAG_THRESHOLD && Math.abs(totalDx) >= Math.abs(totalDy)) {
        locked = 'x';
        ds.locked = 'x';
      } else if (Math.abs(totalDy) > DRAG_THRESHOLD && Math.abs(totalDy) > Math.abs(totalDx)) {
        locked = 'y';
        ds.locked = 'y';
      } else {
        return;
      }
    }

    const curBlocks = blocksRef.current;
    const block = curBlocks.find(b => b.id === ds.blockId);
    if (!block) return;

    if (locked === 'x') {
      const dc = totalDx > 0 ? 1 : -1;
      const maxSlide = getMaxSlide(curBlocks, ds.blockId, 0, dc);
      const rawSteps = Math.floor(Math.abs(totalDx) / CELL);
      const steps = Math.min(rawSteps, maxSlide);
      const newCol = ds.startCol + dc * steps;
      const clampedCol = Math.max(0, Math.min(COLS - block.w, newCol));
      ds.curCol = clampedCol;
      ds.curRow = ds.startRow;
      setDragOffset({ blockId: ds.blockId, dx: (clampedCol - ds.startCol) * CELL, dy: 0 });
    } else {
      const dr = totalDy > 0 ? 1 : -1;
      const maxSlide = getMaxSlide(curBlocks, ds.blockId, dr, 0);
      const rawSteps = Math.floor(Math.abs(totalDy) / CELL);
      const steps = Math.min(rawSteps, maxSlide);
      const newRow = ds.startRow + dr * steps;
      const clampedRow = Math.max(0, Math.min(ROWS - block.h, newRow));
      ds.curRow = clampedRow;
      ds.curCol = ds.startCol;
      setDragOffset({ blockId: ds.blockId, dx: 0, dy: (clampedRow - ds.startRow) * CELL });
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    const ds = dragRef.current;
    if (!ds || wonRef.current) { dragRef.current = null; setDragOffset(null); return; }
    const finalRow = ds.curRow;
    const finalCol = ds.curCol;
    const moved = finalRow !== ds.startRow || finalCol !== ds.startCol;

    if (moved) {
      // Commit final position
      setBlocks(prev => prev.map(b => {
        if (b.id !== ds.blockId) return b;
        return { ...b, row: finalRow, col: finalCol };
      }));

      playMoveSound();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      historyRef.current.push({
        blockId: ds.blockId,
        fromRow: ds.startRow,
        fromCol: ds.startCol,
        toRow: finalRow,
        toCol: finalCol,
      });
      if (historyRef.current.length > 100) historyRef.current = historyRef.current.slice(-100);
      setMoves(m => m + 1);

      if (ds.blockId === 'cao' && finalRow === 3 && finalCol === 1) {
        setWon(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      }
    }
    dragRef.current = null;
    setDragOffset(null);
  }, [playMoveSound]);

  // Selection screen
  if (layoutIdx === null) {
    return (
      <SafeAreaView style={s.container} edges={['top']}>
        <View style={s.topBar}>
          <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
            <Text style={s.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={s.title}>华容道</Text>
          <TouchableOpacity style={s.smallBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={s.smallBtnText}>?</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={s.menuWrap}>
          <Text style={s.menuTitle}>选择关卡</Text>
          {LAYOUTS.map((layout, idx) => (
            <TouchableOpacity
              key={layout.key}
              style={s.menuCard}
              onPress={() => selectLayout(idx)}
              activeOpacity={0.7}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.menuCardTitle}>{layout.name}</Text>
                <Text style={s.menuCardDesc}>难度：{layout.difficulty}</Text>
              </View>
              <View style={[s.diffBadge, { backgroundColor: layout.difficulty === '困难' ? '#fce4ec' : layout.difficulty === '中等' ? '#fff8e1' : '#e8f5e9' }]}>
                <Text style={[s.diffBadgeText, { color: layout.difficulty === '困难' ? '#c62828' : layout.difficulty === '中等' ? '#e65100' : '#2e7d32' }]}>{layout.difficulty}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Modal visible={showHelp} transparent animationType="fade">
          <View style={s.modalOverlay}>
            <View style={s.modalCard}>
              <ScrollView style={{ maxHeight: height * 0.6 }}>
                <Text style={s.modalTitle}>玩法介绍</Text>
                <Text style={s.helpText}>
                  华容道是中国古老的滑块解谜游戏。{'\n\n'}
                  <Text style={{ fontWeight: 'bold' }}>目标：</Text>
                  将最大的方块（曹操，2x2）移到底部中央出口。{'\n\n'}
                  <Text style={{ fontWeight: 'bold' }}>规则：</Text>{'\n'}
                  • 触摸拖拽方块进行滑动{'\n'}
                  • 方块只能上下左右移动，不可旋转{'\n'}
                  • 方块不能重叠或移出棋盘边界{'\n'}
                  • 利用两个空格逐步腾挪{'\n\n'}
                  <Text style={{ fontWeight: 'bold' }}>操作：</Text>{'\n'}
                  • 按住方块拖动，自动锁定方向{'\n'}
                  • 可连续滑过多格{'\n'}
                  • 点击「↩ 撤销」可回退上一步{'\n'}
                  • 点击「← 选关」返回关卡选择{'\n\n'}
                  <Text style={{ fontWeight: 'bold' }}>四大经典布局：</Text>{'\n'}
                  • 横刀立马 — 81步最优解{'\n'}
                  • 层层设防 — 102步最优解{'\n'}
                  • 插翅难飞 — 62步最优解{'\n'}
                  • 近在咫尺 — 入门练习
                </Text>
              </ScrollView>
              <TouchableOpacity style={s.modalCloseBtn} onPress={() => setShowHelp(false)}>
                <Text style={s.modalCloseText}>知道了</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  const currentLayout = LAYOUTS[layoutIdx];

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      {/* Top Bar */}
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setLayoutIdx(null); }}>
          <Text style={s.backText}>← 选关</Text>
        </TouchableOpacity>
        <Text style={s.title}>华容道</Text>
        <View style={s.topRight}>
          <TouchableOpacity style={s.smallBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={s.smallBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.restartBtn} onPress={() => restart()}>
            <Text style={s.restartText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Info Row */}
      <View style={s.infoRow}>
        <View style={s.infoChip}>
          <Text style={s.infoValue}>{currentLayout.name}</Text>
        </View>
        <View style={[s.infoChip, { backgroundColor: currentLayout.difficulty === '困难' ? '#fce4ec' : currentLayout.difficulty === '中等' ? '#fff8e1' : '#e8f5e9' }]}>
          <Text style={[s.infoValue, { color: currentLayout.difficulty === '困难' ? '#c62828' : currentLayout.difficulty === '中等' ? '#e65100' : '#2e7d32', fontSize: 11 }]}>{currentLayout.difficulty}</Text>
        </View>
        <View style={s.infoChip}>
          <Text style={s.infoLabel}>步数 </Text>
          <Text style={s.infoValue}>{moves}</Text>
        </View>
        <View style={s.infoChip}>
          <Text style={s.infoLabel}>时间 </Text>
          <Text style={s.infoValue}>{formatTime(time)}</Text>
        </View>
        <TouchableOpacity
          style={[s.undoBtn, historyRef.current.length === 0 && { opacity: 0.35 }]}
          onPress={undo}
          disabled={won || historyRef.current.length === 0}
        >
          <Text style={s.undoText}>↩ 撤销</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.hintBtn, hintLoading && { opacity: 0.5 }]}
          onPress={getHint}
          disabled={won || hintLoading}
        >
          <Text style={s.hintBtnText}>{hintLoading ? '⏳' : '💡'} 提示</Text>
        </TouchableOpacity>
      </View>

      {/* Hint */}
      {hintResult && hintResult !== 'none' && (
        <View style={s.hintBar}>
          <Text style={s.hintBarIcon}>💡</Text>
          <Text style={s.hintBarText}>
            试试移动 <Text style={s.hintBarBold}>{hintResult.name}</Text> 向{hintResult.dir} {hintResult.steps > 1 ? `${hintResult.steps} 格` : ''}
          </Text>
          <TouchableOpacity onPress={() => setHintResult(null)}>
            <Text style={s.hintBarClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
      {hintResult === 'none' && (
        <View style={[s.hintBar, s.hintBarNone]}>
          <Text style={s.hintBarIcon}>🤔</Text>
          <Text style={s.hintBarText}>当前局面未找到解法提示</Text>
          <TouchableOpacity onPress={() => setHintResult(null)}>
            <Text style={s.hintBarClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Board */}
      <View style={s.boardWrap}>
        <View
          ref={boardRef}
          style={s.board}
          onLayout={() => {
            if (boardRef.current) {
              boardRef.current.measure((x, y, w, h, pageX, pageY) => {
                boardPosRef.current = { left: pageX, top: pageY, width: w, height: h };
              });
            }
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {/* Grid lines */}
          {Array.from({ length: ROWS + 1 }, (_, i) => (
            <View key={`h-${i}`} style={[s.gridH, { top: i * CELL }]} />
          ))}
          {Array.from({ length: COLS + 1 }, (_, i) => (
            <View key={`v-${i}`} style={[s.gridV, { left: i * CELL }]} />
          ))}

          {/* Exit marker */}
          <View style={[s.exitMarker, { left: CELL, bottom: -CELL * 0.3, width: CELL * 2 }]}>
            <Text style={s.exitText}>EXIT ↓</Text>
          </View>

          {/* Blocks */}
          {blocks.map(block => {
            const isDragging = dragOffset && dragOffset.blockId === block.id;
            const isCao = block.id === 'cao';
            return (
              <View
                key={block.id}
                style={[
                  s.block,
                  {
                    left: block.col * CELL + 2,
                    top: block.row * CELL + 2,
                    width: block.w * CELL - 4,
                    height: block.h * CELL - 4,
                    backgroundColor: block.color,
                    borderRadius: isCao ? 8 : 6,
                  },
                  isDragging && {
                    transform: [{ translateX: dragOffset.dx }, { translateY: dragOffset.dy }],
                    zIndex: 10,
                    elevation: 8,
                    shadowOpacity: 0.35,
                  },
                ]}
              >
                <Text style={[s.blockText, isCao && s.caoText]}>
                  {block.name}
                </Text>
                {isCao && <Text style={s.caoSub}>出口↓</Text>}
              </View>
            );
          })}
        </View>
      </View>

      {/* Win overlay */}
      {won && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>🎉</Text>
            <Text style={s.overlayTitle}>曹操逃出华容道！</Text>
            <Text style={s.overlaySub}>
              {currentLayout.name}  ·  {moves} 步  ·  {formatTime(time)}
            </Text>
            <TouchableOpacity style={s.overlayBtn} onPress={() => restart()}>
              <Text style={s.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.overlayBtn2}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setLayoutIdx(null); }}
            >
              <Text style={s.overlayBtn2Text}>换个关卡</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={s.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Help Modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.modalTitle}>玩法介绍</Text>
              <Text style={s.helpText}>
                华容道是中国古老的滑块解谜游戏。{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>目标：</Text>
                将最大的方块（曹操，2x2）移到底部中央出口。{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>规则：</Text>{'\n'}
                • 触摸拖拽方块进行滑动{'\n'}
                • 方块只能上下左右移动，不可旋转{'\n'}
                • 方块不能重叠或移出棋盘边界{'\n'}
                • 利用两个空格逐步腾挪{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>操作：</Text>{'\n'}
                • 按住方块拖动，自动锁定方向{'\n'}
                • 可连续滑过多格{'\n'}
                • 点击「↩ 撤销」可回退上一步{'\n'}
                • 点击「← 选关」返回关卡选择{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>四大经典布局：</Text>{'\n'}
                • 横刀立马 — 81步最优解{'\n'}
                • 层层设防 — 102步最优解{'\n'}
                • 插翅难飞 — 62步最优解{'\n'}
                • 近在咫尺 — 入门练习
              </Text>
            </ScrollView>
            <TouchableOpacity style={s.modalCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={s.modalCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 12, marginTop: 6,
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  smallBtn: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd',
    justifyContent: 'center', alignItems: 'center',
  },
  smallBtnText: { fontSize: 14, fontWeight: '800', color: '#666' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    flexWrap: 'wrap', gap: 6, paddingVertical: 6, paddingHorizontal: 8,
  },
  infoChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  infoLabel: { fontSize: 11, color: '#888' },
  infoValue: { fontSize: 13, fontWeight: '700', color: '#333' },
  undoBtn: {
    backgroundColor: '#e3f2fd', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: '#90caf9',
  },
  undoText: { fontSize: 13, fontWeight: '600', color: '#1976d2' },
  hintBtn: {
    backgroundColor: '#fff3e0', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: '#ffcc80',
  },
  hintBtnText: { fontSize: 13, fontWeight: '600', color: '#e65100' },
  hintBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff8e1',
    marginHorizontal: 12,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#ffcc80',
  },
  hintBarNone: {
    backgroundColor: '#f5f5f5',
    borderColor: '#ddd',
  },
  hintBarIcon: { fontSize: 16, marginRight: 8 },
  hintBarText: { flex: 1, fontSize: 13, color: '#795548' },
  hintBarBold: { fontWeight: 'bold', color: '#e65100' },
  hintBarClose: { fontSize: 16, color: '#bbb', paddingLeft: 8 },
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: PAD },
  board: {
    width: BOARD_W, height: BOARD_H,
    backgroundColor: '#d4a76a',
    borderRadius: 6,
    borderWidth: 3,
    borderColor: '#8b5e3c',
    position: 'relative',
  },
  gridH: {
    position: 'absolute', left: 0, width: BOARD_W,
    height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.25)',
  },
  gridV: {
    position: 'absolute', top: 0, height: BOARD_H,
    width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.25)',
  },
  exitMarker: {
    position: 'absolute',
    alignItems: 'center',
  },
  exitText: { fontSize: 10, color: 'rgba(139,94,60,0.5)', fontWeight: '600', letterSpacing: 2 },
  block: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  blockText: {
    fontSize: Math.max(14, CELL * 0.35), fontWeight: 'bold', color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  caoText: { fontSize: Math.max(18, CELL * 0.55) },
  caoSub: { fontSize: 9, color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 280,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 56, marginBottom: 12 },
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 6 },
  overlaySub: { fontSize: 14, color: '#888', marginBottom: 24 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 40, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10, width: 200, alignItems: 'center',
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBtn2: {
    backgroundColor: '#fff', paddingHorizontal: 40, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10, width: 200, alignItems: 'center',
    borderWidth: 1.5, borderColor: '#42a5f5',
  },
  overlayBtn2Text: { color: '#42a5f5', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 24,
    marginHorizontal: 24, maxHeight: height * 0.7, minWidth: 280,
  },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 16 },
  menuWrap: { padding: 20, paddingTop: 12 },
  menuTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 20 },
  menuCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 16, padding: 18, marginBottom: 12,
    borderWidth: 1, borderColor: '#e0d8c8',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  menuCardTitle: { fontSize: 18, fontWeight: '700', color: '#333' },
  menuCardDesc: { fontSize: 13, color: '#888', marginTop: 4 },
  diffBadge: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  diffBadgeText: { fontSize: 12, fontWeight: '700' },
  modalCloseBtn: {
    marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20,
    paddingVertical: 12, alignItems: 'center',
  },
  modalCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  helpText: { fontSize: 14, color: '#555', lineHeight: 22 },
});
