import * as Haptics from 'expo-haptics';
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
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BTN = width >= 768 ? 72 : 56;
const COLS = 10;
const ROWS = 8;
const PAD = 8;
const TILE = Math.floor((width - PAD * 2) / COLS);

const LEVELS = [
  // 0: floor, 1: wall, 2: target, 3: player, 4: box, 5: boxOnTarget, 6: playerOnTarget
  {
    name: '第 1 关',
    map: [
      [1,1,1,1,1,0,0,0,0,0],
      [1,0,0,0,1,0,0,0,0,0],
      [1,0,4,0,1,0,1,1,1,0],
      [1,0,4,0,1,0,1,2,1,0],
      [1,1,1,0,1,1,1,2,1,0],
      [0,1,1,0,0,0,0,2,1,0],
      [0,1,0,0,0,1,0,0,1,0],
      [0,1,0,0,0,1,1,1,1,0],
    ],
    player: [3, 3], // row, col
  },
  {
    name: '第 2 关',
    map: [
      [0,0,1,1,1,0,0,0,0,0],
      [0,0,1,2,1,0,0,0,0,0],
      [0,0,1,0,1,1,1,1,0,0],
      [0,1,1,4,0,4,2,1,0,0],
      [0,1,0,0,4,0,0,1,0,0],
      [0,1,0,1,0,0,0,1,1,0],
      [1,1,0,1,1,0,4,0,1,0],
      [1,0,2,0,0,0,0,0,1,0],
    ],
    player: [4, 4],
  },
  {
    name: '第 3 关',
    map: [
      [1,1,1,1,0,0,0,0,0,0],
      [1,2,0,1,0,0,0,0,0,0],
      [1,0,4,1,1,1,1,0,0,0],
      [1,0,4,0,4,0,1,0,0,0],
      [1,1,1,0,1,0,1,1,1,0],
      [0,1,1,0,1,0,0,0,1,0],
      [0,1,0,0,2,4,0,0,1,0],
      [0,1,0,0,0,0,0,2,1,0],
    ],
    player: [3, 3],
  },
  {
    name: '第 4 关',
    map: [
      [0,0,0,0,1,1,1,1,0,0],
      [1,1,1,0,1,0,0,1,0,0],
      [1,2,0,0,0,4,4,1,0,0],
      [1,2,4,0,0,4,0,1,0,0],
      [1,2,0,0,4,0,0,1,0,0],
      [1,1,1,1,1,0,0,1,1,0],
      [0,0,0,0,1,0,0,0,1,0],
      [0,0,0,0,1,1,1,1,1,0],
    ],
    player: [5, 3],
  },
  {
    name: '第 5 关',
    map: [
      [0,1,1,1,1,0,0,0,0,0],
      [0,1,0,0,1,0,0,0,0,0],
      [0,1,0,0,1,1,1,1,0,0],
      [1,1,4,0,0,4,0,1,0,0],
      [1,0,0,4,2,0,0,1,0,0],
      [1,0,0,0,2,0,0,1,1,0],
      [1,1,0,4,2,0,0,0,1,0],
      [0,1,1,1,1,1,1,1,1,0],
    ],
    player: [4, 2],
  },
];

const TILE_COLORS = {
  0: '#f0e8d0',
  1: '#8d6e63',
  2: '#ffcdd2',
  4: '#ff9800',
  5: '#4caf50',
};

