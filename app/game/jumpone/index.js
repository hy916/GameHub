import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 素材
 * ============================================================
 */
const backImg = require("./assets/back.png");
const cloudImg = require("./assets/clouds.png");
const plateImg = require("./assets/plates.png");
const playerImg = require("./assets/players.png");
const buttonImg = require("./assets/buttons.png");
const itemImg = require("./assets/items.png");
const iconImg = require("./assets/icons.png");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 源码声明：
 * cloud  : 64 x 32
 * plate  : 64 x 40
 * player : 36 x 64
 * button : 80 x 40
 * item   : 24 x 24
 * icon   : 20 x 20
 *
 * 注意：
 * Phaser 的 spritesheet 只传“单帧宽高”，然后它会根据真实图片宽度
 * 自动计算每一行有多少帧。
 *
 * 所以 RN 版不能硬编码横排/竖排，否则你的素材如果和猜测不一致，
 * 左上角 icon、云朵、平台小心心都会错位。
 */
const GAME_CONFIG = {
  W: 360, // 游戏舞台宽度，对应原版 360
  H: 600, // 游戏舞台高度，对应原版 600

  STAGE_PADDING_X: 18, // 舞台横向适配屏幕时预留的边距
  STAGE_PADDING_Y: 112, // 舞台纵向适配屏幕时预留的顶部/底部空间

  INITIAL_LAST_X: 40, // 初始当前平台相对中心点的横向偏移
  INITIAL_LAST_Y: 20, // 初始当前平台相对中心点的纵向偏移
  INITIAL_LAST_D: 1, // 初始跳跃方向，1 向右，-1 向左

  INITIAL_LIVES: 3, // 初始生命数量
  INITIAL_AIM: 100, // 初始瞄准器数量

  POWER_PER_SECOND: 1000 / 16, // 蓄力增长速度，原版按住时间 / 16
  MAX_POWER: 250, // 最大蓄力值

  COMPRESS_LIMIT: 0.3, // 蓄力时角色最大压缩比例
  COMPRESS_FULL_POWER: 100, // 达到最大压缩效果所需的蓄力值

  JUMP_TIME: 0.3, // 跳跃动画时长，单位秒
  JUMP_BODY_START_Y: -40, // 起跳瞬间角色身体向上的初始偏移
  JUMP_BODY_TOP_Y: -80, // 跳跃最高点角色身体向上的偏移
  JUMP_BODY_SIDE_X: 20, // 跳跃过程中角色身体横向摆动距离
  JUMP_START_ANGLE: 150, // 起跳时角色旋转角度
  JUMP_MID_ANGLE: 90, // 跳跃中段角色旋转角度

  FALL_TIME: 0.5, // 掉落动画时长，单位秒
  FALL_DISTANCE: 100, // 掉落时角色向下移动距离
  RESPAWN_TIME: 0.2, // 复活动画时长，单位秒

  NEW_RANGE_MIN: 10, // 新平台随机距离最小值
  NEW_RANGE_MAX: 50, // 新平台随机距离最大值
  SHIFT_TIME: 0.3, // 平台整体平移动画时长，单位秒

  ITEM_CHANCE: 4 / 11, // 平台生成道具概率，原版约 4/11
  ITEM_FPS: 5, // 道具雪碧动画播放帧率

  EFFECT_TIME: 0.8, // 完美命中光圈动画时长，单位秒
  EFFECT_Y_OFFSET: 0, // 完美命中光圈 Y 偏移，想让光圈更靠下可改大

  FLOAT_TEXT_TIME: 0.8, // 加分飘字动画时长，单位秒

  CLOUD_COUNT: 4, // 云朵数量
  CLOUD_Y_STEP: 50, // 多朵云之间的纵向间距
  CLOUD_SPEEDS: [28, 33, 40], // 每朵云的横向移动速度
  CLOUD_ALPHAS: [0.6, 0.6, 0.6], // 每朵云的透明度

  STORAGE_BEST: "jumponeBestScore", // 最高分本地存储 key
  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励配置

  MAX_DT: 1 / 30, // 单帧最大时间间隔，防止切后台后动画瞬移
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;
const STORAGE_BEST = GAME_CONFIG.STORAGE_BEST;

/**
 * ============================================================
 * 单帧尺寸
 * ============================================================
 */
const FRAMES = {
  cloud: { w: 64, h: 32 },
  plate: { w: 64, h: 40 },
  player: { w: 36, h: 64 },
  button: { w: 80, h: 40 },
  item: { w: 24, h: 24 },
  icon: { w: 20, h: 20 },
};

/**
 * 原版 pArr：各种平台类型对应的命中宽度。
 */
const PLATE_HIT_WIDTHS = [17, 15, 12, 10, 15, 13, 8, 17];

/**
 * ============================================================
 * 动态读取素材真实尺寸
 * ============================================================
 *
 * 这是这版的关键修复：
 * Image.resolveAssetSource(require(...)) 可以在运行时得到本地图片真实宽高。
 * 然后按 Phaser 的规则：
 *
 * columns = floor(sheetWidth / frameWidth)
 * frameX  = (index % columns) * frameWidth
 * frameY  = floor(index / columns) * frameHeight
 *
 * 这样：
 * - icons.png 是横排 40x20 时，frame1 = x20,y0
 * - icons.png 是竖排 20x40 时，frame1 = x0,y20
 * - items.png 横排/竖排也都能自动适配
 * - clouds.png 横排/竖排也都能自动适配
 */
function getAssetSize(source, fallback) {
  const resolved = Image.resolveAssetSource(source);

  return {
    w: resolved?.width || fallback.w,
    h: resolved?.height || fallback.h,
  };
}

const SHEETS = {
  cloud: getAssetSize(cloudImg, { w: 64 * 3, h: 32 }),
  plate: getAssetSize(plateImg, { w: 64 * 4, h: 40 * 2 }),
  player: getAssetSize(playerImg, { w: 36 * 3, h: 64 }),
  button: getAssetSize(buttonImg, { w: 80, h: 40 * 8 }),
  item: getAssetSize(itemImg, { w: 24 * 6, h: 24 }),
  icon: getAssetSize(iconImg, { w: 20 * 2, h: 20 }),
};

function frameByIndex(sheetKey, index) {
  const sheet = SHEETS[sheetKey];
  const frame = FRAMES[sheetKey];

  const columns = Math.max(1, Math.floor(sheet.w / frame.w));
  const x = (index % columns) * frame.w;
  const y = Math.floor(index / columns) * frame.h;

  return {
    x,
    y,
    w: frame.w,
    h: frame.h,
  };
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function randSign() {
  return Math.random() < 0.5 ? -1 : 1;
}

function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t);
}

