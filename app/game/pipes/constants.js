// 方向常量：[上, 右, 下, 左]
export const DR = [-1, 0, 1, 0];
export const DC = [0, 1, 0, -1];
export const OPPOSITE = [2, 3, 0, 1];

// 管道基础类型定义
// baseConnections: [上, 右, 下, 左] 旋转0时的开口方向
export const PIPE_BASES = {
  STRAIGHT: {
    baseConnections: [0, 1, 0, 1], // 水平直达（左右连通）
    label: '直管',
  },
  CORNER: {
    baseConnections: [1, 1, 0, 0], // 右上弯管
    label: '弯管',
  },
  T_JUNCTION: {
    baseConnections: [0, 1, 1, 1], // 三通（右、下、左，缺口在上）
    label: '三通',
  },
  CROSS: {
    baseConnections: [1, 1, 1, 1], // 四通
    label: '十字',
  },
  START: {
    baseConnections: [0, 1, 0, 0], // 起点（水向右流出）
    label: '起点',
  },
  END: {
    baseConnections: [0, 0, 0, 1], // 终点（水从左流入）
    label: '终点',
  },
  DEAD_END: {
    baseConnections: [0, 0, 0, 1], // 堵头（单一连接）
    label: '堵头',
  },
};

// 生成管道SVG路径（基于cellSize的坐标空间）
export function generatePipePath(baseType, cellSize) {
  const c = cellSize;
  const h = c / 2;
  const inset = c * 0.08;

  switch (baseType) {
    case 'STRAIGHT':
      return `M ${inset},${h} L ${c - inset},${h}`;
    case 'CORNER':
      return `M ${h},${inset} L ${h},${h} L ${c - inset},${h}`;
    case 'T_JUNCTION':
      return `M ${inset},${h} L ${c - inset},${h} M ${h},${h} L ${h},${c - inset}`;
    case 'CROSS':
      return `M ${inset},${h} L ${c - inset},${h} M ${h},${inset} L ${h},${c - inset}`;
    case 'START':
      return `M ${h},${h} L ${c - inset},${h}`;
    case 'END':
      return `M ${inset},${h} L ${h},${h}`;
    case 'DEAD_END':
      return `M ${inset},${h} L ${h},${h}`;
    default:
      return '';
  }
}

// 颜色常量
export const COLORS = {
  bg: '#050611',
  board: 'rgba(13, 15, 33, 0.92)',
  title: '#fff',
  btn: '#a855f7',
  back: '#39e7ff',
  cell: 'rgba(17, 18, 42, 0.94)',
  cellBorder: 'rgba(139, 154, 190, 0.5)',
  pipeNormal: '#8b9abe',
  pipeWater: '#39e7ff',
  pipeWaterBg: 'rgba(57, 231, 255, 0.12)',
  pipeWaterBorder: 'rgba(57, 231, 255, 0.5)',
  startBg: 'rgba(34, 197, 94, 0.2)',
  startBorder: 'rgba(34, 197, 94, 0.7)',
  endBg: 'rgba(255, 100, 122, 0.2)',
  endBorder: 'rgba(255, 100, 122, 0.7)',
};

// 关卡定义
export const LEVELS = [
  { id: 1, size: 4, label: '入门', desc: '4×4 小试牛刀' },
  { id: 2, size: 5, label: '简单', desc: '5×5 初显身手' },
  { id: 3, size: 6, label: '中等', desc: '6×6 渐入佳境' },
  { id: 4, size: 7, label: '困难', desc: '7×7 高手过招' },
  { id: 5, size: 8, label: '专家', desc: '8×8 纵横交错' },
  { id: 6, size: 9, label: '大师', desc: '9×9 步步为营' },
  { id: 7, size: 10, label: '极限', desc: '10×10 终极考验' },
];