export default function Game() {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = LEVELS[levelIdx];
  const [map, setMap] = useState(() => level.map.map(r => [...r]));
  const [player, setPlayer] = useState([...level.player]);
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const getTile = (m, r, c) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return 1;
    return m[r][c];
  };

  const countTargets = (m) => {
    let count = 0;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (m[r][c] === 2 || m[r][c] === 5) count++;
    return count;
  };

  const countBoxesOnTarget = (m) => {
    let count = 0;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (m[r][c] === 5) count++;
    return count;
  };

  const move = useCallback((dr, dc) => {
    if (won) return;
    const [pr, pc] = player;
    const nr = pr + dr;
    const nc = pc + dc;
    const tile = getTile(map, nr, nc);

    // Wall or out of bounds
    if (tile === 1) return;

    // Box push
    if (tile === 4 || tile === 5) {
      const br = nr + dr;
      const bc = nc + dc;
      const bTile = getTile(map, br, bc);
      if (bTile === 1 || bTile === 4 || bTile === 5) return;

      const newMap = map.map(r => [...r]);

      // Move box
      if (bTile === 2) newMap[br][bc] = 5;
      else newMap[br][bc] = 4;

      // Clear old box position
      if (tile === 5) newMap[nr][nc] = 2;
      else newMap[nr][nc] = 0;

      // Move player
      if (newMap[nr][nc] === 2) newMap[nr][nc] = map[pr][pc] === 3 ? 0 : 2;
      setMap(newMap);
      setPlayer([nr, nc]);
      setMoves(m => m + 1);

      // Check win
      const remaining = countTargets(newMap) - countBoxesOnTarget(newMap);
      if (remaining <= 0) setWon(true);
    } else {
      // Just move
      setPlayer([nr, nc]);
      setMoves(m => m + 1);
    }
  }, [player, map, won]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMap(level.map.map(r => [...r]));
    setPlayer([...level.player]);
    setMoves(0);
    setWon(false);
  };

  const nextLevel = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (levelIdx < LEVELS.length - 1) {
      const newIdx = levelIdx + 1;
      setLevelIdx(newIdx);
      const lvl = LEVELS[newIdx];
      setMap(lvl.map.map(r => [...r]));
      setPlayer([...lvl.player]);
      setMoves(0);
      setWon(false);
    }
  };

  const renderMap = () => {
    const display = map.map(r => [...r]);
    const [pr, pc] = player;

    return (
      <View style={st.mapGrid}>
        {display.map((row, r) =>
          row.map((cell, c) => {
            let bg = TILE_COLORS[cell] || '#f0e8d0';
            let label = '';
            if (r === pr && c === pc) {
              bg = '#1976d2';
              label = '🧑';
            } else if (cell === 1) {
              label = '';
            } else if (cell === 2) {
              label = '●';
            } else if (cell === 4) {
              label = '📦';
            } else if (cell === 5) {
              label = '✅';
            }
            return (
              <View
                key={`${r}-${c}`}
                style={[st.tile, {
                  width: TILE - 2, height: TILE - 2,
                  backgroundColor: bg,
                  borderWidth: cell === 1 ? 1 : 0.3,
                  borderColor: cell === 1 ? '#6d4c41' : '#ccc',
                }]}
              >
                {label ? <Text style={st.tileEmoji}>{label}</Text> : null}
              </View>
            );
          })
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>推箱子 {level.name}</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>步数：{moves}</Text>
      </View>

      <View style={st.boardWrap}>
        {renderMap()}
      </View>

      {/* Directional controls */}
      <View style={st.controls}>
        <View style={st.dpadRow}>
          <View style={{ width: BTN }} />
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(-1, 0); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▲</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
        </View>
        <View style={st.dpadRow}>
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(0, -1); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>◀</Text>
          </TouchableOpacity>
          <View style={{ width: BTN }} />
          <TouchableOpacity style={[st.dirBtn, { width: BTN, height: BTN, borderRadius: BTN / 4 }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); move(0, 1); }}>
            <Text style={[st.dirText, { fontSize: BTN * 0.4 }]}>▶</Text>
          </TouchableOpacity>
        </View>
        <View style={st.dpadRow}>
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
            <Text style={st.overlayTitle}>全部箱子归位！</Text>
            <Text style={st.overlaySubtitle}>步数：{moves}</Text>
            {levelIdx < LEVELS.length - 1 ? (
              <TouchableOpacity style={st.overlayBtn} onPress={nextLevel}>
                <Text style={st.overlayBtnText}>下一关</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={st.overlayBtn} onPress={restart}>
                <Text style={st.overlayBtnText}>再来一局</Text>
              </TouchableOpacity>
            )}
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
                使用方向键控制角色移动，将所有箱子推到红色的目标点上。只能推箱子不能拉箱子，切勿将箱子推到墙角或死角。将所有箱子推到目标点即可过关。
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
  title: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: { alignItems: 'center', paddingVertical: 8 },
  infoText: { fontSize: 16, fontWeight: '600', color: '#555' },
  boardWrap: { alignItems: 'center', marginTop: 4 },
  mapGrid: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: (TILE - 1) * COLS,
    borderWidth: 2, borderColor: '#8d6e63', borderRadius: 4,
  },
  tile: {
    justifyContent: 'center', alignItems: 'center',
  },
  tileEmoji: { fontSize: TILE * 0.5 },
  controls: { alignItems: 'center', marginTop: 20 },
  dpadRow: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginBottom: 4 },
  dirBtn: {
    width: TILE + 8, height: TILE + 8,
    backgroundColor: '#e8e0cc', borderRadius: 8,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#ccc',
  },
  dirText: { fontSize: 22, color: '#333' },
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
