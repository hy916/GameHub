import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  PanResponder,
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
const GRID_SIZE = 10;
const CELL_SIZE = Math.floor((width - 32) / GRID_SIZE);
const BOARD_S = CELL_SIZE * GRID_SIZE;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

const PIECES = [
  [[1]],                                          // 1x1
  [[1, 1]],                                       // 1x2
  [[1], [1]],                                     // 2x1
  [[1, 1], [1, 0]],                               // L
  [[1, 1], [0, 1]],                               // reverse L
  [[1, 0], [1, 1]],                               // short L
  [[0, 1], [1, 1]],                               // reverse short L
  [[1, 1, 1]],                                    // 1x3
  [[1], [1], [1]],                                // 3x1
  [[1, 1], [1, 1]],                               // 2x2
  [[1, 1, 1], [1, 0, 0]],                         // L3
  [[1, 0, 0], [1, 1, 1]],                         // reverse L3
  [[1, 1, 1], [0, 0, 1]],                         // short L3
  [[0, 0, 1], [1, 1, 1]],                         // reverse short L3
  [[1, 1, 0], [0, 1, 1]],                         // Z
  [[0, 1, 1], [1, 1, 0]],                         // reverse Z
];

const COLORS = [
  '#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff',
  '#ff922b', '#cc5de8', '#20c997', '#ff6b8a',
];

function createEmptyGrid() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function randomPiece() {
  return PIECES[Math.floor(Math.random() * PIECES.length)];
}

