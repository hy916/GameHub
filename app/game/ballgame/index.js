import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  PanResponder,
  StatusBar,
  StyleSheet,
  Vibration,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

const blueImg = require("./assets/blue.png");
const redImg = require("./assets/red.png");
const yellowImg = require("./assets/yellow.png");

/**
 * ============================================================
 * 原游戏舞台尺寸
 * ============================================================
 */
const W = 1920;
const H = 1080;

/**
 * ============================================================
 * 球体尺寸
 * ============================================================
 */
const BLUE_SIZE = 114;
const RED_SIZE = 114;
const YELLOW_SIZE = 68;

/**
 * ============================================================
 * 黄球速度
 * ============================================================
 *
 * 原 Phaser 版黄球被撞后速度约为 1500。
 */
const YELLOW_SPEED = 1500;

const REWARD = { coins: 5, exp: 5 };

const STORAGE_WINS = "ballgameWins";
const STORAGE_LOSSES = "ballgameLosses";

async function lockLandscapeAsync() {
  try {
    await ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE,
    );
  } catch {}
}

async function lockPortraitAsync() {
  try {
    await ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.PORTRAIT_UP,
    );
  } catch {}
}

async function unlockOrientationAsync() {
  try {
    await ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.DEFAULT,
    );
  } catch {}
}

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 */
const GAME_CONFIG = {
  /**
   * 舞台四周预留边距
   */
  STAGE_PADDING: 18,

  /**
   * 每帧最大时间间隔
   *
   * 避免切后台回来后 dt 太大，球体瞬移。
   */
  MAX_DT: 1 / 20,

  /**
   * 红球 AI 追击速度
   */
  RED_ATTACK_SPEED: 1500,

  /**
   * 红球 AI 回防速度
   */
  RED_BACK_SPEED: 300,

  /**
   * 黄球碰撞冷却
   *
   * 防止球重叠时同一瞬间连续触发碰撞。
   */
  HIT_COOLDOWN: 0.1,

  /**
   * 蓝球可拖动区域
   *
   * 注意：
   * ball.x 是球图片左上角 X，不是中心点。
   */
  BLUE_MIN_X: 0,
  BLUE_MAX_X: W / 2,

  /**
   * 红球活动区域
   *
   * 重点修复：
   * ball.x 是球图片左上角 X。
   * 所以红球最大 X 不能是 1920，而应该是 1920 - RED_SIZE。
   *
   * 如果最大 X 写成 1920：
   * red.x = 1920
   * red.width = 114
   * 实际显示范围就是 1920 ~ 2034，整颗球会跑到屏幕外。
   */
  RED_MIN_X: W / 2,
  RED_MAX_X: W - RED_SIZE,

  /**
   * 红球默认回防位置
   *
   * 同样不能写 W，要写 W - RED_SIZE，保证整颗红球在舞台内。
   */
  RED_HOME_X: W - RED_SIZE,

  /**
   * 球体纵向最小中心点 Y
   *
   * 原代码是 106。
   */
  BALL_MIN_Y: 106,

  /**
   * 球体纵向最大中心点 Y
   *
   * ball.y 是中心点，所以最大值应该是 H - 半径。
   */
  BALL_MAX_Y: H - RED_SIZE / 2,

  /**
   * 黄球右侧胜利边界
   *
   * 黄球 x > 1850，蓝方胜利。
   */
  BLUE_WIN_X: 1850,

  /**
   * 黄球左侧失败边界
   *
   * 黄球 x <= 0，机器人胜利。
   */
  ROBOT_WIN_X: 0,

  /**
   * 初始位置
   *
   * 注意：
   * blue.x / red.x / yellow.x 都是图片左上角 X；
   * blue.y / red.y / yellow.y 是球心 Y。
   *
   * 之前黄色球 x=445，太靠左，手机横屏后看起来和原始位置不一致。
   * 这里把黄色球放回舞台中心。
   */
  INITIAL_BLUE_X: 90, // 蓝方后移，更靠近左侧屏幕边缘
  INITIAL_BLUE_Y: H / 2,
  INITIAL_RED_X: W - RED_SIZE - 90, // 红方后移，更靠近右侧屏幕边缘
  INITIAL_RED_Y: H / 2,
  INITIAL_YELLOW_X: 445, // 黄球/篮球保持原始位置
  INITIAL_YELLOW_Y: H / 2,

  /**
   * 是否允许拖动红球
   *
   * 原游戏里红球是 AI 机器人控制，默认 false。
   */
  ALLOW_RED_DRAG: false,

  /**
   * 手机震动反馈
   */
  ENABLE_HAPTICS: true,
  HAPTIC_HIT_MS: 18, // 蓝球/红球撞击黄球
  HAPTIC_WALL_MS: 10, // 黄球撞上下边界
  HAPTIC_GOAL_MS: 32, // 进球/结算
  HAPTIC_DRAG_HIT_MS: 14, // 拖动中顶到黄球
  HAPTIC_MIN_INTERVAL_MS: 55, // 连续碰撞最小震动间隔，避免过密

  /**
   * 拖动控制优化
   *
   * 不再允许“蓝方半场任意位置按下就拖动”，否则手指按在左上角时，
   * 蓝球会被瞬间拉到左上角，看起来像左上角多了一个球并闪烁。
   *
   * 这里改成扩大蓝球命中区域：仍然需要靠近蓝球，但不用非常精准点中球体。
   */
  BLUE_DRAG_ANYWHERE_IN_HALF: true, // 蓝方半场从屏幕边缘到中线都可按住拖动
  BLUE_DRAG_HIT_PADDING: 90,
  BLUE_HALF_DRAG_JUMP_TO_FINGER: false, // 半场拖动时不让蓝球瞬间跳到手指，避免左上角闪球
};

