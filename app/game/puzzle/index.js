import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SW, height: SH } = Dimensions.get('window');
const MODES = [
  { label: '3x3', size: 3 },
  { label: '4x4', size: 4 },
];

const COLORS = [
  ['#e53935', '#43a047', '#1e88e5'],
  ['#fdd835', '#ff9800', '#8e24aa'],
  ['#00bcd4', '#e91e63', '#795548'],
  ['#e53935', '#43a047', '#1e88e5'],
];

function generateCorrectGrid(size) {
  const grid = [];
  for (let r = 0; r < size; r++) {
    grid[r] = [];
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      grid[r][c] = idx;
    }
  }
  // last cell is empty (the gap)
  grid[size - 1][size - 1] = -1;
  return grid;
}

function shuffleGrid(grid) {
  const size = grid.length;
  const flat = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      flat.push(grid[r][c]);
    }
  }

  for (let i = flat.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flat[i], flat[j]] = [flat[j], flat[i]];
  }

  const newGrid = [];
  for (let r = 0; r < size; r++) {
    newGrid[r] = [];
    for (let c = 0; c < size; c++) {
      newGrid[r][c] = flat[r * size + c];
    }
  }

  if (isSolved(newGrid)) {
    return shuffleGrid(grid);
  }
  return newGrid;
}

function isSolved(grid) {
  const size = grid.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const expected = r === size - 1 && c === size - 1 ? -1 : r * size + c;
      if (grid[r][c] !== expected) return false;
    }
  }
  return true;
}

function getColor(idx, size) {
  const row = Math.floor(idx / size);
  const col = idx % size;
  const colorRow = row % COLORS.length;
  const colorCol = col % COLORS[0].length;
  if (COLORS[colorRow] && COLORS[colorRow][colorCol]) {
    return COLORS[colorRow][colorCol];
  }
  const hues = ['#e53935', '#43a047', '#1e88e5', '#fdd835',
    '#ff9800', '#8e24aa', '#00bcd4', '#e91e63',
    '#795548', '#607d8b', '#3f51b5', '#009688',
    '#cddc39', '#ff5722', '#9c27b0', '#ff4081'];
  return hues[idx % hues.length];
}

export default function Puzzle() {
  const [modeIndex, setModeIndex] = useState(0);
  const mode = MODES[modeIndex];
  const size = mode.size;
  const [grid, setGrid] = useState(() => shuffleGrid(generateCorrectGrid(size)));
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [startTime] = useState(Date.now());
  const isTablet = SW >= 768;
  const scale = Math.min(SW / 390, SH / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = SW >= 768 ? 64 : 48;

  const cellSize = Math.floor((SW - 48) / size);

  const handleTap = useCallback(
    (r, c) => {
      if (solved) return;

      if (selected === null) {
        if (grid[r][c] !== -1) {
          setSelected({ r, c });
        }
      } else {
        if (selected.r === r && selected.c === c) {
          setSelected(null);
          return;
        }
        const newGrid = grid.map((row) => [...row]);
        const temp = newGrid[selected.r][selected.c];
        newGrid[selected.r][selected.c] = newGrid[r][c];
        newGrid[r][c] = temp;
        setGrid(newGrid);
        setMoves((m) => m + 1);
        setSelected(null);

        if (isSolved(newGrid)) {
          setSolved(true);
        }
      }
    },
    [grid, selected, solved],
  );

  const restart = useCallback(() => {
    setGrid(shuffleGrid(generateCorrectGrid(size)));
    setSelected(null);
    setMoves(0);
    setSolved(false);
  }, [size]);

  const handleModeChange = useCallback(
    (idx) => {
      setModeIndex(idx);
      const newSize = MODES[idx].size;
      setTimeout(() => {
        setGrid(shuffleGrid(generateCorrectGrid(newSize)));
        setSelected(null);
        setMoves(0);
        setSolved(false);
      }, 0);
    },
    [],
  );

  const formatTime = (start) => {
    const elapsed = Math.floor((Date.now() - start) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>拼图</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.modeRow}>
        {MODES.map((m, i) => (
          <TouchableOpacity
            key={i}
            style={[styles.modeBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, i === modeIndex && styles.modeBtnActive]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleModeChange(i); }}
          >
            <Text style={[styles.modeText, i === modeIndex && styles.modeTextActive]}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoText}>步数：{moves}</Text>
      </View>

      <View style={styles.boardWrap}>
        <View style={[styles.board, { width: cellSize * size, height: cellSize * size }]}>
          {grid.map((row, rIdx) =>
            row.map((val, cIdx) => {
              if (val === -1) {
                return (
                  <TouchableOpacity
                    key={`${rIdx}-${cIdx}`}
                    style={[
                      styles.cell,
                      { width: Math.max(cellSize, MIN_BTN), height: Math.max(cellSize, MIN_BTN), backgroundColor: 'transparent' },
                    ]}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleTap(rIdx, cIdx); }}
                    activeOpacity={0.7}
                  />
                );
              }
              const isSel = selected && selected.r === rIdx && selected.c === cIdx;
              const bgColor = getColor(val, size);
              return (
                <TouchableOpacity
                  key={`${rIdx}-${cIdx}`}
                  style={[
                    styles.cell,
                    {
                      width: Math.max(cellSize, MIN_BTN),
                      height: Math.max(cellSize, MIN_BTN),
                      backgroundColor: bgColor,
                    },
                    isSel && styles.cellSelected,
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleTap(rIdx, cIdx); }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.cellText,
                      { fontSize: Math.max(cellSize * 0.35, 14) },
                    ]}
                  >
                    {val + 1}
                  </Text>
                </TouchableOpacity>
              );
            }),
          )}
        </View>
      </View>

      <View style={styles.hintRow}>
        <Text style={styles.hintText}>
          {selected
            ? `已选中第 ${selected.r * size + selected.c + 1} 块，点击其他块进行交换`
            : '点击一个方块选中，再点击另一个交换'}
        </Text>
      </View>

      {solved && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>拼图完成！</Text>
            <Text style={styles.overlaySubtitle}>
              用了 {moves} 步完成拼图
            </Text>
            <TouchableOpacity style={[styles.overlayBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: SH * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击一个方块选中，再点击另一个方块交换位置。将打乱的数字按顺序排列好即可完成拼图。步数越少越好。</Text>
            </ScrollView>
            <TouchableOpacity style={[styles.helpCloseBtn, { minHeight: MIN_BTN }]} onPress={() => setShowHelp(false)}>
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  modeRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 8,
  },
  modeBtn: {
    paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#e8dcc8',
  },
  modeBtnActive: { backgroundColor: '#42a5f5' },
  modeText: { fontSize: 14, color: '#666', fontWeight: '600' },
  modeTextActive: { color: '#fff' },
  infoRow: { alignItems: 'center', paddingVertical: 4 },
  infoText: { fontSize: 16, fontWeight: '600', color: '#555' },
  boardWrap: { alignItems: 'center', paddingVertical: 8 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    borderRadius: 8, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15, shadowRadius: 6, elevation: 4,
  },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)',
  },
  cellSelected: {
    borderWidth: 3, borderColor: '#fff', transform: [{ scale: 0.92 }],
  },
  cellText: {
    fontWeight: '800', color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  hintRow: {
    paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center',
  },
  hintText: { fontSize: 13, color: '#888' },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#ff4578', fontWeight: '600', marginBottom: 12 },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: SH * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
