import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
const BTN = width >= 768 ? 72 : 56;
const PAD = 8;
const CELL = Math.floor((width - PAD * 2) / 9);

// Generate a solved Sudoku board using backtracking
function generateSolved() {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  function isValid(b, row, col, num) {
    for (let i = 0; i < 9; i++) {
      if (b[row][i] === num) return false;
      if (b[i][col] === num) return false;
    }
    const sr = Math.floor(row / 3) * 3;
    const sc = Math.floor(col / 3) * 3;
    for (let r = sr; r < sr + 3; r++)
      for (let c = sc; c < sc + 3; c++)
        if (b[r][c] === num) return false;
    return true;
  }
  function solve(b) {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (b[r][c] === 0) {
          const nums = [1,2,3,4,5,6,7,8,9].sort(() => Math.random() - 0.5);
          for (const n of nums) {
            if (isValid(b, r, c, n)) {
              b[r][c] = n;
              if (solve(b)) return true;
              b[r][c] = 0;
            }
          }
          return false;
        }
    return true;
  }
  solve(board);
  return board;
}

function generatePuzzle(difficulty = 40) {
  const solved = generateSolved();
  const puzzle = solved.map(r => [...r]);
  const cells = [];
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      cells.push([r, c]);
  // Shuffle and remove cells but keep at least 81-difficulty clues
  cells.sort(() => Math.random() - 0.5);
  const removed = new Set();
  let count = 0;
  for (const [r, c] of cells) {
    if (count >= difficulty) break;
    removed.add(`${r},${c}`);
    puzzle[r][c] = 0;
    count++;
  }
  return { puzzle, solved };
}

function findConflicts(board, row, col, num) {
  if (num === 0) return false;
  const set = new Set();
  // Check row
  for (let c = 0; c < 9; c++) {
    if (c !== col && board[row][c] === num) set.add(`${row},${c}`);
  }
  // Check column
  for (let r = 0; r < 9; r++) {
    if (r !== row && board[r][col] === num) set.add(`${r},${col}`);
  }
  // Check 3x3 box
  const sr = Math.floor(row / 3) * 3;
  const sc = Math.floor(col / 3) * 3;
  for (let r = sr; r < sr + 3; r++)
    for (let c = sc; c < sc + 3; c++)
      if (r !== row || c !== col)
        if (board[r][c] === num) set.add(`${r},${c}`);
  return set;
}

