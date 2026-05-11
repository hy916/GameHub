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
const SIZE = 8;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / (SIZE + 0.5));
const DISC_R = CELL * 0.4;
const BOARD_PX = CELL * (SIZE + 1);

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const DIRS = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]];

function initBoard() {
  const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  b[3][3] = WHITE; b[3][4] = BLACK;
  b[4][3] = BLACK; b[4][4] = WHITE;
  return b;
}

function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

// Find pieces to flip if placing at (r,c) for given side
function getFlips(board, r, c, side) {
  if (board[r][c] !== EMPTY) return [];
  const opp = side === BLACK ? WHITE : BLACK;
  const allFlips = [];

  for (const [dr, dc] of DIRS) {
    const line = [];
    let cr = r + dr, cc = c + dc;
    while (inBounds(cr, cc) && board[cr][cc] === opp) {
      line.push([cr, cc]);
      cr += dr; cc += dc;
    }
    if (line.length > 0 && inBounds(cr, cc) && board[cr][cc] === side) {
      allFlips.push(...line);
    }
  }
  return allFlips;
}

// Get all valid moves for side
function getValidMoves(board, side) {
  const moves = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (getFlips(board, r, c, side).length > 0) {
        moves.push([r, c]);
      }
    }
  }
  return moves;
}

function countPieces(board) {
  let black = 0, white = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === BLACK) black++;
      else if (board[r][c] === WHITE) white++;
    }
  }
  return { black, white };
}

