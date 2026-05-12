import React, { useMemo } from 'react';
import Svg, { Path, Circle } from 'react-native-svg';
import { generatePipePath, COLORS } from './constants';

function Pipe({ base, rotation, cellSize, isFlowing, isStart, isEnd }) {
  const center = cellSize / 2;
  const strokeWidth = cellSize * 0.14;
  const strokeColor = isFlowing ? COLORS.pipeWater : COLORS.pipeNormal;

  const basePath = useMemo(
    () => generatePipePath(base, cellSize),
    [base, cellSize]
  );

  return (
    <Svg
      width={cellSize}
      height={cellSize}
      viewBox={`0 0 ${cellSize} ${cellSize}`}
    >
      {/* 管道主体 */}
      <Path
        d={basePath}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        transform={`rotate(${rotation * 90}, ${center}, ${center})`}
      />
      {/* 起点标记：实心圆 */}
      {isStart && (
        <Circle
          cx={center}
          cy={center}
          r={cellSize * 0.16}
          fill={COLORS.startBorder}
        />
      )}
      {/* 终点标记：空心圆环 */}
      {isEnd && (
        <Circle
          cx={center}
          cy={center}
          r={cellSize * 0.18}
          stroke={COLORS.endBorder}
          strokeWidth={cellSize * 0.06}
          fill="none"
        />
      )}
    </Svg>
  );
}

export default React.memo(Pipe);
