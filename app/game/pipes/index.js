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
const PAD = 8;
const COLS = 5;
const ROWS = 5;
const TILE = Math.floor((width - PAD * 2) / COLS);

// Pipe types:
// 0: empty, 1: straight (horizontal), 2: straight (vertical), 3: bend (top-right to bottom-left), 4: bend (top-left to bottom-right)
// Each pipe has connections in directions: top, right, bottom, left
const PIPE_SHAPES = {
  0: [0, 0, 0, 0], // empty
  1: [0, 1, 0, 1], // left-right
  2: [1, 0, 1, 0], // top-bottom
  3: [0, 1, 1, 0], // top-right
  4: [1, 1, 0, 0], // top-left
  5: [1, 0, 0, 1], // bottom-left
  6: [0, 0, 1, 1], // bottom-right
};

// Directions: top, right, bottom, left
const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const OPPOSITE = [2, 3, 0, 1]; // opposite direction index

function generatePuzzle() {
  // Create a connected path from source to drain, then randomly rotate tiles
  const grid = [];
  const solution = [];

  // Place source at top-left, drain at bottom-right
  for (let r = 0; r < ROWS; r++) {
    grid[r] = [];
    solution[r] = [];
    for (let c = 0; c < COLS; c++) {
      grid[r][c] = 0;
      solution[r][c] = 0;
    }
  }

  // Create a path from (0,0) to (ROWS-1, COLS-1)
  const path = [];
  let cr = 0, cc = 0;
  while (cr < ROWS - 1 || cc < COLS - 1) {
    path.push([cr, cc]);
    const options = [];
    if (cr < ROWS - 1) options.push([1, 0]);
    if (cc < COLS - 1) options.push([0, 1]);
    const [dr, dc] = options[Math.floor(Math.random() * options.length)];
    cr += dr;
    cc += dc;
  }
  path.push([cr, cc]);

  // Assign pipe types along path
  for (let i = 0; i < path.length; i++) {
    const [r, c] = path[i];
    const connects = [false, false, false, false]; // top, right, bottom, left
    if (i > 0) {
      const [pr, pc] = path[i - 1];
      if (pr < r) connects[0] = true;
      if (pr > r) connects[2] = true;
      if (pc < c) connects[3] = true;
      if (pc > c) connects[1] = true;
    }
    if (i < path.length - 1) {
      const [nr, nc] = path[i + 1];
      if (nr < r) connects[0] = true;
      if (nr > r) connects[2] = true;
      if (nc < c) connects[3] = true;
      if (nc > c) connects[1] = true;
    }

    // Convert connections to pipe type
    const key = connects.map(b => b ? '1' : '0').join('');
    const typeMap = {
      '0101': 1, '1010': 2,
      '0110': 3, '1100': 4,
      '1001': 5, '0011': 6,
    };
    solution[r][c] = typeMap[key] || 1;
  }

  // For remaining empty cells, fill with random pipe types
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (solution[r][c] === 0)
        solution[r][c] = Math.floor(Math.random() * 6) + 1;

  // Randomly rotate each pipe (0-3 times)
  const puzzle = [];
  for (let r = 0; r < ROWS; r++) {
    puzzle[r] = [];
    for (let c = 0; c < COLS; c++) {
      const rotations = Math.floor(Math.random() * 4);
      puzzle[r][c] = rotatePipe(solution[r][c], rotations);
    }
  }

  return { puzzle, solution };
}

function rotatePipe(type, times = 1) {
  if (type === 0) return 0;
  let t = type;
  for (let i = 0; i < (times % 4); i++) {
    const map = { 1: 2, 2: 1, 3: 4, 4: 5, 5: 6, 6: 3 };
    t = map[t] || t;
  }
  return t;
}

function checkConnected(grid) {
  // BFS from source (0,0) to drain (ROWS-1, COLS-1)
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const queue = [[0, 0]];
  visited[0][0] = true;

  while (queue.length > 0) {
    const [r, c] = queue.shift();
    if (r === ROWS - 1 && c === COLS - 1) return true;

    const shape = PIPE_SHAPES[grid[r][c]] || [0, 0, 0, 0];
    for (let d = 0; d < 4; d++) {
      if (shape[d]) {
        const nr = r + DR[d];
        const nc = c + DC[d];
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && !visited[nr][nc]) {
          const nShape = PIPE_SHAPES[grid[nr][nc]] || [0, 0, 0, 0];
          if (nShape[OPPOSITE[d]]) {
            visited[nr][nc] = true;
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
  return false;
}

function getPipeChar(type) {
  const chars = { 1: '━', 2: '┃', 3: '┗', 4: '┛', 5: '┓', 6: '┏' };
  return chars[type] || ' ';
}

export default function Game() {
  const [puzzleData, setPuzzleData] = useState(() => generatePuzzle());
  const [grid, setGrid] = useState(() => puzzleData.puzzle.map(r => [...r]));
  const [solved, setSolved] = useState(() => puzzleData.solution.map(r => [...r]));
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleTap = useCallback((r, c) => {
    if (won) return;
    const newGrid = grid.map(row => [...row]);
    newGrid[r][c] = rotatePipe(newGrid[r][c]);
    setGrid(newGrid);

    if (checkConnected(newGrid)) {
      setWon(true);
    }
  }, [grid, won]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const data = generatePuzzle();
    setPuzzleData(data);
    setGrid(data.puzzle.map(r => [...r]));
    setSolved(data.solution.map(r => [...r]));
    setWon(false);
  };

  const isConnected = checkConnected(grid);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>接水管</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={[st.infoText, isConnected && { color: '#4caf50' }]}>
          {isConnected ? '✓ 已连通！' : '旋转水管，连通源头到出口'}
        </Text>
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => {
              const isSource = r === 0 && c === 0;
              const isDrain = r === ROWS - 1 && c === COLS - 1;

              return (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  style={[
                    st.tile,
                    { width: TILE - 2, height: TILE - 2, margin: 1 },
                    isSource && st.sourceTile,
                    isDrain && st.drainTile,
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleTap(r, c); }}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    st.pipeText,
                    isSource && st.sourceText,
                    isDrain && st.drainText,
                  ]}>
                    {isSource ? 'S' : isDrain ? 'E' : getPipeChar(grid[r][c])}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      <Text style={st.hint}>点击水管旋转，连通 S 和 E</Text>

      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>💧</Text>
            <Text style={st.overlayTitle}>水管连通！</Text>
            <Text style={st.overlaySubtitle}>水流顺利通过</Text>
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
                点击水管旋转方向，目标是连通从源头S到出口E的完整水路。每个水管有不同方向的开口，将所有水管正确旋转使水流能从S顺畅流向E即可通关。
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
  infoRow: { alignItems: 'center', paddingVertical: 8 },
  infoText: { fontSize: 15, fontWeight: '600', color: '#555' },
  boardWrap: { alignItems: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: TILE * COLS, backgroundColor: '#e8e0cc',
    borderRadius: 8, padding: 2,
  },
  tile: {
    backgroundColor: '#fff', borderRadius: 6,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#ddd',
  },
  sourceTile: { backgroundColor: '#c8e6c9' },
  drainTile: { backgroundColor: '#ffcdd2' },
  pipeText: { fontSize: TILE * 0.5, color: '#333', fontWeight: 'bold' },
  sourceText: { fontSize: TILE * 0.4, color: '#2e7d32' },
  drainText: { fontSize: TILE * 0.4, color: '#c62828' },
  hint: { textAlign: 'center', color: '#999', fontSize: 13, marginTop: 12 },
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