function easeInQuad(t) {
  return t * t;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * ============================================================
 * 通用动态雪碧图组件
 * ============================================================
 *
 * sheetKey:
 * - cloud
 * - plate
 * - button
 * - item
 * - icon
 *
 * frameIndex:
 * 按 Phaser frame index 传入即可。
 */
function SpriteIndex({
  source,
  sheetKey,
  frameIndex,
  scale,
  style,
  opacity = 1,
}) {
  const sheet = SHEETS[sheetKey];
  const frame = frameByIndex(sheetKey, frameIndex);

  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: frame.w * scale,
          height: frame.h * scale,
          overflow: "hidden",
          opacity,
        },
        style,
      ]}
    >
      <Image
        pointerEvents="none"
        source={source}
        resizeMode="stretch"
        style={{
          position: "absolute",
          left: -frame.x * scale,
          top: -frame.y * scale,
          width: sheet.w * scale,
          height: sheet.h * scale,
        }}
      />
    </View>
  );
}

/**
 * ============================================================
 * 玩家雪碧组件
 * ============================================================
 *
 * 原 Phaser：
 * player.b.anchor.set(0.5, 0.875)
 *
 * 蓄力时是整体 scale.y 压缩，而不是裁剪高度。
 */
function PlayerSprite({ player, playerStyle, scale }) {
  const sheet = SHEETS.player;
  const frame = frameByIndex("player", playerStyle);

  const visualW = frame.w * scale;
  const visualH = frame.h * player.scaleY * scale;

  const left = (player.x + player.bodyX - frame.w * 0.5) * scale;
  const top =
    (player.y + player.bodyY - frame.h * 0.875 * player.scaleY) * scale;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.playerWrap,
        {
          left,
          top,
          width: visualW,
          height: visualH,
          opacity: player.alpha,
          transform: [
            {
              rotate: `${player.groupAngle + player.bodyAngle}deg`,
            },
          ],
        },
      ]}
    >
      <Image
        pointerEvents="none"
        source={playerImg}
        resizeMode="stretch"
        style={{
          position: "absolute",
          left: -frame.x * scale,
          top: -frame.y * player.scaleY * scale,
          width: sheet.w * scale,
          height: sheet.h * player.scaleY * scale,
        }}
      />
    </View>
  );
}

