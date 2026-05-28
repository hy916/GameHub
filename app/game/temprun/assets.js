/**
 * game/assets.js
 * ------------------------------------------------------------
 * 图片资源统一管理。
 *
 * 如果你移动了 App.js 或 game 文件夹，最容易报错的地方就是这里的 require 路径。
 * 以后换人物、金币、树、障碍物图片，也只需要改这里。
 */
import { loadTextureAsync } from "expo-three";

/**
 * 图片路径配置。
 *
 * 说明：
 * 原始代码里图片是在 App.js 里 require("../../../assets/...")。
 * 现在这个文件在 game/assets.js，比 App.js 多了一层目录，
 * 所以默认路径多加了一个 ../。
 */
export const IMAGE_ASSETS = {
  coin: require("../../../assets/images/temprun/coin.png"),
  player: require("../../../assets/images/temprun/player.png"),
  trees: [
    require("../../../assets/images/temprun/tree_1.png"),
    require("../../../assets/images/temprun/tree_2.png"),
    require("../../../assets/images/temprun/tree_3.png"),
    require("../../../assets/images/temprun/tree_4.png"),
  ],
  obstacles: {
    long: require("../../../assets/images/temprun/obstacle_long.png"),
    slide: require("../../../assets/images/temprun/obstacle_slide.png"),
    jump: require("../../../assets/images/temprun/obstacle_jump.png"),
  },
};

/**
 * 加载单张图片贴图。
 *
 * flipY = true 是为了让图片在 Three.js 平面上方向正确。
 */
async function loadTexture(module) {
  const texture = await loadTextureAsync({ asset: module });
  texture.flipY = true;
  return texture;
}

/**
 * 一次性加载游戏需要的全部贴图。
 *
 * Promise.all 可以并行加载，避免一张一张等待。
 */
export async function loadGameTextures() {
  const [coin, player, long, slide, jump, ...trees] = await Promise.all([
    loadTexture(IMAGE_ASSETS.coin),
    loadTexture(IMAGE_ASSETS.player),
    loadTexture(IMAGE_ASSETS.obstacles.long),
    loadTexture(IMAGE_ASSETS.obstacles.slide),
    loadTexture(IMAGE_ASSETS.obstacles.jump),
    ...IMAGE_ASSETS.trees.map(loadTexture),
  ]);

  return {
    coin,
    player,
    trees,
    obstacles: { long, slide, jump },
  };
}
