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
const SIZE = 9;
const PAD = 12;
const BOARD_W = width - PAD * 2;
const CELL = Math.floor(BOARD_W / (SIZE + 1));
const STONE_R = CELL * 0.42;
const BOARD_PX = CELL * (SIZE + 1);

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

function createBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
}

function cloneBoard(b) {
  return b.map(r => [...r]);
}

const DIRS = [[0,1],[0,-1],[1,0],[-1,0]];

function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

// Get a connected group
function getGroup(board, r, c) {
  const color = board[r][c];
  if (!color) return [];
  const group = [];
  const visited = new Set();
  const stack = [[r, c]];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    const key = `${cr},${cc}`;
    if (visited.has(key)) continue;
    visited.add(key);
    group.push([cr, cc]);
    for (const [dr, dc] of DIRS) {
      const nr = cr + dr, nc = cc + dc;
      if (inBounds(nr, nc) && board[nr][nc] === color && !visited.has(`${nr},${nc}`)) {
        stack.push([nr, nc]);
      }
    }
  }
  return group;
}

// Get liberties of a group
function getLiberties(board, group) {
  const liberties = new Set();
  for (const [r, c] of group) {
    for (const [dr, dc] of DIRS) {
      const nr = r + dr, nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === EMPTY) {
        liberties.add(`${nr},${nc}`);
      }
    }
  }
  return liberties.size;
}

// Find captured groups after a move
function findCaptured(board) {
  const captured = [];
  const visited = new Set();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === EMPTY || visited.has(`${r},${c}`)) continue;
      const group = getGroup(board, r, c);
      group.forEach(([gr, gc]) => visited.add(`${gr},${gc}`));
      if (getLiberties(board, group) === 0) {
        captured.push(...group);
      }
    }
  }
  return captured;
}

// Check for Ko: would this move revert to a previous board state?
function wouldBeKo(prevBoard, newBoard) {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (prevBoard[r][c] !== newBoard[r][c]) return false;
    }
  }
  return true;
}

// Territory scoring: count empty points surrounded by one color
function scoreTerritory(board) {
  const visited = new Set();
  let black = 0, white = 0;

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== EMPTY || visited.has(`${r},${c}`)) continue;

      // Flood fill to find region
      const region = [];
      const borders = new Set();
      const stack = [[r, c]];
      const regionVisited = new Set();

      while (stack.length) {
        const [cr, cc] = stack.pop();
        const key = `${cr},${cc}`;
        if (regionVisited.has(key)) continue;
        regionVisited.add(key);

        if (board[cr][cc] === EMPTY) {
          region.push([cr, cc]);
          visited.add(key);
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr, nc = cc + dc;
            if (inBounds(nr, nc)) {
              if (board[nr][nc] === EMPTY && !regionVisited.has(`${nr},${nc}`)) {
                stack.push([nr, nc]);
              } else if (board[nr][nc] !== EMPTY) {
                borders.add(board[nr][nc]);
              }
            }
          }
        }
      }

      if (borders.size === 1) {
        const owner = borders.values().next().value;
        if (owner === BLACK) black += region.length;
        else white += region.length;
      }
    }
  }
  return { black, white };
}

