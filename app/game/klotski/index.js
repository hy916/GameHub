import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const COLS = 4;
const ROWS = 5;
const PAD = 8;
const TILE = Math.floor((width - PAD * 2) / COLS);

// Block types: each block has id, w, h, name, row, col
// Goal: move block "曹操" (2x2) to position row=3, col=1 (bottom center)
const INITIAL_BLOCKS = [
  { id: 0, name: '曹操', w: 2, h: 2, row: 0, col: 1 }, // 2x2
  { id: 1, name: '关羽', w: 2, h: 1, row: 2, col: 1 }, // 2x1 horizontal
  { id: 2, name: '张飞', w: 1, h: 2, row: 0, col: 0 }, // 1x2 vertical
  { id: 3, name: '赵云', w: 1, h: 2, row: 0, col: 3 }, // 1x2 vertical
  { id: 4, name: '马超', w: 1, h: 2, row: 2, col: 0 }, // 1x2 vertical
  { id: 5, name: '黄忠', w: 1, h: 2, row: 2, col: 3 }, // 1x2 vertical
  { id: 6, name: '兵', w: 1, h: 1, row: 3, col: 1 },   // 1x1
  { id: 7, name: '兵', w: 1, h: 1, row: 4, col: 0 },   // 1x1
  { id: 8, name: '兵', w: 1, h: 1, row: 4, col: 1 },   // 1x1
  { id: 9, name: '兵', w: 1, h: 1, row: 4, col: 2 },   // 1x1
];

function createGrid(blocks) {
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  blocks.forEach(b => {
    for (let r = b.row; r < b.row + b.h; r++)
      for (let c = b.col; c < b.col + b.w; c++)
        grid[r][c] = b.id;
  });
  return grid;
}

function canPlace(blocks, blockId, newRow, newCol) {
  if (newRow < 0 || newCol < 0) return false;
  const block = blocks.find(b => b.id === blockId);
  if (!block) return false;
  if (newRow + block.h > ROWS || newCol + block.w > COLS) return false;

  for (const b of blocks) {
    if (b.id === blockId) continue;
    for (let r = newRow; r < newRow + block.h; r++)
      for (let c = newCol; c < newCol + block.w; c++)
        if (r >= b.row && r < b.row + b.h && c >= b.col && c < b.col + b.w)
          return false;
  }
  return true;
}

const BLOCK_COLORS = {
  0: '#e53935', // 曹操 - red
  1: '#43a047', // 关羽 - green
  2: '#1e88e5', // 张飞 - blue
  3: '#fb8c00', // 赵云 - orange
  4: '#8e24aa', // 马超 - purple
  5: '#00acc1', // 黄忠 - cyan
  6: '#757575', // 兵 - grey
  7: '#757575',
  8: '#757575',
  9: '#757575',
};

