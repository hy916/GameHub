/**
 * game/constants.js
 * ------------------------------------------------------------
 * 这个文件专门放“调试参数 / 游戏常量”。
 *
 * 后续你想调整人物大小、障碍物大小、金币数量、速度、道路长度等，
 * 优先来这里改，不要直接去主循环里到处找数字。
 */

/**
 * 三条跑道的 X 坐标。
 *
 * -4：左道
 *  0：中道
 *  4：右道
 *
 * 想让跑道更宽：改成 [-5, 0, 5]
 * 想让跑道更窄：改成 [-3.5, 0, 3.5]
 */
export const LANES = [-4, 0, 4];

/** 地图段之间的前后距离。越大，障碍物间距越远，游戏越简单。 */
export const SEGMENT_GAP = 36;

/** 同时存在的障碍物地图段数量。数量越多，前方内容越长，但对象也越多。 */
export const SEGMENT_COUNT = 12;

/** 金币之间的距离。 */
export const COIN_SPACING = 3;

/** 每一列金币最多有多少个。 */
export const COIN_COUNT = 8;

/** 每个地图段生成金币的概率，0.3 = 30%。 */
export const COIN_PROBABILITY = 0.3;

/** 单段道路长度。 */
export const ROAD_LENGTH = 80;

/** 循环道路数量。 */
export const ROAD_COUNT = 6;

/** 树的数量。 */
export const TREE_COUNT = 12;

/** 树之间的前后距离。 */
export const TREE_GAP = 32;

/**
 * 人物站在地面时的 Y 坐标。
 * 数值越大，人物越高；数值越小，人物越低。
 */
export const PLAYER_GROUND_Y = 0.25;

/** 游戏初始速度。 */
export const BASE_SPEED = 0.35;

/** 游戏最大速度，防止越来越快到不可玩。 */
export const MAX_SPEED = 0.95;

/**
 * 玩家状态。
 * 使用状态机比多个 boolean 更安全，例如不容易出现“又跳又滑”的冲突状态。
 */
export const PLAYER_STATE = {
  RUNNING: "running",
  JUMPING: "jumping",
  SLIDING: "sliding",
  DEAD: "dead",
};

/**
 * 人物显示和动作参数。
 *
 * width / height：人物贴图平面的显示宽高。
 * laneSmooth：左右切道平滑系数，越大切道越快。
 * jumpVelocity：跳跃初速度，越大跳得越高。
 * gravity：重力，越大下落越快。
 * slideDuration：滑铲持续帧数，60fps 下 38 帧约 0.63 秒。
 * slideScaleY：滑铲时人物 Y 轴压缩比例。
 * slideY：滑铲时人物位置高度。
 */
export const PLAYER_CONFIG = {
  width: 1.6,
  height: 2.4,
  laneSmooth: 0.22,
  jumpVelocity: 0.32,
  gravity: 0.018,
  landingShakeStrength: 0.22,
  slideDuration: 38,
  slideScaleY: 0.45,
  slideY: -0.25,
};

/**
 * 障碍物参数。
 *
 * width / height：图片平面的显示大小。
 * y：障碍物高度。
 * depth：Z 方向碰撞长度，用于判断前后是否撞到。
 * hitWidth：X 方向碰撞宽度，用于判断是否在同一车道撞到。
 * requires：通过方式。
 *   dodge：必须换道
 *   slide：必须滑铲
 *   jump：必须跳跃
 */
export const OBSTACLE_CONFIG = {
  long: {
    width: 4.5,
    height: 2.8,
    y: -0.2,
    depth: 2.2,
    hitWidth: 1.25,
    requires: "dodge",
  },
  slide: {
    width: 4.5,
    height: 2,
    y: 1,
    depth: 1.8,
    hitWidth: 1.25,
    requires: "slide",
  },
  jump: {
    width: 2.8,
    height: 2.8,
    y: -0.4,
    depth: 1.6,
    hitWidth: 1.15,
    requires: "jump",
  },
};

/** 金币显示和拾取参数。 */
export const COIN_CONFIG = {
  radius: 0.45,
  depth: 0.12,
  segments: 24,
  y: 0.5,
  collectX: 1.2,
  collectZ: 1.2,
  collectScore: 100,
};

/** 镜头参数。 */
export const CAMERA_CONFIG = {
  fov: 50,
  maxFov: 64,

  y: 2.2,
  z: 3.0,

  lookY: 1,
  lookZ: -6,

  jumpY: 2.8,
  jumpZ: 4.0,

  slideY: 1.8,
  slideZ: 3.4,

  slideTilt: -0.04,

  followX: 0.14,
  followY: 0.12,
  followZ: 0.12,
};
