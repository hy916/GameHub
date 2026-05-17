import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [dragState, setDragState] = useState(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const boardRef = useRef(null);
  const boardPosRef = useRef({ x: 0, y: 0, w: 0, h: 0 });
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
    setDragState(null);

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

  const restart = useCallback(() => {
    setGrid(createEmptyGrid());
    gridRef.current = createEmptyGrid();
    setPieces([randomPiece(), randomPiece(), randomPiece()]);
    setDragState(null);
    setScore(0);
    setGameOver(false);
  }, []);

  const createPiecePanResponder = useCallback((piece, pieceIdx) => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        if (gameOver) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const { pageX, pageY } = evt.nativeEvent;
        setDragState({
          piece,
          pieceIdx,
          startPageX: pageX,
          startPageY: pageY,
          currentPageX: pageX,
          currentPageY: pageY,
        });
      },
      onPanResponderMove: (evt) => {
        const { pageX, pageY } = evt.nativeEvent;
        setDragState(prev => prev ? { ...prev, currentPageX: pageX, currentPageY: pageY } : null);
      },
      onPanResponderRelease: async (evt) => {
        const { pageX, pageY } = evt.nativeEvent;
        const pos = boardPosRef.current;
        // Re-measure to be safe
        let boardPos = pos;
        if (boardRef.current) {
          boardPos = await new Promise((resolve) => {
            boardRef.current.measureInWindow((x, y, w, h) => {
              resolve({ x, y, w, h });
            });
          });
          boardPosRef.current = boardPos;
        }
        if (!boardPos) { setDragState(null); return; }
        const col = Math.floor((pageX - boardPos.x) / CELL_SIZE);
        const row = Math.floor((pageY - boardPos.y) / CELL_SIZE);
        if (canPlace(gridRef.current, piece, row, col)) {
          placePiece(piece, row, col);
        }
        setDragState(null);
      },
      onPanResponderTerminate: () => {
        setDragState(null);
      },
    });
  }, [gameOver, canPlace, placePiece]);

  // Compute preview position from drag state
  const draggingPiece = dragState?.piece;
  const previewPos = (() => {
    if (!dragState || gameOver) return null;
    const bp = boardPosRef.current;
    if (!bp || bp.w === 0) return null;
    const col = Math.floor((dragState.currentPageX - bp.x) / CELL_SIZE);
    const row = Math.floor((dragState.currentPageY - bp.y) / CELL_SIZE);
    if (canPlace(gridRef.current, draggingPiece, row, col)) {
      return { row, col };
    }
    return null;
  })();

  const previewCells = (() => {
    if (!previewPos || !draggingPiece) return [];
    const cells = [];
    for (let r = 0; r < draggingPiece.length; r++) {
      for (let c = 0; c < draggingPiece[r].length; c++) {
        if (draggingPiece[r][c]) {
          cells.push({ r: previewPos.row + r, c: previewPos.col + c });
        }
      }
    }
    return cells;
  })();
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
        <View
          ref={boardRef}
          style={styles.board}
          onLayout={() => {
            if (boardRef.current) {
              boardRef.current.measureInWindow((x, y, w, h) => {
                boardPosRef.current = { x, y, w, h };
              });
            }
          }}
        >
          {grid.map((row, r) =>
            row.map((cell, c) => (
              <View
                key={`${r}-${c}`}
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
        <Text style={styles.pieceLabel}>拖拽方块到棋盘放置：</Text>
        <View style={styles.piecesRow}>
          {pieces.map((piece, i) => {
            const isDragging = dragState?.pieceIdx === i;
            const panResponder = useMemo(
              () => createPiecePanResponder(piece, i),
              [piece, i, createPiecePanResponder]
            );
            return (
              <View
                key={i}
                {...panResponder.panHandlers}
                style={[
                  styles.pieceWrap,
                  isDragging && styles.pieceDragging,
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
              </View>
            );
          })}
        </View>
      </View>

      {/* Floating piece during drag */}
      {dragState && (() => {
        const piece = dragState.piece;
        const totalW = piece[0].length * CELL_SIZE;
        const totalH = piece.length * CELL_SIZE;
        return (
          <View
            style={[styles.floatingPiece, {
              left: dragState.currentPageX - totalW / 2,
              top: dragState.currentPageY - totalH / 2,
              width: totalW,
              height: totalH,
            }]}
            pointerEvents="none"
          >
            {piece.map((row, r) => (
              <View key={r} style={styles.floatingRow}>
                {row.map((cell, c) => (
                  <View
                    key={c}
                    style={[
                      styles.floatingCell,
                      {
                        width: CELL_SIZE - 2,
                        height: CELL_SIZE - 2,
                        backgroundColor: cell ? 'rgba(66,165,245,0.7)' : 'transparent',
                      },
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
        );
      })()}

      {gameOver && (
        <Overlay score={score} onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>从下方拖拽方块到棋盘上放置。填满整行或整列即可消除得分。如果无法放置任何方块，游戏结束。</Text>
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
  pieceDragging: {
    opacity: 0.3,
  },
  floatingPiece: {
    position: 'absolute',
    zIndex: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 10,
  },
  floatingRow: { flexDirection: 'row' },
  floatingCell: {
    margin: 1,
    borderRadius: 4,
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