/**
 * ============================================================
 * 舞台 / 边框显示配置
 * ============================================================
 */
const STAGE_BORDER_CONFIG = {
  /**
   * 整体舞台边框颜色
   */
  STAGE_BORDER_COLOR: "rgba(255,255,255,0.85)",

  /**
   * 整体舞台边框宽度
   */
  STAGE_BORDER_WIDTH: 6,

  /**
   * 中间分界线颜色
   */
  MIDDLE_LINE_COLOR: "rgba(255,255,255,0.55)",

  /**
   * 中间分界线宽度
   */
  MIDDLE_LINE_WIDTH: 6,

  /**
   * 左右进球区宽度
   */
  GOAL_ZONE_WIDTH: 90,

  /**
   * 左侧进球区颜色
   *
   * 黄球从左边出界：机器人 / 红方胜利。
   */
  LEFT_GOAL_BORDER_COLOR: "rgba(255,70,70,0.95)",

  /**
   * 右侧进球区颜色
   *
   * 黄球从右边出界：蓝方胜利。
   */
  RIGHT_GOAL_BORDER_COLOR: "rgba(70,150,255,0.95)",

  /**
   * 进球区边框宽度
   */
  GOAL_BORDER_WIDTH: 8,

  /**
   * 进球区背景
   *
   * 不想显示半透明区域可以改成 transparent。
   */
  LEFT_GOAL_FILL_COLOR: "rgba(255,70,70,0.08)",
  RIGHT_GOAL_FILL_COLOR: "rgba(70,150,255,0.08)",
};