export default function OthelloGame() {
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [validMoves, setValidMoves] = useState(() => getValidMoves(initBoard(), BLACK));
  const [lastMove, setLastMove] = useState(null);

  const placeDisc = useCallback((r, c) => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const flips = getFlips(board, r, c, turn);
    if (flips.length === 0) return;

    const nb = board.map(row => [...row]);
    nb[r][c] = turn;
    for (const [fr, fc] of flips) {
      nb[fr][fc] = turn;
    }
    setBoard(nb);
    setLastMove([r, c]);

    // Check next player
    const next = turn === BLACK ? WHITE : BLACK;
    const nextMoves = getValidMoves(nb, next);

    if (nextMoves.length > 0) {
      setTurn(next);
      setValidMoves(nextMoves);
    } else {
      // Check if current player can still move
      const curMoves = getValidMoves(nb, turn);
      if (curMoves.length > 0) {
        setValidMoves(curMoves);
        // Same player continues
      } else {
        // Game over
        const { black, white } = countPieces(nb);
        if (black > white) setWinner(BLACK);
        else if (white > black) setWinner(WHITE);
        else setWinner('draw');
        setValidMoves([]);
      }
    }
  }, [board, turn, winner]);

  const pass = useCallback(() => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = turn === BLACK ? WHITE : BLACK;
    const nextMoves = getValidMoves(board, next);
    if (nextMoves.length > 0) {
      setTurn(next);
      setValidMoves(nextMoves);
    } else {
      // Both cannot move - game over
      const { black, white } = countPieces(board);
      if (black > white) setWinner(BLACK);
      else if (white > black) setWinner(WHITE);
      else setWinner('draw');
      setValidMoves([]);
    }
  }, [board, turn, winner]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const b = initBoard();
    setBoard(b);
    setTurn(BLACK);
    setWinner(null);
    setValidMoves(getValidMoves(b, BLACK));
    setLastMove(null);
  };

  const isMove = (r, c) => validMoves.some(([mr, mc]) => mr === r && mc === c);
  const { black, white } = countPieces(board);

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>黑白棋</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.restartBtn} onPress={restart}>
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={s.statusBar}>
        {winner ? (
          <Text style={s.winText}>
            {winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}
          </Text>
        ) : (
          <Text style={s.turnText}>
            当前：{turn === BLACK ? '⚫ 黑棋' : '⚪ 白棋'}
          </Text>
        )}
        <Text style={s.scoreText}>⚫ {black}  -  ⚪ {white}</Text>
      </View>

      <ScrollView horizontal contentContainerStyle={s.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={s.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={s.boardWrap}>
            <View style={s.board}>
              {/* Grid background */}
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => (
                  <TouchableOpacity
                    key={`cell-${r}-${c}`}
                    style={[s.cell, {
                      left: c * CELL + CELL * 0.5 - CELL / 2,
                      top: r * CELL + CELL * 0.5 - CELL / 2,
                      backgroundColor: '#2e7d32',
                      borderColor: '#1b5e20',
                    }]}
                    onPress={() => placeDisc(r, c)}
                    activeOpacity={0.6}
                  />
                ))
              )}

              {/* Valid move indicators */}
              {validMoves.map(([r, c], i) => (
                <View key={`mv-${i}`} style={[s.validDot, {
                  left: c * CELL + CELL * 0.5 - 6,
                  top: r * CELL + CELL * 0.5 - 6,
                }]} />
              ))}

              {/* Discs */}
              {board.map((row, ri) =>
                row.map((cell, ci) =>
                  cell !== EMPTY ? (
                    <View
                      key={`disc-${ri}-${ci}`}
                      style={[s.disc, {
                        left: ci * CELL + CELL * 0.5 - DISC_R,
                        top: ri * CELL + CELL * 0.5 - DISC_R,
                        backgroundColor: cell === BLACK ? '#212121' : '#fafafa',
                        borderColor: cell === BLACK ? '#111' : '#ddd',
                      }]}
                    />
                  ) : null
                )
              )}

              {/* Last move marker */}
              {lastMove && (
                <View style={[s.lastMark, {
                  left: lastMove[1] * CELL + CELL * 0.5 - 3,
                  top: lastMove[0] * CELL + CELL * 0.5 - 3,
                  backgroundColor: board[lastMove[0]][lastMove[1]] === BLACK ? '#fff' : '#333',
                }]} />
              )}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {!winner && validMoves.length === 0 && (
        <View style={s.actionBar}>
          <TouchableOpacity style={s.passBtn} onPress={pass}>
            <Text style={s.passText}>跳过 (无法落子)</Text>
          </TouchableOpacity>
        </View>
      )}

      {winner && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>{winner === 'draw' ? '🤝' : '🎉'}</Text>
            <Text style={s.overlayTitle}>
              {winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}
            </Text>
            <Text style={s.overlaySub}>⚫ {black} - ⚪ {white}</Text>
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
              <Text style={s.helpText}>黑白棋在8x8棋盘上进行，黑方先行。在空格落子时，必须夹住对方至少一子（横竖斜均可），被夹住的棋子会翻转为己方颜色。双方轮流落子，无合法落子时需跳过。双方都无法落子时游戏结束，棋子多者获胜。</Text>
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
  statusBar: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  scoreText: { fontSize: 14, color: '#888', marginTop: 2 },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: CELL * 0.5 },
  board: {
    width: BOARD_PX, height: BOARD_PX,
    backgroundColor: '#388e3c', borderRadius: 8,
    position: 'relative',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 12, elevation: 6,
  },
  cell: {
    position: 'absolute', width: CELL - 1, height: CELL - 1,
    borderWidth: 0.5, borderRadius: 2,
  },
  validDot: {
    position: 'absolute', width: 12, height: 12, borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.4)', zIndex: 2,
  },
  disc: {
    position: 'absolute', width: DISC_R * 2, height: DISC_R * 2,
    borderRadius: DISC_R, borderWidth: 1.5,
    shadowColor: '#000', shadowOffset: { width: 1, height: 1 },
    shadowOpacity: 0.3, shadowRadius: 2, elevation: 3,
    zIndex: 3,
  },
  lastMark: {
    position: 'absolute', width: 6, height: 6, borderRadius: 3, zIndex: 5,
  },
  actionBar: { alignItems: 'center', paddingVertical: 10 },
  passBtn: {
    backgroundColor: '#e8e0cc', paddingHorizontal: 20, paddingVertical: 10,
    borderRadius: 20,
  },
  passText: { fontSize: 14, color: '#666', fontWeight: '600' },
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
  overlaySub: { fontSize: 16, color: '#888', marginBottom: 16 },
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
