import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const { width } = Dimensions.get("window");
const BOARD_SIZE = Math.floor(Math.min(width - 24, 420) / 9) * 9;
const CELL = BOARD_SIZE / 9;
const GRID_THIN = StyleSheet.hairlineWidth;
const GRID_THICK = 2;
const BTN = Math.min((width - 32) / 10, 56);

const DIFFICULTIES = [
  {
    key: "easy",
    label: "简单",
    givens: 40,
    color: "#31dfff",
    bg: "#101a35",
    scoreRange: [0, 36],
    maxHints: 4,
  },
  {
    key: "medium",
    label: "中等",
    givens: 33,
    color: "#facc15",
    bg: "#2a2209",
    scoreRange: [24, 60],
    maxHints: 3,
  },
  {
    key: "hard",
    label: "困难",
    givens: 28,
    color: "#ff5c86",
    bg: "#2a0f1b",
    scoreRange: [48, 95],
    maxHints: 2,
  },
  {
    key: "expert",
    label: "专家",
    givens: 24,
    color: "#a855f7",
    bg: "#211038",
    scoreRange: [76, Infinity],
    maxHints: 1,
  },
];

const MISTAKE_LIMIT = 3;
const STRICT_MISTAKES = true;

function getCandidates(board, row, col) {
  const used = new Set();

  for (let i = 0; i < 9; i++) {
    used.add(board[row][i]);
    used.add(board[i][col]);
  }

  const sr = Math.floor(row / 3) * 3;
  const sc = Math.floor(col / 3) * 3;

  for (let r = sr; r < sr + 3; r++) {
    for (let c = sc; c < sc + 3; c++) {
      used.add(board[r][c]);
    }
  }

  const cands = [];

  for (let n = 1; n <= 9; n++) {
    if (!used.has(n)) cands.push(n);
  }

  return cands;
}

function countSolutions(board, limit = 2) {
  let bestR = -1;
  let bestC = -1;
  let bestCands = null;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) {
        const cands = getCandidates(board, r, c);

        if (cands.length === 0) return 0;

        if (bestCands === null || cands.length < bestCands.length) {
          bestR = r;
          bestC = c;
          bestCands = cands;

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
  const copy = board.map((r) => [...r]);
  return countSolutions(copy, 2) === 1;
}

function getGivenCount(board) {
  return board.reduce(
    (total, row) => total + row.filter((value) => value !== 0).length,
    0,
  );
}

function buildGivenSet(puzzle) {
  const result = new Set();

  puzzle.forEach((row, r) => {
    row.forEach((value, c) => {
      if (value !== 0) result.add(`${r},${c}`);
    });
  });

  return result;
}

function shuffleArray(items) {
  const next = [...items];

  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }

  return next;
}

function findNakedSingle(board) {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] !== 0) continue;

      const candidates = getCandidates(board, r, c);

      if (candidates.length === 1) {
        return { row: r, col: c, value: candidates[0] };
      }
    }
  }

  return null;
}

function findHiddenSingle(board) {
  const units = [];

  for (let i = 0; i < 9; i++) {
    units.push(Array.from({ length: 9 }, (_, c) => [i, c]));
    units.push(Array.from({ length: 9 }, (_, r) => [r, i]));
  }

  for (let sr = 0; sr < 9; sr += 3) {
    for (let sc = 0; sc < 9; sc += 3) {
      const unit = [];

      for (let r = sr; r < sr + 3; r++) {
        for (let c = sc; c < sc + 3; c++) unit.push([r, c]);
      }

      units.push(unit);
    }
  }

  for (const unit of units) {
    const places = new Map();

    for (const [r, c] of unit) {
      if (board[r][c] !== 0) continue;

      for (const n of getCandidates(board, r, c)) {
        if (!places.has(n)) places.set(n, []);
        places.get(n).push([r, c]);
      }
    }

    for (const [value, cells] of places.entries()) {
      if (cells.length === 1) {
        const [[row, col]] = cells;
        return { row, col, value };
      }
    }
  }

  return null;
}