export default function Game() {
  const [puzzle, setPuzzle] = useState(() => generatePuzzle(40));
  const [board, setBoard] = useState(() => puzzle.puzzle.map(r => [...r]));
  const [given, setGiven] = useState(() => {
    const g = new Set();
    puzzle.puzzle.forEach((r, ri) => r.forEach((v, ci) => { if (v !== 0) g.add(`${ri},${ci}`); }));
    return g;
  });
  const [selected, setSelected] = useState(null);
  const [conflicts, setConflicts] = useState(new Set());
  const [completed, setCompleted] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const noteModeRef = useRef(false);
  const [notes, setNotes] = useState(
    Array.from({ length: 9 }, () => Array(9).fill(null))
  );

  const solvedRef = useRef(puzzle.solved);

  const updateConflicts = useCallback((b, row, col, num) => {
    const allConflicts = new Set();
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (b[r][c] !== 0) {
          const cfs = findConflicts(b, r, c, b[r][c]);
          cfs.forEach(k => allConflicts.add(k));
        }
    setConflicts(allConflicts);
  }, []);

  const isComplete = (b) => {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (b[r][c] === 0) return false;
    return conflicts.size === 0;
  };

  const handleCellPress = (row, col) => {
    if (given.has(`${row},${col}`)) return;
    setSelected({ row, col });
  };

  const handleNumPress = useCallback((num) => {
    if (!selected) return;
    const { row, col } = selected;
    if (given.has(`${row},${col}`)) return;
    const newBoard = board.map(r => [...r]);
    newBoard[row][col] = num === board[row][col] ? 0 : num;
    setBoard(newBoard);
    updateConflicts(newBoard, row, col, num);
    if (isComplete(newBoard)) setCompleted(true);
  }, [selected, board, given, updateConflicts, conflicts]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const p = generatePuzzle(40);
    setPuzzle(p);
    setBoard(p.puzzle.map(r => [...r]));
    setGiven(() => {
      const g = new Set();
      p.puzzle.forEach((r, ri) => r.forEach((v, ci) => { if (v !== 0) g.add(`${ri},${ci}`); }));
      return g;
    });
    solvedRef.current = p.solved;
    setConflicts(new Set());
    setCompleted(false);
    setSelected(null);
    setNotes(Array.from({ length: 9 }, () => Array(9).fill(null)));
  };

  const isConflicted = (r, c) => conflicts.has(`${r},${c}`);
  const isInSameHouse = (r, c) => {
    if (!selected) return false;
    const sr = Math.floor(selected.row / 3) * 3;
    const sc = Math.floor(selected.col / 3) * 3;
    return r === selected.row || c === selected.col ||
      (r >= sr && r < sr + 3 && c >= sc && c < sc + 3);
  };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>数独</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      {/* Board */}
      <View style={st.boardWrap}>
        <View style={st.board}>
          {Array.from({ length: 9 }, (_, r) =>
            Array.from({ length: 9 }, (_, c) => {
              const isGiven = given.has(`${r},${c}`);
              const isSel = selected && selected.row === r && selected.col === c;
              const sameNum = selected && board[selected.row] && board[selected.row][selected.col] > 0 &&
                board[r][c] === board[selected.row][selected.col] && board[r][c] !== 0;
              const conflict = isConflicted(r, c);
              const highlight = isInSameHouse(r, c);
              const isSubBorder = (c === 2 || c === 5) && c < 8;
              const isSubBorderB = (r === 2 || r === 5) && r < 8;

              return (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  style={[
                    st.cell,
                    { width: CELL, height: CELL },
                    r === 0 && st.cellTop,
                    c === 0 && st.cellLeft,
                    isSubBorderB && st.borderBottomThick,
                    isSubBorder && st.borderRightThick,
                    isSel && st.selectedCell,
                    conflict && st.conflictCell,
                    highlight && !isSel && st.highlightCell,
                    sameNum && !isSel && st.sameNumCell,
                  ]}
                  onPress={() => handleCellPress(r, c)}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    st.cellText,
                    isGiven && st.givenText,
                    conflict && st.conflictText,
                    sameNum && st.sameNumTextColor,
                  ]}>
                    {board[r][c] !== 0 ? board[r][c] : ''}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      {/* Number pad */}
      <View style={st.numPad}>
        {[1,2,3,4,5,6,7,8,9].map(n => (
          <TouchableOpacity
            key={n}
            style={[st.numBtn, { width: BTN, height: BTN, borderRadius: BTN / 2 }]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleNumPress(n); }}
          >
            <Text style={st.numText}>{n}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[st.numBtn, { width: BTN, height: BTN, borderRadius: BTN / 2 }]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleNumPress(0); }}
        >
          <Text style={[st.numText, { color: '#ff5252' }]}>✕</Text>
        </TouchableOpacity>
      </View>

      {completed && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>恭喜完成！</Text>
            <Text style={st.overlaySubtitle}>所有数字填写正确</Text>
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
                在9x9棋盘上填入数字1-9，确保每行、每列及每个3x3粗线宫内数字不重复。点击格子后用下方数字键盘输入，已有的黑色提示数字不可修改，红色标记为冲突区域。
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
  boardWrap: { alignItems: 'center', marginTop: 12 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: CELL * 9, borderWidth: 2, borderColor: '#333',
    borderRadius: 4,
  },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    borderRightWidth: 0.5, borderBottomWidth: 0.5,
    borderColor: '#b0b0b0',
  },
  cellTop: {},
  cellLeft: {},
  borderBottomThick: { borderBottomWidth: 2, borderBottomColor: '#333' },
  borderRightThick: { borderRightWidth: 2, borderRightColor: '#333' },
  selectedCell: { backgroundColor: '#bbdefb' },
  conflictCell: { backgroundColor: '#ffcdd2' },
  highlightCell: { backgroundColor: '#e3f2fd' },
  sameNumCell: { backgroundColor: '#c8e6c9' },
  cellText: { fontSize: 18, fontWeight: '500', color: '#1565c0' },
  givenText: { fontWeight: 'bold', color: '#333' },
  conflictText: { color: '#d32f2f', fontWeight: 'bold' },
  sameNumTextColor: { color: '#2e7d32' },
  numPad: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
    gap: 6, marginTop: 16, paddingHorizontal: 20,
  },
  numBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#e8e0cc', justifyContent: 'center', alignItems: 'center',
  },
  numText: { fontSize: 22, fontWeight: 'bold', color: '#333' },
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
