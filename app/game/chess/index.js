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
const SIZE = 8;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / SIZE);
const PIECE_R = CELL * 0.4;
const BOARD_PX = CELL * SIZE;

const WHITE = 'white';
const BLACK = 'black';

// Piece unicode symbols
const PIECE_SYM = {
  [WHITE]: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  [BLACK]: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

function initBoard() {
  const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const back = [BLACK, WHITE];
  back.forEach((side, idx) => {
    const r0 = idx === 0 ? 0 : 7;
    const pr = idx === 0 ? 1 : 6;
    b[r0][0] = { side, type: 'R' }; b[r0][7] = { side, type: 'R' };
    b[r0][1] = { side, type: 'N' }; b[r0][6] = { side, type: 'N' };
    b[r0][2] = { side, type: 'B' }; b[r0][5] = { side, type: 'B' };
    b[r0][3] = { side, type: 'Q' }; b[r0][4] = { side, type: 'K' };
    for (let c = 0; c < 8; c++) b[pr][c] = { side, type: 'P' };
  });
  return b;
}

function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function cloneBoard(b) {
  return b.map(r => [...r]);
}

function findKing(board, side) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'K') return [r, c];
    }
  return null;
}

function isAttacked(board, r, c, bySide) {
  // Check if position (r,c) is attacked by bySide
  for (let sr = 0; sr < SIZE; sr++) {
    for (let sc = 0; sc < SIZE; sc++) {
      const p = board[sr][sc];
      if (!p || p.side !== bySide) continue;
      const raw = getRawMoves(board, sr, sc, false);
      if (raw.some(([tr, tc]) => tr === r && tc === c)) return true;
    }
  }
  return false;
}

function isInCheck(board, side) {
  const king = findKing(board, side);
  if (!king) return true;
  return isAttacked(board, king[0], king[1], side === WHITE ? BLACK : WHITE);
}

function getRawMoves(board, r, c, skipKingCheck) {
  const piece = board[r][c];
  if (!piece) return [];
  const { side, type } = piece;
  const moves = [];

  const addIfEmptyOrCap = (tr, tc) => {
    if (!inBounds(tr, tc)) return false;
    const t = board[tr][tc];
    if (t && t.side === side) return false;
    moves.push([tr, tc]);
    return !t; // return true if can continue (empty)
  };

  const slide = (drs, dcs) => {
    for (let i = 0; i < drs.length; i++) {
      for (let step = 1; step < 8; step++) {
        if (!addIfEmptyOrCap(r + drs[i] * step, c + dcs[i] * step)) break;
      }
    }
  };

  switch (type) {
    case 'P': {
      const dir = side === WHITE ? -1 : 1;
      const startRow = side === WHITE ? 6 : 1;
      // Forward
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push([r + dir, c]);
        if (r === startRow && !board[r + dir * 2][c]) moves.push([r + dir * 2, c]);
      }
      // Captures
      for (const dc of [-1, 1]) {
        const tr = r + dir, tc = c + dc;
        if (inBounds(tr, tc) && board[tr][tc] && board[tr][tc].side !== side) {
          moves.push([tr, tc]);
        }
      }
      // En passant skipped for simplicity
      break;
    }
    case 'N': {
      const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
      for (const [dr, dc] of jumps) addIfEmptyOrCap(r + dr, c + dc);
      break;
    }
    case 'B':
      slide([1,1,-1,-1], [1,-1,1,-1]);
      break;
    case 'R':
      slide([0,0,1,-1], [1,-1,0,0]);
      break;
    case 'Q':
      slide([1,1,-1,-1,0,0,1,-1], [1,-1,1,-1,1,-1,0,0]);
      break;
    case 'K': {
      const dirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const [dr, dc] of dirs) addIfEmptyOrCap(r + dr, c + dc);
      // Castling simplified: skip
      break;
    }
  }
  return moves;
}

function getValidMoves(board, r, c) {
  const piece = board[r][c];
  if (!piece) return [];
  const raw = getRawMoves(board, r, c);
  return raw.filter(([tr, tc]) => {
    const nb = cloneBoard(board);
    nb[tr][tc] = nb[r][c];
    nb[r][c] = null;
    return !isInCheck(nb, piece.side);
  });
}

function hasAnyValidMoves(board, side) {
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const p = board[r][c];
      if (p && p.side === side && getValidMoves(board, r, c).length > 0) return true;
    }
  return false;
}

function getPromotionChoice(r, turn) {
  // Auto-promote pawn at end of board to queen
  if (turn === WHITE && r === 0) return 'Q';
  if (turn === BLACK && r === 7) return 'Q';
  return null;
}

