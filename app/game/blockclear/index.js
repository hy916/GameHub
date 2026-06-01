import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from "../../../components/game/GameHeader";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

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

function Overlay({ score, onRestart, onBack, onClose }) {
  return (
    <GameResultOverlay
      result="lose"
      title="游戏结束"
      onClose={onClose}
      reward={{ coins: 5, exp: 5 }}
      stats={[{ label: '最终得分', value: score }]}
      primaryLabel="再来一局"
      onPrimaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onRestart();
      }}
      secondaryLabel="返回首页"
      onSecondaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onBack();
      }}
    />
  );
}

export default function BlockClearGame() {
  const [grid, setGrid] = useState(() => createEmptyGrid());
  const [pieces, setPieces] = useState(() => [randomPiece(), randomPiece(), randomPiece()]);
  const [dragState, setDragState] = useState(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const rewardGivenRef = useRef(false);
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

  // 发放奖励
  useEffect(() => {
    if (!gameOver || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward({ coins: 5, exp: 5 }).catch(() => {});
  }, [gameOver]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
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
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="方块消除"
        onBack={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
        rightContent={
          <View style={styles.topActions}>
            <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
              <Text style={styles.restartIcon}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />
      <Text style={styles.scoreText}>得分：{score}</Text>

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
            const panResponder = createPiecePanResponder(piece, i);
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
        <Overlay score={score} onRestart={restart} onBack={() => router.back()}
          onClose={() => setGameOver(false)} />
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#39e7ff', textAlign: 'center', paddingVertical: 4 },
  restartBtn: sharedStyles.refreshBtn,
  restartIcon: sharedStyles.refreshBtnText,
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 8,
    backgroundColor: 'rgba(13, 18, 43, 0.5)', position: 'relative',
    borderWidth: 1, borderColor: 'rgba(74, 91, 152, 0.3)',
  },
  cell: {
    position: 'absolute', borderRadius: 4,
    borderWidth: 0.5, borderColor: 'rgba(139, 154, 190, 0.15)',
  },
  previewCell: {
    backgroundColor: 'rgba(57,231,255,0.25)',
    borderWidth: 1, borderColor: '#39e7ff',
  },
  piecesArea: {
    paddingHorizontal: 16, paddingBottom: 20, paddingTop: 8,
  },
  pieceLabel: { fontSize: 13, color: '#d7def6', marginBottom: 8 },
  piecesRow: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  pieceWrap: {
    padding: 8, borderRadius: 12,
    backgroundColor: 'rgba(13, 15, 33, 0.92)',
    borderWidth: 2, borderColor: 'rgba(139, 154, 190, 0.3)',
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
});
