import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import GameHeader from "../../../components/game/GameHeader";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const { width } = Dimensions.get("window");
const BOARD_SIZE = Math.min(width - 24, 420);
const CELL = BOARD_SIZE / 9;
const GRID_THIN = StyleSheet.hairlineWidth;
const GRID_THICK = 2;
const BTN = Math.min((width - 32) / 10, 56);

const DIFFICULTIES = [
  { key: "easy", label: "简单", givens: 40, color: "#31dfff", bg: "#101a35" },
  { key: "medium", label: "中等", givens: 33, color: "#facc15", bg: "#2a2209" },
  { key: "hard", label: "困难", givens: 28, color: "#ff5c86", bg: "#2a0f1b" },
  { key: "expert", label: "专家", givens: 24, color: "#a855f7", bg: "#211038" },
];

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
          const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(
            () => Math.random() - 0.5,
          );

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
    generatePuzzle(diffCfg.givens),
  );
  const [board, setBoard] = useState(() =>
    puzzleData.puzzle.map((r) => [...r]),
  );
  const [given, setGiven] = useState(() => {
    const g = new Set();

    puzzleData.puzzle.forEach((row, r) => {
      row.forEach((v, c) => {
        if (v !== 0) g.add(`${r},${c}`);
      });
    });

    return g;
  });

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
  const [timer, setTimer] = useState(0);
  const historyRef = useRef([]);
  const timerRef = useRef(null);
  const solvedRef = useRef(puzzleData.solved);

  useEffect(() => {
    if (completed || gameOver) {
      clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setTimer((t) => t + 1);
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, [completed, gameOver]);

  // 发放奖励
  useEffect(() => {
    if ((!completed && !gameOver) || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const coins = completed ? 10 : 5;
    const exp = completed ? 10 : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [completed, gameOver]);

  const pushHistory = useCallback((b, n, m) => {
    historyRef.current.push({
      board: b.map((r) => [...r]),
      notes: cloneNotes(n),
      mistakes: m,
    });

    if (historyRef.current.length > 50) {
      historyRef.current.shift();
    }
  }, []);

  const updateConflicts = useCallback((b) => {
    setConflicts(findAllConflicts(b));
  }, []);

  const checkWin = useCallback((b) => {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (b[r][c] === 0) return false;
      }
    }

    return findAllConflicts(b).size === 0;
  }, []);

  const handleCellPress = useCallback(
    (row, col) => {
      if (completed || gameOver) return;

      setSelected({ row, col });
    },
    [completed, gameOver],
  );

  const handleNumPress = useCallback(
    (num) => {
      if (!selected || completed || gameOver) return;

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

        pushHistory(board, notes, mistakes);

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

        pushHistory(board, notes, mistakes);
        setMistakes(newMistakes);

        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

        const newBoard = board.map((r) => [...r]);
        newBoard[row][col] = num;

        if (newMistakes >= 3) {
          setGameOver(true);
          setBoard(solvedRef.current.map((r) => [...r]));
          return;
        }

        setBoard(newBoard);
        updateConflicts(newBoard);
        return;
      }

      pushHistory(board, notes, mistakes);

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
    updateConflicts(prev.board);

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [completed, gameOver, updateConflicts]);

  const handleHint = useCallback(() => {
    if (!selected || completed || gameOver) return;

    const { row, col } = selected;

    if (given.has(`${row},${col}`)) return;

    const answer = solvedRef.current[row][col];

    if (board[row][col] === answer) return;

    pushHistory(board, notes, mistakes);

    const newBoard = board.map((r) => [...r]);
    newBoard[row][col] = answer;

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
    given,
    board,
    notes,
    mistakes,
    pushHistory,
    updateConflicts,
    checkWin,
  ]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const p = generatePuzzle(diffCfg.givens);
    const nextGiven = new Set();

    p.puzzle.forEach((row, r) => {
      row.forEach((v, c) => {
        if (v !== 0) nextGiven.add(`${r},${c}`);
      });
    });

    setPuzzleData(p);
    setGiven(nextGiven);
    solvedRef.current = p.solved;

    setBoard(p.puzzle.map((r) => [...r]));
    setConflicts(findAllConflicts(p.puzzle));
    setCompleted(false);
    setGameOver(false);
    setMistakes(0);
    setTimer(0);
    setSelected(null);
    setNotes(createEmptyNotes());
    setNotesMode(false);

    historyRef.current = [];
  }, [diffCfg.givens]);

  const surrender = useCallback(() => {
    if (completed || gameOver) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setGameOver(true);
    setBoard(solvedRef.current.map((r) => [...r]));
  }, [completed, gameOver]);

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
        title="星际数独"
        onBack={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onBack();
        }}
        rightContent={<Text style={st.timerText}>{formatTime(timer)}</Text>}
      />
      <View style={{ alignItems: "center", marginTop: 8 }}>
        <View style={[st.diffChip, { backgroundColor: diffCfg.bg }]}>
          <Text style={[st.diffChipText, { color: diffCfg.color }]}>
            {diffCfg.label}
          </Text>
        </View>
      </View>

      <View style={st.scorePanel}>
        <View style={st.playerCardBlue}>
          <Text style={st.playerName}>玩家</Text>
          <Text style={st.playerScore}>
            {81 - board.flat().filter((v) => v === 0).length}
          </Text>
        </View>

        <View style={st.vsBox}>
          <Text style={st.vsText}>VS</Text>
          <Text style={st.vsTime}>{formatTime(timer)}</Text>
        </View>

        <View style={st.playerCardPink}>
          <Text style={st.playerName}>错误</Text>
          <Text style={st.playerScorePink}>{mistakes}/3</Text>
        </View>
      </View>

      <View style={st.boardOuter}>
        <View style={st.board}>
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

          <View style={st.gridLines}>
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
          <Text style={st.currentHintText}>点击棋盘格子后选择数字</Text>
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
        result={completed ? 'win' : 'lose'}
        reward={{ coins: completed ? 10 : 5, exp: completed ? 10 : 5 }}
        subtitle={completed ? undefined : '本局已结束'}
        stats={
          completed
            ? [
                { label: '难度', value: diffCfg.label },
                { label: '用时', value: formatTime(timer) },
              ]
            : []
        }
        primaryLabel={completed ? '再来一局' : '重新开始'}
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

  scorePanel: {
    marginTop: 12,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  playerCardBlue: {
    width: (width - 54) / 2.6,
    height: 88,
    borderRadius: 26,
    borderWidth: 2.5,
    borderColor: "#31dfff",
    backgroundColor: "#151b3a",
    justifyContent: "center",
    paddingHorizontal: 18,
  },

  playerCardPink: {
    width: (width - 54) / 2.6,
    height: 88,
    borderRadius: 26,
    borderWidth: 2.5,
    borderColor: "#ff5c86",
    backgroundColor: "#151128",
    justifyContent: "center",
    paddingHorizontal: 18,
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
    marginTop: 24,
    paddingVertical: 18,
    alignItems: "center",
    backgroundColor: "#16043a",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#42117a",
  },

  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    position: "relative",
    backgroundColor: "#0b0620",
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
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
  },

  bigActionBtn: {
    width: (width - 72) / 2,
    height: 82,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    justifyContent: "center",
    alignItems: "center",
  },

  bigActionBtnActive: {
    borderColor: "#31dfff",
    backgroundColor: "#101a35",
  },

  bigActionText: {
    color: COLORS.text,
    fontSize: 26,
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
