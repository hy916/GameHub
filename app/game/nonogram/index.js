import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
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
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const SIZE = 5;
const HINT_WIDTH = Math.max(28, Math.floor((width - 100) / (SIZE + 2)));
const CELL_SIZE = Math.floor((width - 60 - HINT_WIDTH) / SIZE);

// Pre-defined puzzles: solution grid and computed hints
// 1 = filled, 0 = empty
const PUZZLES = [
  {
    name: '心形',
    solution: [
      [0,1,0,1,0],
      [1,0,1,0,1],
      [0,1,0,1,0],
      [0,0,1,0,0],
      [0,0,0,0,0],
    ],
  },
  {
    name: '十字',
    solution: [
      [0,0,1,0,0],
      [0,0,1,0,0],
      [1,1,1,1,1],
      [0,0,1,0,0],
      [0,0,1,0,0],
    ],
  },
  {
    name: '箭头',
    solution: [
      [0,0,1,0,0],
      [0,1,1,1,0],
      [1,0,1,0,1],
      [0,0,1,0,0],
      [0,0,1,0,0],
    ],
  },
  {
    name: '楼梯',
    solution: [
      [1,0,0,0,0],
      [1,1,0,0,0],
      [1,1,1,0,0],
      [1,1,1,1,0],
      [1,1,1,1,1],
    ],
  },
  {
    name: 'X形',
    solution: [
      [1,0,0,0,1],
      [0,1,0,1,0],
      [0,0,1,0,0],
      [0,1,0,1,0],
      [1,0,0,0,1],
    ],
  },
  {
    name: '边框',
    solution: [
      [1,1,1,1,1],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [1,0,0,0,1],
      [1,1,1,1,1],
    ],
  },
];

function computeHints(solution) {
  const rowHints = solution.map(row => {
    const hints = [];
    let count = 0;
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 1) count++;
      else {
        if (count > 0) hints.push(count);
        count = 0;
      }
    }
    if (count > 0) hints.push(count);
    return hints.length > 0 ? hints : [0];
  });

  const colHints = [];
  for (let c = 0; c < solution[0].length; c++) {
    const hints = [];
    let count = 0;
    for (let r = 0; r < solution.length; r++) {
      if (solution[r][c] === 1) count++;
      else {
        if (count > 0) hints.push(count);
        count = 0;
      }
    }
    if (count > 0) hints.push(count);
    colHints.push(hints.length > 0 ? hints : [0]);
  }

  return { rowHints, colHints };
}

function emptyGrid(size) {
  return Array.from({ length: size }, () => Array(size).fill(0)); // 0=empty, 1=filled, 2=marked X
}