export default function Game() {
  const [blocks, setBlocks] = useState(INITIAL_BLOCKS.map(b => ({ ...b })));
  const [won, setWon] = useState(false);
  const [moves, setMoves] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const dragRef = useRef(null);
  const blockRef = useRef(blocks);
  blockRef.current = blocks;

  const grid = createGrid(blocks);

  const checkWin = useCallback((bs) => {
    const cao = bs.find(b => b.id === 0);
    if (cao && cao.row === 3 && cao.col === 1) {
      setWon(true);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderGrant: (_, g) => {
        // Determine which block was touched
        const x0 = g.x0;
        const y0 = g.y0;
        // Account for board positioning
        const boardLeft = (width - COLS * TILE) / 2;
        const boardTop = 10;
        const col = Math.floor((x0 - boardLeft) / TILE);
        const row = Math.floor((y0 - boardTop) / TILE);
        if (row >= 0 && row < ROWS && col >= 0 && col < COLS) {
          const blockId = blockRef.current.find(b => {
            return row >= b.row && row < b.row + b.h && col >= b.col && col < b.col + b.w;
          });
          if (blockId) {
            dragRef.current = {
              blockId: blockId.id,
              startRow: blockId.row,
              startCol: blockId.col,
              startX: g.x0,
              startY: g.y0,
            };
          }
        }
      },
      onPanResponderMove: (_, g) => {
        if (!dragRef.current || won) return;
        const { blockId, startX, startY } = dragRef.current;
        const dx = g.moveX - startX;
        const dy = g.moveY - startY;
        const threshold = TILE * 1.2;

        // Only snap to grid positions
        const newBlocks = blockRef.current.map(b => ({ ...b }));

        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > threshold / 3) {
          const dCol = dx > 0 ? 1 : -1;
          const newCol = dragRef.current.startCol + dCol;
          const block = newBlocks.find(b => b.id === blockId);
          if (block && canPlace(newBlocks, blockId, block.row, newCol)) {
            block.col = newCol;
            dragRef.current.startCol = newCol;
            dragRef.current.startX = g.moveX;
            setBlocks(newBlocks);
            setMoves(m => m + 1);
            checkWin(newBlocks);
          }
        } else if (Math.abs(dy) > threshold / 3) {
          const dRow = dy > 0 ? 1 : -1;
          const newRow = dragRef.current.startRow + dRow;
          const block = newBlocks.find(b => b.id === blockId);
          if (block && canPlace(newBlocks, blockId, newRow, block.col)) {
            block.row = newRow;
            dragRef.current.startRow = newRow;
            dragRef.current.startY = g.moveY;
            setBlocks(newBlocks);
            setMoves(m => m + 1);
            checkWin(newBlocks);
          }
        }
      },
      onPanResponderRelease: () => {
        dragRef.current = null;
      },
    })
  ).current;

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBlocks(INITIAL_BLOCKS.map(b => ({ ...b })));
    setWon(false);
    setMoves(0);
  };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>华容道</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>步数：{moves}</Text>
        <Text style={st.hint}>滑动方块，将曹操移到下方出口</Text>
      </View>

      <View style={st.boardWrap} {...panResponder.panHandlers}>
        <View style={st.board}>
          {/* Grid background */}
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => (
              <View
                key={`bg-${r}-${c}`}
                style={[st.cell, {
                  left: c * TILE, top: r * TILE,
                  width: TILE, height: TILE,
                }]}
              />
            ))
          )}
          {/* Exit indicator */}
          <View style={[st.exit, {
            left: 1 * TILE, top: 4 * TILE,
            width: 2 * TILE, height: TILE,
          }]}>
            <Text style={st.exitText}>出口</Text>
          </View>
          {/* Blocks */}
          {blocks.map(b => (
            <TouchableOpacity
              key={b.id}
              style={[st.block, {
                left: b.col * TILE + 2,
                top: b.row * TILE + 2,
                width: b.w * TILE - 4,
                height: b.h * TILE - 4,
                backgroundColor: BLOCK_COLORS[b.id],
              }]}
              activeOpacity={1}
            >
              <Text style={[
                st.blockText,
                b.id === 0 && st.caoText,
              ]}>
                {b.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>曹操成功脱逃！</Text>
            <Text style={st.overlaySubtitle}>总步数：{moves}</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={st.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>
                滑动拖动方块，将最大的曹操方块移到棋盘底部中央的出口处。每个方块只能沿空格方向滑动，合理规划各将士兵的位置，用最少步数完成逃脱。
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: { alignItems: 'center', paddingVertical: 6 },
  infoText: { fontSize: 15, fontWeight: '600', color: '#555' },
  hint: { fontSize: 12, color: '#999', marginTop: 2 },
  boardWrap: { alignItems: 'center', marginTop: 8 },
  board: {
    width: COLS * TILE, height: ROWS * TILE,
    backgroundColor: '#5d4037', borderRadius: 8, borderWidth: 3,
    borderColor: '#3e2723',
  },
  cell: {
    position: 'absolute',
    borderWidth: 0.3, borderColor: 'rgba(255,255,255,0.15)',
  },
  exit: {
    position: 'absolute',
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#c8e6c9', borderTopWidth: 2, borderTopColor: '#4caf50',
  },
  exitText: { color: '#2e7d32', fontWeight: 'bold', fontSize: 14 },
  block: {
    position: 'absolute', borderRadius: 6,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.3, shadowRadius: 2, elevation: 3,
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)',
  },
  blockText: { fontSize: 15, fontWeight: 'bold', color: '#fff' },
  caoText: { fontSize: 20, letterSpacing: 4 },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#666', marginBottom: 16 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7, width: isTablet ? 500 : undefined },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
