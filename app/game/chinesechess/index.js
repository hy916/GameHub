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
const COLS = 9;
const ROWS = 10;
const PAD = 20;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / (COLS + 1));
const PIECE_R = CELL * 0.42;

const EMPTY = 0;
const RED = 1;
const BLACK = 2;

// Piece types
const KING = 'king';
const ADVISOR = 'advisor';
const ELEPHANT = 'elephant';
const HORSE = 'horse';
const ROOK = 'rook';
const CANNON = 'cannon';
const PAWN = 'pawn';

// Initial board: row 0=top(black), row 9=bottom(red)
function initBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const place = (r, c, side, type) => { b[r][c] = { side, type }; };

  // Black (top)
  place(0, 0, BLACK, ROOK); place(0, 1, BLACK, HORSE); place(0, 2, BLACK, ELEPHANT);
  place(0, 3, BLACK, ADVISOR); place(0, 4, BLACK, KING); place(0, 5, BLACK, ADVISOR);
  place(0, 6, BLACK, ELEPHANT); place(0, 7, BLACK, HORSE); place(0, 8, BLACK, ROOK);
  place(2, 1, BLACK, CANNON); place(2, 7, BLACK, CANNON);
  place(3, 0, BLACK, PAWN); place(3, 2, BLACK, PAWN); place(3, 4, BLACK, PAWN);
  place(3, 6, BLACK, PAWN); place(3, 8, BLACK, PAWN);

  // Red (bottom)
  place(9, 0, RED, ROOK); place(9, 1, RED, HORSE); place(9, 2, RED, ELEPHANT);
  place(9, 3, RED, ADVISOR); place(9, 4, RED, KING); place(9, 5, RED, ADVISOR);
  place(9, 6, RED, ELEPHANT); place(9, 7, RED, HORSE); place(9, 8, RED, ROOK);
  place(7, 1, RED, CANNON); place(7, 7, RED, CANNON);
  place(6, 0, RED, PAWN); place(6, 2, RED, PAWN); place(6, 4, RED, PAWN);
  place(6, 6, RED, PAWN); place(6, 8, RED, PAWN);

  return b;
}

const PIECE_CHARS = {
  [RED]: {
    [KING]: '帅', [ADVISOR]: '仕', [ELEPHANT]: '相', [HORSE]: '馬',
    [ROOK]: '車', [CANNON]: '砲', [PAWN]: '兵',
  },
  [BLACK]: {
    [KING]: '将', [ADVISOR]: '士', [ELEPHANT]: '象', [HORSE]: '馬',
    [ROOK]: '車', [CANNON]: '炮', [PAWN]: '卒',
  },
};

// Palace: red rows 7-9 cols 3-5, black rows 0-2 cols 3-5
function inPalace(r, c, side) {
  if (c < 3 || c > 5) return false;
  if (side === RED) return r >= 7 && r <= 9;
  return r >= 0 && r <= 2;
}

function inOwnHalf(r, side) {
  if (side === RED) return r >= 5;
  return r <= 4;
}

function kingFacing(board) {
  let redKing = null, blackKing = null;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.type === KING) {
        if (p.side === RED) redKing = { r, c };
        else blackKing = { r, c };
      }
    }
  }
  if (!redKing || !blackKing) return false;
  if (redKing.c !== blackKing.c) return false;
  for (let r = Math.min(redKing.r, blackKing.r) + 1; r < Math.max(redKing.r, blackKing.r); r++) {
    if (board[r][redKing.c]) return false;
  }
  return true;
}

function getMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, type } = piece;
  const moves = [];

  const addIf = (tr, tc) => {
    if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) return;
    const target = board[tr][tc];
    if (target && target.side === side) return;
    moves.push([tr, tc]);
  };

  const addStraight = (tr, tc, stopOnBlock) => {
    if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) return false;
    const target = board[tr][tc];
    if (target) {
      if (target.side !== side) moves.push([tr, tc]);
      return false; // blocked
    }
    moves.push([tr, tc]);
    return !stopOnBlock;
  };

  const slideMoves = (drs, dcs, stopOnBlock) => {
    for (let i = 0; i < drs.length; i++) {
      for (let step = 1; step < 10; step++) {
        const tr = r + drs[i] * step;
        const tc = c + dcs[i] * step;
        if (!addStraight(tr, tc, stopOnBlock)) break;
      }
    }
  };

  switch (type) {
    case KING: {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of dirs) {
        const tr = r + dr, tc = c + dc;
        if (inPalace(tr, tc, side)) addIf(tr, tc);
      }
      break;
    }
    case ADVISOR: {
      const dirs = [[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const [dr, dc] of dirs) {
        const tr = r + dr, tc = c + dc;
        if (inPalace(tr, tc, side)) addIf(tr, tc);
      }
      break;
    }
    case ELEPHANT: {
      const dirs = [[2,2],[2,-2],[-2,2],[-2,-2]];
      const blocks = [[1,1],[1,-1],[-1,1],[-1,-1]];
      for (let i = 0; i < 4; i++) {
        const tr = r + dirs[i][0], tc = c + dirs[i][1];
        const br = r + blocks[i][0], bc = c + blocks[i][1];
        if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS &&
            !board[br][bc] && inOwnHalf(tr, side)) {
          addIf(tr, tc);
        }
      }
      break;
    }
    case HORSE: {
      const jumps = [
        [-2,-1,-1,0], [-2,1,-1,0], [2,-1,1,0], [2,1,1,0],
        [-1,-2,0,-1], [-1,2,0,1], [1,-2,0,-1], [1,2,0,1],
      ];
      for (const [dr, dc, br, bc] of jumps) {
        const tr = r + dr, tc = c + dc;
        if (!board[r + br][c + bc]) addIf(tr, tc);
      }
      break;
    }
    case ROOK:
      slideMoves([0,0,1,-1], [1,-1,0,0], false);
      break;
    case CANNON: {
      // Move like rook (empty target)
      const dirs = [[0,1],[0,-1],[1,0],[-1,0]];
      for (const [dr, dc] of dirs) {
        for (let step = 1; step < 10; step++) {
          const tr = r + dr * step, tc = c + dc * step;
          if (tr < 0 || tr >= ROWS || tc < 0 || tc >= COLS) break;
          if (!board[tr][tc]) { moves.push([tr, tc]); continue; }
          // Found a screen, look for target behind it
          for (let s2 = step + 1; s2 < 10; s2++) {
            const tr2 = r + dr * s2, tc2 = c + dc * s2;
            if (tr2 < 0 || tr2 >= ROWS || tc2 < 0 || tc2 >= COLS) break;
            if (board[tr2][tc2]) {
              if (board[tr2][tc2].side !== side) moves.push([tr2, tc2]);
              break;
            }
          }
          break;
        }
      }
      break;
    }
    case PAWN: {
      const forward = side === RED ? -1 : 1;
      addIf(r + forward, c);
      if (!inOwnHalf(r, side)) {
        addIf(r, c - 1);
        addIf(r, c + 1);
      }
      break;
    }
  }
  return moves;
}

function isInCheck(board, side) {
  let kingR = -1, kingC = -1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === KING) {
        kingR = r; kingC = c;
      }
    }
  }
  const opp = side === RED ? BLACK : RED;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === opp) {
        const mvs = getMoves(board, r, c);
        if (mvs.some(([tr, tc]) => tr === kingR && tc === kingC)) return true;
      }
    }
  }
  return false;
}

function getValidMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const raw = getMoves(board, r, c);
  return raw.filter(([tr, tc]) => {
    const nb = board.map(row => [...row]);
    nb[tr][tc] = nb[r][c];
    nb[r][c] = null;
    if (kingFacing(nb)) return false;
    return !isInCheck(nb, piece.side);
  });
}

function hasValidMoves(board, side) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        if (getValidMoves(board, r, c).length > 0) return true;
      }
    }
  }
  return false;
}

