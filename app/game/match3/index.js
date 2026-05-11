import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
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
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BTN = width >= 768 ? 72 : 56;
const ROWS = 8;
const COLS = 8;
const GEM_COLORS = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff922b', '#cc5de8'];
const GEM_NAMES = ['🔴', '🟡', '🟢', '🔵', '🟠', '🟣'];
const CELL_SIZE = Math.floor((width - 32) / COLS);
const BOARD_SIZE = CELL_SIZE * COLS;
const SOUND_SWAP = require('../../../assets/audio/pop.mp3');

function randomGem() {
  return Math.floor(Math.random() * GEM_COLORS.length);
}

function createBoard() {
  const board = [];
  for (let r = 0; r < ROWS; r++) {
    board.push([]);
    for (let c = 0; c < COLS; c++) {
      let gem;
      do {
        gem = randomGem();
      } while (wouldMatch(board, r, c, gem));
      board[r].push(gem);
    }
  }
  return board;
}

function wouldMatch(board, r, c, gem) {
  if (c >= 2 && board[r][c - 1] === gem && board[r][c - 2] === gem) return true;
  if (r >= 2 && board[r - 1] && board[r - 1][c] === gem && board[r - 2] && board[r - 2][c] === gem) return true;
  return false;
}

function findAllMatches(board) {
  const matched = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] === null) continue;
      const gem = board[r][c];
      let hLen = 1;
      while (c + hLen < COLS && board[r][c + hLen] === gem) hLen++;
      if (hLen >= 3) for (let i = 0; i < hLen; i++) matched.add(`${r},${c + i}`);
      let vLen = 1;
      while (r + vLen < ROWS && board[r + vLen] && board[r + vLen][c] === gem) vLen++;
      if (vLen >= 3) for (let i = 0; i < vLen; i++) matched.add(`${r + i},${c}`);
    }
  }
  return matched;
}

function Overlay({ score, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>🎉</Text>
        <Text style={styles.overlayTitle}>游戏结束</Text>
        <Text style={styles.overlayScore}>最终得分：{score}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRestart(); }}>
          <Text style={styles.overlayBtnText}>再来一局</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onBack(); }}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function Match3Game() {
  const [board, setBoard] = useState(() => createBoard());
  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState(null);
  const [gameOver, setGameOver] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_SWAP, { volume: 0.3 });
        soundRef.current = sound;
      } catch {}
    })();
    return () => { if (soundRef.current) soundRef.current.unloadAsync(); };
  }, []);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try { await soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const applyGravity = useCallback((b) => {
    const newBoard = b.map(row => [...row]);
    for (let c = 0; c < COLS; c++) {
      let writeRow = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (newBoard[r][c] !== null) {
          newBoard[writeRow][c] = newBoard[r][c];
          writeRow--;
        }
      }
      while (writeRow >= 0) {
        newBoard[writeRow][c] = randomGem();
        writeRow--;
      }
    }
    return newBoard;
  }, []);

  const processBoard = useCallback((currentBoard, currentScore) => {
    let matches = findAllMatches(currentBoard);
    let newScore = currentScore;
    let newBoard = currentBoard.map(row => [...row]);

    while (matches.size > 0) {
      matches.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        newBoard[r][c] = null;
      });
      newScore += matches.size * 10;
      newBoard = applyGravity(newBoard);
      matches = findAllMatches(newBoard);
    }
    return { board: newBoard, score: newScore };
  }, [applyGravity]);

  const handleCellPress = useCallback((row, col) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (animating || gameOver) return;

    if (!selected) {
      setSelected({ row, col });
      return;
    }

    const { row: sr, col: sc } = selected;
    const dr = Math.abs(row - sr);
    const dc = Math.abs(col - sc);

    if ((dr === 1 && dc === 0) || (dr === 0 && dc === 1)) {
      setAnimating(true);
      const newBoard = board.map(r => [...r]);
      [newBoard[sr][sc], newBoard[row][col]] = [newBoard[row][col], newBoard[sr][sc]];
      setBoard(newBoard);
      setSelected(null);
      playSound();

      const afterSwap = findAllMatches(newBoard);
      if (afterSwap.size === 0) {
        setTimeout(() => {
          const reverted = board.map(r => [...r]);
          setBoard(reverted);
          setAnimating(false);
        }, 200);
        return;
      }

      setTimeout(() => {
        const result = processBoard(newBoard, score);
        setBoard(result.board);
        setScore(result.score);
        setAnimating(false);
      }, 150);
    } else if (row === sr && col === sc) {
      setSelected(null);
    } else {
      setSelected({ row, col });
    }
  }, [selected, board, score, animating, gameOver, playSound, processBoard]);

  const restart = useCallback(() => {
    const b = createBoard();
    let result = processBoard(b, 0);
    setBoard(result.board);
    setScore(0);
    setSelected(null);
    setGameOver(false);
    setAnimating(false);
  }, [processBoard]);

  const selectedStyle = (r, c) => {
    if (!selected) return null;
    if (selected.row === r && selected.col === c) {
      return { borderWidth: 3, borderColor: '#fff', shadowColor: '#ff4578', shadowOpacity: 0.5, shadowRadius: 6, elevation: 6 };
    }
    return null;
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.scoreText}>得分：{score}</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartIcon}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.boardWrap}>
        <View style={styles.board}>
          {board.map((row, r) =>
            row.map((gem, c) =>
              gem !== null ? (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  onPress={() => handleCellPress(r, c)}
                  activeOpacity={0.7}
                  style={[{
                    position: 'absolute',
                    left: c * CELL_SIZE + 3,
                    top: r * CELL_SIZE + 3,
                    width: CELL_SIZE - 6,
                    height: CELL_SIZE - 6,
                    borderRadius: 10,
                    backgroundColor: GEM_COLORS[gem],
                    justifyContent: 'center',
                    alignItems: 'center',
                  }, selectedStyle(r, c)]}
                >
                  <Text style={{ fontSize: CELL_SIZE * 0.5 }}>{GEM_NAMES[gem]}</Text>
                </TouchableOpacity>
              ) : null
            )
          )}
        </View>
      </View>

      {gameOver && (
        <Overlay score={score} onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击相邻的两个宝石交换位置，三个或以上相同颜色宝石连成一线即可消除。消除越多，得分越高，不断消除挑战最高分！</Text>
            </ScrollView>
            <TouchableOpacity style={styles.helpCloseBtn} onPress={() => setShowHelp(false)}>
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
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  boardWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  board: {
    width: BOARD_SIZE,
    height: BOARD_SIZE,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 12,
    position: 'relative',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36, alignItems: 'center',
    minWidth: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 24 },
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
