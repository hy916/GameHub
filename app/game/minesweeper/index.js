import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';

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
  const [showHelp, setShowHelp] = useState(false);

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
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>扫雷</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startNewGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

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
                          : '#e8dcc8'
                        : '#bca470';
                      let content = '';
                      let color = '#333';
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

      {gameOver && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>{won ? '🎉' : '💥'}</Text>
            <Text style={styles.overlayTitle}>
              {won ? '扫雷成功！' : '踩到雷了！'}
            </Text>
            {won && (
              <Text style={styles.overlaySubtitle}>
                用时：{formatTime(timer)}
              </Text>
            )}
            <TouchableOpacity style={[styles.overlayBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startNewGame(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击格子揭开，数字代表周围8格地雷数。长按标记/取消旗子。避开所有地雷，翻出全部安全格子即可获胜。</Text>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  playScroll: { flex: 1 },
  playContent: { paddingBottom: 24 },
  modeRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 12,
    paddingVertical: 8,
  },
  modeBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#e8dcc8',
  },
  modeBtnActive: { backgroundColor: '#42a5f5' },
  modeText: { fontSize: 14, color: '#666', fontWeight: '600' },
  modeTextActive: { color: '#fff' },
  infoBar: {
    flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 8,
  },
  infoItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoIcon: { fontSize: 18 },
  infoValue: { fontSize: 18, fontWeight: '700', color: '#555' },
  boardWrap: { alignItems: 'center', paddingTop: 6 },
  boardScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  board: {
    borderWidth: 2, borderColor: '#8b7355', borderRadius: 4,
  },
  row: { flexDirection: 'row' },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 0.5, borderColor: '#8b7355',
  },
  cellText: { fontWeight: '700' },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