export default function Game() {
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const puzzle = PUZZLES[puzzleIdx];
  const hints = computeHints(puzzle.solution);
  const [grid, setGrid] = useState(emptyGrid(SIZE));
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleCellPress = useCallback((r, c) => {
    if (won) return;
    const newGrid = grid.map(row => [...row]);
    // Cycle: 0 (empty) -> 1 (filled) -> 2 (marked X) -> 0
    newGrid[r][c] = (newGrid[r][c] + 1) % 3;
    setGrid(newGrid);

    // Check win
    let complete = true;
    for (let rr = 0; rr < SIZE; rr++)
      for (let cc = 0; cc < SIZE; cc++)
        if (puzzle.solution[rr][cc] === 1 && newGrid[rr][cc] !== 1) {
          complete = false;
          break;
        } else if (puzzle.solution[rr][cc] === 0 && newGrid[rr][cc] === 1) {
          complete = false;
          break;
        }
    if (complete) setWon(true);
  }, [grid, won, puzzle]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGrid(emptyGrid(SIZE));
    setWon(false);
  };

  const nextPuzzle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPuzzleIdx((puzzleIdx + 1) % PUZZLES.length);
    setGrid(emptyGrid(SIZE));
    setWon(false);
  };

  const maxRowHints = Math.max(...hints.rowHints.map(h => h.length));
  const maxColHints = Math.max(...hints.colHints.map(h => h.length));

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>数图 · {puzzle.name}</Text>
        <View style={st.topActions}>
          <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.nextBtn} onPress={nextPuzzle}>
            <Text style={st.nextText}>下一题</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.restartBtn} onPress={restart}>
            <Text style={st.restartText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        horizontal
        style={st.scrollH}
        contentContainerStyle={st.scrollHC}
        showsHorizontalScrollIndicator={false}
      >
        <ScrollView
          style={st.scrollV}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
        >
          <View style={st.gridWrap}>
            {/* Column hints */}
            <View style={st.rowHeader}>
              {Array.from({ length: maxColHints }, (_, hintRow) => (
                <View key={`ch-r-${hintRow}`} style={st.rowHintRow}>
                  <View style={{ width: HINT_WIDTH }} />
                  {hints.colHints.map((colHint, c) => {
                    const idx = colHint.length - maxColHints + hintRow;
                    const val = idx >= 0 ? colHint[idx] : null;
                    return (
                      <View key={`ch-${c}`} style={[st.hintCell, { width: CELL_SIZE }]}>
                        <Text style={st.hintText}>{val !== null ? val : ''}</Text>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>

            {/* Grid rows with row hints */}
            {Array.from({ length: SIZE }, (_, r) => (
              <View key={`row-${r}`} style={st.gridRow}>
                <View style={[st.rowHintBox, { width: HINT_WIDTH }]}>
                  <Text style={st.hintText}>
                    {hints.rowHints[r].join(' ')}
                  </Text>
                </View>
                {Array.from({ length: SIZE }, (_, c) => (
                  <TouchableOpacity
                    key={`cell-${r}-${c}`}
                    style={[
                      st.cell,
                      { width: CELL_SIZE, height: CELL_SIZE },
                      grid[r][c] === 1 && st.filledCell,
                      grid[r][c] === 2 && st.markedCell,
                    ]}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleCellPress(r, c); }}
                    activeOpacity={0.7}
                  >
                    {grid[r][c] === 2 && <Text style={st.markedText}>✕</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </ScrollView>

      <View style={st.legend}>
        <View style={st.legendItem}>
          <View style={[st.legendBox, st.filledCell]} />
          <Text style={st.legendText}>填充</Text>
        </View>
        <View style={st.legendItem}>
          <View style={[st.legendBox, st.markedCell, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{ fontSize: 10, color: '#999' }}>✕</Text>
          </View>
          <Text style={st.legendText}>标记空白</Text>
        </View>
      </View>

      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>解开图案！</Text>
            <Text style={st.overlaySubtitle}>{puzzle.name}</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={nextPuzzle}>
              <Text style={st.overlayBtnText}>下一题</Text>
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
                根据每行左侧和每列上方的数字提示，在网格中填充格子。数字表示连续填充的格子数量，多个数字间至少有一个空格。点击格子循环切换：空白、填充、标记（✕），正确填充后可解开隐藏图案。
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
  title: { fontSize: 18, fontWeight: 'bold', color: '#333', flex: 1, textAlign: 'center' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nextBtn: {
    paddingHorizontal: 12, paddingVertical: 6,
    backgroundColor: '#e8e0cc', borderRadius: 16,
  },
  nextText: { fontSize: 13, color: '#666', fontWeight: '600' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  scrollH: { flex: 1 },
  scrollHC: { alignItems: 'center', justifyContent: 'center', padding: 10 },
  scrollV: {},
  gridWrap: { },
  rowHeader: {},
  rowHintRow: {
    flexDirection: 'row', alignItems: 'center',
    height: CELL_SIZE * 0.7,
  },
  hintCell: {
    justifyContent: 'center', alignItems: 'center',
  },
  hintText: { fontSize: 12, fontWeight: 'bold', color: '#333' },
  gridRow: {
    flexDirection: 'row', alignItems: 'center',
  },
  rowHintBox: {
    height: CELL_SIZE, justifyContent: 'center', alignItems: 'flex-end',
    paddingRight: 6,
  },
  cell: {
    borderWidth: 0.5, borderColor: '#bbb',
    backgroundColor: '#fff',
  },
  filledCell: { backgroundColor: '#333' },
  markedCell: { backgroundColor: '#f5f5f5' },
  markedText: { fontSize: CELL_SIZE * 0.6, color: '#999' },
  legend: {
    flexDirection: 'row', justifyContent: 'center', gap: 16,
    paddingVertical: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendBox: { width: 16, height: 16, borderWidth: 0.5, borderColor: '#bbb' },
  legendText: { fontSize: 13, color: '#666' },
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
