import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import GameBoard from './GameBoard';
import { generatePuzzle } from './mazeGenerator';
import { findWaterFlow } from './pathFinder';
import { addGameReward, getPipesMaxLevel, savePipesMaxLevel } from '@/utils/storage';
import { LEVELS, COLORS } from './constants';
import { sharedStyles } from '../../../constants/gameStyles';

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
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader
        title="接水管"
        onBack={() => router.back()}
        rightContent={
          <View style={st.topAct}>
            <TouchableOpacity style={st.rstBtn} onPress={restart}>
              <Text style={st.rstText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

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

      <GameResultOverlay
        visible={won}
        onClose={() => setWon(false)}
        result="win"
        title="水管连通！"
        reward={{ coins: 10, exp: 10 }}
        stats={[
          { label: '关卡', value: LEVELS[levelIndex].label },
          { label: '步数', value: moves },
        ]}
        actions={[
          {
            label: levelIndex < LEVELS.length - 1 ? '下一关' : '再来一局',
            onPress: () => {
              if (levelIndex < LEVELS.length - 1) {
                changeLevel(levelIndex + 1);
              } else {
                restart();
              }
            },
          },
          { label: '重玩本关', onPress: restart, variant: 'secondary' },
          { label: '返回首页', onPress: () => router.back(), variant: 'ghost' },
        ]}
      />

    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topAct: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rstBtn: sharedStyles.refreshBtn,
  rstText: sharedStyles.refreshBtnText,
});
