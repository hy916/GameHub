import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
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
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const BOARD_SIZE = Math.min(width - 24, 420);
const CELL = BOARD_SIZE / 9;
const GRID_THIN = StyleSheet.hairlineWidth;
const GRID_THICK = 2;
const BTN = Math.min((width - 32) / 10, 56);

const DIFFICULTIES = [
  { key: 'easy', label: '简单', givens: 40, desc: '36~45 个提示数，适合新手入门', color: '#2e7d32', bg: '#e8f5e9' },
  { key: 'medium', label: '中等', givens: 33, desc: '30~35 个提示数，需要一定技巧', color: '#e65100', bg: '#fff8e1' },
  { key: 'hard', label: '困难', givens: 28, desc: '25~29 个提示数，挑战逻辑推理', color: '#c62828', bg: '#fce4ec' },
  { key: 'expert', label: '专家', givens: 24, desc: '22~24 个提示数，极限脑力考验', color: '#6a1b9a', bg: '#f3e5f5' },
];

// ====== Solver ======

function getCandidates(board, row, col) {
  const used = new Set();
  for (let i = 0; i < 9; i++) {
    used.add(board[row][i]);
    used.add(board[i][col]);
  }
  const sr = Math.floor(row / 3) * 3;
  const sc = Math.floor(col / 3) * 3;
  for (let r = sr; r < sr + 3; r++)
    for (let c = sc; c < sc + 3; c++)
      used.add(board[r][c]);
  const cands = [];
  for (let n = 1; n <= 9; n++)
    if (!used.has(n)) cands.push(n);
  return cands;
}

function countSolutions(board, limit = 2) {
  let bestR = -1, bestC = -1, bestCands = null;
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) {
        const cands = getCandidates(board, r, c);
        if (cands.length === 0) return 0;
        if (bestCands === null || cands.length < bestCands.length) {
          bestR = r; bestC = c; bestCands = cands;
          if (cands.length === 1) break;
        }
      }
    }
    if (bestCands && bestCands.length === 1) break;
  }
  if (bestCands === null) return 1;

  let count = 0;
  for (const num of bestCands) {
    board[bestR][bestC] = num;
    count += countSolutions(board, limit - count);
    board[bestR][bestC] = 0;
    if (count >= limit) break;
  }
  return count;
}

function hasUniqueSolution(board) {
  const copy = board.map(r => [...r]);
  return countSolutions(copy, 2) === 1;
}

// ====== Generator ======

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

function generateSolvedBoard() {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  (function fill(b) {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (b[r][c] === 0) {
          const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
          for (const n of nums) {
            if (isValid(b, r, c, n)) {
              b[r][c] = n;
              if (fill(b)) return true;
              b[r][c] = 0;
            }
          }
          return false;
        }
    return true;
  })(board);
  return board;
}

function generatePuzzle(targetGivens) {
  const solved = generateSolvedBoard();
  const board = solved.map(r => [...r]);

  const cells = [];
  for (let r = 0; r < 9; r++)
    for (let c = 0; c < 9; c++)
      cells.push([r, c]);
  cells.sort(() => Math.random() - 0.5);

  const targetRemovals = 81 - targetGivens;
  let removed = 0;

  for (const [r, c] of cells) {
    if (removed >= targetRemovals) break;
    const saved = board[r][c];
    board[r][c] = 0;
    if (hasUniqueSolution(board)) {
      removed++;
    } else {
      board[r][c] = saved;
    }
  }

  return { puzzle: board.map(r => [...r]), solved };
}

// ====== Utils ======

function findAllConflicts(board) {
  const all = new Set();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) continue;
      const num = board[r][c];
      for (let i = 0; i < 9; i++) {
        if (i !== c && board[r][i] === num) all.add(`${r},${i}`);
        if (i !== r && board[i][c] === num) all.add(`${i},${c}`);
      }
      const sr = Math.floor(r / 3) * 3;
      const sc = Math.floor(c / 3) * 3;
      for (let rr = sr; rr < sr + 3; rr++)
        for (let cc = sc; cc < sc + 3; cc++)
          if ((rr !== r || cc !== c) && board[rr][cc] === num)
            all.add(`${rr},${cc}`);
    }
  }
  return all;
}