function estimatePuzzleDifficulty(board) {
  const work = board.map((row) => [...row]);
  let singles = 0;
  let hiddenSingles = 0;
  let guesses = 0;

  while (true) {
    const naked = findNakedSingle(work);

    if (naked) {
      work[naked.row][naked.col] = naked.value;
      singles++;
      continue;
    }

    const hidden = findHiddenSingle(work);

    if (hidden) {
      work[hidden.row][hidden.col] = hidden.value;
      hiddenSingles++;
      continue;
    }

    let best = null;

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (work[r][c] !== 0) continue;

        const candidates = getCandidates(work, r, c);

        if (candidates.length === 0) {
          return 999;
        }

        if (!best || candidates.length < best.candidates.length) {
          best = { row: r, col: c, candidates };
        }
      }
    }

    if (!best) break;

    work[best.row][best.col] = best.candidates[0];
    guesses++;
  }

  const blanks = 81 - getGivenCount(board);
  return blanks + hiddenSingles * 2 + guesses * 18 - singles * 0.25;
}

function generatePuzzleForDifficulty(diffCfg, maxAttempts = 8) {
  let best = null;
  let bestDistance = Infinity;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = generatePuzzle(diffCfg.givens);
    const score = estimatePuzzleDifficulty(candidate.puzzle);
    const [minScore, maxScore] = diffCfg.scoreRange;
    const distance =
      score < minScore
        ? minScore - score
        : score > maxScore
          ? score - maxScore
          : 0;

    if (distance < bestDistance) {
      best = { ...candidate, difficultyScore: Math.round(score) };
      bestDistance = distance;
    }

    if (distance === 0) return best;
  }

  return best;
}

function isSolvedBoard(board, solved) {
  return board.every((row, r) =>
    row.every((value, c) => value === solved[r][c]),
  );
}

function isValid(board, row, col, num) {
  for (let i = 0; i < 9; i++) {
    if (board[row][i] === num) return false;
    if (board[i][col] === num) return false;
  }

  const sr = Math.floor(row / 3) * 3;
  const sc = Math.floor(col / 3) * 3;

  for (let r = sr; r < sr + 3; r++) {
    for (let c = sc; c < sc + 3; c++) {
      if (board[r][c] === num) return false;
    }
  }

  return true;
}

function generateSolvedBoard() {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));

  function fill() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) {
          const nums = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);

          for (const n of nums) {
            if (isValid(board, r, c, n)) {
              board[r][c] = n;

              if (fill()) return true;

              board[r][c] = 0;
            }
          }

          return false;
        }
      }
    }

    return true;
  }

  fill();

  return board;
}

function generatePuzzle(targetGivens) {
  const solved = generateSolvedBoard();
  const board = solved.map((r) => [...r]);

  const cells = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      cells.push([r, c]);
    }
  }

  const shuffledCells = shuffleArray(cells);

  const targetRemovals = 81 - targetGivens;
  let removed = 0;

  for (const [r, c] of shuffledCells) {
    if (removed >= targetRemovals) break;

    const saved = board[r][c];
    board[r][c] = 0;

    if (hasUniqueSolution(board)) {
      removed++;
    } else {
      board[r][c] = saved;
    }
  }

  return {
    puzzle: board.map((r) => [...r]),
    solved,
  };
}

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

      for (let rr = sr; rr < sr + 3; rr++) {
        for (let cc = sc; cc < sc + 3; cc++) {
          if ((rr !== r || cc !== c) && board[rr][cc] === num) {
            all.add(`${rr},${cc}`);
          }
        }
      }
    }
  }

  return all;
}

function countNumber(board, num) {
  let count = 0;

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === num) count++;
    }
  }

  return count;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;

  return `${m}:${s.toString().padStart(2, "0")}`;
}

function createEmptyNotes() {
  return Array.from({ length: 9 }, () =>
    Array.from({ length: 9 }, () => new Set()),
  );
}

function cloneNotes(notes) {
  return notes.map((row) => row.map((cell) => new Set(cell)));
}

function clearRelatedNotes(prev, row, col, num) {
  const next = cloneNotes(prev);

  for (let i = 0; i < 9; i++) {
    next[row][i].delete(num);
    next[i][col].delete(num);
  }

  const sr = Math.floor(row / 3) * 3;
  const sc = Math.floor(col / 3) * 3;

  for (let r = sr; r < sr + 3; r++) {
    for (let c = sc; c < sc + 3; c++) {
      next[r][c].delete(num);
    }
  }

  next[row][col].clear();

  return next;
}

