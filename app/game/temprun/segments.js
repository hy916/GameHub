/**
 * game/segments.js
 * ------------------------------------------------------------
 * 地图段逻辑。
 *
 * 一个 segment 代表前方的一组内容：
 * - 1 个障碍物
 * - 0 到 COIN_COUNT 个金币
 *
 * segment 会不断从玩家身后回收到远处，实现无限地图。
 */
import {
  COIN_COUNT,
  COIN_CONFIG,
  COIN_PROBABILITY,
  COIN_SPACING,
  LANES,
  SEGMENT_GAP,
} from "./constants";
import { createCoinPool, createObstaclePoolMesh, setObstacleType } from "./factory";
import { randomLane, randomObstacleType } from "./random";

/**
 * 初始化所有地图段。
 *
 * count 一般来自 SEGMENT_COUNT。
 */
export function createSegments({ scene, textures, count }) {
  return Array.from({ length: count }, (_, index) => {
    const obstacle = createObstaclePoolMesh(textures);
    const coins = createCoinPool(textures.coin);

    /** 添加到场景一次，后续只移动位置和切换显示状态。 */
    scene.add(obstacle);
    coins.forEach((coin) => scene.add(coin));

    const segment = {
      z: -35 - index * SEGMENT_GAP,
      obstacle,
      coins,
      obstacleLane: 1,
      obstacleType: "long",
    };

    setupSegment(segment, segment.z);
    return segment;
  });
}

/**
 * 配置一个地图段。
 *
 * 这个函数会被两种情况调用：
 * 1. 游戏初始化
 * 2. 地图段经过玩家后，被回收到远处
 */
export function setupSegment(segment, z) {
  const obstacleLane = Math.floor(Math.random() * 3);
  const obstacleType = randomObstacleType();

  segment.z = z;
  segment.obstacleLane = obstacleLane;
  segment.obstacleType = obstacleType;

  /** 切换障碍物类型，并放到随机车道。 */
  setObstacleType(segment.obstacle, obstacleType);
  segment.obstacle.position.set(LANES[obstacleLane], 0, z);
  segment.obstacle.userData.lane = obstacleLane;

  /** 先隐藏全部金币，避免上一轮残留。 */
  segment.coins.forEach((coin) => {
    coin.visible = false;
  });

  /** 不是每个地图段都生成金币。 */
  if (Math.random() >= COIN_PROBABILITY) return;

  /** 金币生成在非障碍物车道，减少必死局。 */
  const coinLane = randomLane(obstacleLane);

  for (let i = 0; i < COIN_COUNT; i++) {
    const coin = segment.coins[i];
    coin.visible = true;
    coin.position.set(LANES[coinLane], COIN_CONFIG.y, z - 8 - i * COIN_SPACING);
    coin.userData.lane = coinLane;
  }
}

/**
 * 回收地图段。
 *
 * 找到当前所有 segment 中最远的 z，
 * 然后把这个 segment 放到最远处的后面。
 */
export function recycleSegment(segment, segments) {
  let farthestZ = -35;

  segments.forEach((item) => {
    if (item.z < farthestZ) farthestZ = item.z;
  });

  setupSegment(segment, farthestZ - SEGMENT_GAP);
}
