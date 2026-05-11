import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const MIN_TOUCH = width >= 768 ? 64 : 48;
const COLS = 7;
const ROWS = 9;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / (COLS + 1));
const PIECE_R = CELL * 0.42;
const BOARD_PX_W = CELL * (COLS + 1);
const BOARD_PX_H = CELL * (ROWS + 1);

const EMPTY = 0;
const RED = 1;
const BLUE = 2;

// Animals by rank (higher number = higher rank). Mouse(0) beats Elephant(7) as special rule.
const ANIMALS = ['鼠', '猫', '狗', '狼', '豹', '虎', '狮', '象'];
const ANIMAL_RANK = { '鼠': 0, '猫': 1, '狗': 2, '狼': 3, '豹': 4, '虎': 5, '狮': 6, '象': 7 };

// Special: mouse beats elephant, elephant cannot beat mouse
function canBeat(attacker, defender) {
  if (attacker === '鼠' && defender === '象') return true;
  if (attacker === '象' && defender === '鼠') return false;
  return ANIMAL_RANK[attacker] >= ANIMAL_RANK[defender];
}

// Traps: [row, col] for both sides
const RED_TRAPS = [[8,2], [8,4], [8,6]];
const BLUE_TRAPS = [[0,2], [0,4], [0,6]];

// Den: [row, col]
const RED_DEN = [8, 3];
const BLUE_DEN = [0, 3];

// River rows: 3,4,5 (left side water cols 1,2,4,5 for simplicity - let's make cols 1-2 and 4-5 water in rows 3-5)
const WATER = [];
for (let r = 3; r <= 5; r++) {
  WATER.push([r, 1], [r, 2], [r, 4], [r, 5]);
}

function isWater(r, c) {
  return WATER.some(([wr, wc]) => wr === r && wc === c);
}

function initBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  // Red pieces (bottom)
  b[8][0] = { side: RED, animal: '象' };
  b[8][6] = { side: RED, animal: '狮' };
  b[7][0] = { side: RED, animal: '虎' };
  b[7][6] = { side: RED, animal: '豹' };
  b[6][2] = { side: RED, animal: '狼' };
  b[6][4] = { side: RED, animal: '狗' };
  b[7][1] = { side: RED, animal: '猫' };
  b[7][5] = { side: RED, animal: '鼠' };

  // Blue pieces (top)
  b[0][6] = { side: BLUE, animal: '象' };
  b[0][0] = { side: BLUE, animal: '狮' };
  b[1][6] = { side: BLUE, animal: '虎' };
  b[1][0] = { side: BLUE, animal: '豹' };
  b[2][2] = { side: BLUE, animal: '狼' };
  b[2][4] = { side: BLUE, animal: '狗' };
  b[1][1] = { side: BLUE, animal: '猫' };
  b[1][5] = { side: BLUE, animal: '鼠' };
  return b;
}

function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function isTrap(r, c, side) {
  const traps = side === RED ? RED_TRAPS : BLUE_TRAPS;
  return traps.some(([tr, tc]) => tr === r && tc === c);
}

function isDen(r, c, side) {
  const den = side === RED ? BLUE_DEN : RED_DEN;
  return den[0] === r && den[1] === c;
}

// Tiger/Lion can jump over river vertically or horizontally if there's no mouse in the path
// River cols are 1,2,4,5; land cols are 0,3,6
function canJumpWater(board, r1, c1, r2, c2) {
  // Must be tiger or lion
  const p = board[r1][c1];
  if (p.animal !== '虎' && p.animal !== '狮') return false;

  if (r1 === r2) {
    // Horizontal jump
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    // Check if this spans water
    if (minC === 0 && maxC === 3) {
      // Jumping from col 0 to col 3 through water cols 1,2
      for (let c = 1; c <= 2; c++) {
        if (!isWater(r1, c)) return false;
        if (board[r1][c]) return false; // Mouse in water blocks
      }
      return true;
    }
    if (minC === 3 && maxC === 6) {
      for (let c = 4; c <= 5; c++) {
        if (!isWater(r1, c)) return false;
        if (board[r1][c]) return false;
      }
      return true;
    }
    return false;
  }

  if (c1 === c2) {
    // Vertical jump
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    // Check through all water rows
    if ((c1 === 1 || c1 === 2 || c1 === 4 || c1 === 5)) {
      for (let r = minR + 1; r < maxR; r++) {
        if (!isWater(r, c1)) return false;
        if (board[r][c1]) return false;
      }
      return true;
    }
    return false;
  }

  return false;
}

function getMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, animal } = piece;
  const moves = [];
  const dirs = [[0,1],[0,-1],[1,0],[-1,0]];

  for (const [dr, dc] of dirs) {
    const tr = r + dr, tc = c + dc;
    if (!inBounds(tr, tc)) continue;
    const target = board[tr][tc];

    // Can't move into own den
    if (isDen(tr, tc, side)) continue;

    if (target) {
      if (target.side === side) continue; // Own piece
      // In trap: any attacker can beat
      if (isTrap(tr, tc, target.side)) {
        moves.push([tr, tc]);
      } else if (canBeat(animal, target.animal)) {
        moves.push([tr, tc]);
      }
      continue;
    }

    // Mouse: can enter water. Other animals: water is blocked (unless tiger/lion jumping)
    if (isWater(tr, tc)) {
      if (animal === '鼠') {
        moves.push([tr, tc]);
      }
      continue;
    }

    // Land move
    moves.push([tr, tc]);
  }

  // Tiger/Lion water jump
  for (const [dr, dc] of [[0,1],[0,-1],[1,0],[-1,0]]) {
    for (let step = 2; step <= 5; step++) {
      const tr = r + dr * step, tc = c + dc * step;
      if (!inBounds(tr, tc)) break;
      if (canJumpWater(board, r, c, tr, tc)) {
        const target = board[tr][tc];
        if (target && target.side === side) break;
        if (!target) {
          if (!isDen(tr, tc, side)) moves.push([tr, tc]);
        } else {
          if (isTrap(tr, tc, target.side) || canBeat(animal, target.animal)) {
            moves.push([tr, tc]);
          }
          break;
        }
      }
    }
  }

  return moves;
}