function countNumber(board, num) {
  let c = 0;
  for (let r = 0; r < 9; r++)
    for (let col = 0; col < 9; col++)
      if (board[r][col] === num) c++;
  return c;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ====== Difficulty Select Screen ======

function DifficultyScreen({ onSelect }) {
  const [showHelp, setShowHelp] = useState(false);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>数独</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setShowHelp(true);
        }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={st.menuWrap}>
        <Text style={st.menuTitle}>选择难度</Text>
        <Text style={st.menuSubtitle}>
          标准 9×9 盘面，确保每行、每列及每个 3×3 宫内数字 1-9 不重复
        </Text>
        {DIFFICULTIES.map((d) => (
          <TouchableOpacity
            key={d.key}
            style={st.menuCard}
            onPress={() => onSelect(d.key)}
            activeOpacity={0.7}
          >
            <View style={{ flex: 1 }}>
              <Text style={st.menuCardTitle}>{d.label}</Text>
              <Text style={st.menuCardDesc}>{d.desc}</Text>
            </View>
            <View style={[st.diffBadge, { backgroundColor: d.bg }]}>
              <Text style={[st.diffBadgeText, { color: d.color }]}>{d.label}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Modal visible={showHelp} transparent animationType="fade">
        <TouchableOpacity style={st.modalOverlay} activeOpacity={1} onPress={() => setShowHelp(false)}>
          <View style={st.modalCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.modalTitle}>玩法介绍</Text>
              <Text style={st.modalText}>
                在 9×9 棋盘上填入数字 1-9，确保每行、每列及每个 3×3 粗线框（宫）内数字不重复。{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>操作方式：</Text>{'\n'}
                · 点击格子选中，再点击下方数字键盘填入{'\n'}
                · 点击「笔记」切换至标记模式，在格子内记录候选数字{'\n'}
                · 点击已填数字或「✕」可清除该格{'\n'}
                · 「撤销」可回退上一步操作{'\n'}
                · 「提示」自动填入当前选中格的正确答案{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>游戏规则：</Text>{'\n'}
                · 黑色粗体为题目提示数，不可修改{'\n'}
                · 红色标记为冲突区域（行列宫内有重复数字）{'\n'}
                · 错误累计 3 次，游戏结束{'\n'}
                · 所有格子填满且无冲突即为完成{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>难度说明：</Text>{'\n'}
                · 简单 — 约 40 个提示数，适合新手{'\n'}
                · 中等 — 约 33 个提示数，需要一定技巧{'\n'}
                · 困难 — 约 28 个提示数，挑战逻辑推理{'\n'}
                · 专家 — 约 24 个提示数，极限脑力考验{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>关于题目：</Text>{'\n'}
                每道题目均通过算法验证，确保有且仅有唯一解，符合国际标准数独规则。
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.modalCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.modalCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

// ====== Game Screen ======

function GameScreen({ difficulty, onBack }) {
  const diffCfg = DIFFICULTIES.find(d => d.key === difficulty) || DIFFICULTIES[0];
  const [puzzleData] = useState(() => generatePuzzle(diffCfg.givens));
  const [board, setBoard] = useState(() => puzzleData.puzzle.map(r => [...r]));
  const [given] = useState(() => {
    const g = new Set();
    puzzleData.puzzle.forEach((row, r) =>
      row.forEach((v, c) => { if (v !== 0) g.add(`${r},${c}`); }));
    return g;
  });
  const [selected, setSelected] = useState(null);
  const [notes, setNotes] = useState(() =>
    Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set()))
  );
  const [notesMode, setNotesMode] = useState(false);
  const [conflicts, setConflicts] = useState(() => findAllConflicts(puzzleData.puzzle));
  const [completed, setCompleted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [timer, setTimer] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const historyRef = useRef([]);
  const timerRef = useRef(null);
  const solvedRef = useRef(puzzleData.solved);

  // Timer
  useEffect(() => {
    if (completed || gameOver) {
      clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
    return () => clearInterval(timerRef.current);
  }, [completed, gameOver]);

  const pushHistory = useCallback((b) => {
    historyRef.current.push(b.map(r => [...r]));
    if (historyRef.current.length > 50) historyRef.current.shift();
  }, []);

  const updateConflicts = useCallback((b) => {
    setConflicts(findAllConflicts(b));
  }, []);

  const checkWin = useCallback((b) => {
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++)
        if (b[r][c] === 0) return false;
    return findAllConflicts(b).size === 0;
  }, []);

  const handleCellPress = (row, col) => {
    if (completed || gameOver) return;
    setSelected({ row, col });
  };

  const handleNumPress = useCallback((num) => {
    if (!selected || completed || gameOver) return;
    const { row, col } = selected;
    if (given.has(`${row},${col}`)) return;

    if (notesMode) {
      if (num === 0) {
        setNotes(prev => {
          const next = prev.map(r => r.map(c => new Set(c)));
          next[row][col].clear();
          return next;
        });
      } else {
        setNotes(prev => {
          const next = prev.map(r => r.map(c => new Set(c)));
          if (next[row][col].has(num)) {
            next[row][col].delete(num);
          } else {
            next[row][col].add(num);
          }
          return next;
        });
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }

    // Number mode
    if (num === 0) {
      if (board[row][col] === 0) return;
      pushHistory(board);
      const newBoard = board.map(r => [...r]);
      newBoard[row][col] = 0;
      setBoard(newBoard);
      updateConflicts(newBoard);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }

    if (num === board[row][col]) {
      pushHistory(board);
      const newBoard = board.map(r => [...r]);
      newBoard[row][col] = 0;
      setBoard(newBoard);
      updateConflicts(newBoard);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      return;
    }

    const correct = solvedRef.current[row][col] === num;

    if (!correct) {
      const newMistakes = mistakes + 1;
      setMistakes(newMistakes);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      if (newMistakes >= 3) {
        setGameOver(true);
        setBoard(solvedRef.current.map(r => [...r]));
        return;
      }
      pushHistory(board);
      const newBoard = board.map(r => [...r]);
      newBoard[row][col] = num;
      setBoard(newBoard);
      updateConflicts(newBoard);
      return;
    }

    pushHistory(board);
    const newBoard = board.map(r => [...r]);
    newBoard[row][col] = num;

    // Clear related notes
    setNotes(prev => {
      const next = prev.map(r => r.map(c => new Set(c)));
      for (let i = 0; i < 9; i++) {
        next[row][i].delete(num);
        next[i][col].delete(num);
      }
      const sr = Math.floor(row / 3) * 3;
      const sc = Math.floor(col / 3) * 3;
      for (let r = sr; r < sr + 3; r++)
        for (let c = sc; c < sc + 3; c++)
          next[r][c].delete(num);
      next[row][col].clear();
      return next;
    });

    setBoard(newBoard);
    updateConflicts(newBoard);

    if (checkWin(newBoard)) {
      setCompleted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [selected, board, given, notesMode, mistakes, completed, gameOver,
      pushHistory, updateConflicts, checkWin]);

  const handleUndo = useCallback(() => {
    if (completed || gameOver || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    setBoard(prev);
    updateConflicts(prev);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [completed, gameOver, updateConflicts]);

  const handleHint = useCallback(() => {
    if (!selected || completed || gameOver) return;
    const { row, col } = selected;
    if (given.has(`${row},${col}`)) return;
    if (board[row][col] !== 0 && board[row][col] === solvedRef.current[row][col]) return;

    pushHistory(board);
    const newBoard = board.map(r => [...r]);
    newBoard[row][col] = solvedRef.current[row][col];
    setBoard(newBoard);
    updateConflicts(newBoard);
    setNotes(prev => {
      const next = prev.map(r => r.map(c => new Set(c)));
      next[row][col].clear();
      return next;
    });
    if (checkWin(newBoard)) {
      setCompleted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [selected, board, given, completed, gameOver,
      pushHistory, updateConflicts, checkWin]);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const p = generatePuzzle(diffCfg.givens);
    setBoard(p.puzzle.map(r => [...r]));
    solvedRef.current = p.solved;
    setConflicts(findAllConflicts(p.puzzle));
    setCompleted(false);
    setGameOver(false);
    setMistakes(0);
    setTimer(0);
    setSelected(null);
    setNotes(Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set())));
    setNotesMode(false);
    historyRef.current = [];
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
  }, [diffCfg.givens]);

  const isInSameHouse = (r, c) => {
    if (!selected) return false;
    const sr = Math.floor(selected.row / 3) * 3;
    const sc = Math.floor(selected.col / 3) * 3;
    return r === selected.row || c === selected.col ||
      (r >= sr && r < sr + 3 && c >= sc && c < sc + 3);
  };

  const isConflicted = (r, c) => conflicts.has(`${r},${c}`);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* Top Bar */}
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onBack();
        }}>
          <Text style={st.backText}>← 选难度</Text>
        </TouchableOpacity>

        <View style={st.topCenter}>
          <Text style={st.title}>数独</Text>
          <View style={[st.diffChip, { backgroundColor: diffCfg.bg }]}>
            <Text style={[st.diffChipText, { color: diffCfg.color }]}>{diffCfg.label}</Text>
          </View>
        </View>

        <Text style={st.timerText}>{formatTime(timer)}</Text>
      </View>

      {/* Info Row */}
      <View style={st.infoRow}>
        <View style={st.infoChip}>
          <Text style={st.infoChipText}>
            错误 {mistakes}/3
          </Text>
        </View>
        <View style={st.mistakeDots}>
          {[0, 1, 2].map(i => (
            <View key={i} style={[st.mistakeDot, i < mistakes && st.mistakeDotFilled]} />
          ))}
        </View>
      </View>

      {/* Board */}
      <View style={st.boardWrap}>
        <View style={st.board}>
          {Array.from({ length: 9 }, (_, r) =>
            Array.from({ length: 9 }, (_, c) => {
              const gv = given.has(`${r},${c}`);
              const isSel = selected && selected.row === r && selected.col === c;
              const val = board[r][c];
              const sameNum = selected && board[selected.row]?.[selected.col] > 0 &&
                val === board[selected.row][selected.col] && val !== 0 && !isSel;
              const conflict = isConflicted(r, c);
              const highlight = isInSameHouse(r, c);
              const cellNotes = notes[r][c];
              const hasNotes = cellNotes.size > 0 && val === 0;

              return (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  style={[
                    st.cell,
                    { width: CELL, height: CELL },
                    isSel && st.selectedCell,
                    conflict && st.conflictCell,
                    !conflict && highlight && !isSel && st.highlightCell,
                    !conflict && sameNum && st.sameNumCell,
                  ]}
                  onPress={() => handleCellPress(r, c)}
                  activeOpacity={0.7}
                >
                  {val !== 0 ? (
                    <Text style={[
                      st.cellText,
                      gv && st.givenText,
                      !gv && !conflict && st.userText,
                      conflict && st.conflictText,
                      sameNum && st.sameNumTextColor,
                    ]}>
                      {val}
                    </Text>
                  ) : hasNotes ? (
                    <View style={st.notesGrid}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                        <Text key={n} style={[
                          st.noteCell,
                          cellNotes.has(n) && st.noteActive,
                        ]}>
                          {cellNotes.has(n) ? n : ''}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })
          )}
          <View style={st.gridLines}>
            {Array.from({ length: 10 }, (_, i) => {
              const lineSize = i % 3 === 0 ? GRID_THICK : GRID_THIN;
              const lineOffset = i === 0 ? 0 : i === 9 ? BOARD_SIZE - lineSize : i * CELL - lineSize / 2;

              return (
                <View
                  key={`v-${i}`}
                  style={[
                    st.gridLineV,
                    i % 3 === 0 && st.gridLineStrong,
                    { left: lineOffset, width: lineSize },
                  ]}
                />
              );
            })}
            {Array.from({ length: 10 }, (_, i) => {
              const lineSize = i % 3 === 0 ? GRID_THICK : GRID_THIN;
              const lineOffset = i === 0 ? 0 : i === 9 ? BOARD_SIZE - lineSize : i * CELL - lineSize / 2;

              return (
                <View
                  key={`h-${i}`}
                  style={[
                    st.gridLineH,
                    i % 3 === 0 && st.gridLineStrong,
                    { top: lineOffset, height: lineSize },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </View>

      {/* Controls */}
      <View style={st.ctrlRow}>
        <TouchableOpacity
          style={[st.ctrlBtn, notesMode && st.ctrlBtnActive]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setNotesMode(m => !m);
          }}
        >
          <Text style={[st.ctrlBtnText, notesMode && st.ctrlBtnTextActive]}>笔记</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.ctrlBtn} onPress={handleUndo}>
          <Text style={st.ctrlBtnText}>撤销</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.ctrlBtn} onPress={handleHint}>
          <Text style={st.ctrlBtnText}>提示</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.ctrlBtn} onPress={restart}>
          <Text style={st.ctrlBtnText}>新局</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={st.ctrlBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowHelp(true);
          }}
        >
          <Text style={st.ctrlBtnText}>?</Text>
        </TouchableOpacity>
      </View>

      {/* Number Pad */}
      <View style={st.numPad}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
          const count = countNumber(board, n);
          const full = count >= 9;
          return (
            <TouchableOpacity
              key={n}
              style={[
                st.numBtn,
                { width: BTN, height: BTN, borderRadius: BTN / 2 },
                full && st.numBtnFull,
                notesMode && st.numBtnNotes,
              ]}
              onPress={() => handleNumPress(n)}
            >
              <Text style={[
                st.numText,
                full && st.numTextFull,
                notesMode && st.numTextNotes,
              ]}>{n}</Text>
              <Text style={st.numCount}>{9 - count}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={[st.numBtn, { width: BTN, height: BTN, borderRadius: BTN / 2 }, st.eraseBtn]}
          onPress={() => handleNumPress(0)}
        >
          <Text style={[st.numText, st.eraseText]}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* Win overlay */}
      {completed && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>恭喜完成!</Text>
            <Text style={st.overlaySubtitle}>
              {diffCfg.label} · 用时 {formatTime(timer)}
            </Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBtn2} onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onBack();
            }}>
              <Text style={st.overlayBtn2Text}>换个难度</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}>
              <Text style={st.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Game over overlay */}
      {gameOver && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>😞</Text>
            <Text style={st.overlayTitle}>游戏结束</Text>
            <Text style={st.overlaySubtitle}>错误次数已达 3 次上限</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBtn2} onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onBack();
            }}>
              <Text style={st.overlayBtn2Text}>换个难度</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}>
              <Text style={st.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Help Modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <TouchableOpacity style={st.modalOverlay} activeOpacity={1} onPress={() => setShowHelp(false)}>
          <View style={st.modalCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.modalTitle}>玩法介绍</Text>
              <Text style={st.modalText}>
                在 9×9 棋盘上填入数字 1-9，确保每行、每列及每个 3×3 粗线框（宫）内数字不重复。{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>操作方式：</Text>{'\n'}
                · 点击格子选中，再点击下方数字键盘填入{'\n'}
                · 点击「笔记」切换至标记模式{'\n'}
                · 点击已填数字或「✕」可清除该格{'\n'}
                · 「撤销」可回退上一步操作{'\n'}
                · 「提示」自动填入正确答案{'\n\n'}
                <Text style={{ fontWeight: 'bold' }}>游戏规则：</Text>{'\n'}
                · 黑色粗体为题目提示数，不可修改{'\n'}
                · 红色标记为冲突区域{'\n'}
                · 错误累计 3 次，游戏结束{'\n'}
                · 所有格子填满且无冲突即为完成
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.modalCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.modalCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

// ====== Root Component ======

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = DIFFICULTIES.some((item) => item.key === requestedDifficulty)
    ? requestedDifficulty
    : null;
  const [difficulty, setDifficulty] = useState(initialDifficulty);

  if (!difficulty) {
    return <DifficultyScreen onSelect={setDifficulty} />;
  }

  return (
    <GameScreen
      difficulty={difficulty}
      onBack={() => setDifficulty(null)}
    />
  );
}

// ====== Styles ======

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },

  // Top bar
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4,
  },
  topCenter: { alignItems: 'center' },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  helpBtn: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd',
    justifyContent: 'center', alignItems: 'center',
  },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  timerText: {
    fontSize: 14, color: '#888', fontVariant: ['tabular-nums'],
    minWidth: 40, textAlign: 'right',
  },
  diffChip: {
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, marginTop: 2,
  },
  diffChipText: { fontSize: 11, fontWeight: '700' },

  // Info row
  infoRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 4, gap: 8,
  },
  infoChip: {
    backgroundColor: '#fff', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 3,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  infoChipText: { fontSize: 12, color: '#888' },
  mistakeDots: { flexDirection: 'row', gap: 4 },
  mistakeDot: {
    width: 10, height: 10, borderRadius: 5,
    borderWidth: 1.5, borderColor: '#ef5350',
  },
  mistakeDotFilled: { backgroundColor: '#ef5350' },

  // Board
  boardWrap: { alignItems: 'center', marginTop: 8 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: BOARD_SIZE, height: BOARD_SIZE,
    borderRadius: 4, overflow: 'hidden',
    position: 'relative', backgroundColor: '#fff',
  },
  cell: {
    justifyContent: 'center', alignItems: 'center',
  },
  gridLines: { ...StyleSheet.absoluteFillObject, pointerEvents: 'none' },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: '#bbb',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: '#bbb',
  },
  gridLineStrong: { backgroundColor: '#333' },
  selectedCell: { backgroundColor: '#bbdefb' },
  conflictCell: { backgroundColor: '#ffcdd2' },
  highlightCell: { backgroundColor: '#e8f0fe' },
  sameNumCell: { backgroundColor: '#c8e6c9' },

  // Cell text
  cellText: { fontSize: CELL * 0.48, fontWeight: '500' },
  givenText: { fontWeight: 'bold', color: '#222' },
  userText: { color: '#1565c0' },
  conflictText: { color: '#d32f2f', fontWeight: 'bold' },
  sameNumTextColor: { color: '#2e7d32' },

  // Notes grid
  notesGrid: {
    width: '100%', height: '100%',
    flexDirection: 'row', flexWrap: 'wrap',
    padding: 1,
  },
  noteCell: {
    width: '33.33%', height: '33.33%',
    fontSize: CELL * 0.2, textAlign: 'center',
    textAlignVertical: 'center', color: 'transparent',
  },
  noteActive: { color: '#78909c' },

  // Control row
  ctrlRow: {
    flexDirection: 'row', justifyContent: 'center',
    gap: 6, marginTop: 8,
  },
  ctrlBtn: {
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 10, backgroundColor: '#e8e0cc',
  },
  ctrlBtnActive: { backgroundColor: '#bbdefb' },
  ctrlBtnText: { fontSize: 12, color: '#555', fontWeight: '600' },
  ctrlBtnTextActive: { color: '#1565c0' },

  // Number pad
  numPad: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center',
    gap: 5, marginTop: 8, paddingHorizontal: 16, paddingBottom: 8,
  },
  numBtn: {
    backgroundColor: '#e8e0cc',
    justifyContent: 'center', alignItems: 'center',
  },
  numBtnFull: { opacity: 0.35 },
  numBtnNotes: { backgroundColor: '#e3f2fd' },
  numText: { fontSize: 22, fontWeight: 'bold', color: '#333' },
  numTextFull: { color: '#bbb' },
  numTextNotes: { fontSize: 18, color: '#1565c0' },
  numCount: {
    fontSize: 9, color: '#999',
    position: 'absolute', bottom: 4, right: 8,
  },
  eraseBtn: { backgroundColor: '#ffebee' },
  eraseText: { color: '#ef5350' },

  // Overlay
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 56, marginBottom: 12 },
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 6 },
  overlaySubtitle: { fontSize: 14, color: '#888', marginBottom: 24 },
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

  // Menu (difficulty selection)
  menuWrap: { padding: 20, paddingTop: 12 },
  menuTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 8 },
  menuSubtitle: { fontSize: 13, color: '#888', textAlign: 'center', marginBottom: 20, lineHeight: 20 },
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

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center',
  },
  modalCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 24,
    marginHorizontal: 24, maxHeight: height * 0.7,
  },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 16 },
  modalText: { fontSize: 14, color: '#555', lineHeight: 22 },
  modalCloseBtn: {
    marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20,
    paddingVertical: 12, alignItems: 'center',
  },
  modalCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
