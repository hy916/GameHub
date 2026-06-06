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
 *
 * 对应原 knifehit3/assets：
 * - target.png
 * - knife.png
 */
const targetImg = require("./assets/target.png");
const knifeImg = require("./assets/knife.png");

/**
 * ============================================================
 * 动态读取本地图片真实尺寸
 * ============================================================
 *
 * Phaser 版 this.add.sprite(...) 默认使用图片原始尺寸。
 * RN 版为了 1:1，不再手写 target.r / knife 宽高，
 * 而是通过 Image.resolveAssetSource() 读取真实素材宽高。
 */
function getAssetSize(source, fallback) {
  const resolved = Image.resolveAssetSource(source);

  return {
    w: resolved?.width || fallback.w,
    h: resolved?.height || fallback.h,
  };
}

const TARGET_SRC = getAssetSize(targetImg, { w: 300, h: 300 });
const KNIFE_SRC = getAssetSize(knifeImg, { w: 48, h: 178 });

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 源码 gameOptions：
 * rotationSpeed: 3
 * throwSpeed: 150
 * minAngle: 15
 * rotationVariation: 2
 * changeTime: 2000
 * maxRotationSpeed: 6
 */
const GAME_CONFIG = {
  W: 750, // 游戏舞台宽度，对应原版 750
  H: 1334, // 游戏舞台高度，对应原版 1334

  STAGE_PADDING_X: 18, // 舞台横向适配屏幕时预留边距
  STAGE_PADDING_Y: 116, // 舞台纵向适配屏幕时预留顶部/底部空间

  BG_COLOR: "#444444", // 原版 backgroundColor: 0x444444

  TARGET_X: 750 / 2, // 圆木中心 X，对应 game.config.width / 2
  TARGET_Y: 400, // 圆木中心 Y，对应 this.add.sprite(width/2, 400)

  KNIFE_START_X: 750 / 2, // 待发射飞刀初始 X
  KNIFE_START_Y: (1334 / 5) * 4, // 待发射飞刀初始 Y，对应 height / 5 * 4

  ROTATION_SPEED: 3, // 初始旋转速度，单位为“度/帧”，原版每帧 +3
  THROW_DURATION: 0.15, // 飞刀上升补间时间，原版 throwSpeed = 150ms
  MIN_ANGLE: 15, // 两把刀之间的最小角度，低于该值判定撞刀
  ROTATION_VARIATION: 2, // 每次变速的随机变化范围 [-2, 2]
  CHANGE_TIME: 2, // 每隔 2 秒改变一次目标旋转速度
  MAX_ROTATION_SPEED: 6, // 最大旋转速度绝对值

  FALL_DURATION: 0.6, // 撞刀后飞刀下落动画时间，原版 throwSpeed * 4 = 600ms
  FALL_ROTATION_RAD: 5, // 撞刀后飞刀旋转到 5 radians

  BASE_FPS: 60, // Phaser 原版按帧更新，这里用 dt * 60 做帧率换算
  MAX_DT: 1 / 30, // 单帧最大时间，防止切后台后瞬移

  SCORE_TOP: 80, // 分数顶部位置
  SCORE_FONT_SIZE: 88, // 分数字号

  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;

/**
 * Phaser.Math.Angle.ShortestBetween 的等价实现。
 *
 * 返回两个角度之间的最短差值，范围 [-180, 180]。
 */
function shortestBetween(a, b) {
  return ((a - b + 540) % 360) - 180;
}

function absShortestBetween(a, b) {
  return Math.abs(shortestBetween(a, b));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function randFloat(min, max) {
  return min + Math.random() * (max - min);
}

function randSign() {
  return Math.random() < 0.5 ? -1 : 1;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function normalizeAngle(angle) {
  return ((angle % 360) + 360) % 360;
}

function makeGame() {
  return {
    /**
     * 圆木当前角度。
     *
     * 对应 Phaser target.angle。
     */
    targetAngle: 0,

    /**
     * 当前旋转速度。
     *
     * 对应 this.currentRotationSpeed。
     */
    currentRotationSpeed: GAME_CONFIG.ROTATION_SPEED,

    /**
     * 即将插值到的旋转速度。
     *
     * 对应 this.newRotationSpeed。
     */
    newRotationSpeed: GAME_CONFIG.ROTATION_SPEED,

    /**
     * 变速计时器。
     */
    changeTimer: 0,

    /**
     * 原版 canThrow。
     */
    canThrow: true,

    /**
     * 已插在圆木上的刀。
     *
     * 注意：
     * impactAngle 只用于撞刀判定；
     * worldAngle 才是这把刀在世界中的显示角度。
     *
     * 原 Phaser 逻辑：
     * knife.impactAngle = target.angle
     * children[i].angle += currentRotationSpeed
     */
    knives: [],

    /**
     * 当前待发射飞刀。
     *
     * idle：停在底部
     * throwing：向上飞
     * falling：撞刀后向下掉
     */
    activeKnife: {
      state: "idle",
      x: GAME_CONFIG.KNIFE_START_X,
      y: GAME_CONFIG.KNIFE_START_Y,
      startY: GAME_CONFIG.KNIFE_START_Y,
      endY: GAME_CONFIG.TARGET_Y + TARGET_SRC.w / 2,
      t: 0,
      rotationRad: 0,
    },

    score: 0,
    over: false,
  };
}

function makeSnapshot(game) {
  return {
    targetAngle: game.targetAngle,
    currentRotationSpeed: game.currentRotationSpeed,
    newRotationSpeed: game.newRotationSpeed,
    changeTimer: game.changeTimer,
    canThrow: game.canThrow,
    knives: game.knives.map((knife) => ({ ...knife })),
    activeKnife: { ...game.activeKnife },
    score: game.score,
    over: game.over,
  };
}

export default function KnifeHit3Game() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;

  const scale = Math.max(
    0.1,
    Math.min(
      Math.max(220, viewWidth - GAME_CONFIG.STAGE_PADDING_X) / W,
      Math.max(320, viewHeight - GAME_CONFIG.STAGE_PADDING_Y) / H,
    ),
  );

  const gameRef = useRef(makeGame());
  const [snap, setSnap] = useState(() => makeSnapshot(gameRef.current));

  const [rewardGiven, setRewardGiven] = useState(false);

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);

  const commit = useCallback(() => {
    setSnap(makeSnapshot(gameRef.current));
  }, []);

  const finishAfterFall = useCallback(() => {
    const g = gameRef.current;

    if (g.over) return;

    g.over = true;

    if (!rewardGivenRef.current) {
      rewardGivenRef.current = true;
      setRewardGiven(true);
      addGameReward(REWARD).catch(() => {});
    }

    commit();
  }, [commit]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame();
    commit();
  }, [commit]);

  /**
   * 改变圆木旋转速度。
   *
   * 对应原版 changeSpeed()。
   */
  const changeSpeed = useCallback(() => {
    const g = gameRef.current;

    const sign = randSign();
    const variation = randFloat(
      -GAME_CONFIG.ROTATION_VARIATION,
      GAME_CONFIG.ROTATION_VARIATION,
    );

    g.newRotationSpeed = (g.currentRotationSpeed + variation) * sign;
    g.newRotationSpeed = clamp(
      g.newRotationSpeed,
      -GAME_CONFIG.MAX_ROTATION_SPEED,
      GAME_CONFIG.MAX_ROTATION_SPEED,
    );
  }, []);

  /**
   * 飞刀到达圆木后执行命中判定。
   *
   * 对应原版 tween.onComplete。
   */
  const completeThrow = useCallback(() => {
    const g = gameRef.current;

    const impactAngle = normalizeAngle(g.targetAngle);

    let legalHit = true;

    for (const knife of g.knives) {
      if (
        absShortestBetween(impactAngle, knife.impactAngle) <
        GAME_CONFIG.MIN_ANGLE
      ) {
        legalHit = false;
        break;
      }
    }

    if (legalHit) {
      /**
       * 合法命中：
       * - 允许再次投刀
       * - 新建一把插在圆木上的刀
       * - impactAngle 保存当前 target.angle
       * - worldAngle 从 0 开始，和 Phaser add.sprite 后默认 angle=0 一致
       * - 底部待发射刀回到底部
       */
      g.canThrow = true;
      g.knives.push({
        id: Date.now() + Math.random(),
        impactAngle,
        worldAngle: 0,
      });

      g.score += 1;

      g.activeKnife = {
        state: "idle",
        x: GAME_CONFIG.KNIFE_START_X,
        y: GAME_CONFIG.KNIFE_START_Y,
        startY: GAME_CONFIG.KNIFE_START_Y,
        endY: GAME_CONFIG.TARGET_Y + TARGET_SRC.w / 2,
        t: 0,
        rotationRad: 0,
      };
    } else {
      /**
       * 撞刀：
       * 原版让当前刀掉出屏幕并旋转到 5 radians，
       * 然后 scene.start("playGame")。
       *
       * RN 项目里这里改成掉落动画结束后显示 GameResultOverlay。
       */
      g.activeKnife.state = "falling";
      g.activeKnife.t = 0;
      g.activeKnife.startY = g.activeKnife.y;
      g.activeKnife.endY = H + KNIFE_SRC.h;
      g.activeKnife.rotationRad = 0;
      g.canThrow = false;
    }
  }, []);

  /**
   * 游戏主循环。
   */
  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;

      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;

      if (!g.over) {
        const frameFactor = dt * GAME_CONFIG.BASE_FPS;

        /**
         * 变速计时。
         * 原版 time.addEvent 每 2000ms 调用一次 changeSpeed。
         */
        g.changeTimer += dt;

        if (g.changeTimer >= GAME_CONFIG.CHANGE_TIME) {
          g.changeTimer -= GAME_CONFIG.CHANGE_TIME;
          changeSpeed();
        }

        /**
         * 圆木旋转。
         *
         * 原版 update:
         * target.angle += currentRotationSpeed
         */
        g.targetAngle = normalizeAngle(
          g.targetAngle + g.currentRotationSpeed * frameFactor,
        );

        /**
         * 已插在圆木上的刀同步旋转。
         *
         * 原版：
         * children[i].angle += currentRotationSpeed
         */
        g.knives.forEach((knife) => {
          knife.worldAngle = normalizeAngle(
            knife.worldAngle + g.currentRotationSpeed * frameFactor,
          );
        });

        /**
         * 当前旋转速度向 newRotationSpeed 插值。
         *
         * 原版：
         * currentRotationSpeed = Phaser.Math.Linear(current, new, delta / 1000)
         */
        g.currentRotationSpeed = lerp(
          g.currentRotationSpeed,
          g.newRotationSpeed,
          dt,
        );

        /**
         * 当前飞刀动画。
         */
        const active = g.activeKnife;

        if (active.state === "throwing") {
          active.t += dt / GAME_CONFIG.THROW_DURATION;

          const t = Math.min(1, active.t);

          active.y = lerp(active.startY, active.endY, t);

          if (t >= 1) {
            completeThrow();
          }
        } else if (active.state === "falling") {
          active.t += dt / GAME_CONFIG.FALL_DURATION;

          const t = Math.min(1, active.t);

          active.y = lerp(active.startY, active.endY, t);
          active.rotationRad = lerp(0, GAME_CONFIG.FALL_ROTATION_RAD, t);

          if (t >= 1) {
            finishAfterFall();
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
  }, [changeSpeed, commit, completeThrow, finishAfterFall]);

  /**
   * 点击投刀。
   */
  const throwKnife = useCallback(() => {
    const g = gameRef.current;

    if (g.over) {
      restart();
      return;
    }

    if (!g.canThrow || g.activeKnife.state !== "idle") return;

    g.canThrow = false;

    g.activeKnife = {
      state: "throwing",
      x: GAME_CONFIG.KNIFE_START_X,
      y: GAME_CONFIG.KNIFE_START_Y,
      startY: GAME_CONFIG.KNIFE_START_Y,
      endY: GAME_CONFIG.TARGET_Y + TARGET_SRC.w / 2,
      t: 0,
      rotationRad: 0,
    };

    commit();
  }, [commit, restart]);

  const posCenter = useCallback(
    (x, y, w, h) => ({
      left: (x - w / 2) * scale,
      top: (y - h / 2) * scale,
      width: w * scale,
      height: h * scale,
    }),
    [scale],
  );

  const g = snap;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="飞刀挑战"
        onBack={() => router.back()}
        onRestart={restart}
      />

      <Pressable style={styles.center} onPress={throwKnife}>
        <View
          style={[
            styles.stage,
            {
              width: W * scale,
              height: H * scale,
            },
          ]}
        >
          <Text
            pointerEvents="none"
            style={[
              styles.score,
              {
                top: GAME_CONFIG.SCORE_TOP * scale,
                fontSize: GAME_CONFIG.SCORE_FONT_SIZE * scale,
              },
            ]}
          >
            {g.score}
          </Text>

          {/**
           * 已插在圆木上的刀。
           *
           * 注意：原版 target.depth = 1，所以圆木盖在刀上面。
           * RN 渲染顺序：先渲染刀，再渲染 target。
           */}
          {g.knives.map((knife) => {
            const radians = ((knife.worldAngle + 90) * Math.PI) / 180;
            const radius = TARGET_SRC.w / 2;

            const x = GAME_CONFIG.TARGET_X + radius * Math.cos(radians);
            const y = GAME_CONFIG.TARGET_Y + radius * Math.sin(radians);

            return (
              <Image
                pointerEvents="none"
                key={knife.id}
                source={knifeImg}
                style={[
                  styles.abs,
                  posCenter(x, y, KNIFE_SRC.w, KNIFE_SRC.h),
                  {
                    transform: [{ rotate: `${knife.worldAngle}deg` }],
                    zIndex: 2,
                  },
                ]}
                resizeMode="contain"
              />
            );
          })}

          {/**
           * 圆木。
           */}
          <Image
            pointerEvents="none"
            source={targetImg}
            style={[
              styles.abs,
              posCenter(
                GAME_CONFIG.TARGET_X,
                GAME_CONFIG.TARGET_Y,
                TARGET_SRC.w,
                TARGET_SRC.h,
              ),
              {
                transform: [{ rotate: `${g.targetAngle}deg` }],
                zIndex: 5,
              },
            ]}
            resizeMode="contain"
          />

          {/**
           * 当前待发射 / 正在飞 / 失败下落的飞刀。
           *
           * 原版只有这一把 this.knife 负责发射，
           * 命中后新建一把插在圆木上的刀，然后 this.knife 回到底部。
           */}
          <Image
            pointerEvents="none"
            source={knifeImg}
            style={[
              styles.abs,
              posCenter(
                GAME_CONFIG.KNIFE_START_X,
                g.activeKnife.y,
                KNIFE_SRC.w,
                KNIFE_SRC.h,
              ),
              {
                transform: [{ rotate: `${g.activeKnife.rotationRad}rad` }],
                zIndex: 10,
              },
            ]}
            resizeMode="contain"
          />
        </View>
      </Pressable>

      <GameResultOverlay
        visible={g.over}
        result="lose"
        title="撞刀了"
        subtitle="飞刀挑战"
        message="点击投掷飞刀，避开已经插在圆木上的刀。"
        reward={rewardGiven ? REWARD : null}
        stats={[{ label: "插中飞刀", value: g.score }]}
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
    backgroundColor: GAME_CONFIG.BG_COLOR,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: GAME_CONFIG.BG_COLOR,
  },
  abs: {
    position: "absolute",
  },
  score: {
    position: "absolute",
    left: 0,
    right: 0,
    textAlign: "center",
    color: "#fff",
    fontWeight: "900",
    zIndex: 20,
  },
});
