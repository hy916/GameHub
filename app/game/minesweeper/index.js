import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import { sharedStyles } from '../../../constants/gameStyles';

const MODES = [
  { key: '9x9', rows: 9, cols: 9, mines: 10 },
  { key: '12x12', rows: 12, cols: 12, mines: 20 },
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
  const { width, height } = useWindowDimensions();
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const modeIndex = Math.max(
    MODES.findIndex((item) => item.key === requestedDifficulty),
    0,
  );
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

  const isTablet = Math.min(width, height) >= 600;
  const maxCell = isTablet ? 54 : 34;
  const boardMaxWidth = isTablet ? Math.min(width - 32, 720) : width - 32;
  const boardMaxHeight = Math.max(260, height - 230);
  const cellSize = Math.max(
    24,
    Math.min(
      Math.floor(boardMaxWidth / mode.cols),
      Math.floor(boardMaxHeight / mode.rows),
      maxCell,
    ),
  );
  const fontSize = Math.max(12, cellSize * 0.48);
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="扫雷"
        onBack={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
        onRestart={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startNewGame(); }}
      />

      <ScrollView
        style={styles.playScroll}
        contentContainerStyle={styles.playContent}
        showsVerticalScrollIndicator={false}
      >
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
                          : 'rgba(13, 16, 38, 0.96)'
                        : 'rgba(61, 68, 122, 0.96)';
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
        persistReward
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