function itemFrameIndex(itemId, time) {
  /**
   * 原 Phaser：
   * item_1 = [0, 1, 2, 1]
   * item_2 = [3, 4, 5, 4]
   */
  const seq = itemId === 1 ? [0, 1, 2, 1] : [3, 4, 5, 4];
  return seq[Math.floor(time * GAME_CONFIG.ITEM_FPS) % seq.length];
}

function makeClouds() {
  return Array.from({ length: GAME_CONFIG.CLOUD_COUNT }, (_, i) => ({
    x: rand(20, W - 20),
    y: H - 250 + GAME_CONFIG.CLOUD_Y_STEP * i,
    frame: randInt(0, 2),
    scale: 1 + 0.5 * i,
    speed: GAME_CONFIG.CLOUD_SPEEDS[i] || 24,
    alpha: GAME_CONFIG.CLOUD_ALPHAS[i] ?? 0.3,
  }));
}

function makeGame(best = 0, playerStyle = 0) {
  const lastX = GAME_CONFIG.INITIAL_LAST_X;
  const lastY = GAME_CONFIG.INITIAL_LAST_Y;
  const lastD = GAME_CONFIG.INITIAL_LAST_D;

  const current = {
    x: W / 2 - lastX,
    y: H / 2 + lastY,
    type: 0,
    item: 0,
  };

  const next = {
    x: W / 2 + lastX,
    y: H / 2 - lastY,
    type: 0,
    item: 0,
  };

  return {
    best,
    playerStyle,

    score: 0,
    bonus: 0,
    lives: GAME_CONFIG.INITIAL_LIVES,
    aim: GAME_CONFIG.INITIAL_AIM,

    lastX,
    lastY,
    lastD,
    lastP: 0,

    holding: false,
    holdTime: 0,
    power: 0,

    moving: false,
    over: false,

    current,
    next,

    player: {
      x: current.x,
      y: current.y,
      bodyX: 0,
      bodyY: 0,
      bodyAngle: 0,
      groupAngle: 0,
      scaleY: 1,
      alpha: 1,
    },

    effect: {
      visible: false,
      x: 0,
      y: 0,
      alpha: 0,
      scale: 0.5,
      t: 0,
    },

    floatText: null,

    jump: null,
    fall: null,
    respawn: null,
    shift: null,

    clouds: makeClouds(),

    time: 0,
  };
}

function makeNextPlateWithOriginalFormula(game) {
  const newRange = randInt(
    GAME_CONFIG.NEW_RANGE_MIN,
    GAME_CONFIG.NEW_RANGE_MAX,
  );
  const newD = randSign();
  const newX = newD * newRange * 2;
  const newY = newRange;
  const newType = randInt(0, 7);

  const item =
    Math.random() < GAME_CONFIG.ITEM_CHANCE ? (Math.random() < 0.5 ? 1 : 2) : 0;

  const spawnPlate = {
    x: W / 2 + game.lastX + newX * 2,
    y: H / 2 - game.lastY - newY * 2,
    type: newType,
    item,
  };

  return {
    newD,
    newX,
    newY,
    newType,
    spawnPlate,
  };
}

