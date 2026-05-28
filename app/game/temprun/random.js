/**
 * game/random.js
 * ------------------------------------------------------------
 * 随机工具函数。
 */

/** 从数组里随机取一个元素。 */
export function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * 随机获取一条车道。
 *
 * excludeLane：可选，排除某条车道。
 * 例如金币不能和障碍物生成在同一条车道时，就传入障碍物车道。
 */
export function randomLane(excludeLane = null) {
  const available = [0, 1, 2].filter((lane) => lane !== excludeLane);
  return randomItem(available);
}

/**
 * 随机障碍物类型。
 *
 * 当前概率：
 * long  ：35%
 * slide ：30%
 * jump  ：35%
 */
export function randomObstacleType() {
  const r = Math.random();
  if (r < 0.35) return "long";
  if (r < 0.65) return "slide";
  return "jump";
}
