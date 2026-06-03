import React, { useMemo } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Pipe from './Pipe';
import { COLORS, LEVELS } from './constants';

const PAD = 12;
const GAP = 4;

function GameBoard({
  grid,
  gridSize,
  flowing,
  startPos,
  endPos,
  moves,
  levelIndex,
  maxUnlockedLevel,
  onCellTap,
  onPrevLevel,
  onNextLevel,
  isWon,
}) {
  const { width, height } = useWindowDimensions();
  const { boardPadding, cellGap, cellSize } = useMemo(() => {
    const compact = gridSize >= 9;
    const boardPadding = compact ? 8 : PAD;
    const cellGap = compact ? 2 : GAP;
    const boardLimit = Math.max(240, Math.min(width - 24, height - 250));
    const cellSize = Math.floor(
      (boardLimit - boardPadding * 2 - cellGap * (gridSize - 1)) / gridSize
    );
    return { boardPadding, cellGap, cellSize };
  }, [gridSize, height, width]);

  const level = LEVELS[levelIndex];
  const hasWater = flowing.size > 0;

  return (
    <View style={st.wrapper}>
      {/* 信息栏 */}
      <View style={st.info}>
        <Text style={st.levelLabel}>
          {level.label} {level.desc}
        </Text>
        <Text style={[st.status, hasWater && st.statusFlow]}>
          {isWon
            ? '✓ 水管已连通！'
            : hasWater
              ? '水流正在流动...'
              : '点击旋转水管，连通 S → E'}
        </Text>
        <Text style={st.moves}>步数 {moves}</Text>
      </View>

      {/* 游戏面板 */}
      <View style={[st.board, { padding: boardPadding }]}>
        {Array.from({ length: gridSize }, (_, r) => (
          <View key={r} style={st.row}>
            {Array.from({ length: gridSize }, (_, c) => {
              const cell = grid[r][c];
              const key = `${r},${c}`;
              const isStart = r === startPos[0] && c === startPos[1];
              const isEnd = r === endPos[0] && c === endPos[1];
              const isFlowing = flowing.has(key);

              return (
                <TouchableOpacity
                  key={key}
                  style={[
                    st.cell,
                    {
                      width: cellSize,
                      height: cellSize,
                      marginLeft: c === 0 ? 0 : cellGap,
                      marginTop: r === 0 ? 0 : cellGap,
                    },
                    isStart && st.cellStart,
                    isEnd && st.cellEnd,
                    isFlowing && st.cellFlowing,
                  ]}
                  onPress={() => onCellTap(r, c)}
                  activeOpacity={0.7}
                >
                  <Pipe
                    base={cell.base}
                    rotation={cell.rotation}
                    cellSize={cellSize}
                    isFlowing={isFlowing}
                    isStart={isStart}
                    isEnd={isEnd}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {/* 关卡导航 */}
      <View style={st.levelNav}>
        <TouchableOpacity
          style={[st.levelBtn, levelIndex === 0 && st.levelBtnDisabled]}
          onPress={onPrevLevel}
          disabled={levelIndex === 0}
        >
          <Text style={st.levelBtnText}>◀ 上一关</Text>
        </TouchableOpacity>

        <Text style={st.levelIndicator}>
          关卡 {levelIndex + 1}/{LEVELS.length}
        </Text>

        <TouchableOpacity
          style={[
            st.levelBtn,
            levelIndex >= maxUnlockedLevel && st.levelBtnLocked,
          ]}
          onPress={onNextLevel}
          disabled={levelIndex >= maxUnlockedLevel}
        >
          <Text style={st.levelBtnText}>
            {levelIndex >= maxUnlockedLevel ? '🔒 未解锁' : '下一关 ▶'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  info: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  levelLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.title,
    marginBottom: 4,
  },
  status: {
    fontSize: 15,
    fontWeight: '600',
    color: '#d7def6',
    marginBottom: 2,
  },
  statusFlow: {
    color: COLORS.pipeWater,
  },
  moves: {
    fontSize: 14,
    color: '#8b9abe',
  },
  board: {
    alignSelf: 'center',
    padding: PAD,
    backgroundColor: COLORS.board,
    borderRadius: 12,
    marginTop: 4,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    backgroundColor: COLORS.cell,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.cellBorder,
  },
  cellStart: {
    backgroundColor: COLORS.startBg,
    borderColor: COLORS.startBorder,
    borderWidth: 2,
  },
  cellEnd: {
    backgroundColor: COLORS.endBg,
    borderColor: COLORS.endBorder,
    borderWidth: 2,
  },
  cellFlowing: {
    backgroundColor: COLORS.pipeWaterBg,
    borderColor: COLORS.pipeWaterBorder,
  },
  levelNav: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
    gap: 12,
  },
  levelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: COLORS.btn,
    borderRadius: 20,
  },
  levelBtnDisabled: {
    backgroundColor: 'rgba(139, 154, 190, 0.3)',
  },
  levelBtnLocked: {
    backgroundColor: 'rgba(139, 154, 190, 0.2)',
  },
  levelBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  levelIndicator: {
    fontSize: 14,
    color: '#d7def6',
    fontWeight: '600',
  },
});

export default React.memo(GameBoard);