function makeSnapshot(game) {
  return {
    best: game.best,
    playerStyle: game.playerStyle,

    score: game.score,
    bonus: game.bonus,
    lives: game.lives,
    aim: game.aim,

    holding: game.holding,
    power: game.power,
    moving: game.moving,
    over: game.over,

    lastX: game.lastX,
    lastY: game.lastY,
    lastD: game.lastD,
    lastP: game.lastP,

    current: { ...game.current },
    next: { ...game.next },

    player: { ...game.player },
    effect: { ...game.effect },
    floatText: game.floatText ? { ...game.floatText } : null,

    jump: game.jump ? { ...game.jump } : null,
    fall: game.fall ? { ...game.fall } : null,
    respawn: game.respawn ? { ...game.respawn } : null,
    shift: game.shift ? { ...game.shift } : null,

    clouds: game.clouds.map((cloud) => ({ ...cloud })),

    time: game.time,
  };
}

export default function JumpOneGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;
  const isTabletLayout = Math.min(viewWidth, viewHeight) >= 600;

  /**
   * 手机专用适配：
   * - 平板保持原来的缩放逻辑不动。
   * - 手机保留顶部导航栏。
   * - 手机游戏区域按 GameHeader 下面真实可用区域等比最大化显示。
   */
  const [phonePlayArea, setPhonePlayArea] = useState({
    width: viewWidth,
    height: Math.max(320, viewHeight - 88),
  });

  const [best, setBest] = useState(0);
  const playerStyleRef = useRef(0);

  const gameRef = useRef(makeGame(0, 0));
  const [game, setGame] = useState(() => makeSnapshot(gameRef.current));

  const [rewardGiven, setRewardGiven] = useState(false);

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);

  const tabletScale = Math.max(
    0.1,
    Math.min(
      Math.max(220, viewWidth - GAME_CONFIG.STAGE_PADDING_X) / W,
      Math.max(320, viewHeight - GAME_CONFIG.STAGE_PADDING_Y) / H,
    ),
  );

  const phoneScale = Math.max(
    0.1,
    Math.min(
      Math.max(220, phonePlayArea.width) / W,
      Math.max(320, phonePlayArea.height) / H,
    ),
  );

  // 平板保持原逻辑；手机只改为“导航栏下方等比最大化”。
  const scale = isTabletLayout ? tabletScale : phoneScale;

  const commit = useCallback(() => {
    setGame(makeSnapshot(gameRef.current));
  }, []);

  const finishGame = useCallback(() => {
    const g = gameRef.current;

    if (g.over) return;

    g.over = true;
    g.moving = true;
    g.best = Math.max(g.best, g.score);

    if (g.best > best) {
      setBest(g.best);
      AsyncStorage.setItem(STORAGE_BEST, String(g.best)).catch(() => {});
    }

    if (!rewardGivenRef.current) {
      rewardGivenRef.current = true;
      setRewardGiven(true);
      addGameReward(GAME_CONFIG.REWARD).catch(() => {});
    }

    commit();
  }, [best, commit]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame(best, playerStyleRef.current);
    commit();
  }, [best, commit]);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_BEST)
      .then((value) => {
        if (!mounted) return;

        const nextBest = Number(value) || 0;
        setBest(nextBest);

        gameRef.current.best = nextBest;
        commit();
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [commit]);

  const startNewPlateTransition = useCallback(() => {
    const g = gameRef.current;

    const oldLastX = g.lastX;
    const oldLastY = g.lastY;

    const info = makeNextPlateWithOriginalFormula(g);

    const moveDx = -oldLastX - info.newX;
    const moveDy = oldLastY + info.newY;

    const landedPlateStart = { ...g.next };
    const newPlateStart = { ...info.spawnPlate };

    g.shift = {
      t: 0,
      duration: GAME_CONFIG.SHIFT_TIME,

      landedPlateStart,
      newPlateStart,
      playerStart: { x: g.player.x, y: g.player.y },

      /**
       * 原 Phaser 里 effect 属于 group，
       * group.forEachAlive(this._tween) 时会跟着平台一起移动。
       *
       * RN 版必须保存光圈起点并在 shift 中同步移动，
       * 否则光圈会留在旧屏幕坐标，看起来像显示在角色头顶。
       */
      effectStart: g.effect.visible ? { x: g.effect.x, y: g.effect.y } : null,

      moveDx,
      moveDy,

      newX: info.newX,
      newY: info.newY,
      newD: info.newD,
      newType: info.newType,
    };

    g.current = { ...landedPlateStart };
    g.next = { ...newPlateStart };
    g.lastP = info.newType;
  }, []);

  const checkScore = useCallback(() => {
    const g = gameRef.current;

    if (g.aim > 0) {
      g.aim -= 1;
    }

    const hitWidth = PLATE_HIT_WIDTHS[g.lastP] || 14;
    const diff = Math.abs(g.player.x - g.next.x);

    if (diff <= hitWidth) {
      if (g.next.item === 1) {
        g.lives += 1;
      } else if (g.next.item === 2) {
        g.aim += 1;
      }

      let addScore = 1;

      if (diff <= 3) {
        g.bonus += 2;
        addScore = g.bonus;

        g.effect = {
          visible: true,
          x: g.next.x,
          y: g.next.y + GAME_CONFIG.EFFECT_Y_OFFSET,
          alpha: 1,
          scale: 0.5,
          t: 0,
        };
      } else {
        g.bonus = 0;
      }

      g.score += addScore;
      g.best = Math.max(g.best, g.score);

      if (g.best > best) {
        setBest(g.best);
      }

      g.floatText = {
        text: String(addScore),
        x: 0,
        y: -30,
        alpha: 1,
        t: 0,
      };

      return true;
    }

    return false;
  }, [best]);

  const startFall = useCallback(() => {
    const g = gameRef.current;

    const nearEdge =
      Math.abs(g.player.x - g.next.x) - (PLATE_HIT_WIDTHS[g.lastP] || 14) < 12;

    const tilt = nearEdge ? -g.lastD * 30 : 0;

    g.fall = {
      t: 0,
      duration: GAME_CONFIG.FALL_TIME,
      startY: g.player.y,
      tilt,
    };

    g.player.groupAngle = tilt;
  }, []);

  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;
      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;
      g.time += dt;

      if (!g.over) {
        g.clouds.forEach((cloud) => {
          cloud.x -= cloud.speed * dt;

          if (cloud.x < -150) {
            cloud.x = W + 50;
            cloud.frame = randInt(0, 2);
          }
        });

        if (g.holding && !g.moving) {
          g.power = Math.min(
            GAME_CONFIG.MAX_POWER,
            g.power + GAME_CONFIG.POWER_PER_SECOND * dt,
          );

          g.player.scaleY =
            1 -
            Math.min(
              GAME_CONFIG.COMPRESS_LIMIT,
              (GAME_CONFIG.COMPRESS_LIMIT * g.power) /
                GAME_CONFIG.COMPRESS_FULL_POWER,
            );
        }

        if (g.jump) {
          g.jump.t += dt / g.jump.duration;
          const t = Math.min(1, g.jump.t);

          g.player.x = lerp(g.jump.sx, g.jump.ex, t);
          g.player.y = lerp(g.jump.sy, g.jump.ey, t);

          if (t < 0.5) {
            const k = easeOutQuad(t / 0.5);

            g.player.bodyX = lerp(
              0,
              g.jump.dir * GAME_CONFIG.JUMP_BODY_SIDE_X,
              k,
            );

            g.player.bodyY = lerp(
              GAME_CONFIG.JUMP_BODY_START_Y,
              GAME_CONFIG.JUMP_BODY_TOP_Y,
              k,
            );

            g.player.bodyAngle = lerp(
              -g.jump.dir * GAME_CONFIG.JUMP_START_ANGLE,
              -g.jump.dir * GAME_CONFIG.JUMP_MID_ANGLE,
              k,
            );
          } else {
            const k = easeInQuad((t - 0.5) / 0.5);

            g.player.bodyX = lerp(
              g.jump.dir * GAME_CONFIG.JUMP_BODY_SIDE_X,
              0,
              k,
            );

            g.player.bodyY = lerp(GAME_CONFIG.JUMP_BODY_TOP_Y, 0, k);

            g.player.bodyAngle = lerp(
              -g.jump.dir * GAME_CONFIG.JUMP_MID_ANGLE,
              0,
              k,
            );
          }

          if (t >= 1) {
            g.jump = null;
            g.player.bodyX = 0;
            g.player.bodyY = 0;
            g.player.bodyAngle = 0;
            g.player.groupAngle = 0;

            const hit = checkScore();

            if (hit) {
              startNewPlateTransition();
            } else {
              startFall();
            }
          }
        }

        if (g.shift) {
          g.shift.t += dt / g.shift.duration;
          const t = Math.min(1, g.shift.t);

          const dx = g.shift.moveDx * t;
          const dy = g.shift.moveDy * t;

          g.current = {
            ...g.shift.landedPlateStart,
            x: g.shift.landedPlateStart.x + dx,
            y: g.shift.landedPlateStart.y + dy,
            item: 0,
          };

          g.next = {
            ...g.shift.newPlateStart,
            x: g.shift.newPlateStart.x + dx,
            y: g.shift.newPlateStart.y + dy,
          };

          g.player.x = g.shift.playerStart.x + dx;
          g.player.y = g.shift.playerStart.y + dy;

          /**
           * 完美命中光圈必须跟随平台组一起平移。
           * 原版 effect 是 group 里的成员，会被 _tween 一起移动。
           */
          if (g.effect.visible && g.shift.effectStart) {
            g.effect.x = g.shift.effectStart.x + dx;
            g.effect.y =
              g.shift.effectStart.y + dy + GAME_CONFIG.EFFECT_Y_OFFSET;
          }

          if (t >= 1) {
            g.lastX = g.shift.newX;
            g.lastY = g.shift.newY;
            g.lastD = g.shift.newD;
            g.lastP = g.shift.newType;

            g.current = {
              ...g.current,
              item: 0,
            };

            g.shift = null;
            g.moving = false;
          }
        }

        if (g.fall) {
          g.fall.t += dt / g.fall.duration;
          const t = Math.min(1, g.fall.t);

          g.player.y = g.fall.startY + GAME_CONFIG.FALL_DISTANCE * t;
          g.player.alpha = 1 - t;

          if (t >= 1) {
            g.fall = null;
            g.lives -= 1;
            g.bonus = 0;

            if (g.lives > 0) {
              g.player.x = g.current.x;
              g.player.y = g.current.y - 50;
              g.player.alpha = 0;
              g.player.groupAngle = 0;
              g.player.bodyX = 0;
              g.player.bodyY = 0;
              g.player.bodyAngle = 0;
              g.player.scaleY = 1;

              g.respawn = {
                t: 0,
                duration: GAME_CONFIG.RESPAWN_TIME,
                startY: g.current.y - 50,
                endY: g.current.y,
              };
            } else {
              finishGame();
            }
          }
        }

        if (g.respawn) {
          g.respawn.t += dt / g.respawn.duration;
          const t = Math.min(1, g.respawn.t);

          g.player.y = lerp(g.respawn.startY, g.respawn.endY, t);
          g.player.alpha = t;

          if (t >= 1) {
            g.respawn = null;
            g.moving = false;
          }
        }

        if (g.effect.visible) {
          g.effect.t += dt / GAME_CONFIG.EFFECT_TIME;
          const t = Math.min(1, g.effect.t);

          g.effect.scale = lerp(0.5, 3, easeOutQuad(t));
          g.effect.alpha = 1 - t;

          if (t >= 1) {
            g.effect.visible = false;
          }
        }

        if (g.floatText) {
          g.floatText.t += dt / GAME_CONFIG.FLOAT_TEXT_TIME;
          const t = Math.min(1, g.floatText.t);

          g.floatText.y = lerp(-30, -80, t);
          g.floatText.alpha = 1 - t;

          if (t >= 1) {
            g.floatText = null;
          }
        }
      }

      commit();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [checkScore, commit, finishGame, startFall, startNewPlateTransition]);

  const down = useCallback(() => {
    const g = gameRef.current;

    if (g.over || g.moving || g.holding) return;

    g.holding = true;
    g.holdTime = g.time;
    g.power = 0;
    g.player.scaleY = 1;
    commit();
  }, [commit]);

  const up = useCallback(() => {
    const g = gameRef.current;

    if (!g.holding || g.moving || g.over) return;

    g.holding = false;
    g.moving = true;
    g.player.scaleY = 1;

    const power = Math.min(
      Math.floor(((g.time - g.holdTime) * 1000) / 16),
      GAME_CONFIG.MAX_POWER,
    );

    g.power = power;

    const jumpX = W / 2 - g.lastX + g.lastD * power * 2;
    const jumpY = H / 2 + g.lastY - power;

    g.jump = {
      t: 0,
      duration: GAME_CONFIG.JUMP_TIME,
      sx: g.player.x,
      sy: g.player.y,
      ex: jumpX,
      ey: jumpY,
      dir: g.lastD,
    };

    g.player.bodyX = 0;
    g.player.bodyY = GAME_CONFIG.JUMP_BODY_START_Y;
    g.player.bodyAngle = -g.lastD * GAME_CONFIG.JUMP_START_ANGLE;

    commit();
  }, [commit]);

  /**
   * 原 plate anchor.set(0.5, 0.4)
   */
  const posPlate = useCallback(
    (plate) => ({
      left: (plate.x - FRAMES.plate.w * 0.5) * scale,
      top: (plate.y - FRAMES.plate.h * 0.4) * scale,
      width: FRAMES.plate.w * scale,
      height: FRAMES.plate.h * scale,
    }),
    [scale],
  );

  const aimX = W / 2 - game.lastX + game.lastD * game.power * 2;
  const aimY = H / 2 + game.lastY - game.power;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="跳一跳"
        onBack={() => router.back()}
        onRestart={restart}
      />

      <Pressable
        style={styles.center}
        onPressIn={down}
        onPressOut={up}
        onLayout={(event) => {
          if (isTabletLayout) return;

          const { width: layoutW, height: layoutH } = event.nativeEvent.layout;
          if (layoutW > 0 && layoutH > 0) {
            setPhonePlayArea((prev) =>
              Math.abs(prev.width - layoutW) > 0.5 ||
              Math.abs(prev.height - layoutH) > 0.5
                ? { width: layoutW, height: layoutH }
                : prev,
            );
          }
        }}
      >
        <View style={[styles.stage, { width: W * scale, height: H * scale }]}>
          <Image
            pointerEvents="none"
            source={backImg}
            style={styles.full}
            resizeMode="stretch"
          />

          {game.clouds.map((cloud, index) => (
            <SpriteIndex
              key={index}
              source={cloudImg}
              sheetKey="cloud"
              frameIndex={cloud.frame}
              scale={cloud.scale * scale}
              opacity={cloud.alpha}
              style={[
                styles.abs,
                {
                  left: cloud.x * scale,
                  top: cloud.y * scale,
                },
              ]}
            />
          ))}

          {[game.current, game.next].map((plate, i) => (
            <View
              pointerEvents="none"
              key={i}
              style={[styles.abs, posPlate(plate)]}
            >
              <SpriteIndex
                source={plateImg}
                sheetKey="plate"
                frameIndex={plate.type}
                scale={scale}
              />

              {plate.item ? (
                <SpriteIndex
                  source={itemImg}
                  sheetKey="item"
                  frameIndex={itemFrameIndex(plate.item, game.time)}
                  scale={scale}
                  style={[
                    styles.abs,
                    {
                      /**
                       * 原 item 是 plate 的 child：
                       * item.anchor.set(0.5, 0.9)
                       * item 坐标为 0,0。
                       *
                       * plate wrapper 内 Phaser 原点：
                       * x = 32, y = 16
                       *
                       * item top-left：
                       * x = 32 - 24 * 0.5 = 20
                       * y = 16 - 24 * 0.9 = -5.6
                       */
                      left: 20 * scale,
                      top: -5.6 * scale,
                    },
                  ]}
                />
              ) : null}
            </View>
          ))}

          {game.effect.visible ? (
            <SpriteIndex
              source={buttonImg}
              sheetKey="button"
              frameIndex={6}
              scale={game.effect.scale * scale}
              opacity={game.effect.alpha}
              style={[
                styles.abs,
                {
                  left:
                    (game.effect.x -
                      (FRAMES.button.w * game.effect.scale) / 2) *
                    scale,
                  top:
                    (game.effect.y -
                      (FRAMES.button.h * game.effect.scale) / 2) *
                    scale,
                },
              ]}
            />
          ) : null}

          {game.holding && game.aim > 0 ? (
            <SpriteIndex
              source={buttonImg}
              sheetKey="button"
              frameIndex={7}
              scale={0.5 * scale}
              style={[
                styles.abs,
                {
                  left: (aimX - FRAMES.button.w * 0.25) * scale,
                  top: (aimY - FRAMES.button.h * 0.25) * scale,
                },
              ]}
            />
          ) : null}

          <PlayerSprite
            player={game.player}
            playerStyle={game.playerStyle}
            scale={scale}
          />

          {game.floatText ? (
            <Text
              pointerEvents="none"
              style={[
                styles.floatText,
                {
                  left: (game.player.x - 25) * scale,
                  top: (game.player.y + game.floatText.y) * scale,
                  width: 50 * scale,
                  fontSize: 16 * scale,
                  opacity: game.floatText.alpha,
                },
              ]}
            >
              {game.floatText.text}
            </Text>
          ) : null}

          <Text
            pointerEvents="none"
            style={[
              styles.score,
              {
                top: 80 * scale,
                fontSize: 48 * scale,
              },
            ]}
          >
            {game.score}
          </Text>

          {/**
           * 左上角图标：
           * 原源码：
           * game.add.sprite(10,10,"icon",0)
           * game.add.sprite(75,10,"icon",1)
           *
           * 这里使用 SpriteIndex 自动根据 icons.png 真实宽高判断横排/竖排。
           */}
          <SpriteIndex
            source={iconImg}
            sheetKey="icon"
            frameIndex={0}
            scale={scale}
            style={[styles.abs, { left: 10 * scale, top: 10 * scale }]}
          />

          <SpriteIndex
            source={iconImg}
            sheetKey="icon"
            frameIndex={1}
            scale={scale}
            style={[styles.abs, { left: 75 * scale, top: 10 * scale }]}
          />

          <Text
            pointerEvents="none"
            style={[
              styles.itemText,
              {
                left: 35 * scale,
                top: 9 * scale,
                fontSize: 16 * scale,
              },
            ]}
          >
            {game.lives}
          </Text>

          <Text
            pointerEvents="none"
            style={[
              styles.itemText,
              {
                left: 100 * scale,
                top: 9 * scale,
                fontSize: 16 * scale,
              },
            ]}
          >
            {game.aim}
          </Text>
        </View>
      </Pressable>

      <GameResultOverlay
        visible={game.over}
        result="lose"
        title="落空了"
        subtitle="跳一跳"
        message="按住蓄力，松手起跳，精准落到下一块平台上。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "本局得分", value: game.score },
          { label: "最高得分", value: Math.max(best, game.best) },
          { label: "剩余生命", value: game.lives },
        ]}
        primaryLabel="再来一局"
        onPrimaryPress={restart}
        secondaryLabel="返回详情"
        onSecondaryPress={() => router.back()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#9edcf2",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
  },
  full: {
    position: "absolute",
    width: "100%",
    height: "100%",
  },
  abs: {
    position: "absolute",
  },
  playerWrap: {
    position: "absolute",
    overflow: "hidden",
    zIndex: 10,
  },
  score: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: "#999",
    fontWeight: "900",
    zIndex: 20,
  },
  itemText: {
    position: "absolute",
    color: "#999",
    fontWeight: "700",
    zIndex: 20,
  },
  floatText: {
    position: "absolute",
    color: "#fff",
    textAlign: "center",
    fontWeight: "700",
    zIndex: 25,
  },
});