export default function GoGame() {
  const [board, setBoard] = useState(createBoard);
  const [turn, setTurn] = useState(BLACK);
  const [passCount, setPassCount] = useState(0);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [capturedBlack, setCapturedBlack] = useState(0);
  const [capturedWhite, setCapturedWhite] = useState(0);
  const [prevBoard, setPrevBoard] = useState(null);
  const [lastMove, setLastMove] = useState(null);

  const placeStone = useCallback((r, c) => {
    if (winner || board[r][c] !== EMPTY) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const nb = cloneBoard(board);
    nb[r][c] = turn;

    // Remove opponent captures first
    const opp = turn === BLACK ? WHITE : BLACK;
    const captured = findCaptured(nb);

    // Check if own group would be captured (suicide) - only if no captures
    if (captured.length === 0) {
      const ownGroup = getGroup(nb, r, c);
      if (getLiberties(nb, ownGroup) === 0) return; // suicide not allowed
    }

    // Check Ko
    if (prevBoard && wouldBeKo(prevBoard, nb)) return;

    // Remove captured stones
    let capCount = 0;
    for (const [cr, cc] of captured) {
      if (nb[cr][cc] === opp) {
        nb[cr][cc] = EMPTY;
        capCount++;
      }
    }

    setPrevBoard(cloneBoard(board));
    setBoard(nb);
    setLastMove([r, c]);
    setPassCount(0);

    if (turn === BLACK) {
      setCapturedWhite(c => c + capCount);
    } else {
      setCapturedBlack(c => c + capCount);
    }

    setTurn(opp);
  }, [board, turn, winner, prevBoard]);

  const pass = useCallback(() => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newPassCount = passCount + 1;
    setPassCount(newPassCount);
    setLastMove(null);

    if (newPassCount >= 2) {
      // Game over - score
      const territory = scoreTerritory(board);
      const blackScore = territory.black + capturedWhite;
      const whiteScore = territory.white + capturedBlack + 6.5; // komi
      if (blackScore > whiteScore) setWinner(BLACK);
      else if (whiteScore > blackScore) setWinner(WHITE);
      else setWinner('draw');
    } else {
      setTurn(turn === BLACK ? WHITE : BLACK);
    }
  }, [passCount, winner, turn, board, capturedWhite, capturedBlack]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(createBoard());
    setTurn(BLACK);
    setPassCount(0);
    setWinner(null);
    setCapturedBlack(0);
    setCapturedWhite(0);
    setPrevBoard(null);
    setLastMove(null);
  };

  return (
    <SafeAreaView style={ss.container} edges={['top']}>
      <View style={ss.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={ss.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={ss.title}>围棋 9x9</Text>
        <TouchableOpacity style={ss.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={ss.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={ss.restartBtn} onPress={restart}>
          <Text style={ss.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={ss.statusBar}>
        {winner ? (
          <Text style={ss.winText}>
            {winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}
          </Text>
        ) : (
          <View style={ss.turnRow}>
            <View style={[ss.turnDot, { backgroundColor: turn === BLACK ? '#222' : '#fff', borderWidth: 1, borderColor: '#ccc' }]} />
            <Text style={ss.turnText}>当前：{turn === BLACK ? '黑棋' : '白棋'}</Text>
          </View>
        )}
        <Text style={ss.capText}>提子 - 黑: {capturedBlack}  白: {capturedWhite}</Text>
      </View>

      <ScrollView horizontal contentContainerStyle={ss.scrollH} showsHorizontalScrollIndicator={false}>
        <ScrollView contentContainerStyle={ss.scrollV} showsVerticalScrollIndicator={false} nestedScrollEnabled>
          <View style={ss.boardWrap}>
            <View style={ss.board}>
              {/* Grid lines */}
              {Array.from({ length: SIZE }, (_, i) => (
                <View key={`h-${i}`} style={[ss.lineH, { top: (i + 0.5) * CELL }]} />
              ))}
              {Array.from({ length: SIZE }, (_, i) => (
                <View key={`v-${i}`} style={[ss.lineV, { left: (i + 0.5) * CELL }]} />
              ))}

              {/* Star points */}
              {[2, 4, 6].map(r => [2, 4, 6].map(c => (
                <View key={`star-${r}-${c}`} style={[ss.star, {
                  left: (c + 0.5) * CELL - 3, top: (r + 0.5) * CELL - 3,
                }]} />
              )))}

              {/* Touch areas */}
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => (
                  <TouchableOpacity
                    key={`cell-${r}-${c}`}
                    style={[ss.cell, {
                      left: (c + 0.5) * CELL - CELL * 0.42,
                      top: (r + 0.5) * CELL - CELL * 0.42,
                      width: CELL * 0.84,
                      height: CELL * 0.84,
                    }]}
                    onPress={() => placeStone(r, c)}
                    activeOpacity={0.5}
                  />
                ))
              )}

              {/* Stones */}
              {board.map((row, ri) =>
                row.map((cell, ci) =>
                  cell !== EMPTY ? (
                    <View
                      key={`stone-${ri}-${ci}`}
                      style={[ss.stone, {
                        left: (ci + 0.5) * CELL - STONE_R,
                        top: (ri + 0.5) * CELL - STONE_R,
                        backgroundColor: cell === BLACK ? '#222' : '#fff',
                        borderColor: cell === BLACK ? '#111' : '#ccc',
                      }]}
                    />
                  ) : null
                )
              )}

              {/* Last move marker */}
              {lastMove && (
                <View style={[ss.lastMark, {
                  left: (lastMove[1] + 0.5) * CELL - 4,
                  top: (lastMove[0] + 0.5) * CELL - 4,
                }]} />
              )}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {/* Pass button */}
      {!winner && (
        <View style={ss.actionBar}>
          <TouchableOpacity style={ss.passBtn} onPress={pass}>
            <Text style={ss.passText}>虚手 (Pass)</Text>
          </TouchableOpacity>
        </View>
      )}

      {winner && (
        <View style={ss.overlay}>
          <View style={ss.overlayCard}>
            <Text style={ss.overlayEmoji}>{winner === 'draw' ? '🤝' : '🎉'}</Text>
            <Text style={ss.overlayTitle}>
              {winner === 'draw' ? '平局！' : winner === BLACK ? '黑棋获胜！' : '白棋获胜！'}
            </Text>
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
              <Text style={ss.helpText}>围棋在9x9棋盘上进行，黑方先行。双方交替在交叉点落子，以围地多者为胜。当一组棋子所有相邻气点都被对方占据时，该组棋子被提走。禁止自杀（下子后己方无气），禁止全局同形再现（劫）。双方连续虚手则终局，黑方贴6.5目。</Text>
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
  statusBar: { alignItems: 'center', paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  turnDot: { width: 18, height: 18, borderRadius: 9 },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  capText: { fontSize: 12, color: '#888', marginTop: 2 },
  scrollH: { alignItems: 'center', justifyContent: 'center' },
  scrollV: { alignItems: 'center', justifyContent: 'center' },
  boardWrap: { padding: CELL * 0.5 },
  board: {
    width: BOARD_PX, height: BOARD_PX,
    backgroundColor: '#deb472', borderRadius: 4,
    position: 'relative',
  },
  lineH: {
    position: 'absolute', left: 0, width: BOARD_PX,
    height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.5)',
  },
  lineV: {
    position: 'absolute', top: 0, height: BOARD_PX,
    width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.5)',
  },
  star: {
    position: 'absolute', width: 6, height: 6,
    borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cell: {
    position: 'absolute', borderRadius: CELL * 0.42,
  },
  stone: {
    position: 'absolute', width: STONE_R * 2, height: STONE_R * 2,
    borderRadius: STONE_R, borderWidth: 1.5,
    shadowColor: '#000', shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 2, elevation: 3,
    zIndex: 2,
  },
  lastMark: {
    position: 'absolute', width: 8, height: 8, borderRadius: 4,
    backgroundColor: '#ff4578', zIndex: 3,
  },
  actionBar: { alignItems: 'center', paddingVertical: 10 },
  passBtn: {
    backgroundColor: '#e8e0cc', paddingHorizontal: 24, paddingVertical: 10,
    borderRadius: 20,
  },
  passText: { fontSize: 15, color: '#666', fontWeight: '600' },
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
