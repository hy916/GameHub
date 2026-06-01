import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import { COLORS, sharedStyles } from '../../../constants/gameStyles';
import { addGameReward } from '../../../utils/storage';

const { width, height } = Dimensions.get('window');
const MODES = [
  { label: '9x9 (10雷)', rows: 9, cols: 9, mines: 10 },
  { label: '12x12 (20雷)', rows: 12, cols: 12, mines: 20 },
];

function createBoard(rows, cols) {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    })),
  );
}

function placeMines(board, rows, cols, mineCount, safeR, safeC) {
  let placed = 0;
  while (placed < mineCount) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if ((r === safeR && c === safeC) || board[r][c].mine) continue;
    board[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].mine)
            count++;
        }
      }
      board[r][c].adjacent = count;
    }
  }
}

const NUM_COLORS = [
  '#1e88e5', '#43a047', '#e53935', '#1a237e',
  '#8e24aa', '#ef6c00', '#00838f', '#424242',
];

export default function MineSweeper() {
  const [modeIndex, setModeIndex] = useState(0);
  const mode = MODES[modeIndex];
  const [board, setBoard] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [flagCount, setFlagCount] = useState(0);
  const [started, setStarted] = useState(false);
  const [timer, setTimer] = useState(0);
  const timerRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;
  const startedRef = useRef(started);
  startedRef.current = started;
  const startNewGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    const m = MODES[modeIndex];
    const b = createBoard(m.rows, m.cols);
    setBoard(b);
    setGameOver(false);
    setWon(false);
    setFlagCount(0);
    setStarted(false);
    setTimer(0);
    timerRef.current = null;
  }, [modeIndex]);

  useEffect(() => {
    startNewGame();
  }, [startNewGame]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current) return;
    timerRef.current = setInterval(() => {
      setTimer((t) => t + 1);
    }, 1000);
  }, []);

  const reveal = useCallback(
    (board, r, c, rows, cols) => {
      if (
        r < 0 || r >= rows || c < 0 || c >= cols ||
        board[r][c].revealed || board[r][c].flagged
      )
        return;
      board[r][c].revealed = true;
      if (board[r][c].adjacent === 0 && !board[r][c].mine) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            reveal(board, r + dr, c + dc, rows, cols);
          }
        }
      }
    },
    [],
  );

  const checkWin = useCallback((board, rows, cols, mineCount) => {
    let revealedCount = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (board[r][c].revealed) revealedCount++;
      }
    }
    return revealedCount === rows * cols - mineCount;
  }, []);

  const handlePress = useCallback(
    (r, c) => {
      if (gameOver) return;
      const b = boardRef.current;
      if (!b || b[r][c].flagged) return;
      if (!b[r][c].revealed) {
        let newBoard = b.map((row) => row.map((cell) => ({ ...cell })));
        if (!startedRef.current) {
          placeMines(newBoard, mode.rows, mode.cols, mode.mines, r, c);
          setStarted(true);
          startTimer();
        }
        if (newBoard[r][c].mine) {
          newBoard[r][c].revealed = true;
          for (let rr = 0; rr < mode.rows; rr++) {
            for (let cc = 0; cc < mode.cols; cc++) {
              if (newBoard[rr][cc].mine) newBoard[rr][cc].revealed = true;
            }
          }
          setBoard(newBoard);
          setGameOver(true);
          setWon(false);
          if (timerRef.current) clearInterval(timerRef.current);
          return;
        }
        reveal(newBoard, r, c, mode.rows, mode.cols);
        setBoard(newBoard);
        if (checkWin(newBoard, mode.rows, mode.cols, mode.mines)) {
          setGameOver(true);
          setWon(true);
          if (timerRef.current) clearInterval(timerRef.current);
        }
      }
    },
    [gameOver, mode, reveal, startTimer, checkWin],
  );

  const handleLongPress = useCallback(
    (r, c) => {
      if (gameOver) return;
      const b = boardRef.current;
      if (!b || b[r][c].revealed) return;
      let newBoard = b.map((row) => row.map((cell) => ({ ...cell })));
      newBoard[r][c].flagged = !newBoard[r][c].flagged;
      setBoard(newBoard);
      setFlagCount((f) => f + (newBoard[r][c].flagged ? 1 : -1));
    },
    [gameOver],
  );

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const cellSize = Math.max(
    24,
    Math.min(Math.floor((width - 32) / mode.cols), 34),
  );
  const fontSize = Math.max(12, cellSize * 0.48);
  const MIN_BTN = width >= 768 ? 64 : 48;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="扫雷"
        onBack={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
        rightContent={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startNewGame(); }}>
              <Text style={styles.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.playScroll}
        contentContainerStyle={styles.playContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.modeRow}>
          {MODES.map((m, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.modeBtn, { minHeight: MIN_BTN, minWidth: MIN_BTN * 2 }, i === modeIndex && styles.modeBtnActive]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setModeIndex(i); }}
            >
              <Text style={[styles.modeText, i === modeIndex && styles.modeTextActive]}>
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.infoBar}>
          <View style={styles.infoItem}>
            <Text style={styles.infoIcon}>💣</Text>
            <Text style={styles.infoValue}>{mode.mines - flagCount}</Text>
          </View>
          <View style={styles.infoItem}>
            <Text style={styles.infoIcon}>⏱</Text>
            <Text style={styles.infoValue}>{formatTime(timer)}</Text>
          </View>
        </View>

        <View style={styles.boardWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.boardScrollContent}
          >
            <View style={styles.board}>
              {board &&
                board.map((row, rIdx) => (
                  <View key={rIdx} style={styles.row}>
                    {row.map((cell, cIdx) => {
                      let bg = cell.revealed
                        ? cell.mine
                          ? '#e53935'
                          : 'rgba(20, 22, 50, 0.9)'
                        : 'rgba(30, 32, 65, 0.9)';
                      let content = '';
                      let color = '#fff';
                      if (cell.revealed) {
                        if (cell.mine) {
                          content = '💣';
                        } else if (cell.adjacent > 0) {
                          content = String(cell.adjacent);
                          color = NUM_COLORS[cell.adjacent - 1] || '#333';
                        }
                      } else if (cell.flagged) {
                        content = '🚩';
                      }
                      return (
                        <TouchableOpacity
                          key={cIdx}
                          style={[styles.cell, { width: cellSize, height: cellSize, backgroundColor: bg }]}
                          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handlePress(rIdx, cIdx); }}
                          onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); handleLongPress(rIdx, cIdx); }}
                          activeOpacity={0.7}
                        >
                          <Text style={[styles.cellText, { fontSize, color }]}>
                            {content}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      <GameResultOverlay
        visible={gameOver}
        onClose={() => setGameOver(false)}
        result={won ? 'win' : 'lose'}
        title={won ? '扫雷成功！' : '踩到雷了！'}
        reward={{ coins: won ? 10 : 5, exp: won ? 10 : 5 }}
        stats={won ? [{ label: '用时', value: formatTime(timer) }] : []}
        primaryLabel="再来一局"
        onPrimaryPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          startNewGame();
        }}
        secondaryLabel="返回首页"
        onSecondaryPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
      />

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  playScroll: { flex: 1 },
  playContent: { paddingBottom: 24 },
  modeRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 12,
    paddingVertical: 8,
  },
  modeBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: 'rgba(17, 18, 42, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.5)',
  },
  modeBtnActive: { backgroundColor: '#a855f7' },
  modeText: { fontSize: 14, color: '#d7def6', fontWeight: '600' },
  modeTextActive: { color: '#fff' },
  infoBar: {
    flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 8,
  },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoIcon: { fontSize: 18 },
  infoValue: { fontSize: 18, fontWeight: '700', color: '#d7def6' },
  boardWrap: { alignItems: 'center', paddingTop: 6 },
  boardScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  board: {
    borderWidth: 2, borderColor: 'rgba(139, 154, 190, 0.5)', borderRadius: 4,
  },
  row: { flexDirection: 'row' },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 0.5, borderColor: 'rgba(139, 154, 190, 0.4)',
  },
  cellText: { fontWeight: '700' },
});