export default function AnimalChessGame() {
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(RED);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const selectPiece = useCallback((r, c) => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const p = board[r][c];

    if (selected) {
      if (moves.some(([mr, mc]) => mr === r && mc === c)) {
        // Make move
        const nb = board.map(row => [...row]);
        const captured = nb[r][c];
        nb[r][c] = nb[selected[0]][selected[1]];
        nb[selected[0]][selected[1]] = null;
        setBoard(nb);
        setSelected(null);
        setMoves([]);

        // Check if king captured
        if (captured && captured.animal === '象') {
          setWinner(turn);
          return;
        }
        // Check if den reached
        if (isDen(r, c, turn === RED ? BLUE : RED)) {
          setWinner(turn);
          return;
        }

        setTurn(turn === RED ? BLUE : RED);
        return;
      }

      // Select different own piece
      if (p && p.side === turn) {
        setSelected([r, c]);
        setMoves(getMoves(board, r, c));
        return;
      }
      setSelected(null);
      setMoves([]);
    } else if (p && p.side === turn) {
      setSelected([r, c]);
      setMoves(getMoves(board, r, c));
    }
  }, [board, turn, selected, moves, winner]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(initBoard());
    setTurn(RED);
    setSelected(null);
    setMoves([]);
    setWinner(null);
  };

  const sideName = (s) => s === RED ? '红方' : '蓝方';
  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);
  const isRedTrap = (r, c) => RED_TRAPS.some(([tr, tc]) => tr === r && tc === c);
  const isBlueTrap = (r, c) => BLUE_TRAPS.some(([tr, tc]) => tr === r && tc === c);

  return (
    <SafeAreaView style={ss.container} edges={['top']}>
      <View style={ss.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={ss.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={ss.title}>斗兽棋</Text>
        <TouchableOpacity style={ss.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={ss.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={ss.restartBtn} onPress={restart}>
          <Text style={ss.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={ss.status}>
        {winner ? (
          <Text style={ss.winText}>{sideName(winner)} 获胜！</Text>
        ) : (
          <Text style={ss.turnText}>当前：{sideName(turn)}</Text>
        )}
      </View>

      <ScrollView horizontal contentContainerStyle={ss.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={ss.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={ss.boardWrap}>
            <View style={ss.board}>
              {/* Cells */}
              {Array.from({ length: ROWS }, (_, r) =>
                Array.from({ length: COLS }, (_, c) => {
                  const isW = isWater(r, c);
                  const isRT = isRedTrap(r, c);
                  const isBT = isBlueTrap(r, c);
                  const isRD = RED_DEN[0] === r && RED_DEN[1] === c;
                  const isBD = BLUE_DEN[0] === r && BLUE_DEN[1] === c;
                  let bg = '#e8d5a0';
                  if (isW) bg = '#90caf9';
                  if (isRT) bg = '#ffcdd2';
                  if (isBT) bg = '#bbdefb';
                  if (isRD) bg = '#ff8a80';
                  if (isBD) bg = '#82b1ff';
                  if (isMove(r, c)) bg = 'rgba(66,165,245,0.3)';

                  return (
                    <TouchableOpacity
                      key={`cell-${r}-${c}`}
                      style={[ss.cell, {
                        left: c * CELL + CELL * 0.5 - CELL / 2,
                        top: r * CELL + CELL * 0.5 - CELL / 2,
                        width: Math.max(CELL - 1, MIN_TOUCH), height: Math.max(CELL - 1, MIN_TOUCH),
                        backgroundColor: bg,
                        borderColor: 'rgba(0,0,0,0.15)',
                      }]}
                      onPress={() => selectPiece(r, c)}
                      activeOpacity={0.7}
                    >
                      {isRD && <Text style={ss.denText}>兽穴</Text>}
                      {isBD && <Text style={ss.denText}>兽穴</Text>}
                      {isRT && <Text style={ss.trapText}>陷阱</Text>}
                      {isBT && <Text style={ss.trapText}>陷阱</Text>}
                      {isW && <Text style={ss.waterText}>河</Text>}
                    </TouchableOpacity>
                  );
                })
              )}

              {/* Pieces */}
              {board.map((row, ri) =>
                row.map((piece, ci) => {
                  if (!piece) return null;
                  const isSel = selected && selected[0] === ri && selected[1] === ci;
                  return (
                    <View
                      key={`p-${ri}-${ci}`}
                      style={[ss.piece, {
                        left: ci * CELL + CELL * 0.5 - PIECE_R,
                        top: ri * CELL + CELL * 0.5 - PIECE_R,
                        backgroundColor: isSel ? '#ffe082' : '#fff',
                        borderColor: piece.side === RED ? '#c62828' : '#1565c0',
                        borderWidth: isSel ? 3 : 2,
                      }]}
                      pointerEvents="none"
                    >
                      <Text style={[ss.pieceText, { color: piece.side === RED ? '#c62828' : '#1565c0' }]}>
                        {piece.animal}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {/* Legend */}
      <View style={ss.legend}>
        <Text style={ss.legendText}>象&gt;狮&gt;虎&gt;豹&gt;狼&gt;狗&gt;猫&gt;鼠</Text>
        <Text style={ss.legendText}>鼠可吃象 | 虎狮可跳河</Text>
      </View>

      {winner && (
        <View style={ss.overlay}>
          <View style={ss.overlayCard}>
            <Text style={ss.overlayEmoji}>🎉</Text>
            <Text style={ss.overlayTitle}>{sideName(winner)} 获胜！</Text>
            <TouchableOpacity style={ss.overlayBtn} onPress={restart}>
              <Text style={ss.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={ss.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={ss.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={ss.helpOverlay}>
          <View style={ss.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={ss.helpTitle}>玩法介绍</Text>
              <Text style={ss.helpText}>斗兽棋中红蓝双方各有8只动物棋子。实力等级为象&gt;狮&gt;虎&gt;豹&gt;狼&gt;狗&gt;猫&gt;鼠，但鼠可以吃象（特殊规则）。虎和狮可以跳过河流。陷阱中的棋子可被任意对方棋子吃掉。进入对方兽穴或消灭对方所有棋子即可获胜。</Text>
            </ScrollView>
            <TouchableOpacity style={ss.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={ss.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  status: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: CELL * 0.5 },
  board: {
    width: BOARD_PX_W, height: BOARD_PX_H,
    backgroundColor: '#e8d5a0', borderRadius: 6,
    position: 'relative',
  },
  cell: {
    position: 'absolute', borderWidth: 0.5, borderRadius: 2,
    justifyContent: 'center', alignItems: 'center',
  },
  denText: { fontSize: 9, color: '#fff', fontWeight: '700' },
  trapText: { fontSize: 8, color: '#c62828', fontWeight: '600' },
  waterText: { fontSize: 9, color: '#fff', fontWeight: '600' },
  piece: {
    position: 'absolute', width: PIECE_R * 2, height: PIECE_R * 2,
    borderRadius: PIECE_R, justifyContent: 'center', alignItems: 'center',
    zIndex: 2, elevation: 3,
    shadowColor: '#000', shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 2,
  },
  pieceText: { fontSize: PIECE_R * 1.1, fontWeight: 'bold' },
  legend: { alignItems: 'center', paddingVertical: 6 },
  legendText: { fontSize: 11, color: '#888', fontWeight: '600' },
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
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 16 },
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
