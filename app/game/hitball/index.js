import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  Vibration,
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
 * 对应原 hitball/assets：
 * - ball.png
 * - arrow.png
 * - coin.png
 * - deadly.png
 */
const ballImg = require("./assets/ball.png");
const arrowImg = require("./assets/arrow.png");
const coinImg = require("./assets/coin.png");
const deadlyImg = require("./assets/deadly.png");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 版核心参数：
 * - 游戏尺寸：320 x 480
 * - ballRadius = 10
 * - friction = 0.99
 * - rotateSpeed = 3 度 / 帧
 * - minPower = 50
 * - maxPower = 200
 * - fire: speed += cos/sin(angle) * power / 20
 */
const GAME_CONFIG = {
  /**
   * 原游戏舞台宽高
   */
  W: 320,
  H: 480,

  /**
   * 所有圆形元素半径
   *
   * 原版 ballRadius = 10。
   * 也就是说球、金币、危险球的碰撞直径是 20。
   */
  RADIUS: 10,

  /**
   * 素材显示大小
   *
   * 原版图片 anchor 在中心，碰撞按半径 10 计算。
   */
  SPRITE_SIZE: 20,

  /**
   * 箭头尺寸
   *
   * 如果你素材显示偏大 / 偏小，调这里。
   */
  ARROW_W: 20,
  ARROW_H: 10,

  /**
   * 原版 arrow.anchor.x = -1。
   *
   * RN 没有 transformOrigin，这里用一个以球为中心的大容器模拟旋转锚点。
   * ARROW_OFFSET_X 表示箭头图片距离球中心的偏移。
   */
  ARROW_OFFSET_X: 14,

  /**
   * 箭头旋转速度
   *
   * 原版 rotateSpeed = 3 度 / 帧。
   * 按 60fps 换算为 180 度 / 秒。
   */
  ROTATE_SPEED_PER_SECOND: 3 * 60,

  /**
   * 摩擦
   *
   * 原版每帧 speed *= 0.99。
   * 这里用 Math.pow(0.99, dt * 60) 做帧率无关处理。
   */
  FRICTION_PER_FRAME: 0.99,

  /**
   * 最小蓄力
   *
   * 原版 minPower = 50。
   */
  MIN_POWER: 50,

  /**
   * 最大蓄力
   *
   * 原版 maxPower = 200。
   */
  MAX_POWER: 200,

  /**
   * 蓄力速度
   *
   * 原版每帧 power++，60fps 下约等于每秒 +60。
   */
  POWER_CHARGE_PER_SECOND: 60,

  /**
   * 发射力度换算
   *
   * 原版：
   * xSpeed += cos(angle) * power / 20
   * ySpeed += sin(angle) * power / 20
   */
  FIRE_DIVISOR: 20,

  /**
   * 逻辑按 60fps 原版速度换算。
   */
  BASE_FPS: 60,

  /**
   * 最大 dt
   *
   * 防止切后台回来后球瞬移。
   */
  MAX_DT: 1 / 30,

  /**
   * 危险球生成距离规则
   *
   * 原版：
   * - 新危险球距离主球 < 3R 不合法
   * - 新危险球距离已有危险球 < 2R 不合法
   */
  DEADLY_MIN_FROM_BALL: 3,
  DEADLY_MIN_FROM_DEADLY: 2,

  /**
   * 金币生成距离规则
   *
   * 原版：
   * - 金币距离主球 < 2.5R 不合法
   * - 金币距离危险球 < 3R 不合法
   */
  COIN_MIN_FROM_BALL: 2.5,
  COIN_MIN_FROM_DEADLY: 3,

  /**
   * 收集 / 死亡碰撞距离
   *
   * 原版：
   * getDistance(ball, coin) < (ballRadius * 2)^2
   * getDistance(ball, deadly) < (ballRadius * 2)^2
   */
  HIT_DISTANCE_RADIUS: 2,

  /**
   * 随机生成最大尝试次数
   *
   * 原版 do while 可能在高分时死循环。
   * RN 版加保护，避免危险球过多时卡死。
   */
  MAX_RANDOM_TRIES: 500,

  /**
   * 舞台外边距
   */
  STAGE_PADDING_X: 18,
  STAGE_PADDING_Y: 118,

  /**
   * 手机震动反馈
   *
   * React Native Vibration 在 iOS 上时长可能由系统决定，
   * Android 上会按传入毫秒值震动。
   */
  ENABLE_HAPTICS: true, // 是否开启撞击震动
  HAPTIC_WALL_MS: 10, // 撞墙轻微震动
  HAPTIC_COIN_MS: 16, // 吃到金币震动
  HAPTIC_DEADLY_MS: 28, // 撞危险球/死亡震动
  HAPTIC_FIRE_MS: 8, // 发射瞬间轻微震动
  HAPTIC_MIN_INTERVAL_MS: 45, // 多次连续碰撞的最小震动间隔，避免震动过密

  /**
   * 结果奖励
   */
  REWARD: { coins: 5, exp: 5 },

  /**
   * 最高分存储 key
   */
  STORAGE_BEST: "hitballBestScore",
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const R = GAME_CONFIG.RADIUS;
const REWARD = GAME_CONFIG.REWARD;
const STORAGE_BEST = GAME_CONFIG.STORAGE_BEST;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * 两点距离平方。
 *
 * 原版为了省性能也不做 sqrt。
 */
function d2(a, b) {
  const x = a.x - b.x;
  const y = a.y - b.y;
  return x * x + y * y;
}

function radiusDistance2(multiplier) {
  return R * multiplier * (R * multiplier);
}

function randomRawPoint() {
  return {
    x: Math.random() * (W - 2 * R) + R,
    y: Math.random() * (H - 2 * R) + R,
  };
}

function isDeadlyLegal(point, ball, deadlies) {
  if (d2(point, ball) < radiusDistance2(GAME_CONFIG.DEADLY_MIN_FROM_BALL)) {
    return false;
  }

  for (const deadly of deadlies) {
    if (
      d2(point, deadly) < radiusDistance2(GAME_CONFIG.DEADLY_MIN_FROM_DEADLY)
    ) {
      return false;
    }
  }

  return true;
}

function isCoinLegal(point, ball, deadlies) {
  if (d2(point, ball) < radiusDistance2(GAME_CONFIG.COIN_MIN_FROM_BALL)) {
    return false;
  }

  for (const deadly of deadlies) {
    if (d2(point, deadly) < radiusDistance2(GAME_CONFIG.COIN_MIN_FROM_DEADLY)) {
      return false;
    }
  }

  return true;
}

function placeDeadly(ball, deadlies) {
  for (let i = 0; i < GAME_CONFIG.MAX_RANDOM_TRIES; i += 1) {
    const point = randomRawPoint();

    if (isDeadlyLegal(point, ball, deadlies)) {
      return point;
    }
  }

  /**
   * 高分后危险球太多时，给一个兜底点，避免死循环。
   */
  return randomRawPoint();
}

function placeCoin(ball, deadlies) {
  for (let i = 0; i < GAME_CONFIG.MAX_RANDOM_TRIES; i += 1) {
    const point = randomRawPoint();

    if (isCoinLegal(point, ball, deadlies)) {
      return point;
    }
  }

  return randomRawPoint();
}

function makeGame(best = 0) {
  const ball = {
    x: W / 2,
    y: H / 2,
    xSpeed: 0,
    ySpeed: 0,
  };

  const deadlies = [placeDeadly(ball, [])];

  return {
    ball,

    /**
     * arrow.angle
     *
     * 原版 Phaser arrow.angle 初始为 0。
     */
    arrow: 0,

    /**
     * 原版 rotateDirection = 1。
     * 每次发射后 *= -1。
     */
    rotateDirection: 1,

    /**
     * 是否正在蓄力。
     */
    charging: false,

    /**
     * 当前蓄力值。
     */
    power: 0,

    /**
     * 当前得分。
     */
    score: 0,

    /**
     * 最高得分。
     */
    best,

    /**
     * 金币。
     */
    coin: placeCoin(ball, deadlies),

    /**
     * 危险球数组。
     */
    deadlies,

    /**
     * 是否结束。
     */
    over: false,
  };
}

function makeSnapshot(game) {
  return {
    ball: { ...game.ball },
    arrow: game.arrow,
    rotateDirection: game.rotateDirection,
    charging: game.charging,
    power: game.power,
    score: game.score,
    best: game.best,
    coin: { ...game.coin },
    deadlies: game.deadlies.map((item) => ({ ...item })),
    over: game.over,
  };
}

export default function HitballGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;

  const [best, setBest] = useState(0);
  const gameRef = useRef(makeGame(0));
  const [snap, setSnap] = useState(() => makeSnapshot(gameRef.current));

  const [rewardGiven, setRewardGiven] = useState(false);

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);
  const stageRef = useRef(null);
  const lastHapticAtRef = useRef(0);

  /**
   * stage 在屏幕中的真实位置。
   *
   * 这里保留测量能力，后续如果要改成滑动/拖拽控制，不会受布局影响。
   */
  const stageOffsetRef = useRef({ x: 0, y: 0 });

  const scale = Math.max(
    0.1,
    Math.min(
      Math.max(220, viewWidth - GAME_CONFIG.STAGE_PADDING_X) / W,
      Math.max(320, viewHeight - GAME_CONFIG.STAGE_PADDING_Y) / H,
    ),
  );

  const stageStyle = useMemo(
    () => ({
      width: W * scale,
      height: H * scale,
    }),
    [scale],
  );

  const measureStage = useCallback(() => {
    requestAnimationFrame(() => {
      stageRef.current?.measureInWindow((x, y) => {
        stageOffsetRef.current = { x, y };
      });
    });
  }, []);

  const triggerHaptic = useCallback((type = "wall") => {
    if (!GAME_CONFIG.ENABLE_HAPTICS) return;
    if (typeof Vibration?.vibrate !== "function") return;

    const now = Date.now();
    if (now - lastHapticAtRef.current < GAME_CONFIG.HAPTIC_MIN_INTERVAL_MS) {
      return;
    }

    lastHapticAtRef.current = now;

    const duration =
      type === "deadly"
        ? GAME_CONFIG.HAPTIC_DEADLY_MS
        : type === "coin"
          ? GAME_CONFIG.HAPTIC_COIN_MS
          : type === "fire"
            ? GAME_CONFIG.HAPTIC_FIRE_MS
            : GAME_CONFIG.HAPTIC_WALL_MS;

    Vibration.vibrate(duration);
  }, []);

  const commit = useCallback(() => {
    setSnap(makeSnapshot(gameRef.current));
  }, []);

  const finish = useCallback(() => {
    const game = gameRef.current;

    if (game.over) return;

    game.over = true;

    if (game.score > game.best) {
      game.best = game.score;
      setBest(game.score);
      AsyncStorage.setItem(STORAGE_BEST, String(game.score)).catch(() => {});
    }

    if (!rewardGivenRef.current) {
      rewardGivenRef.current = true;
      setRewardGiven(true);
      addGameReward(REWARD).catch(() => {});
    }

    commit();
  }, [commit, triggerHaptic]);

  const restart = useCallback(() => {
    Vibration.cancel?.();
    lastHapticAtRef.current = 0;
    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame(best);
    commit();
    measureStage();
  }, [best, commit, measureStage]);

  /**
   * 读取最高分。
   */
  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_BEST)
      .then((value) => {
        if (!mounted) return;

        const nextBest = Number(value) || 0;

        setBest(nextBest);

        if (!gameRef.current.over && gameRef.current.score === 0) {
          gameRef.current.best = nextBest;
          commit();
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [commit]);

  useEffect(() => {
    measureStage();
  }, [measureStage, stageStyle.width, stageStyle.height]);

  /**
   * 游戏主循环。
   *
   * 关键点：
   * 原 Phaser 版逻辑是按每帧更新。
   * RN 版使用 requestAnimationFrame，所以这里用 dt * 60 做帧率换算。
   */
  useEffect(() => {
    const tick = (now) => {
      const game = gameRef.current;
      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );
      const frameFactor = dt * GAME_CONFIG.BASE_FPS;

      lastRef.current = now;

      if (!game.over) {
        if (game.charging) {
          /**
           * 原版：power++。
           */
          game.power = Math.min(
            GAME_CONFIG.MAX_POWER,
            game.power + GAME_CONFIG.POWER_CHARGE_PER_SECOND * dt,
          );
        } else {
          /**
           * 原版：arrow.angle += 3 * rotateDirection。
           */
          game.arrow +=
            GAME_CONFIG.ROTATE_SPEED_PER_SECOND * game.rotateDirection * dt;
        }

        const b = game.ball;

        /**
         * 原版：
         * ball.x += ball.xSpeed;
         * ball.y += ball.ySpeed;
         */
        b.x += b.xSpeed * frameFactor;
        b.y += b.ySpeed * frameFactor;

        /**
         * 原版墙壁反弹。
         */
        if (b.x < R) {
          b.x = R;
          b.xSpeed *= -1;
          triggerHaptic("wall");
        }

        if (b.y < R) {
          b.y = R;
          b.ySpeed *= -1;
          triggerHaptic("wall");
        }

        if (b.x > W - R) {
          b.x = W - R;
          b.xSpeed *= -1;
          triggerHaptic("wall");
        }

        if (b.y > H - R) {
          b.y = H - R;
          b.ySpeed *= -1;
          triggerHaptic("wall");
        }

        /**
         * 原版摩擦：
         * speed *= 0.99
         */
        const friction = Math.pow(GAME_CONFIG.FRICTION_PER_FRAME, frameFactor);
        b.xSpeed *= friction;
        b.ySpeed *= friction;

        /**
         * 收集金币：
         * 距离 < (2R)^2
         */
        if (
          d2(b, game.coin) < radiusDistance2(GAME_CONFIG.HIT_DISTANCE_RADIUS)
        ) {
          game.score += 1;
          triggerHaptic("coin");
          game.best = Math.max(game.best, game.score);
          setBest((prev) => Math.max(prev, game.score));

          const nextDeadly = placeDeadly(b, game.deadlies);
          game.deadlies.push(nextDeadly);
          game.coin = placeCoin(b, game.deadlies);
        }

        /**
         * 撞到危险球，游戏结束。
         */
        for (const deadly of game.deadlies) {
          if (
            d2(b, deadly) < radiusDistance2(GAME_CONFIG.HIT_DISTANCE_RADIUS)
          ) {
            triggerHaptic("deadly");
            finish();
            break;
          }
        }
      }

      commit();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      Vibration.cancel?.();

      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [commit, finish, triggerHaptic]);

  const beginCharge = useCallback(() => {
    const game = gameRef.current;

    if (game.over) return;

    /**
     * 原版 charge():
     * power = minPower;
     * charging = true;
     */
    game.charging = true;
    game.power = GAME_CONFIG.MIN_POWER;
    commit();
  }, [commit]);

  const fire = useCallback(() => {
    const game = gameRef.current;

    if (!game.charging || game.over) return;

    /**
     * 原版：
     * ball.xSpeed += cos(angle) * power / 20
     * ball.ySpeed += sin(angle) * power / 20
     */
    const angle = (game.arrow * Math.PI) / 180;

    game.ball.xSpeed +=
      (Math.cos(angle) * game.power) / GAME_CONFIG.FIRE_DIVISOR;

    game.ball.ySpeed +=
      (Math.sin(angle) * game.power) / GAME_CONFIG.FIRE_DIVISOR;

    triggerHaptic("fire");

    game.power = 0;
    game.charging = false;

    /**
     * 原版每次发射后反转旋转方向。
     */
    game.rotateDirection *= -1;

    commit();
  }, [commit, triggerHaptic]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => false,
        onPanResponderGrant: beginCharge,
        onPanResponderRelease: fire,
        onPanResponderTerminate: fire,
      }),
    [beginCharge, fire],
  );

  const place = useCallback(
    (x, y, size) => ({
      left: (x - size / 2) * scale,
      top: (y - size / 2) * scale,
      width: size * scale,
      height: size * scale,
    }),
    [scale],
  );

  const game = snap;

  const arrowContainerSize = 120 * scale;
  const arrowW = GAME_CONFIG.ARROW_W * scale;
  const arrowH = GAME_CONFIG.ARROW_H * scale;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="蓄力弹球"
        onBack={() => router.back()}
        onRestart={restart}
      />

      <View style={styles.center}>
        <View
          ref={stageRef}
          style={[styles.stage, stageStyle]}
          onLayout={measureStage}
          {...panResponder.panHandlers}
        >
          <Image
            pointerEvents="none"
            source={coinImg}
            style={[
              styles.sprite,
              place(game.coin.x, game.coin.y, GAME_CONFIG.SPRITE_SIZE),
            ]}
          />

          {game.deadlies.map((item, index) => (
            <Image
              pointerEvents="none"
              key={`${item.x}-${item.y}-${index}`}
              source={deadlyImg}
              style={[
                styles.sprite,
                place(item.x, item.y, GAME_CONFIG.SPRITE_SIZE),
              ]}
            />
          ))}

          <Image
            pointerEvents="none"
            source={ballImg}
            style={[
              styles.sprite,
              place(game.ball.x, game.ball.y, GAME_CONFIG.SPRITE_SIZE),
            ]}
          />

          {/**
           * 箭头：
           * 使用以球心为中心的容器旋转，模拟 Phaser 里的 anchor 旋转。
           */}
          <View
            pointerEvents="none"
            style={[
              styles.arrowPivot,
              {
                left: game.ball.x * scale - arrowContainerSize / 2,
                top: game.ball.y * scale - arrowContainerSize / 2,
                width: arrowContainerSize,
                height: arrowContainerSize,
                transform: [{ rotate: `${game.arrow}deg` }],
              },
            ]}
          >
            <Image
              pointerEvents="none"
              source={arrowImg}
              style={[
                styles.arrow,
                {
                  left:
                    arrowContainerSize / 2 + GAME_CONFIG.ARROW_OFFSET_X * scale,
                  top: arrowContainerSize / 2 - arrowH / 2,
                  width: arrowW,
                  height: arrowH,
                },
              ]}
            />
          </View>

          {game.charging ? (
            <View
              pointerEvents="none"
              style={[
                styles.powerBarWrap,
                {
                  left: 5 * scale,
                  top: 18 * scale,
                  width: GAME_CONFIG.MAX_POWER * 0.9 * scale,
                  height: 5 * scale,
                },
              ]}
            >
              <View
                style={[
                  styles.powerBar,
                  {
                    width:
                      ((game.power - GAME_CONFIG.MIN_POWER) /
                        (GAME_CONFIG.MAX_POWER - GAME_CONFIG.MIN_POWER)) *
                      GAME_CONFIG.MAX_POWER *
                      0.9 *
                      scale,
                    height: 5 * scale,
                  },
                ]}
              />
            </View>
          ) : null}

          <Text
            pointerEvents="none"
            style={[
              styles.hudText,
              {
                left: 5 * scale,
                top: 0,
                fontSize: 11 * scale,
              },
            ]}
          >
            力度: {Math.floor(game.power)} — 得分: {game.score}
          </Text>

          <View
            pointerEvents="none"
            style={[
              styles.stageBorder,
              {
                borderWidth: Math.max(1, 1 * scale),
                borderRadius: 2 * scale,
              },
            ]}
          />
        </View>
      </View>

      <GameResultOverlay
        visible={game.over}
        result="lose"
        title="Game Over"
        subtitle="蓄力弹球"
        message="按住蓄力，松开发射，收集金币并避开危险球。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "本局得分", value: game.score },
          { label: "最高得分", value: Math.max(game.best, best) },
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
    backgroundColor: "#101820",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 9,
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  sprite: {
    position: "absolute",
    resizeMode: "contain",
    zIndex: 10,
  },
  arrowPivot: {
    position: "absolute",
    zIndex: 8,
  },
  arrow: {
    position: "absolute",
    resizeMode: "stretch",
  },
  hudText: {
    position: "absolute",
    zIndex: 20,
    color: "#ffffff",
    fontWeight: "400",
  },
  powerBarWrap: {
    position: "absolute",
    zIndex: 18,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  powerBar: {
    borderRadius: 3,
    backgroundColor: "#ffdf55",
  },
  stageBorder: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 30,
    borderColor: "rgba(255,255,255,0.35)",
  },
});