function GameScreen({ difficulty, onBack }) {
  const diffCfg =
    DIFFICULTIES.find((d) => d.key === difficulty) || DIFFICULTIES[0];

  const [puzzleData, setPuzzleData] = useState(() =>
    generatePuzzleForDifficulty(diffCfg),
  );
  const [board, setBoard] = useState(() =>
    puzzleData.puzzle.map((r) => [...r]),
  );
  const [given, setGiven] = useState(() => buildGivenSet(puzzleData.puzzle));

  const [selected, setSelected] = useState(null);
  const [notes, setNotes] = useState(createEmptyNotes);
  const [notesMode, setNotesMode] = useState(false);
  const [conflicts, setConflicts] = useState(() =>
    findAllConflicts(puzzleData.puzzle),
  );
  const [completed, setCompleted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const rewardGivenRef = useRef(false);
  const [mistakes, setMistakes] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [timer, setTimer] = useState(0);
  const historyRef = useRef([]);
  const timerRef = useRef(null);
  const solvedRef = useRef(puzzleData.solved);

  useEffect(() => {
    if (completed || gameOver || isGenerating) {
      clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setTimer((t) => t + 1);
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [completed, gameOver, isGenerating]);

  // 发放奖励
  useEffect(() => {
    if ((!completed && !gameOver) || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const penalty = hintsUsed * 2 + mistakes;
    const coins = completed ? Math.max(4, 12 - penalty) : 5;
    const exp = completed ? Math.max(4, 12 - penalty) : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [completed, gameOver, hintsUsed, mistakes]);

  const pushHistory = useCallback((b, n, m, h) => {
    historyRef.current.push({
      board: b.map((r) => [...r]),
      notes: cloneNotes(n),
      mistakes: m,
      hintsUsed: h,
    });

    if (historyRef.current.length > 50) {
      historyRef.current.shift();
    }
  }, []);

  const updateConflicts = useCallback((b) => {
    setConflicts(findAllConflicts(b));
  }, []);

  const checkWin = useCallback((b) => {
    return isSolvedBoard(b, solvedRef.current);
  }, []);

  const handleCellPress = useCallback(
    (row, col) => {
      if (completed || gameOver || isGenerating) return;

      setSelected({ row, col });
    },
    [completed, gameOver, isGenerating],
  );

  const handleNumPress = useCallback(
    (num) => {
      if (!selected || completed || gameOver || isGenerating) return;

      const { row, col } = selected;

      if (given.has(`${row},${col}`)) return;

      if (notesMode) {
        setNotes((prev) => {
          const next = cloneNotes(prev);

          if (num === 0) {
            next[row][col].clear();
          } else if (next[row][col].has(num)) {
            next[row][col].delete(num);
          } else {
            next[row][col].add(num);
          }

          return next;
        });

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return;
      }

      if (num === 0 || num === board[row][col]) {
        if (board[row][col] === 0) return;

        pushHistory(board, notes, mistakes, hintsUsed);

        const newBoard = board.map((r) => [...r]);
        newBoard[row][col] = 0;

        setBoard(newBoard);
        updateConflicts(newBoard);

        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return;
      }

      const correct = solvedRef.current[row][col] === num;

      if (!correct) {
        const newMistakes = mistakes + 1;

        pushHistory(board, notes, mistakes, hintsUsed);
        setMistakes(newMistakes);

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

        if (newMistakes >= MISTAKE_LIMIT) {
          setGameOver(true);
          setBoard(solvedRef.current.map((r) => [...r]));
          return;
        }

        if (!STRICT_MISTAKES) {
          const newBoard = board.map((r) => [...r]);
          newBoard[row][col] = num;
          setBoard(newBoard);
          updateConflicts(newBoard);
        }

        return;
      }

      pushHistory(board, notes, mistakes, hintsUsed);

      const newBoard = board.map((r) => [...r]);
      newBoard[row][col] = num;

      setBoard(newBoard);
      setNotes((prev) => clearRelatedNotes(prev, row, col, num));
      updateConflicts(newBoard);

      if (checkWin(newBoard)) {
        setCompleted(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    },
    [
      selected,
      completed,
      gameOver,
      given,
      notesMode,
      board,
      notes,
      mistakes,
      hintsUsed,
      isGenerating,
      pushHistory,
      updateConflicts,
      checkWin,
    ],
  );

  const handleUndo = useCallback(() => {
    if (completed || gameOver || historyRef.current.length === 0) return;

    const prev = historyRef.current.pop();

    setBoard(prev.board);
    setNotes(prev.notes);
    setMistakes(prev.mistakes);
    setHintsUsed(prev.hintsUsed || 0);
    updateConflicts(prev.board);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [completed, gameOver, updateConflicts]);

  const handleHint = useCallback(() => {
    if (completed || gameOver || isGenerating) return;
    if (hintsUsed >= diffCfg.maxHints) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    let target = selected;

    if (
      !target ||
      given.has(`${target.row},${target.col}`) ||
      board[target.row][target.col] ===
        solvedRef.current[target.row][target.col]
    ) {
      target = null;

      for (let r = 0; r < 9 && !target; r++) {
        for (let c = 0; c < 9; c++) {
          if (
            !given.has(`${r},${c}`) &&
            board[r][c] !== solvedRef.current[r][c]
          ) {
            target = { row: r, col: c };
            break;
          }
        }
      }
    }

    if (!target) return;

    const { row, col } = target;
    const answer = solvedRef.current[row][col];

    pushHistory(board, notes, mistakes, hintsUsed);

    const newBoard = board.map((r) => [...r]);
    newBoard[row][col] = answer;

    setSelected({ row, col });
    setHintsUsed((value) => value + 1);
    setBoard(newBoard);
    setNotes((prev) => clearRelatedNotes(prev, row, col, answer));
    updateConflicts(newBoard);

    if (checkWin(newBoard)) {
      setCompleted(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [
    selected,
    completed,
    gameOver,
    isGenerating,
    hintsUsed,
    diffCfg.maxHints,
    given,
    board,
    notes,
    mistakes,
    pushHistory,
    updateConflicts,
    checkWin,
  ]);

  const applyNewPuzzle = useCallback((nextPuzzleData) => {
    const nextGiven = buildGivenSet(nextPuzzleData.puzzle);

    setPuzzleData(nextPuzzleData);
    setGiven(nextGiven);
    solvedRef.current = nextPuzzleData.solved;

    setBoard(nextPuzzleData.puzzle.map((r) => [...r]));
    setConflicts(findAllConflicts(nextPuzzleData.puzzle));
    setCompleted(false);
    setGameOver(false);
    setMistakes(0);
    setHintsUsed(0);
    setTimer(0);
    setSelected(null);
    setNotes(createEmptyNotes());
    setNotesMode(false);
    setIsGenerating(false);

    historyRef.current = [];
  }, []);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setIsGenerating(true);

    setTimeout(() => {
      const p = generatePuzzleForDifficulty(diffCfg);
      applyNewPuzzle(p);
    }, 50);
  }, [applyNewPuzzle, diffCfg]);

  const surrender = useCallback(() => {
    if (completed || gameOver || isGenerating) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setGameOver(true);
    setBoard(solvedRef.current.map((r) => [...r]));
  }, [completed, gameOver, isGenerating]);

  const isInSameHouse = useCallback(
    (r, c) => {
      if (!selected) return false;

      const sr = Math.floor(selected.row / 3) * 3;
      const sc = Math.floor(selected.col / 3) * 3;

      return (
        r === selected.row ||
        c === selected.col ||
        (r >= sr && r < sr + 3 && c >= sc && c < sc + 3)
      );
    },
    [selected],
  );

  const isConflicted = useCallback(
    (r, c) => {
      return conflicts.has(`${r},${c}`);
    },
    [conflicts],
  );

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader
        title="数独"
        onBack={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onBack();
        }}
        onRestart={restart}
        auxiliaryContent={<Text style={st.timerText}>{formatTime(timer)}</Text>}
      />
      <View style={{ alignItems: "center", marginTop: 8 }}>
        <View style={[st.diffChip, { backgroundColor: diffCfg.bg }]}>
          <Text style={[st.diffChipText, { color: diffCfg.color }]}>
            {diffCfg.label} · 评分 {puzzleData.difficultyScore ?? "-"}
          </Text>
        </View>
      </View>
      <View style={st.boardOuter}>
        {isGenerating && (
          <View style={st.generatingOverlay}>
            <ActivityIndicator size="large" color="#31dfff" />
            <Text style={st.generatingText}>正在生成唯一解题目...</Text>
          </View>
        )}
        <View style={[st.board, isGenerating && st.boardDimmed]}>
          {Array.from({ length: 9 }, (_, r) =>
            Array.from({ length: 9 }, (_, c) => {
              const key = `${r},${c}`;
              const gv = given.has(key);
              const isSel =
                selected && selected.row === r && selected.col === c;
              const val = board[r][c];

              const sameNum =
                selected &&
                board[selected.row]?.[selected.col] > 0 &&
                val === board[selected.row][selected.col] &&
                val !== 0 &&
                !isSel;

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
                  activeOpacity={0.75}
                >
                  {val !== 0 ? (
                    <Text
                      style={[
                        st.cellText,
                        gv && st.givenText,
                        !gv && !conflict && st.userText,
                        conflict && st.conflictText,
                        sameNum && st.sameNumTextColor,
                      ]}
                    >
                      {val}
                    </Text>
                  ) : hasNotes ? (
                    <View style={st.notesGrid}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <Text
                          key={n}
                          style={[
                            st.noteCell,
                            cellNotes.has(n) && st.noteActive,
                          ]}
                        >
                          {cellNotes.has(n) ? n : ""}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            }),
          )}

          <View pointerEvents="none" style={st.gridLines}>
            {Array.from({ length: 10 }, (_, i) => {
              const lineSize = i % 3 === 0 ? GRID_THICK : GRID_THIN;
              const lineOffset =
                i === 0
                  ? 0
                  : i === 9
                    ? BOARD_SIZE - lineSize
                    : i * CELL - lineSize / 2;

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
              const lineOffset =
                i === 0
                  ? 0
                  : i === 9
                    ? BOARD_SIZE - lineSize
                    : i * CELL - lineSize / 2;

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

      <View style={st.actionPanel}>
        <View style={st.actionGrid}>
          <TouchableOpacity style={st.bigActionBtn} onPress={handleUndo}>
            <Text style={st.bigActionText}>悔棋</Text>
          </TouchableOpacity>

          <TouchableOpacity style={st.bigActionBtn} onPress={handleHint}>
            <Text style={st.bigActionText}>提示</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[st.bigActionBtn, notesMode && st.bigActionBtnActive]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setNotesMode((v) => !v);
            }}
          >
            <Text
              style={[st.bigActionText, notesMode && st.bigActionTextActive]}
            >
              笔记
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[st.bigActionBtn, st.surrenderBtn]}
            onPress={surrender}
          >
            <Text style={[st.bigActionText, st.surrenderText]}>投降</Text>
          </TouchableOpacity>
        </View>

        <View style={st.currentHintBox}>
          <Text style={st.currentHintText}>
            错误 {mistakes}/{MISTAKE_LIMIT} · 提示 {hintsUsed}/
            {diffCfg.maxHints}
          </Text>
          <Text style={st.currentModeText}>
            当前：
            {notesMode
              ? "笔记模式"
              : selected
                ? `第 ${selected.row + 1} 行 第 ${selected.col + 1} 列`
                : "请选择格子"}
          </Text>
        </View>
      </View>

      <View style={st.numPad}>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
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
              disabled={full && !notesMode}
            >
              <Text
                style={[
                  st.numText,
                  full && st.numTextFull,
                  notesMode && st.numTextNotes,
                ]}
              >
                {n}
              </Text>
              <Text style={st.numCount}>{Math.max(0, 9 - count)}</Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={[
            st.numBtn,
            { width: BTN, height: BTN, borderRadius: BTN / 2 },
            st.eraseBtn,
          ]}
          onPress={() => handleNumPress(0)}
        >
          <Text style={[st.numText, st.eraseText]}>×</Text>
        </TouchableOpacity>
      </View>

      <GameResultOverlay
        visible={completed || gameOver}
        onClose={() => {
          setCompleted(false);
          setGameOver(false);
        }}
        result={completed ? "win" : "lose"}
        reward={{
          coins: completed ? Math.max(4, 12 - hintsUsed * 2 - mistakes) : 5,
          exp: completed ? Math.max(4, 12 - hintsUsed * 2 - mistakes) : 5,
        }}
        subtitle={completed ? undefined : "本局已结束"}
        stats={
          completed
            ? [
                { label: "难度", value: diffCfg.label },
                { label: "用时", value: formatTime(timer) },
                { label: "错误", value: `${mistakes}/${MISTAKE_LIMIT}` },
                { label: "提示", value: `${hintsUsed}/${diffCfg.maxHints}` },
              ]
            : []
        }
        primaryLabel={completed ? "再来一局" : "重新开始"}
        onPrimaryPress={restart}
        secondaryLabel="返回大厅"
        onSecondaryPress={onBack}
      />
    </SafeAreaView>
  );
}

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();

  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;

  const difficulty = DIFFICULTIES.some(
    (item) => item.key === requestedDifficulty,
  )
    ? requestedDifficulty
    : "easy";

  return <GameScreen difficulty={difficulty} onBack={() => router.back()} />;
}

const st = StyleSheet.create({
  container: sharedStyles.container,

  diffChip: {
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },

  diffChipText: {
    fontSize: 11,
    fontWeight: "900",
  },

  timerText: {
    minWidth: 58,
    textAlign: "right",
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },

  playerName: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "900",
  },

  playerScore: {
    marginTop: 4,
    color: "#31dfff",
    fontSize: 26,
    fontWeight: "900",
  },

  playerScorePink: {
    marginTop: 4,
    color: "#ff5c86",
    fontSize: 26,
    fontWeight: "900",
  },

  vsBox: {
    alignItems: "center",
    justifyContent: "center",
  },

  vsText: {
    color: "#ffffff",
    fontSize: 32,
    fontWeight: "900",
    fontStyle: "italic",
  },

  vsTime: {
    marginTop: 2,
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },

  boardOuter: {
    position: "relative",
    marginTop: 24,
    paddingVertical: 18,
    alignItems: "center",
    backgroundColor: "#16043a",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#42117a",
  },

  generatingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(11, 6, 32, 0.72)",
  },

  generatingText: {
    marginTop: 10,
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "800",
  },

  boardDimmed: {
    opacity: 0.35,
  },

  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    position: "relative",
    backgroundColor: "#0b0620",
    overflow: "hidden",
    borderWidth: 0,
    borderColor: "#8b5cf6",
  },

  cell: {
    justifyContent: "center",
    alignItems: "center",
  },

  gridLines: {
    ...StyleSheet.absoluteFillObject,
    pointerEvents: "none",
  },

  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    backgroundColor: "#5c4a8f",
  },

  gridLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    backgroundColor: "#5c4a8f",
  },

  gridLineStrong: {
    backgroundColor: "#b66cff",
  },

  selectedCell: {
    backgroundColor: "rgba(49, 223, 255, 0.28)",
  },

  conflictCell: {
    backgroundColor: "rgba(255, 92, 134, 0.28)",
  },

  highlightCell: {
    backgroundColor: "rgba(124, 58, 237, 0.18)",
  },

  sameNumCell: {
    backgroundColor: "rgba(49, 223, 255, 0.16)",
  },

  cellText: {
    fontSize: CELL * 0.48,
    fontWeight: "800",
  },

  givenText: {
    color: "#ffffff",
    fontWeight: "900",
  },

  userText: {
    color: "#31dfff",
  },

  conflictText: {
    color: "#ff5c86",
    fontWeight: "900",
  },

  sameNumTextColor: {
    color: "#7c3aed",
  },

  notesGrid: {
    width: "100%",
    height: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 1,
  },

  noteCell: {
    width: "33.33%",
    height: "33.33%",
    fontSize: CELL * 0.19,
    textAlign: "center",
    textAlignVertical: "center",
    color: "transparent",
  },

  noteActive: {
    color: "#aab7ff",
  },

  actionPanel: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 10,
  },

  actionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 16,
    marginBottom: 10,
  },

  bigActionBtn: {
    width: 80,
    height: 50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    justifyContent: "center",
    alignItems: "center",
  },

  bigActionBtnActive: {
    borderColor: "#31dfff",
    backgroundColor: "#101a35",
  },

  actionSubText: {
    marginTop: 1,
    color: "#95a3ff",
    fontSize: 9,
    fontWeight: "900",
  },

  bigActionText: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 1,
  },

  bigActionTextActive: {
    color: "#31dfff",
  },

  surrenderBtn: {
    borderColor: COLORS.dangerBorder,
  },

  surrenderText: {
    color: COLORS.danger,
  },

  currentHintBox: sharedStyles.infoPanel,

  currentHintText: sharedStyles.infoText,

  currentModeText: sharedStyles.statusHint,

  numPad: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },

  numBtn: {
    backgroundColor: "#11162c",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#28345f",
  },

  numBtnFull: {
    opacity: 0.35,
  },

  numBtnNotes: {
    backgroundColor: "#101a35",
    borderColor: "#31dfff",
  },

  numText: {
    fontSize: 22,
    fontWeight: "900",
    color: "#ffffff",
  },

  numTextFull: {
    color: "#7782ad",
  },

  numTextNotes: {
    color: "#31dfff",
  },

  numCount: {
    position: "absolute",
    bottom: 4,
    right: 8,
    color: "#95a3ff",
    fontSize: 9,
    fontWeight: "800",
  },

  eraseBtn: {
    backgroundColor: "#1a0f25",
    borderColor: "#ff5c86",
  },

  eraseText: {
    color: "#ff5c86",
  },
});
