/**
 * game/collision.js
 * ------------------------------------------------------------
 * 碰撞检测集中放在这里。
 *
 * 这样以后你想调碰撞手感，不需要去主循环里翻代码。
 */
import {
  COIN_CONFIG,
  OBSTACLE_CONFIG,
  PLAYER_GROUND_Y,
  PLAYER_STATE,
} from "./constants";

/**
 * 检测玩家是否撞到障碍物。
 *
 * 这里使用简化版 AABB 思路：
 * - X 方向：判断是否在同一车道附近
 * - Z 方向：判断前后距离是否重叠
 * - Y 方向：根据障碍类型判断是否跳过或滑过
 */
export function checkObstacleCollision({ obstacle, player, playerState }) {
  const type = obstacle.userData.type;
  const config = OBSTACLE_CONFIG[type];

  const hitX = Math.abs(obstacle.position.x - player.position.x) < config.hitWidth;
  const hitZ = Math.abs(obstacle.position.z - player.position.z) < 0.9 + config.depth / 2;

  /** 如果 X 或 Z 没碰到，就一定没撞。 */
  if (!hitX || !hitZ) return false;

  /** 高处障碍：必须滑铲。 */
  if (config.requires === "slide") {
    return playerState !== PLAYER_STATE.SLIDING;
  }

  /** 地面障碍：必须跳起来，且高度要足够。 */
  if (config.requires === "jump") {
    return player.position.y < 1.05;
  }

  /** 长障碍：不能跳也不能滑，只能换道。 */
  return true;
}

/**
 * 检测金币是否被玩家吃到。
 *
 * 当前规则保持和原始代码一致：
 * 玩家跳起来时不能吃金币，只有贴近地面时才可以吃。
 */
export function checkCoinCollect({ coin, player, playerState }) {
  if (!coin.visible) return false;

  const collectX = Math.abs(coin.position.x - player.position.x) < COIN_CONFIG.collectX;
  const collectZ = Math.abs(coin.position.z - player.position.z) < COIN_CONFIG.collectZ;
  const playerIsOnGround =
    player.position.y < PLAYER_GROUND_Y + 0.25 &&
    playerState !== PLAYER_STATE.JUMPING;

  return collectX && collectZ && playerIsOnGround;
}