export default function ChineseChessGame() {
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
      // Try move
      if (moves.some(([tr, tc]) => tr === r && tc === c)) {
        const nb = board.map(row => [...row]);
        nb[r][c] = nb[selected[0]][selected[1]];
        nb[selected[0]][selected[1]] = null;
        setBoard(nb);
        const next = turn === RED ? BLACK : RED;
        setTurn(next);
        setSelected(null);
        setMoves([]);
        // Check win
        if (!hasValidMoves(nb, next)) {
          setWinner(turn);
        }
        return;
      }
      // Select different own piece
      if (p && p.side === turn) {
        setSelected([r, c]);
        setMoves(getValidMoves(board, r, c));
        return;
      }
      setSelected(null);
      setMoves([]);
    } else if (p && p.side === turn) {
      setSelected([r, c]);
      setMoves(getValidMoves(board, r, c));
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

  const sideName = (s) => s === RED ? '红方' : '黑方';
  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>中国象棋</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.restartBtn} onPress={restart}>
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={s.status}>
        {winner ? (
          <Text style={s.winText}>{sideName(winner)} 获胜！</Text>
        ) : (
          <Text style={s.turnText}>当前：{sideName(turn)}</Text>
        )}
      </View>

      <ScrollView horizontal contentContainerStyle={s.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={s.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={s.boardWrap}>
            <View style={s.board}>
              {/* Grid lines */}
              {Array.from({ length: ROWS }, (_, i) => (
                <View key={`h-${i}`} style={[s.lineH, { top: i * CELL + CELL / 2 }]} />
              ))}
              {Array.from({ length: COLS }, (_, i) => (
                <View key={`v-${i}`} style={[s.lineV, { left: i * CELL + CELL / 2, height: (ROWS - 1) * CELL }]} />
              ))}
              {/* Palace diagonals */}
              <View style={[s.diag, { top: 0 * CELL + CELL / 2, left: 3 * CELL + CELL / 2, width: (5 - 3) * CELL, height: (2 - 0) * CELL, borderRightWidth: 0, borderTopWidth: 0 }]} />
              <View style={[s.diag2, { top: 0 * CELL + CELL / 2, left: 3 * CELL + CELL / 2, width: (5 - 3) * CELL, height: (2 - 0) * CELL }]} />
              <View style={[s.diag, { top: (ROWS - 3) * CELL + CELL / 2, left: 3 * CELL + CELL / 2, width: (5 - 3) * CELL, height: (2 - 0) * CELL, borderRightWidth: 0, borderTopWidth: 0 }]} />
              <View style={[s.diag2, { top: (ROWS - 3) * CELL + CELL / 2, left: 3 * CELL + CELL / 2, width: (5 - 3) * CELL, height: (2 - 0) * CELL }]} />
              {/* River text */}
              <Text style={[s.river, { top: 4 * CELL }]}>楚 河　　　　汉 界</Text>

              {/* Pieces */}
              {board.map((row, ri) =>
                row.map((piece, ci) => {
                  if (!piece) return null;
                  const isSel = selected && selected[0] === ri && selected[1] === ci;
                  return (
                    <TouchableOpacity
                      key={`p-${ri}-${ci}`}
                      style={[
                        s.piece,
                        {
                          left: ci * CELL + CELL / 2 - PIECE_R,
                          top: ri * CELL + CELL / 2 - PIECE_R,
                          backgroundColor: isSel ? '#ffe082' : '#fdf6e3',
                          borderColor: piece.side === RED ? '#d32f2f' : '#212121',
                        },
                      ]}
                      onPress={() => selectPiece(ri, ci)}
                      activeOpacity={0.6}
                    >
                      <Text style={[s.pieceText, { color: piece.side === RED ? '#c62828' : '#111' }]}>
                        {PIECE_CHARS[piece.side][piece.type]}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}

              {/* Move indicators */}
              {moves.map(([mr, mc], i) => (
                <TouchableOpacity
                  key={`mv-${i}`}
                  style={[s.moveDot, {
                    left: mc * CELL + CELL / 2 - 8,
                    top: mr * CELL + CELL / 2 - 8,
                  }]}
                  onPress={() => selectPiece(mr, mc)}
                  activeOpacity={0.5}
                />
              ))}

              {/* Selected highlight */}
              {selected && (
                <View style={[s.selRing, {
                  left: selected[1] * CELL + CELL / 2 - PIECE_R - 4,
                  top: selected[0] * CELL + CELL / 2 - PIECE_R - 4,
                  width: PIECE_R * 2 + 8,
                  height: PIECE_R * 2 + 8,
                  borderRadius: PIECE_R + 4,
                }]} />
              )}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {winner && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>🎉</Text>
            <Text style={s.overlayTitle}>{sideName(winner)} 获胜！</Text>
            <TouchableOpacity style={s.overlayBtn} onPress={restart}>
              <Text style={s.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={s.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>中国象棋采用回合制，红方先行。每位玩家轮流移动己方棋子，目标是将军对方的将或帅。每类棋子有独特的走法：帅/将只能在九宫内直行一步；仕/士走斜线；相/象走田字且不能过河；马走日字注意蹩脚；车直行无阻；炮需隔子吃；兵/卒只能向前。将死对方或对方无子可走时获胜。</Text>
            </ScrollView>
            <TouchableOpacity style={s.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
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
  status: { alignItems: 'center', paddingVertical: 8 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: CELL },
  board: {
    width: (COLS - 1) * CELL + CELL,
    height: (ROWS - 1) * CELL + CELL,
    backgroundColor: '#e8d5a0',
    borderRadius: 8,
    position: 'relative',
  },
  lineH: {
    position: 'absolute', left: CELL / 2,
    width: (COLS - 1) * CELL, height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  lineV: {
    position: 'absolute', top: CELL / 2,
    width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.4)',
  },
  diag: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.4)',
    transform: [{ rotate: '45deg' }],
  },
  diag2: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.4)',
    transform: [{ rotate: '-45deg' }],
  },
  river: {
    position: 'absolute', left: 0, width: (COLS - 1) * CELL + CELL,
    textAlign: 'center', color: 'rgba(0,0,0,0.25)', fontSize: 16,
    fontWeight: '600', letterSpacing: 8,
  },
  piece: {
    position: 'absolute', width: PIECE_R * 2, height: PIECE_R * 2,
    borderRadius: PIECE_R, borderWidth: 2.5,
    justifyContent: 'center', alignItems: 'center',
    zIndex: 2, elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 2,
  },
  pieceText: { fontSize: PIECE_R * 1.1, fontWeight: 'bold' },
  moveDot: {
    position: 'absolute', width: 16, height: 16, borderRadius: 8,
    backgroundColor: 'rgba(66,165,245,0.5)', zIndex: 3,
  },
  selRing: {
    position: 'absolute', borderWidth: 3, borderColor: '#ffa726',
    zIndex: 1,
  },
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
