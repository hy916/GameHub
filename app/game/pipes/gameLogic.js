import { PIPE_BASES } from './constants';

// 获取旋转后的连接状态 [上, 右, 下, 左]
export function getConnections(base, rotation) {
  const baseConns = PIPE_BASES[base]?.baseConnections || [0, 0, 0, 0];
  const r = rotation % 4;
  return [...baseConns.slice(4 - r), ...baseConns.slice(0, 4 - r)];
}