export default function ChessGame() {
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(WHITE);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [inCheck, setInCheck] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const selectPiece = useCallback((r, c) => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const p = board[r][c];

    if (selected) {
      if (moves.some(([mr, mc]) => mr === r && mc === c)) {
        const nb = cloneBoard(board);
        nb[r][c] = nb[selected[0]][selected[1]];
        nb[selected[0]][selected[1]] = null;

        // Pawn promotion
        if (nb[r][c].type === 'P') {
          const promo = getPromotionChoice(r, turn);
          if (promo) nb[r][c] = { side: turn, type: promo };
        }

        const next = turn === WHITE ? BLACK : WHITE;
        const check = isInCheck(nb, next);
        const hasMoves = hasAnyValidMoves(nb, next);

        setBoard(nb);
        setSelected(null);
        setMoves([]);
        setInCheck(check);

        if (!hasMoves) {
          setWinner(check ? turn : 'draw'); // checkmate or stalemate
          return;
        }

        setTurn(next);
        return;
      }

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
    setTurn(WHITE);
    setSelected(null);
    setMoves([]);
    setWinner(null);
    setInCheck(false);
  };

  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);
  const sideName = (s) => s === WHITE ? '白方' : '黑方';

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>国际象棋</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.restartBtn} onPress={restart}>
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={s.status}>
        {winner ? (
          <Text style={s.winText}>
            {winner === 'draw' ? '平局！' : `${sideName(winner)} 获胜！`}
          </Text>
        ) : (
          <Text style={s.turnText}>
            当前：{sideName(turn)}{inCheck ? ' (将军!)' : ''}
          </Text>
        )}
      </View>

      <ScrollView horizontal contentContainerStyle={s.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={s.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={s.boardWrap}>
            <View style={s.board}>
              {/* Grid cells */}
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => {
                  const isLight = (r + c) % 2 === 0;
                  const isSel = selected && selected[0] === r && selected[1] === c;
                  const mv = isMove(r, c);
                  return (
                    <TouchableOpacity
                      key={`cell-${r}-${c}`}
                      style={[s.cell, {
                        left: c * CELL, top: r * CELL,
                        width: Math.max(CELL, MIN_TOUCH), height: Math.max(CELL, MIN_TOUCH),
                        backgroundColor: isSel ? '#ffe082' : mv ? 'rgba(66,165,245,0.3)' : isLight ? '#f0d9b5' : '#b58863',
                      }]}
                      onPress={() => selectPiece(r, c)}
                      activeOpacity={0.7}
                    >
                      {mv && !board[r][c] && <View style={s.moveDot} />}
                      {mv && board[r][c] && <View style={s.captureRing} />}
                    </TouchableOpacity>
                  );
                })
              )}

              {/* Pieces */}
              {board.map((row, ri) =>
                row.map((piece, ci) => {
                  if (!piece) return null;
                  return (
                    <View
                      key={`p-${ri}-${ci}`}
                      style={[s.pieceWrap, {
                        left: ci * CELL, top: ri * CELL,
                        width: CELL, height: CELL,
                      }]}
                      pointerEvents="none"
                    >
                      <Text style={[s.pieceText, {
                        color: piece.side === WHITE ? '#fff' : '#212121',
                      }]}>
                        {PIECE_SYM[piece.side][piece.type]}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {winner && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>{winner === 'draw' ? '🤝' : '🎉'}</Text>
            <Text style={s.overlayTitle}>
              {winner === 'draw' ? '平局！' : `${sideName(winner)} 获胜！`}
            </Text>
            <Text style={s.overlaySub}>
              {winner === 'draw' ? '逼和 (Stalemate)' : '将杀 (Checkmate)'}
            </Text>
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
              <Text style={s.helpText}>国际象棋在8x8棋盘上进行，白方先行。每种棋子有特定走法：王每步一格；后走直线或斜线任意格；车走直线；象走斜线；马跳日字形；兵向前走一格（首次可走两格），斜前方吃子。兵到达对方底线可升变为后。将死对方王获胜，无合法走法且未将军则为逼和。</Text>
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
  status: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: 8 },
  board: {
    width: BOARD_PX, height: BOARD_PX,
    borderRadius: 4, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 12, elevation: 6,
    position: 'relative',
  },
  cell: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  moveDot: { width: CELL * 0.25, height: CELL * 0.25, borderRadius: CELL * 0.125, backgroundColor: 'rgba(66,165,245,0.6)' },
  captureRing: {
    position: 'absolute', width: CELL * 0.85, height: CELL * 0.85,
    borderRadius: CELL * 0.425, borderWidth: 3, borderColor: 'rgba(66,165,245,0.6)',
  },
  pieceWrap: {
    position: 'absolute', justifyContent: 'center', alignItems: 'center',
    zIndex: 2,
  },
  pieceText: {
    fontSize: CELL * 0.6, textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2,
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
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 4 },
  overlaySub: { fontSize: 14, color: '#888', marginBottom: 16 },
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