function Overlay({ score, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>💥</Text>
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

export default function BlockClearGame() {
  const [grid, setGrid] = useState(() => createEmptyGrid());
  const [pieces, setPieces] = useState(() => [randomPiece(), randomPiece(), randomPiece()]);
  const [selectedPiece, setSelectedPiece] = useState(null);
  const [previewPos, setPreviewPos] = useState(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const gridRef = useRef(grid);
  gridRef.current = grid;

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 });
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

  const canPlace = useCallback((grid, piece, row, col) => {
    for (let r = 0; r < piece.length; r++) {
      for (let c = 0; c < piece[r].length; c++) {
        if (piece[r][c]) {
          const nr = row + r;
          const nc = col + c;
          if (nr < 0 || nr >= GRID_SIZE || nc < 0 || nc >= GRID_SIZE) return false;
          if (grid[nr][nc] !== null) return false;
        }
      }
    }
    return true;
  }, []);

  const clearRowsCols = useCallback((g) => {
    const newGrid = g.map(r => [...r]);
    const clearedRows = [];
    const clearedCols = [];

    // Check rows
    for (let r = 0; r < GRID_SIZE; r++) {
      if (newGrid[r].every(cell => cell !== null)) {
        clearedRows.push(r);
      }
    }
    // Check cols
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (newGrid[r][c] === null) { full = false; break; }
      }
      if (full) clearedCols.push(c);
    }

    // Clear rows
    clearedRows.forEach(r => {
      for (let c = 0; c < GRID_SIZE; c++) newGrid[r][c] = null;
    });
    // Clear cols
    clearedCols.forEach(c => {
      for (let r = 0; r < GRID_SIZE; r++) newGrid[r][c] = null;
    });

    const cleared = clearedRows.length + clearedCols.length;
    return { grid: newGrid, cleared };
  }, []);

  const placePiece = useCallback((piece, row, col) => {
    const g = gridRef.current.map(r => [...r]);
    if (!canPlace(g, piece, row, col)) return;

    const colorIdx = Math.floor(Math.random() * COLORS.length);
    for (let r = 0; r < piece.length; r++) {
      for (let c = 0; c < piece[r].length; c++) {
        if (piece[r][c]) {
          g[row + r][col + c] = colorIdx;
        }
      }
    }

    // Check for clears
    const { grid: newGrid, cleared } = clearRowsCols(g);
    setGrid(newGrid);
    gridRef.current = newGrid;
    setScore(prev => prev + cleared * 100);

    if (cleared > 0) playSound();

    // Remove piece and add new one
    setPieces(prev => {
      const newPieces = prev.filter(p => p !== piece);
      newPieces.push(randomPiece());
      return newPieces;
    });
    setSelectedPiece(null);
    setPreviewPos(null);

    // Check game over
    setTimeout(() => {
      const canPlaceAny = pieces.some((p, i) => {
        if (p === piece) return false;
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            if (canPlace(newGrid, p, r, c)) return true;
          }
        }
        return false;
      });
      if (!canPlaceAny) setGameOver(true);
    }, 100);
  }, [canPlace, clearRowsCols, pieces, playSound]);

  const handleCellPress = useCallback((row, col) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (gameOver) return;
    if (!selectedPiece) return;
    placePiece(selectedPiece, row, col);
  }, [selectedPiece, placePiece, gameOver]);

  const handlePieceSelect = useCallback((piece) => {
    if (gameOver) return;
    setSelectedPiece(prev => prev === piece ? null : piece);
    setPreviewPos(null);
  }, [gameOver]);

  const handleCellHover = useCallback((row, col) => {
    if (!selectedPiece || gameOver) return;
    if (canPlace(gridRef.current, selectedPiece, row, col)) {
      setPreviewPos({ row, col });
    } else {
      setPreviewPos(null);
    }
  }, [selectedPiece, gameOver, canPlace]);

  const restart = useCallback(() => {
    setGrid(createEmptyGrid());
    gridRef.current = createEmptyGrid();
    setPieces([randomPiece(), randomPiece(), randomPiece()]);
    setSelectedPiece(null);
    setPreviewPos(null);
    setScore(0);
    setGameOver(false);
  }, []);

  const getPreviewCells = () => {
    if (!previewPos || !selectedPiece) return [];
    const cells = [];
    for (let r = 0; r < selectedPiece.length; r++) {
      for (let c = 0; c < selectedPiece[r].length; c++) {
        if (selectedPiece[r][c]) {
          cells.push({ r: previewPos.row + r, c: previewPos.col + c });
        }
      }
    }
    return cells;
  };

  const previewCells = getPreviewCells();
  const previewSet = new Set(previewCells.map(p => `${p.r},${p.c}`));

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
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <TouchableOpacity
                key={`${r}-${c}`}
                onPress={() => handleCellPress(r, c)}
                onPressIn={() => handleCellHover(r, c)}
                activeOpacity={0.7}
                style={[
                  styles.cell,
                  {
                    left: c * CELL_SIZE + 1,
                    top: r * CELL_SIZE + 1,
                    width: CELL_SIZE - 2,
                    height: CELL_SIZE - 2,
                  },
                  cell !== null && { backgroundColor: COLORS[cell] },
                  previewSet.has(`${r},${c}`) && styles.previewCell,
                ]}
              />
            ))
          )}
        </View>
      </View>

      <View style={styles.piecesArea}>
        <Text style={styles.pieceLabel}>选择方块点击棋盘放置：</Text>
        <View style={styles.piecesRow}>
          {pieces.map((piece, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handlePieceSelect(piece); }}
              activeOpacity={0.7}
              style={[
                styles.pieceWrap,
                selectedPiece === piece && styles.pieceSel,
              ]}
            >
              <View style={styles.miniPiece}>
                {piece.map((row, r) => (
                  <View key={r} style={styles.miniRow}>
                    {row.map((cell, c) => (
                      <View
                        key={c}
                        style={[
                          styles.miniCell,
                          cell ? { backgroundColor: '#42a5f5' } : { backgroundColor: 'transparent' },
                        ]}
                      />
                    ))}
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          ))}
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
              <Text style={styles.helpText}>从下方选择方块，点击棋盘放置。填满整行或整列即可消除得分。如果无法放置任何方块，游戏结束。</Text>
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
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.06)', position: 'relative',
  },
  cell: {
    position: 'absolute', borderRadius: 4,
    borderWidth: 0.5, borderColor: 'rgba(0,0,0,0.08)',
  },
  previewCell: {
    backgroundColor: 'rgba(66,165,245,0.4)',
    borderWidth: 1, borderColor: '#42a5f5',
  },
  piecesArea: {
    paddingHorizontal: 16, paddingBottom: 20, paddingTop: 8,
  },
  pieceLabel: { fontSize: 13, color: '#888', marginBottom: 8 },
  piecesRow: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  pieceWrap: {
    padding: 8, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderWidth: 2, borderColor: 'transparent',
  },
  pieceSel: {
    borderColor: '#42a5f5',
    backgroundColor: 'rgba(66,165,245,0.1)',
  },
  miniPiece: { alignItems: 'center' },
  miniRow: { flexDirection: 'row' },
  miniCell: {
    width: 16, height: 16, borderRadius: 3,
    margin: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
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
