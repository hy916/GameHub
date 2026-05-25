import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import GameBoard from './GameBoard';
import { generatePuzzle } from './mazeGenerator';
import { findWaterFlow } from './pathFinder';
import { getPipesMaxLevel, savePipesMaxLevel } from '@/utils/storage';
import { LEVELS, COLORS } from './constants';

const { height } = Dimensions.get('window');

export default function Game() {
  const { difficulty: launchDifficulty } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(launchDifficulty)
    ? launchDifficulty[0]
    : launchDifficulty;
  const requestedIndex = LEVELS.findIndex(
    (level) => String(level.id) === String(requestedDifficulty),
  );
  const initialLevelIndex = requestedIndex >= 0 ? requestedIndex : 0;
  const initialPuzzle = useMemo(
    () => generatePuzzle(LEVELS[initialLevelIndex].size),
    [initialLevelIndex],
  );
  const [maxUnlocked, setMaxUnlocked] = useState(initialLevelIndex);
  const [levelIndex, setLevelIndex] = useState(initialLevelIndex);
  const [grid, setGrid] = useState(() => initialPuzzle.grid);
  const [startPos, setStartPos] = useState(() => initialPuzzle.startPos);
  const [endPos, setEndPos] = useState(() => initialPuzzle.endPos);
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // 加载已解锁的关卡进度
  useEffect(() => {
    if (requestedIndex >= 0) return;
    getPipesMaxLevel().then((maxCompleted) => {
      const unlocked = Math.min(maxCompleted + 1, LEVELS.length - 1);
      if (unlocked > 0) {
        setMaxUnlocked(unlocked);
        const size = LEVELS[unlocked].size;
        const { grid: newGrid, startPos: sp, endPos: ep } = generatePuzzle(size);
        setLevelIndex(unlocked);
        setGrid(newGrid);
        setStartPos(sp);
        setEndPos(ep);
      }
    });
  }, [requestedIndex]);

  const gridSize = LEVELS[levelIndex].size;

  // 水流检测
  const flowing = useMemo(() => {
    return findWaterFlow(grid, gridSize, startPos, endPos).flowing;
  }, [grid, gridSize, startPos, endPos]);

  // 胜利检测
  useEffect(() => {
    if (won) return;
    const endKey = `${endPos[0]},${endPos[1]}`;
    if (flowing.has(endKey)) {
      const timer = setTimeout(() => setWon(true), 300);
      return () => clearTimeout(timer);
    }
  }, [flowing, endPos, won]);

  // 通关后解锁下一关
  useEffect(() => {
    if (!won) return;
    if (levelIndex + 1 > maxUnlocked) {
      const newUnlocked = Math.min(levelIndex + 1, LEVELS.length - 1);
      setMaxUnlocked(newUnlocked);
      savePipesMaxLevel(levelIndex);
    }
  }, [won, levelIndex, maxUnlocked]);

  // 点击旋转管道
  const handleCellTap = useCallback(
    (r, c) => {
      if (won) return;
      const cell = grid[r][c];
      if (cell.base === 'START' || cell.base === 'END') return;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const newGrid = grid.map((row) => row.map((cell) => ({ ...cell })));
      newGrid[r][c] = {
        ...newGrid[r][c],
        rotation: (newGrid[r][c].rotation + 1) % 4,
      };
      setGrid(newGrid);
      setMoves((m) => m + 1);
    },
    [grid, won]
  );

  // 重置当前关卡
  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { grid: newGrid, startPos: sp, endPos: ep } = generatePuzzle(gridSize);
    setGrid(newGrid);
    setStartPos(sp);
    setEndPos(ep);
    setMoves(0);
    setWon(false);
  }, [gridSize]);

  // 切换关卡
  const changeLevel = useCallback(
    (newIndex) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const size = LEVELS[newIndex].size;
      const { grid: newGrid, startPos: sp, endPos: ep } = generatePuzzle(size);
      setLevelIndex(newIndex);
      setGrid(newGrid);
      setStartPos(sp);
      setEndPos(ep);
      setMoves(0);
      setWon(false);
    },
    []
  );

  const handlePrevLevel = () => {
    if (levelIndex > 0) changeLevel(levelIndex - 1);
  };

  const handleNextLevel = () => {
    if (levelIndex < maxUnlocked && levelIndex < LEVELS.length - 1)
      changeLevel(levelIndex + 1);
  };

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* 顶部栏 */}
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>接水管</Text>
        <View style={st.topAct}>
          <TouchableOpacity
            style={st.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.rstBtn} onPress={restart}>
            <Text style={st.rstText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 游戏面板 */}
      <GameBoard
        grid={grid}
        gridSize={gridSize}
        flowing={flowing}
        startPos={startPos}
        endPos={endPos}
        moves={moves}
        levelIndex={levelIndex}
        maxUnlockedLevel={maxUnlocked}
        onCellTap={handleCellTap}
        onPrevLevel={handlePrevLevel}
        onNextLevel={handleNextLevel}
        isWon={won}
      />

      {/* 胜利覆盖层 */}
      {won && (
        <View style={st.overlay}>
          <View style={st.ovCard}>
            <Text style={st.ovEmoji}>💧</Text>
            <Text style={st.ovTitle}>水管连通！</Text>
            <Text style={st.ovSub}>
              {LEVELS[levelIndex].label} · 共 {moves} 步
            </Text>
            <TouchableOpacity
              style={st.ovBtn}
              onPress={() => {
                if (levelIndex < LEVELS.length - 1) {
                  changeLevel(levelIndex + 1);
                } else {
                  restart();
                }
              }}
            >
              <Text style={st.ovBtnT}>
                {levelIndex < LEVELS.length - 1 ? '下一关' : '再来一局'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.ovBtn2} onPress={restart}>
              <Text style={st.ovBtn2T}>重玩本关</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={st.ovBack}
              onPress={() => router.back()}
            >
              <Text style={st.ovBackT}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 帮助模态框 */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.hOverlay}>
          <View style={st.hCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.hTitle}>接水管 · 玩法介绍</Text>
              <Text style={st.hText}>
                点击管道旋转方向，连通从 S（水源）到 E（出口）的完整水路。{'\n\n'}
                管道类型：{'\n'}
                直管 — 直线连接两个方向{'\n'}
                弯管 — 直角转弯{'\n'}
                三通 — 连接三个方向（T形）{'\n'}
                十字 — 四向全通{'\n\n'}
                每次点击顺时针旋转 90°，所有正确朝向的管道连通时通关。{'\n\n'}
                蓝色水路表示水流已到达的管道，绿色边框中为起点 S，红色边框中为终点 E。{'\n\n'}
                共 4 个难度等级（4×4 ~ 7×7），通关后可挑战更高难度。
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={st.hClose}
              onPress={() => setShowHelp(false)}
            >
              <Text style={st.hCloseT}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backText: { fontSize: 16, color: COLORS.back, fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: COLORS.title },
  topAct: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rstBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.btn,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rstText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.startBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: COLORS.title },

  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  ovCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    minWidth: 260,
  },
  ovEmoji: { fontSize: 48, marginBottom: 12 },
  ovTitle: { fontSize: 24, fontWeight: 'bold', color: COLORS.title, marginBottom: 8 },
  ovSub: { fontSize: 16, color: '#666', marginBottom: 20 },
  ovBtn: {
    backgroundColor: COLORS.btn,
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  ovBtnT: { color: '#fff', fontSize: 16, fontWeight: '600' },
  ovBtn2: {
    paddingVertical: 8,
    marginBottom: 4,
  },
  ovBtn2T: { color: COLORS.back, fontSize: 14 },
  ovBack: { paddingVertical: 8 },
  ovBackT: { color: '#888', fontSize: 14 },

  hOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  hCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  hTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 12,
  },
  hText: { fontSize: 15, color: '#555', lineHeight: 24 },
  hClose: {
    marginTop: 16,
    backgroundColor: COLORS.btn,
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  hCloseT: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
