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
const MAZE_SIZE = 15;
const PAD = 8;
const TILE = Math.floor((width - PAD * 2) / MAZE_SIZE);

// Generate maze using recursive backtracking
function generateMaze(size) {
  const maze = Array.from({ length: size }, () => Array(size).fill(1)); // 1 = wall
  const visited = Array.from({ length: size }, () => Array(size).fill(false));

  function carve(r, c) {
    visited[r][c] = true;
    maze[r][c] = 0; // 0 = path

    const dirs = [[-2,0],[2,0],[0,-2],[0,2]];
    dirs.sort(() => Math.random() - 0.5);

    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
        maze[r + dr/2][c + dc/2] = 0;
        carve(nr, nc);
      }
    }
  }

  carve(0, 0);

  // Ensure exit path
  maze[size - 1][size - 1] = 0;
  // Make sure there's a path near the exit
  if (maze[size - 1][size - 2] === 1 && maze[size - 2][size - 1] === 1) {
    maze[size - 2][size - 1] = 0;
  }

  return maze;
}

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];

export default function Game() {
  const [maze, setMaze] = useState(() => generateMaze(MAZE_SIZE));
  const [playerPos, setPlayerPos] = useState([0, 0]);
  const [time, setTime] = useState(0);
  const [won, setWon] = useState(false);
  const [moves, setMoves] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const timerRef = useRef(null);
  const wonRef = useRef(false);
  wonRef.current = won;

  useEffect(() => {
    if (!won) {
      timerRef.current = setInterval(() => {
        setTime(t => t + 1);
      }, 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [won]);

  const move = useCallback((dr, dc) => {
    if (wonRef.current) return;
    const [pr, pc] = playerPos;
    const nr = pr + dr;
    const nc = pc + dc;
    if (nr < 0 || nr >= MAZE_SIZE || nc < 0 || nc >= MAZE_SIZE) return;
    if (maze[nr][nc] === 1) return;

    setPlayerPos([nr, nc]);
    setMoves(m => m + 1);

    if (nr === MAZE_SIZE - 1 && nc === MAZE_SIZE - 1) {
      setWon(true);
      wonRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [playerPos, maze]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMaze(generateMaze(MAZE_SIZE));
    setPlayerPos([0, 0]);
    setTime(0);
    setWon(false);
    setMoves(0);
    wonRef.current = false;
  };

  const formatTime = (t) => {
    const m = Math.floor(t / 60);
    const s = t % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>迷宫</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>{formatTime(time)}</Text>
        <Text style={st.infoText}>步数：{moves}</Text>
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {Array.from({ length: MAZE_SIZE }, (_, r) =>
            Array.from({ length: MAZE_SIZE }, (_, c) => {
              const isPlayer = r === playerPos[0] && c === playerPos[1];
              const isExit = r === MAZE_SIZE - 1 && c === MAZE_SIZE - 1;
              const isWall = maze[r][c] === 1;

              return (
                <View
                  key={`${r}-${c}`}
                  style={[
                    st.tile,
                    { width: TILE, height: TILE },
                    isWall && st.wall,
                    isExit && st.exit,
                    isPlayer && st.player,
                  ]}
                >
                  {isPlayer && <Text style={st.playerEmoji}>🔴</Text>}
                  {isExit && !isPlayer && <Text style={st.exitEmoji}>🏁</Text>}
                </View>
              );
            })
          )}
        </View>
      </View>

      {/* Directional controls */}
      <View style={st.controls}>
        <View style={st.drow}>
          <View style={{ width: BTN }} />
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(-1, 0); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▲</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
        </View>
        <View style={st.drow}>
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(0, -1); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>◀</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(0, 1); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▶</Text>
          </TouchableOpacity>
        </View>
        <View style={st.drow}>
          <View style={{ width: BTN }} />
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(1, 0); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▼</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
        </View>
      </View>

      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>成功逃出迷宫！</Text>
            <Text style={st.overlaySubtitle}>
              用时：{formatTime(time)} | 步数：{moves}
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
              <Text style={st.helpText}>
                使用方向键控制红色圆点从左上角起点移动到右下角终点。黑色方块为墙壁无法通过，白色区域为通道。找到正确路径避开墙壁，走出迷宫即为胜利，计时越短越好。
              </Text>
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
  infoRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 20,
    paddingVertical: 6,
  },
  infoText: { fontSize: 15, fontWeight: '600', color: '#555' },
  boardWrap: { alignItems: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: TILE * MAZE_SIZE,
    borderWidth: 2, borderColor: '#333',
  },
  tile: {
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#faf8f0',
  },
  wall: {
    backgroundColor: '#4e342e',
  },
  exit: {
    backgroundColor: '#c8e6c9',
  },
  player: {
    backgroundColor: '#e3f2fd',
  },
  playerEmoji: { fontSize: TILE * 0.6 },
  exitEmoji: { fontSize: TILE * 0.5 },
  controls: { alignItems: 'center', marginTop: 12 },
  drow: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginBottom: 4 },
  dirBtn: {
    width: TILE + 8, height: TILE + 8,
    backgroundColor: '#e8e0cc', borderRadius: 8,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#ccc',
  },
  dirText: { fontSize: 20, color: '#333' },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#666', marginBottom: 16 },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7, width: isTablet ? 500 : undefined },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