function makeGame() {
  return {
    over: false,
    result: null,

    /**
     * 坐标说明：
     * x = 图片左上角 X
     * y = 球体中心点 Y
     */
    blue: {
      x: GAME_CONFIG.INITIAL_BLUE_X,
      y: GAME_CONFIG.INITIAL_BLUE_Y,
    },

    red: {
      x: GAME_CONFIG.INITIAL_RED_X,
      y: GAME_CONFIG.INITIAL_RED_Y,
      vx: 0,
      vy: 0,
    },

    yellow: {
      x: GAME_CONFIG.INITIAL_YELLOW_X,
      y: GAME_CONFIG.INITIAL_YELLOW_Y,
      vx: 0,
      vy: 0,
      moving: false,
    },

    hitCooldown: 0,
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function center(ball, size) {
  return {
    x: ball.x + size / 2,
    y: ball.y,
  };
}

function overlap(a, aSize, b, bSize) {
  const ac = center(a, aSize);
  const bc = center(b, bSize);
  const radius = (aSize + bSize) / 2;
  const dx = bc.x - ac.x;
  const dy = bc.y - ac.y;

  return dx * dx + dy * dy <= radius * radius;
}

/**
 * 碰撞后把黄球从撞击球里推出去一点。
 *
 * 作用：
 * 避免两个球重叠时反复触发碰撞。
 */
function separateBalls(hitBall, hitSize, yellow) {
  const hc = center(hitBall, hitSize);
  const yc = center(yellow, YELLOW_SIZE);

  let dx = yc.x - hc.x;
  let dy = yc.y - hc.y;
  let d = Math.hypot(dx, dy);

  if (d < 0.001) {
    dx = 1;
    dy = 0;
    d = 1;
  }

  const minDist = (hitSize + YELLOW_SIZE) / 2 + 2;
  const nx = dx / d;
  const ny = dy / d;

  const fixedYellowCenterX = hc.x + nx * minDist;
  const fixedYellowCenterY = hc.y + ny * minDist;

  yellow.x = fixedYellowCenterX - YELLOW_SIZE / 2;
  yellow.y = fixedYellowCenterY;
}

function fireYellowFrom(hitBall, hitSize, yellow) {
  separateBalls(hitBall, hitSize, yellow);

  const hc = center(hitBall, hitSize);
  const yc = center(yellow, YELLOW_SIZE);
  const angle = Math.atan2(yc.y - hc.y, yc.x - hc.x);

  yellow.vx = Math.cos(angle) * YELLOW_SPEED;
  yellow.vy = Math.sin(angle) * YELLOW_SPEED;
  yellow.moving = true;
}

function moveToward(ball, targetX, targetY, speed, dt) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 0.001) {
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  const step = Math.min(speed * dt, dist);

  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.x += (dx / dist) * step;
  ball.y += (dy / dist) * step;
}

function pointInBall(point, ball, size) {
  if (!point) return false;

  const c = center(ball, size);
  return Math.hypot(point.x - c.x, point.y - c.y) <= size / 2;
}

function pointNearBall(point, ball, size, padding = 0) {
  if (!point) return false;

  const c = center(ball, size);
  return Math.hypot(point.x - c.x, point.y - c.y) <= size / 2 + padding;
}

function distanceToBallCenter(point, ball, size) {
  if (!point) return Number.POSITIVE_INFINITY;

  const c = center(ball, size);
  return Math.hypot(point.x - c.x, point.y - c.y);
}

function isPointInBlueHalf(point) {
  if (!point) return false;

  return (
    point.x >= GAME_CONFIG.BLUE_MIN_X &&
    point.x <= GAME_CONFIG.BLUE_MAX_X + BLUE_SIZE &&
    point.y >= 0 &&
    point.y <= H
  );
}

export default function BallGame() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isTabletLayout =
    Math.min(windowWidth || 390, windowHeight || 640) >= 600;
  const showGameHeader = isTabletLayout;

  const [layout, setLayout] = useState({ width: W, height: H });
  const [game, setGame] = useState(makeGame);
  const [record, setRecord] = useState({ wins: 0, losses: 0 });
  const [rewardGiven, setRewardGiven] = useState(false);

  const gameRef = useRef(game);
  const dragRef = useRef(null);
  const lastRef = useRef(0);
  const lastHapticAtRef = useRef(0);

  /**
   * 舞台引用。
   *
   * 用于获取舞台在屏幕中的绝对坐标，修复边框层导致的触摸坐标偏移。
   */
  const stageRef = useRef(null);
  const stageOffsetRef = useRef({ x: 0, y: 0 });

  /**
   * 防止重复结算。
   */
  const finishedRef = useRef(false);

  gameRef.current = game;

  const scale = Math.max(
    0.1,
    Math.min(
      (layout.width - (showGameHeader ? GAME_CONFIG.STAGE_PADDING : 0)) / W,
      (layout.height - (showGameHeader ? GAME_CONFIG.STAGE_PADDING : 0)) / H,
    ),
  );

  const stage = useMemo(
    () => ({
      width: W * scale,
      height: H * scale,
    }),
    [scale],
  );

  const stageBorderWidth = Math.max(
    1,
    STAGE_BORDER_CONFIG.STAGE_BORDER_WIDTH * scale,
  );

  const middleLineWidth = Math.max(
    1,
    STAGE_BORDER_CONFIG.MIDDLE_LINE_WIDTH * scale,
  );

  const goalBorderWidth = Math.max(
    1,
    STAGE_BORDER_CONFIG.GOAL_BORDER_WIDTH * scale,
  );

  const goalZoneWidth = STAGE_BORDER_CONFIG.GOAL_ZONE_WIDTH * scale;

  const measureStage = useCallback(() => {
    requestAnimationFrame(() => {
      stageRef.current?.measureInWindow((x, y) => {
        stageOffsetRef.current = { x, y };
      });
    });
  }, []);

  const triggerHaptic = useCallback((type = "hit") => {
    if (!GAME_CONFIG.ENABLE_HAPTICS) return;
    if (typeof Vibration?.vibrate !== "function") return;

    const now = Date.now();
    if (now - lastHapticAtRef.current < GAME_CONFIG.HAPTIC_MIN_INTERVAL_MS) {
      return;
    }

    lastHapticAtRef.current = now;

    const duration =
      type === "goal"
        ? GAME_CONFIG.HAPTIC_GOAL_MS
        : type === "wall"
          ? GAME_CONFIG.HAPTIC_WALL_MS
          : type === "dragHit"
            ? GAME_CONFIG.HAPTIC_DRAG_HIT_MS
            : GAME_CONFIG.HAPTIC_HIT_MS;

    Vibration.vibrate(duration);
  }, []);

  useEffect(() => {
    measureStage();
  }, [measureStage, stage.width, stage.height]);

  useEffect(() => {
    if (!isTabletLayout) {
      lockLandscapeAsync();
      const timer = setTimeout(measureStage, 160);
      const timer2 = setTimeout(measureStage, 420);

      return () => {
        clearTimeout(timer);
        clearTimeout(timer2);
        Vibration.cancel?.();
        unlockOrientationAsync();
      };
    }

    return () => {};
  }, [isTabletLayout, measureStage]);

  useEffect(() => {
    let mounted = true;

    Promise.all([
      AsyncStorage.getItem(STORAGE_WINS),
      AsyncStorage.getItem(STORAGE_LOSSES),
    ])
      .then(([wins, losses]) => {
        if (!mounted) return;

        setRecord({
          wins: Number(wins) || 0,
          losses: Number(losses) || 0,
        });
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const commit = useCallback(() => {
    const g = gameRef.current;

    setGame({
      ...g,
      blue: { ...g.blue },
      red: { ...g.red },
      yellow: { ...g.yellow },
    });
  }, []);

  const finish = useCallback(
    (winner) => {
      const g = gameRef.current;

      if (finishedRef.current || g.over) return;

      finishedRef.current = true;

      g.over = true;
      g.result = winner;

      triggerHaptic("goal");

      // 手机上结算默认切为竖屏；平板保持原来的展示方式。
      if (!isTabletLayout) {
        lockPortraitAsync();
        setTimeout(measureStage, 160);
      }

      g.yellow.vx = 0;
      g.yellow.vy = 0;
      g.yellow.moving = false;

      setRewardGiven(winner === "blue");

      setRecord((prev) => {
        const next = {
          wins: prev.wins + (winner === "blue" ? 1 : 0),
          losses: prev.losses + (winner === "robot" ? 1 : 0),
        };

        AsyncStorage.multiSet([
          [STORAGE_WINS, String(next.wins)],
          [STORAGE_LOSSES, String(next.losses)],
        ]).catch(() => {});

        return next;
      });

      if (winner === "blue") {
        addGameReward(REWARD).catch(() => {});
      }

      commit();
    },
    [commit, isTabletLayout, measureStage, triggerHaptic],
  );

  const restart = useCallback(() => {
    if (!isTabletLayout) {
      lockLandscapeAsync();
      setTimeout(measureStage, 160);
    }

    Vibration.cancel?.();
    lastHapticAtRef.current = 0;
    lastRef.current = 0;
    dragRef.current = null;
    finishedRef.current = false;
    setRewardGiven(false);
    setGame(makeGame());
    measureStage();
  }, [isTabletLayout, measureStage]);

  useEffect(() => {
    let raf;

    const tick = (now) => {
      const g = gameRef.current;
      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;

      if (!g.over) {
        const y = g.yellow;

        if (y.moving) {
          y.x += y.vx * dt;
          y.y += y.vy * dt;

          /**
           * 黄球上下边界反弹。
           */
          if (y.y < YELLOW_SIZE / 2) {
            y.y = YELLOW_SIZE / 2;
            y.vy = Math.abs(y.vy);
            triggerHaptic("wall");
          }

          if (y.y > H - YELLOW_SIZE / 2) {
            y.y = H - YELLOW_SIZE / 2;
            y.vy = -Math.abs(y.vy);
            triggerHaptic("wall");
          }
        }

        /**
         * 左右胜负边界。
         */
        if (y.x > GAME_CONFIG.BLUE_WIN_X) {
          finish("blue");
        } else if (y.x <= GAME_CONFIG.ROBOT_WIN_X) {
          finish("robot");
        } else {
          g.hitCooldown = Math.max(0, g.hitCooldown - dt);

          /**
           * 红球 AI：
           * 黄球进入右半场并向右移动时，红球主动追击。
           */
          if (y.x > W / 2 && y.vx > 20 && dragRef.current?.side !== "red") {
            moveToward(g.red, y.x - 30, y.y, GAME_CONFIG.RED_ATTACK_SPEED, dt);

            /**
             * 重点修复：
             * 原来这里目标是 W / 1920，会导致红球整颗跑出舞台。
             * 现在使用 RED_HOME_X，也就是 W - RED_SIZE。
             */
            if (g.red.x - y.x < 40) {
              moveToward(
                g.red,
                GAME_CONFIG.RED_HOME_X,
                y.y,
                GAME_CONFIG.RED_ATTACK_SPEED,
                dt,
              );
            }
          } else if (dragRef.current?.side !== "red") {
            /**
             * 红球回防。
             *
             * 目标也不能写 W，要写 RED_HOME_X。
             */
            moveToward(
              g.red,
              GAME_CONFIG.RED_HOME_X,
              y.y,
              GAME_CONFIG.RED_BACK_SPEED,
              dt,
            );
          }

          /**
           * 红球位置限制：
           * - X 最大值必须是 W - RED_SIZE
           * - Y 是中心点，最大值是 H - RED_SIZE / 2
           */
          g.red.x = clamp(
            g.red.x,
            GAME_CONFIG.RED_MIN_X,
            GAME_CONFIG.RED_MAX_X,
          );

          g.red.y = clamp(
            g.red.y,
            GAME_CONFIG.BALL_MIN_Y,
            GAME_CONFIG.BALL_MAX_Y,
          );

          if (
            g.hitCooldown <= 0 &&
            overlap(g.blue, BLUE_SIZE, y, YELLOW_SIZE)
          ) {
            fireYellowFrom(g.blue, BLUE_SIZE, y);
            g.hitCooldown = GAME_CONFIG.HIT_COOLDOWN;
            triggerHaptic("hit");
          }

          if (g.hitCooldown <= 0 && overlap(g.red, RED_SIZE, y, YELLOW_SIZE)) {
            fireYellowFrom(g.red, RED_SIZE, y);
            g.hitCooldown = GAME_CONFIG.HIT_COOLDOWN;
            triggerHaptic("hit");
          }
        }

        commit();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      Vibration.cancel?.();
      cancelAnimationFrame(raf);
    };
  }, [commit, finish, triggerHaptic]);

  /**
   * 触摸坐标转换：
   * 使用 pageX/pageY - 舞台绝对位置，避免边框层影响 locationX/locationY。
   */
  const eventPoint = useCallback(
    (event, gestureState, referenceBall = null, referenceSize = BLUE_SIZE) => {
      const nativeEvent = event.nativeEvent || event;
      const points = [];

      /**
       * local 坐标：理论上是相对 stage 的坐标。
       * 某些 Android 横屏 + Image 层级下，locationX/locationY 可能相对触发目标产生偏移。
       */
      if (
        Number.isFinite(nativeEvent.locationX) &&
        Number.isFinite(nativeEvent.locationY)
      ) {
        points.push({
          source: "local",
          x: nativeEvent.locationX / scale,
          y: nativeEvent.locationY / scale,
        });
      }

      /**
       * page 坐标：用屏幕绝对坐标减去 stage 绝对位置。
       * 某些设备方向切换后，page 坐标反而比 local 更准。
       */
      const pageX = Number.isFinite(gestureState?.moveX)
        ? gestureState.moveX
        : Number.isFinite(nativeEvent.pageX)
          ? nativeEvent.pageX
          : null;
      const pageY = Number.isFinite(gestureState?.moveY)
        ? gestureState.moveY
        : Number.isFinite(nativeEvent.pageY)
          ? nativeEvent.pageY
          : null;

      if (Number.isFinite(pageX) && Number.isFinite(pageY)) {
        const offset = stageOffsetRef.current;
        points.push({
          source: "page",
          x: (pageX - offset.x) / scale,
          y: (pageY - offset.y) / scale,
        });
      }

      const validPoints = points.filter(
        (point) =>
          Number.isFinite(point.x) &&
          Number.isFinite(point.y) &&
          point.x >= -BLUE_SIZE &&
          point.x <= W + BLUE_SIZE &&
          point.y >= -BLUE_SIZE &&
          point.y <= H + BLUE_SIZE,
      );

      if (validPoints.length === 0) return null;

      if (referenceBall) {
        return validPoints.reduce((best, point) =>
          distanceToBallCenter(point, referenceBall, referenceSize) <
          distanceToBallCenter(best, referenceBall, referenceSize)
            ? point
            : best,
        );
      }

      return validPoints[0];
    },
    [scale],
  );

  const moveDrag = useCallback(
    (point) => {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        return;
      }

      const drag = dragRef.current;
      const g = gameRef.current;

      if (!drag || g.over) return;

      const ball = drag.side === "blue" ? g.blue : g.red;
      const size = drag.side === "blue" ? BLUE_SIZE : RED_SIZE;

      const minX =
        drag.side === "blue" ? GAME_CONFIG.BLUE_MIN_X : GAME_CONFIG.RED_MIN_X;

      const maxX =
        drag.side === "blue" ? GAME_CONFIG.BLUE_MAX_X : GAME_CONFIG.RED_MAX_X;

      ball.x = clamp(point.x - drag.offsetX, minX, maxX);
      ball.y = clamp(
        point.y - drag.offsetY,
        GAME_CONFIG.BALL_MIN_Y,
        H - size / 2,
      );

      if (drag.side === "red") {
        ball.vx = 0;
        ball.vy = 0;
      }

      if (overlap(ball, size, g.yellow, YELLOW_SIZE) && g.hitCooldown <= 0) {
        fireYellowFrom(ball, size, g.yellow);
        g.hitCooldown = GAME_CONFIG.HIT_COOLDOWN;
        triggerHaptic("dragHit");
      }

      commit();
    },
    [commit, triggerHaptic],
  );

  const pressIn = useCallback(
    (event) => {
      const g = gameRef.current;

      if (g.over) return;

      measureStage();

      const point = eventPoint(event, null, g.blue, BLUE_SIZE);

      if (
        pointInBall(point, g.blue, BLUE_SIZE) ||
        pointNearBall(
          point,
          g.blue,
          BLUE_SIZE,
          GAME_CONFIG.BLUE_DRAG_HIT_PADDING,
        )
      ) {
        dragRef.current = {
          side: "blue",
          source: point.source,
          offsetX: point.x - g.blue.x,
          offsetY: point.y - g.blue.y,
        };

        moveDrag(point);
        return;
      }

      /**
       * 手机横屏扩展控制：
       * 蓝方半场从左屏幕边缘到中线都能按住拖动。
       * 这里不立即 moveDrag，避免按在左上角时蓝球瞬间跳过去造成闪烁。
       */
      if (GAME_CONFIG.BLUE_DRAG_ANYWHERE_IN_HALF && isPointInBlueHalf(point)) {
        dragRef.current = {
          side: "blue",
          source: point.source,
          offsetX: GAME_CONFIG.BLUE_HALF_DRAG_JUMP_TO_FINGER
            ? BLUE_SIZE / 2
            : point.x - g.blue.x,
          offsetY: GAME_CONFIG.BLUE_HALF_DRAG_JUMP_TO_FINGER
            ? 0
            : point.y - g.blue.y,
        };

        if (GAME_CONFIG.BLUE_HALF_DRAG_JUMP_TO_FINGER) {
          moveDrag(point);
        }

        return;
      }

      if (GAME_CONFIG.ALLOW_RED_DRAG && pointInBall(point, g.red, RED_SIZE)) {
        dragRef.current = {
          side: "red",
          source: point.source,
          offsetX: point.x - g.red.x,
          offsetY: point.y - g.red.y,
        };

        moveDrag(point);
      }
    },
    [eventPoint, measureStage, moveDrag],
  );

  const pressMove = useCallback(
    (event, gestureState) => {
      const drag = dragRef.current;
      const g = gameRef.current;

      const referenceBall =
        drag?.side === "red" ? g.red : drag?.side === "blue" ? g.blue : null;
      const referenceSize =
        drag?.side === "red"
          ? RED_SIZE
          : drag?.side === "blue"
            ? BLUE_SIZE
            : BLUE_SIZE;

      const point = eventPoint(
        event,
        gestureState,
        referenceBall,
        referenceSize,
      );

      if (
        !dragRef.current &&
        GAME_CONFIG.BLUE_DRAG_ANYWHERE_IN_HALF &&
        isPointInBlueHalf(point) &&
        !g.over
      ) {
        dragRef.current = {
          side: "blue",
          source: point.source,
          offsetX: point.x - g.blue.x,
          offsetY: point.y - g.blue.y,
        };
      }

      moveDrag(point);
    },
    [eventPoint, moveDrag],
  );

  const pressOut = useCallback(() => {
    dragRef.current = null;
  }, []);

  const shouldStartPan = useCallback(
    (event) => {
      const g = gameRef.current;

      if (g.over) return false;

      const point = eventPoint(event, null, g.blue, BLUE_SIZE);

      if (
        pointInBall(point, g.blue, BLUE_SIZE) ||
        pointNearBall(
          point,
          g.blue,
          BLUE_SIZE,
          GAME_CONFIG.BLUE_DRAG_HIT_PADDING,
        ) ||
        (GAME_CONFIG.BLUE_DRAG_ANYWHERE_IN_HALF && isPointInBlueHalf(point))
      ) {
        return true;
      }

      if (GAME_CONFIG.ALLOW_RED_DRAG && pointInBall(point, g.red, RED_SIZE)) {
        return true;
      }

      return false;
    },
    [eventPoint],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: shouldStartPan,
        onStartShouldSetPanResponderCapture: shouldStartPan,

        onMoveShouldSetPanResponder: () => !!dragRef.current,
        onMoveShouldSetPanResponderCapture: () => !!dragRef.current,
        onPanResponderTerminationRequest: () => false,

        onPanResponderGrant: pressIn,
        onPanResponderMove: pressMove,
        onPanResponderRelease: pressOut,
        onPanResponderTerminate: pressOut,
      }),
    [pressIn, pressMove, pressOut, shouldStartPan],
  );

  const pos = (ball, size) => ({
    left: ball.x * scale,
    top: (ball.y - size / 2) * scale,
    width: size * scale,
    height: size * scale,
  });

  const playerWon = game.result === "blue";

  return (
    <SafeAreaView
      style={styles.container}
      edges={showGameHeader ? ["bottom"] : []}
    >
      {!showGameHeader ? <StatusBar hidden /> : null}

      {showGameHeader ? (
        <GameHeader
          title="撞球"
          onBack={() => router.back()}
          onRestart={restart}
        />
      ) : null}

      <View
        style={styles.center}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;

          if (width > 0 && height > 0) {
            setLayout((prev) =>
              Math.abs(prev.width - width) > 0.5 ||
              Math.abs(prev.height - height) > 0.5
                ? { width, height }
                : prev,
            );

            measureStage();
          }
        }}
      >
        <View
          ref={stageRef}
          style={[styles.stage, stage]}
          onLayout={measureStage}
          {...panResponder.panHandlers}
        >
          {/* 左半区，可视上由中间线分隔。 */}
          <View
            pointerEvents="none"
            style={[
              styles.dragBounds,
              {
                left: 0,
                top: GAME_CONFIG.BALL_MIN_Y * scale,
                width: (W / 2) * scale,
                height: (H - GAME_CONFIG.BALL_MIN_Y) * scale,
              },
            ]}
          />

          {/* 右半区，红球 AI 活动区域。 */}
          <View
            pointerEvents="none"
            style={[
              styles.dragBounds,
              {
                left: (W / 2) * scale,
                top: GAME_CONFIG.BALL_MIN_Y * scale,
                width: (W / 2) * scale,
                height: (H - GAME_CONFIG.BALL_MIN_Y) * scale,
              },
            ]}
          />

          {/* 蓝球 */}
          <Image
            pointerEvents="none"
            source={blueImg}
            style={[styles.ball, pos(game.blue, BLUE_SIZE)]}
          />

          {/* 黄球 */}
          <Image
            pointerEvents="none"
            source={yellowImg}
            style={[styles.ball, pos(game.yellow, YELLOW_SIZE)]}
          />

          {/* 红球 AI */}
          <Image
            pointerEvents="none"
            source={redImg}
            style={[styles.ball, pos(game.red, RED_SIZE)]}
          />

          {/* 左侧进球区域：黄球从这里出去，机器人 / 红方胜利 */}
          <View
            pointerEvents="none"
            style={[
              styles.goalZone,
              {
                left: 0,
                top: 0,
                width: goalZoneWidth,
                height: H * scale,
                borderWidth: goalBorderWidth,
                borderColor: STAGE_BORDER_CONFIG.LEFT_GOAL_BORDER_COLOR,
                backgroundColor: STAGE_BORDER_CONFIG.LEFT_GOAL_FILL_COLOR,
              },
            ]}
          />

          {/* 右侧进球区域：黄球从这里出去，蓝方胜利 */}
          <View
            pointerEvents="none"
            style={[
              styles.goalZone,
              {
                right: 0,
                top: 0,
                width: goalZoneWidth,
                height: H * scale,
                borderWidth: goalBorderWidth,
                borderColor: STAGE_BORDER_CONFIG.RIGHT_GOAL_BORDER_COLOR,
                backgroundColor: STAGE_BORDER_CONFIG.RIGHT_GOAL_FILL_COLOR,
              },
            ]}
          />

          {/* 中间分界线：区分蓝方半场和红方 / AI 半场 */}
          <View
            pointerEvents="none"
            style={[
              styles.middleLine,
              {
                left: (W / 2) * scale - middleLineWidth / 2,
                width: middleLineWidth,
                backgroundColor: STAGE_BORDER_CONFIG.MIDDLE_LINE_COLOR,
              },
            ]}
          />

          {/* 整体舞台边框：显示小球真实活动 / 碰撞区域 */}
          <View
            pointerEvents="none"
            style={[
              styles.stageBorder,
              {
                borderWidth: stageBorderWidth,
                borderColor: STAGE_BORDER_CONFIG.STAGE_BORDER_COLOR,
              },
            ]}
          />
        </View>
      </View>

      <GameResultOverlay
        visible={game.over}
        result={playerWon ? "win" : "lose"}
        title={playerWon ? "蓝色胜利" : "机器人胜利"}
        subtitle="撞球"
        message="拖动蓝球撞击黄球，把黄球送过右侧边界即可获胜。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "蓝色胜利", value: record.wins },
          { label: "机器人胜利", value: record.losses },
        ]}
        primaryLabel="再来一局"
        onPrimaryPress={restart}
        secondaryLabel="返回详情"
        onSecondaryPress={() => {
          unlockOrientationAsync();
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#4f634e",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#4f634e",
  },
  ball: {
    position: "absolute",
    resizeMode: "contain",
    zIndex: 10,
  },
  dragBounds: {
    position: "absolute",
    backgroundColor: "transparent",
  },
  stageBorder: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 60,
  },
  goalZone: {
    position: "absolute",
    zIndex: 40,
  },
  middleLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    zIndex: 45,
  },
});
