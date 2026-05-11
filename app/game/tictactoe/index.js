import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const CELL = Math.floor((width - 60) / 3);
const MARK_SIZE = CELL * 0.55;

function createBoard() {
  return Array(3).fill(null).map(() => Array(3).fill(null));
}

function checkWin(board, player) {
  const lines = [
    [[0,0],[0,1],[0,2]], [[1,0],[1,1],[1,2]], [[2,0],[2,1],[2,2]],
    [[0,0],[1,0],[2,0]], [[0,1],[1,1],[2,1]], [[0,2],[1,2],[2,2]],
    [[0,0],[1,1],[2,2]], [[0,2],[1,1],[2,0]],
  ];
  for (const line of lines) {
    if (line.every(([r, c]) => board[r][c] === player)) return line;
  }
  return null;
}

function isBoardFull(board) {
  return board.every(row => row.every(cell => cell !== null));
}

// Minimax AI
function minimax(board, isMaximizing, depth) {
  const winner = checkWin(board, 'O');
  if (winner) return 10 - depth;
  if (checkWin(board, 'X')) return depth - 10;
  if (isBoardFull(board)) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!board[r][c]) {
          board[r][c] = 'O';
          best = Math.max(best, minimax(board, false, depth + 1));
          board[r][c] = null;
        }
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!board[r][c]) {
          board[r][c] = 'X';
          best = Math.min(best, minimax(board, true, depth + 1));
          board[r][c] = null;
        }
      }
    }
    return best;
  }
}

function getBestMove(board) {
  let bestScore = -Infinity;
  let bestMove = null;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (!board[r][c]) {
        board[r][c] = 'O';
        const score = minimax(board, false, 0);
        board[r][c] = null;
        if (score > bestScore) {
          bestScore = score;
          bestMove = [r, c];
        }
      }
    }
  }
  return bestMove;
}

function Mark({ player, index, animate }) {
  const scale = useSharedValue(animate ? 0 : 1);
  const opacity = useSharedValue(animate ? 0 : 1);

  if (animate) {
    scale.value = withSpring(1, { damping: 10, stiffness: 150 });
    opacity.value = withTiming(1, { duration: 200 });
  }

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.Text style={[st.mark, { color: player === 'X' ? '#e53935' : '#1e88e5' }, animStyle]}>
      {player}
    </Animated.Text>
  );
}

export default function TicTacToeGame() {
  const [mode, setMode] = useState(null); // 'ai' | 'local' | null
  const [board, setBoard] = useState(createBoard);
  const [turn, setTurn] = useState('X');
  const [winner, setWinner] = useState(null);
  const [winLine, setWinLine] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const aiThinking = useRef(false);
  const [showHelp, setShowHelp] = useState(false);

  const makeMove = useCallback((r, c) => {
    if (winner || board[r][c] || aiThinking.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const nb = board.map(row => [...row]);
    nb[r][c] = turn;
    setBoard(nb);
    setLastMove([r, c]);

    const wl = checkWin(nb, turn);
    if (wl) {
      setWinner(turn);
      setWinLine(wl);
      return;
    }
    if (isBoardFull(nb)) {
      setWinner('draw');
      return;
    }

    const next = turn === 'X' ? 'O' : 'X';
    setTurn(next);

    // AI move
    if (mode === 'ai' && next === 'O') {
      aiThinking.current = true;
      setTimeout(() => {
        const aiBoard = nb.map(row => [...row]);
        const [ar, ac] = getBestMove(aiBoard);
        aiBoard[ar][ac] = 'O';
        setBoard(aiBoard);
        setLastMove([ar, ac]);
        const aiWin = checkWin(aiBoard, 'O');
        if (aiWin) {
          setWinner('O');
          setWinLine(aiWin);
        } else if (isBoardFull(aiBoard)) {
          setWinner('draw');
        } else {
          setTurn('X');
        }
        aiThinking.current = false;
      }, 300);
    }
  }, [board, turn, winner, mode]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(createBoard());
    setTurn('X');
    setWinner(null);
    setWinLine(null);
    setLastMove(null);
    aiThinking.current = false;
  };

  const isWinCell = (r, c) => winLine && winLine.some(([wr, wc]) => wr === r && wc === c);

  if (!mode) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>井字棋</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={st.menu}>
          <TouchableOpacity style={st.menuBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMode('local'); }}>
            <Text style={st.menuEmoji}>👥</Text>
            <Text style={st.menuLabel}>双人对战</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.menuBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMode('ai'); }}>
            <Text style={st.menuEmoji}>🤖</Text>
            <Text style={st.menuLabel}>人机对战</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMode(null); restart(); }}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>井字棋</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.status}>
        {winner ? (
          <Text style={st.winText}>
            {winner === 'draw' ? '平局！' : `${winner === 'X' ? '❌' : '⭕'} ${winner} 获胜！`}
          </Text>
        ) : (
          <Text style={st.turnText}>
            当前：{turn === 'X' ? '❌ X' : '⭕ O'}
            {mode === 'ai' && turn === 'O' ? '（AI 思考中...）' : ''}
          </Text>
        )}
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {board.map((row, ri) =>
            row.map((cell, ci) => (
              <TouchableOpacity
                key={`${ri}-${ci}`}
                style={[
                  st.cell,
                  {
                    width: CELL, height: CELL,
                    backgroundColor: isWinCell(ri, ci) ? '#fff9c4' : '#fff',
                  },
                  ri < 2 && { borderBottomWidth: 2 },
                  ci < 2 && { borderRightWidth: 2 },
                ]}
                onPress={() => makeMove(ri, ci)}
                activeOpacity={0.7}
              >
                {cell && (
                  <Mark
                    player={cell}
                    index={ri * 3 + ci}
                    animate={lastMove && lastMove[0] === ri && lastMove[1] === ci}
                  />
                )}
              </TouchableOpacity>
            ))
          )}
        </View>
      </View>

      {winner && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>{winner === 'draw' ? '🤝' : '🎉'}</Text>
            <Text style={st.overlayTitle}>
              {winner === 'draw' ? '平局！' : `${winner} 获胜！`}
            </Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={st.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>井字棋在3x3棋盘上进行，双方轮流在空格落子。先在横、竖或斜方向连成三子的一方获胜。若棋盘填满且无人获胜则为平局。人机模式下你执X先手，AI执O后手。</Text>
            </ScrollView>
            <TouchableOpacity style={st.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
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
  status: { alignItems: 'center', paddingVertical: 10 },
  winText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  turnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  menu: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 24 },
  menuBtn: {
    backgroundColor: '#fff', paddingVertical: 24, paddingHorizontal: 48,
    borderRadius: 20, alignItems: 'center', width: width * 0.6,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
  menuEmoji: { fontSize: 40 },
  menuLabel: { fontSize: 18, fontWeight: '600', color: '#333', marginTop: 8 },
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: CELL * 3, backgroundColor: '#bbb',
    borderRadius: 8, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15, shadowRadius: 12, elevation: 6,
  },
  cell: {
    justifyContent: 'center', alignItems: 'center',
    borderColor: '#bbb',
  },
  mark: { fontSize: MARK_SIZE, fontWeight: 'bold' },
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
