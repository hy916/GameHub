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
const COLS = 7;
const ROWS = 8;
const PAD = 8;
const TILE = Math.floor((width - PAD * 2) / COLS);

const NUM_COLORS = ['#e53935','#43a047','#1e88e5','#fb8c00','#8e24aa','#00acc1','#fdd835','#ec407a'];

function generateBoard() {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => Math.floor(Math.random() * 5) + 1)
  );
}

function findGroup(grid, r, c) {
  const val = grid[r][c];
  if (val === 0) return [];
  const visited = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  const group = [];
  const stack = [[r, c]];
  visited[r][c] = true;

  while (stack.length > 0) {
    const [cr, cc] = stack.pop();
    group.push([cr, cc]);
    [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr, dc]) => {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS &&
          !visited[nr][nc] && grid[nr][nc] === val) {
        visited[nr][nc] = true;
        stack.push([nr, nc]);
      }
    });
  }
  return group;
}

function removeAndDrop(grid, group) {
  const newGrid = grid.map(r => [...r]);
  // Remove group
  group.forEach(([r, c]) => { newGrid[r][c] = 0; });

  // Drop: for each column, shift non-zero values down
  for (let c = 0; c < COLS; c++) {
    const col = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      if (newGrid[r][c] !== 0) col.push(newGrid[r][c]);
    }
    while (col.length < ROWS) col.push(0);
    col.reverse();
    for (let r = 0; r < ROWS; r++) {
      newGrid[r][c] = col[r];
    }
  }
  return newGrid;
}

function hasMoves(grid) {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (grid[r][c] !== 0) {
        const g = findGroup(grid, r, c);
        if (g.length >= 2) return true;
      }
  return false;
}

export default function Game() {
  const [board, setBoard] = useState(generateBoard);
  const [score, setScore] = useState(0);
  const [highlight, setHighlight] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleCellPress = useCallback((r, c) => {
    if (gameOver || board[r][c] === 0) return;
    const group = findGroup(board, r, c);

    if (group.length < 2) {
      // Show a brief highlight and clear
      setHighlight(group);
      setTimeout(() => setHighlight([]), 300);
      return;
    }

    const scoreGain = group.length * group.length;
    const newBoard = removeAndDrop(board, group);
    setBoard(newBoard);
    setScore(s => s + scoreGain);
    setHighlight([]);

    if (!hasMoves(newBoard)) {
      setGameOver(true);
    }
  }, [board, gameOver]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(generateBoard());
    setScore(0);
    setGameOver(false);
    setHighlight([]);
  };

  const highlightSet = new Set(highlight.map(([r, c]) => `${r},${c}`));

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>数字消除</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>得分：{score}</Text>
        <Text style={st.hint}>点击相邻数字组(2+)消除</Text>
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {Array.from({ length: ROWS }, (_, r) =>
            Array.from({ length: COLS }, (_, c) => {
              const val = board[r][c];
              const isHL = highlightSet.has(`${r},${c}`);
              const color = val > 0 ? NUM_COLORS[(val - 1) % NUM_COLORS.length] : '#f0e8d0';

              return (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  style={[
                    st.tile,
                    {
                      width: TILE - 3, height: TILE - 3, margin: 1.5,
                      backgroundColor: val === 0 ? '#f0e8d0' : color,
                      opacity: val === 0 ? 0.4 : 1,
                      transform: [{ scale: isHL ? 1.1 : 1 }],
                    },
                  ]}
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleCellPress(r, c); }}
                  activeOpacity={0.7}
                >
                  {val > 0 && (
                    <Text style={st.numText}>{val}</Text>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      {gameOver && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎮</Text>
            <Text style={st.overlayTitle}>游戏结束</Text>
            <Text style={st.overlaySubtitle}>最终得分：{score}</Text>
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
                点击相邻的相同数字组（至少2个）进行消除。消除后方块自动下落填补空位，得分=消除数量x消除数量。当没有可消除的数字组时游戏结束，尽可能获得更高分数。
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
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 8,
  },
  infoText: { fontSize: 16, fontWeight: '600', color: '#555' },
  hint: { fontSize: 12, color: '#999' },
  boardWrap: { alignItems: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: TILE * COLS, backgroundColor: '#e8e0cc',
    borderRadius: 8, padding: 2,
  },
  tile: {
    borderRadius: 8, justifyContent: 'center', alignItems: 'center',
  },
  numText: { fontSize: TILE * 0.4, fontWeight: 'bold', color: '#fff' },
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
