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
 * 对应原 p2ball/img：
 * - ground.png
 * - balls.png
 * - balls2.png
 * - dot.png
 */
const groundImg = require("./assets/ground.png");
const ballsImg = require("./assets/balls.png");
const balls2Img = require("./assets/balls2.png");
const dotImg = require("./assets/dot.png");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 版关键逻辑：
 * - new Phaser.Game(500, 860)
 * - P2 gravity.y = 1000
 * - ball spritesheet 32x32，发射球 scale = 0.7，body circle = 12
 * - ball2 spritesheet 48x48
 * - 底部 ground 中心 y = height - 30，高 60
 * - 发射点 world.centerX, 30
 * - 瞄准线 rotation = atan2(pointer.y - 20, pointer.x - 225)
 * - 发射速度 800
 * - 球每 200ms 发射一个
 * - 初始 createShapes(2), createShapes(3), createShapes(4)
 * - 每回合 createShapes(5)，然后所有 shape.y -= 90
 */
const GAME_CONFIG = {
  W: 500, // 原游戏宽度
  H: 860, // 原游戏高度

  BG_COLOR: "#112233", // 原版背景色
  STAGE_PADDING_X: 0, // 保留顶部导航栏，但游戏区域本身不再额外留白
  STAGE_PADDING_Y: 0, // 保留顶部导航栏，但游戏区域本身不再额外留白
  FULLSCREEN_STRETCH: false, // 必须关闭非等比拉伸，避免圆形变椭圆、正方形变长方形

  GRAVITY_Y: 1000, // 原 P2 gravity.y = 1000
  MAX_DT: 1 / 30, // 单帧最大时间，防止切后台后瞬移

  TOP_GROUND_H: 60, // 顶部 ground 视觉高度
  BOTTOM_GROUND_H: 60, // 底部 ground 视觉高度
  GROUND_W: 500, // 顶部/底部蓝色横条宽度，必须覆盖完整舞台
  BOTTOM_GROUND_CENTER_Y: 860 - 30, // 原 bottom ground 中心 y
  BOTTOM_GROUND_TOP: 860 - 60, // 底部 ground 顶部碰撞线

  HOME_X: 500 / 2, // 发射点 X，原 world.centerX
  HOME_Y: 30, // 发射点 Y
  HOME_FRAME: 3, // 原 home 使用 ball frame 3
  HOME_SCALE: 1.2, // 原 home.scale.setTo(1.2)

  AIM_ORIGIN_X: 225, // 原源码 atan2(p.y - 20, p.x - 225)
  AIM_ORIGIN_Y: 20, // 原源码 atan2(p.y - 20, p.x - 225)
  AIM_LINE_X: 500 / 2, // 原 line.x = world.centerX
  AIM_LINE_Y: 30, // 原 line.y = 30
  AIM_LINE_W: 500 / 2, // 原 line width = world.centerX
  AIM_DOT_SIZE: 16, // 原 dot tileSprite height = 16
  AIM_DOT_GAP: 14, // 瞄准线每个 dot 之间的间距
  AIM_DOT_COUNT: 18, // 瞄准线 dot 数量
  AIM_LINE_VISUAL_OFFSET_X: 0, // 瞄准线整体 X 微调，正常保持 0
  AIM_LINE_VISUAL_OFFSET_Y: 0, // 瞄准线整体 Y 微调，正常保持 0

  SHOW_STAGE_BORDER: false, // 是否显示游戏区域外边框
  SHOW_INNER_GUIDES: false, // 是否显示顶部/底部碰撞辅助线
  STAGE_BORDER_COLOR: "rgba(255,255,255,0.75)", // 游戏区域边框颜色
  STAGE_BORDER_WIDTH: 2, // 游戏区域边框宽度，按舞台缩放
  STAGE_INNER_GUIDE_COLOR: "rgba(255,255,255,0.18)", // 顶部/底部碰撞边界辅助线颜色
  STAGE_INNER_GUIDE_WIDTH: 1, // 顶部/底部碰撞边界辅助线宽度

  ENABLE_HAPTICS: true, // 球撞击时触发手机震动反馈
  HAPTIC_LIGHT_MS: 12, // 普通撞击震动时长
  HAPTIC_STRONG_MS: 22, // 击中砖块/底部回收时震动时长
  HAPTIC_MIN_INTERVAL_MS: 55, // 多球连续撞击时的最小震动间隔，避免震动过密

  FIRE_SPEED: 800, // 原 _velocityFromRotation(line.rotation, 800)
  BALL_DELAY: 0.2, // 原 game.time.events.add(200*i)
  BALL_RADIUS: 12, // 原 ball.body.setCircle(12)
  BALL_DISPLAY_SCALE: 0.7, // 原 ball.scale.set(0.7)
  BALL_RESTITUTION: 0.98, // 原 ball/world restitution 0.98
  BALL_FRAME: 0, // 发射球使用 ball frame 0

  BRICK_SIZE: 48, // ball2 单帧 48x48
  RECT_BODY_SIZE: 44, // shapeID==1 setRectangle(44,44)
  CIRCLE_BODY_RADIUS: 22, // shapeID==2 setCircle(22)
  TRIANGLE_BODY_RADIUS: 24, // shapeID==3 polygon 近似碰撞半径
  BRICK_START_X: 65, // 原 x = 65 + j * 90 + 45 * (_xrow % 2)
  BRICK_GAP_X: 90, // 原横向间距
  BRICK_ROW_Y_BASE: 300, // 原 y = 300 + i * 90
  BRICK_ROW_GAP_Y: 90, // 每回合上移 90
  BRICK_NEW_ROW_INDEX: 5, // 每回合 createShapes(5)
  BRICK_INITIAL_ROWS: [2, 3, 4], // 初始 createShapes(2/3/4)
  BRICK_TOP_GAME_OVER_Y: 60, // 原 if shape.body.y - 90 < 60 game over
  BRICK_SHIFT_TIME: 0.2, // 原 tween 200ms

  LEVEL_ROWS: 10, // 原 _xrow = (_xrow + 1) % 10
  LEVEL_TOAST_TIME: 1.1, // 原 300 + 500 + 300 ms
  LEVEL_TOAST_START_Y: 860 / 2, // 原 tweenText.y = world.centerY

  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;

const BALL_SHEET = { w: 128, h: 32 };
const SHAPE_SHEET = { w: 192, h: 48 };

function Sprite({
  source,
  sheet,
  frame,
  scale = 1,
  scaleX = scale,
  scaleY = scale,
  style,
  rotation = 0,
  opacity = 1,
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: snapPx(frame.w * scaleX),
          height: snapPx(frame.h * scaleY),
          overflow: "hidden",
          opacity,
          transform: [{ rotate: `${rotation}deg` }],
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
          left: -frame.x * scaleX,
          top: -frame.y * scaleY,
          width: sheet.w * scaleX,
          height: sheet.h * scaleY,
        }}
      />
    </View>
  );
}

function ballFrame(index) {
  return { x: index * 32, y: 0, w: 32, h: 32 };
}

function shapeFrame(type) {
  /**
   * 原源码 shapeID = between(1,3)，直接作为 spritesheet frame。
   * 所以这里也是 type * 48。
   */
  return { x: type * 48, y: 0, w: 48, h: 48 };
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random()}`;
}

function normalizeVector(x, y) {
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d };
}

function velocityFromRotation(rotation, speed) {
  return {
    x: Math.cos(rotation) * speed,
    y: Math.sin(rotation) * speed,
  };
}

function snapPx(value) {
  return Math.max(1, Math.round(value));
}

function reflectVelocity(
  vx,
  vy,
  nx,
  ny,
  restitution = GAME_CONFIG.BALL_RESTITUTION,
) {
  const dot = vx * nx + vy * ny;
  return {
    x: (vx - 2 * dot * nx) * restitution,
    y: (vy - 2 * dot * ny) * restitution,
  };
}

function makeBrick(game, rowIndex) {
  const type = randInt(1, 3);
  const angle = randInt(0, 11) * 30;
  return {
    id: makeId("shape"),
    x: 0,
    y: 0,
    type,
    hp: randInt(game.ballNum, game.ballNum * 4),
    angle,
    dead: false,
    rowIndex,
  };
}

function levelUp(game) {
  game.level += 1;
  game.ballNum = game.level + 2;

  game.levelToast = {
    text: `LEVEL - ${game.level}`,
    t: 0,
    duration: GAME_CONFIG.LEVEL_TOAST_TIME,
    y: GAME_CONFIG.LEVEL_TOAST_START_Y,
    alpha: 0,
  };
}

function createShapes(game, rowIndex) {
  /**
   * 原源码：
   * if(_xrow == 0) _levelUp();
   */
  if (game.xrow === 0) {
    levelUp(game);
  }

  /**
   * 原源码：
   * col = 5 - (_xrow % 2)
   * x = 65 + j * 90 + 45 * (_xrow % 2)
   * y = 300 + i * 90
   */
  const col = 5 - (game.xrow % 2);
  const offset = 45 * (game.xrow % 2);

  for (let j = 0; j < col; j += 1) {
    const brick = makeBrick(game, rowIndex);
    brick.x = GAME_CONFIG.BRICK_START_X + j * GAME_CONFIG.BRICK_GAP_X + offset;
    brick.y =
      GAME_CONFIG.BRICK_ROW_Y_BASE + rowIndex * GAME_CONFIG.BRICK_ROW_GAP_Y;
    game.bricks.push(brick);
  }

  /**
   * 原源码：
   * _xrow = (_xrow + 1) % 10
   */
  game.xrow = (game.xrow + 1) % GAME_CONFIG.LEVEL_ROWS;
}

function makeGame() {
  const game = {
    over: false,
    going: false,
    holding: false,

    score: 0,
    level: 0,
    ballNum: 3,
    ballKill: 0,
    xrow: 0,

    balls: [],
    bricks: [],
    aim: null,

    shift: null,
    levelToast: null,
  };

  /**
   * 原源码 create:
   * for (var i=2; i<5; i++) this._createShapes(i)
   */
  GAME_CONFIG.BRICK_INITIAL_ROWS.forEach((rowIndex) => {
    createShapes(game, rowIndex);
  });

  return game;
}

function makeSnapshot(game) {
  return {
    over: game.over,
    going: game.going,
    holding: game.holding,
    score: game.score,
    level: game.level,
    ballNum: game.ballNum,
    ballKill: game.ballKill,
    xrow: game.xrow,
    balls: game.balls.map((ball) => ({ ...ball })),
    bricks: game.bricks.map((brick) => ({ ...brick })),
    aim: game.aim ? { ...game.aim } : null,
    shift: game.shift ? { ...game.shift } : null,
    levelToast: game.levelToast ? { ...game.levelToast } : null,
  };
}

function collideCircleBrick(ball, brick) {
  const dx = ball.x - brick.x;
  const dy = ball.y - brick.y;

  let nx = 0;
  let ny = 0;
  let penetration = 0;

  if (brick.type === 2) {
    /**
     * 原 shapeID 2 是圆形。
     */
    const limit = GAME_CONFIG.BALL_RADIUS + GAME_CONFIG.CIRCLE_BODY_RADIUS;
    const dist = Math.hypot(dx, dy);

    if (dist >= limit || dist <= 0.0001) return null;

    nx = dx / dist;
    ny = dy / dist;
    penetration = limit - dist;
  } else if (brick.type === 1) {
    /**
     * 原 shapeID 1 是矩形 44x44。
     * 这里做旋转矩形碰撞。
     */
    const a = (-brick.angle * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    const localX = dx * cos - dy * sin;
    const localY = dx * sin + dy * cos;

    const half = GAME_CONFIG.RECT_BODY_SIZE / 2;
    const closestX = Math.max(-half, Math.min(half, localX));
    const closestY = Math.max(-half, Math.min(half, localY));

    let diffX = localX - closestX;
    let diffY = localY - closestY;
    let dist = Math.hypot(diffX, diffY);

    if (dist > GAME_CONFIG.BALL_RADIUS) return null;

    if (dist < 0.0001) {
      /**
       * 球心进入矩形内部时，选择离边最近的轴推出。
       */
      const px = half - Math.abs(localX);
      const py = half - Math.abs(localY);

      if (px < py) {
        diffX = localX >= 0 ? 1 : -1;
        diffY = 0;
        penetration = GAME_CONFIG.BALL_RADIUS + px;
      } else {
        diffX = 0;
        diffY = localY >= 0 ? 1 : -1;
        penetration = GAME_CONFIG.BALL_RADIUS + py;
      }

      dist = 1;
    } else {
      penetration = GAME_CONFIG.BALL_RADIUS - dist;
    }

    /**
     * 法线从局部坐标转回世界坐标。
     */
    const wa = (brick.angle * Math.PI) / 180;
    const wcos = Math.cos(wa);
    const wsin = Math.sin(wa);
    const lnx = diffX / dist;
    const lny = diffY / dist;

    nx = lnx * wcos - lny * wsin;
    ny = lnx * wsin + lny * wcos;
  } else {
    /**
     * 原 shapeID 3 是三角形 polygon。
     * 为了在 RN 无物理库下稳定运行，用近似圆碰撞。
     */
    const limit = GAME_CONFIG.BALL_RADIUS + GAME_CONFIG.TRIANGLE_BODY_RADIUS;
    const dist = Math.hypot(dx, dy);

    if (dist >= limit || dist <= 0.0001) return null;

    nx = dx / dist;
    ny = dy / dist;
    penetration = limit - dist;
  }

  return { nx, ny, penetration };
}

function startShiftUp(game) {
  /**
   * 原源码 _shapesUp：
   * 先 createShapes(5)，再所有 shape.body.y -= 90。
   */
  createShapes(game, GAME_CONFIG.BRICK_NEW_ROW_INDEX);

  let shouldOver = false;

  const starts = {};
  game.bricks.forEach((brick) => {
    starts[brick.id] = brick.y;

    const topY = brick.y - GAME_CONFIG.BRICK_ROW_GAP_Y;
    if (topY < GAME_CONFIG.BRICK_TOP_GAME_OVER_Y) {
      shouldOver = true;
    }
  });

  game.shift = {
    t: 0,
    duration: GAME_CONFIG.BRICK_SHIFT_TIME,
    starts,
  };

  if (shouldOver) {
    game.over = true;
  }
}

export default function P2BallGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;
  const [playArea, setPlayArea] = useState({
    width: viewWidth,
    height: Math.max(320, viewHeight - 88),
  });

  const playW = Math.max(220, playArea.width || viewWidth);
  const playH = Math.max(
    320,
    playArea.height || Math.max(320, viewHeight - 88),
  );

  /**
   * 必须使用唯一等比缩放。
   *
   * 之前 sx = playW / W、sy = playH / H 时，只要手机/平板比例和 500x860 不一致，
   * 球、砖块、dot 就会被 X/Y 分别拉伸，造成圆形变椭圆、正方形变长方形。
   */
  const uniformScale = Math.max(0.1, Math.min(playW / W, playH / H));
  const sx = uniformScale;
  const sy = uniformScale;
  const uiScale = uniformScale;
  const stageW = W * uniformScale;
  const stageH = H * uniformScale;

  const gameRef = useRef(makeGame());
  const [game, setGame] = useState(() => makeSnapshot(gameRef.current));

  const [rewardGiven, setRewardGiven] = useState(false);

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);
  const stageRef = useRef(null);
  const stageOffsetRef = useRef({ x: 0, y: 0 });
  const lastHapticAtRef = useRef(0);

  const triggerHaptic = useCallback((strong = false) => {
    if (!GAME_CONFIG.ENABLE_HAPTICS) return;
    if (typeof Vibration?.vibrate !== "function") return;

    const now = Date.now();
    if (now - lastHapticAtRef.current < GAME_CONFIG.HAPTIC_MIN_INTERVAL_MS) {
      return;
    }

    lastHapticAtRef.current = now;
    Vibration.vibrate(
      strong ? GAME_CONFIG.HAPTIC_STRONG_MS : GAME_CONFIG.HAPTIC_LIGHT_MS,
    );
  }, []);

  const commit = useCallback(() => {
    setGame(makeSnapshot(gameRef.current));
  }, []);

  const finish = useCallback(() => {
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
    Vibration.cancel?.();
    lastHapticAtRef.current = 0;
    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame();
    commit();
  }, [commit]);

  const measureStage = useCallback(() => {
    requestAnimationFrame(() => {
      stageRef.current?.measureInWindow((x, y) => {
        stageOffsetRef.current = { x, y };
      });
    });
  }, []);

  useEffect(() => {
    measureStage();
  }, [measureStage, stageW, stageH]);

  const eventPoint = useCallback(
    (event) => {
      const { pageX, pageY } = event.nativeEvent;
      const offset = stageOffsetRef.current;

      return {
        x: (pageX - offset.x) / sx,
        y: (pageY - offset.y) / sy,
      };
    },
    [sx, sy],
  );

  const startAim = useCallback(
    (event) => {
      const g = gameRef.current;

      if (g.over) {
        restart();
        return;
      }

      if (g.going || g.holding || g.shift) return;

      measureStage();

      const p = eventPoint(event);

      g.holding = true;
      g.aim = p;

      commit();
    },
    [commit, eventPoint, measureStage, restart],
  );

  const moveAim = useCallback(
    (event) => {
      const g = gameRef.current;

      if (!g.holding || g.going || g.over) return;

      g.aim = eventPoint(event);

      commit();
    },
    [commit, eventPoint],
  );

  const fire = useCallback(() => {
    const g = gameRef.current;

    if (!g.holding || !g.aim || g.going || g.over) return;

    /**
     * 原源码：
     * line.rotation = atan2(p.y - 20, p.x - 225)
     * velocityFromRotation(line.rotation, 800)
     */
    const angle = Math.atan2(
      g.aim.y - GAME_CONFIG.AIM_ORIGIN_Y,
      g.aim.x - GAME_CONFIG.AIM_ORIGIN_X,
    );

    const velocity = velocityFromRotation(angle, GAME_CONFIG.FIRE_SPEED);

    g.balls = Array.from({ length: g.ballNum }, (_, i) => ({
      id: makeId("ball"),
      x: GAME_CONFIG.HOME_X,
      y: GAME_CONFIG.HOME_Y,
      vx: velocity.x,
      vy: velocity.y,
      delay: i * GAME_CONFIG.BALL_DELAY,
      alive: true,
      gravity: false,
      hitCooldown: {},
    }));

    g.ballKill = 0;
    g.going = true;
    g.holding = false;
    g.aim = null;

    commit();
  }, [commit]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderGrant: startAim,
        onPanResponderMove: moveAim,
        onPanResponderRelease: fire,
        onPanResponderTerminate: fire,
      }),
    [fire, moveAim, startAim],
  );

  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;

      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;

      if (!g.over) {
        /**
         * Level 飘字动画。
         */
        if (g.levelToast) {
          g.levelToast.t += dt / g.levelToast.duration;
          const t = Math.min(1, g.levelToast.t);

          if (t < 0.27) {
            g.levelToast.y = GAME_CONFIG.LEVEL_TOAST_START_Y - 100 * (t / 0.27);
            g.levelToast.alpha = 0.8 * (t / 0.27);
          } else if (t < 0.73) {
            g.levelToast.y =
              GAME_CONFIG.LEVEL_TOAST_START_Y - 100 - 50 * ((t - 0.27) / 0.46);
            g.levelToast.alpha = 0.8;
          } else {
            g.levelToast.y =
              GAME_CONFIG.LEVEL_TOAST_START_Y - 150 - 100 * ((t - 0.73) / 0.27);
            g.levelToast.alpha = 0.8 * (1 - (t - 0.73) / 0.27);
          }

          if (t >= 1) {
            g.levelToast = null;
          }
        }

        /**
         * 砖块整体上移动画。
         */
        if (g.shift) {
          g.shift.t += dt / g.shift.duration;
          const t = Math.min(1, g.shift.t);

          g.bricks.forEach((brick) => {
            const startY = g.shift.starts[brick.id] ?? brick.y;
            brick.y = startY - GAME_CONFIG.BRICK_ROW_GAP_Y * t;
          });

          if (t >= 1) {
            g.shift = null;
          }
        }

        if (g.going) {
          let activeOrWaiting = 0;

          g.balls.forEach((ball) => {
            if (!ball.alive) return;

            if (ball.delay > 0) {
              ball.delay -= dt;
              activeOrWaiting += 1;
              return;
            }

            const oldX = ball.x;
            const oldY = ball.y;

            if (ball.gravity) {
              ball.vy += GAME_CONFIG.GRAVITY_Y * dt;
            }

            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;

            /**
             * P2 世界边界近似：
             * 原版主要依靠 P2 world bounds，这里手动做四周反弹。
             */
            if (ball.x < GAME_CONFIG.BALL_RADIUS) {
              ball.x = GAME_CONFIG.BALL_RADIUS;
              ball.vx = Math.abs(ball.vx) * GAME_CONFIG.BALL_RESTITUTION;
              ball.gravity = true;
              triggerHaptic(false);
            }

            if (ball.x > W - GAME_CONFIG.BALL_RADIUS) {
              ball.x = W - GAME_CONFIG.BALL_RADIUS;
              ball.vx = -Math.abs(ball.vx) * GAME_CONFIG.BALL_RESTITUTION;
              ball.gravity = true;
              triggerHaptic(false);
            }

            if (ball.y < GAME_CONFIG.BALL_RADIUS) {
              ball.y = GAME_CONFIG.BALL_RADIUS;
              ball.vy = Math.abs(ball.vy) * GAME_CONFIG.BALL_RESTITUTION;
              ball.gravity = true;
              triggerHaptic(false);
            }

            /**
             * 原版 ground 碰撞：
             * b1.sprite.kill();
             * _ballKill++;
             */
            if (
              ball.y + GAME_CONFIG.BALL_RADIUS >=
              GAME_CONFIG.BOTTOM_GROUND_TOP
            ) {
              ball.alive = false;
              g.ballKill += 1;
              triggerHaptic(true);

              if (g.ballKill >= g.ballNum) {
                startShiftUp(g);
              }

              return;
            }

            /**
             * 砖块碰撞。
             */
            for (const brick of g.bricks) {
              if (brick.dead || brick.hp <= 0) continue;

              const lastHit = ball.hitCooldown[brick.id] || 0;
              if (lastHit > 0) {
                ball.hitCooldown[brick.id] = Math.max(0, lastHit - dt);
                continue;
              }

              const hit = collideCircleBrick(ball, brick);
              if (!hit) continue;

              /**
               * 原版 ball 第一次碰到非 ball 后 gravityScale = 1。
               */
              ball.gravity = true;

              ball.x += hit.nx * Math.max(1, hit.penetration);
              ball.y += hit.ny * Math.max(1, hit.penetration);

              const reflected = reflectVelocity(
                ball.vx,
                ball.vy,
                hit.nx,
                hit.ny,
              );
              ball.vx = reflected.x;
              ball.vy = reflected.y;

              brick.hp -= 1;
              g.score += 1;
              triggerHaptic(true);

              if (brick.hp <= 0) {
                brick.dead = true;
              }

              ball.hitCooldown[brick.id] = 0.08;
              break;
            }

            /**
             * 避免数值异常导致球永远不回收。
             */
            if (
              ball.y > H + 120 ||
              !Number.isFinite(ball.x) ||
              !Number.isFinite(ball.y)
            ) {
              ball.alive = false;
              g.ballKill += 1;

              if (g.ballKill >= g.ballNum) {
                startShiftUp(g);
              }

              return;
            }

            activeOrWaiting += 1;
          });

          g.bricks = g.bricks.filter((brick) => !brick.dead && brick.hp > 0);
          g.balls = g.balls.filter((ball) => ball.alive || ball.delay > 0);

          if (g.ballKill >= g.ballNum && g.going) {
            g.going = false;
            g.holding = false;
            g.aim = null;
          }

          /**
           * 如果所有球都被过滤掉，但还没有进入下一回合，也兜底处理。
           */
          if (activeOrWaiting === 0 && g.going) {
            g.going = false;
            g.holding = false;
            g.aim = null;
          }
        }

        if (g.over) {
          finish();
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

  const g = game;

  const aimAngle =
    g.aim == null
      ? 0
      : Math.atan2(
          g.aim.y - GAME_CONFIG.AIM_ORIGIN_Y,
          g.aim.x - GAME_CONFIG.AIM_ORIGIN_X,
        );

  const aimVisualAngle = aimAngle;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="P2 物理弹球"
        onBack={() => router.back()}
        onRestart={restart}
      />

      <View
        style={styles.center}
        onLayout={(event) => {
          const { width: layoutW, height: layoutH } = event.nativeEvent.layout;
          if (layoutW > 0 && layoutH > 0) {
            setPlayArea((prev) =>
              Math.abs(prev.width - layoutW) > 0.5 ||
              Math.abs(prev.height - layoutH) > 0.5
                ? { width: layoutW, height: layoutH }
                : prev,
            );
          }
        }}
      >
        <View
          ref={stageRef}
          style={[
            styles.stage,
            {
              width: stageW,
              height: stageH,
            },
          ]}
          onLayout={measureStage}
          {...panResponder.panHandlers}
        >
          <Image
            pointerEvents="none"
            source={groundImg}
            style={[
              styles.topGround,
              {
                width: GAME_CONFIG.GROUND_W * sx,
                height: GAME_CONFIG.TOP_GROUND_H * sy,
                opacity: 0.5,
              },
            ]}
            resizeMode="stretch"
          />

          <Image
            pointerEvents="none"
            source={groundImg}
            style={[
              styles.bottomGround,
              {
                width: GAME_CONFIG.GROUND_W * sx,
                height: GAME_CONFIG.BOTTOM_GROUND_H * sy,
              },
            ]}
            resizeMode="stretch"
          />

          <Sprite
            source={ballsImg}
            sheet={BALL_SHEET}
            frame={ballFrame(GAME_CONFIG.HOME_FRAME)}
            scaleX={GAME_CONFIG.HOME_SCALE * sx}
            scaleY={GAME_CONFIG.HOME_SCALE * sy}
            opacity={!g.over && !g.going ? 1 : 0.5}
            style={[
              styles.abs,
              {
                left: (GAME_CONFIG.HOME_X - 16 * GAME_CONFIG.HOME_SCALE) * sx,
                top: (GAME_CONFIG.HOME_Y - 16 * GAME_CONFIG.HOME_SCALE) * sy,
              },
            ]}
          />

          <Text
            pointerEvents="none"
            style={[
              styles.score,
              {
                left: 10 * sx,
                top: 30 * sy,
                fontSize: 20 * uiScale,
              },
            ]}
          >
            {g.score}
          </Text>

          <Text
            pointerEvents="none"
            style={[
              styles.level,
              {
                right: 10 * sx,
                top: 30 * sy,
                fontSize: 20 * uiScale,
              },
            ]}
          >
            {g.ballNum}
          </Text>

          {g.aim ? (
            <View
              pointerEvents="none"
              style={[
                styles.aimPivot,
                {
                  left:
                    (GAME_CONFIG.AIM_LINE_X +
                      GAME_CONFIG.AIM_LINE_VISUAL_OFFSET_X) *
                    sx,
                  top:
                    (GAME_CONFIG.AIM_LINE_Y +
                      GAME_CONFIG.AIM_LINE_VISUAL_OFFSET_Y) *
                    sy,
                  transform: [{ rotate: `${aimVisualAngle}rad` }],
                },
              ]}
            >
              {/*
                RN 的 transform 默认围绕 View 中心旋转。
                原版 Phaser 的 line.anchor.set(0, 0.5)，是围绕左侧中点旋转。
                所以这里用一个 0 尺寸 pivot 容器放在发射点，
                dot 们从 pivot 的右侧开始排列，避免瞄准线偏移。
              */}
              {Array.from({ length: GAME_CONFIG.AIM_DOT_COUNT }).map((_, i) => (
                <Image
                  key={i}
                  source={dotImg}
                  style={{
                    position: "absolute",
                    left: i * GAME_CONFIG.AIM_DOT_GAP * sx,
                    top: (-GAME_CONFIG.AIM_DOT_SIZE / 2) * sy,
                    width: snapPx(GAME_CONFIG.AIM_DOT_SIZE * uiScale),
                    height: snapPx(GAME_CONFIG.AIM_DOT_SIZE * uiScale),
                  }}
                  resizeMode="stretch"
                />
              ))}
            </View>
          ) : null}

          {g.bricks.map((brick) => (
            <View
              key={brick.id}
              pointerEvents="none"
              style={[
                styles.brickWrap,
                {
                  left: (brick.x - GAME_CONFIG.BRICK_SIZE / 2) * sx,
                  top: (brick.y - GAME_CONFIG.BRICK_SIZE / 2) * sy,
                  width: snapPx(GAME_CONFIG.BRICK_SIZE * uiScale),
                  height: snapPx(GAME_CONFIG.BRICK_SIZE * uiScale),
                },
              ]}
            >
              <Sprite
                source={balls2Img}
                sheet={SHAPE_SHEET}
                frame={shapeFrame(brick.type)}
                scaleX={sx}
                scaleY={sy}
                rotation={brick.angle}
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                }}
              />

              <Text
                pointerEvents="none"
                style={[
                  styles.brickHp,
                  {
                    left: 0,
                    top: 11 * sy,
                    width: snapPx(GAME_CONFIG.BRICK_SIZE * uiScale),
                    fontSize: 20 * uiScale,
                  },
                ]}
              >
                {brick.hp}
              </Text>
            </View>
          ))}

          {g.balls
            .filter((ball) => ball.alive && ball.delay <= 0)
            .map((ball) => (
              <Sprite
                key={ball.id}
                source={ballsImg}
                sheet={BALL_SHEET}
                frame={ballFrame(GAME_CONFIG.BALL_FRAME)}
                scaleX={GAME_CONFIG.BALL_DISPLAY_SCALE * sx}
                scaleY={GAME_CONFIG.BALL_DISPLAY_SCALE * sy}
                style={[
                  styles.abs,
                  {
                    left: (ball.x - 16 * GAME_CONFIG.BALL_DISPLAY_SCALE) * sx,
                    top: (ball.y - 16 * GAME_CONFIG.BALL_DISPLAY_SCALE) * sy,
                  },
                ]}
              />
            ))}

          {g.levelToast ? (
            <Text
              pointerEvents="none"
              style={[
                styles.levelToast,
                {
                  left: 0,
                  top: g.levelToast.y * sy,
                  width: W * sx,
                  fontSize: 36 * uiScale,
                  opacity: g.levelToast.alpha,
                },
              ]}
            >
              {g.levelToast.text}
            </Text>
          ) : null}

          {GAME_CONFIG.SHOW_STAGE_BORDER ? (
            <View
              pointerEvents="none"
              style={[
                styles.stageBorder,
                {
                  borderWidth: Math.max(
                    1,
                    GAME_CONFIG.STAGE_BORDER_WIDTH * uiScale,
                  ),
                  borderColor: GAME_CONFIG.STAGE_BORDER_COLOR,
                },
              ]}
            />
          ) : null}

          {GAME_CONFIG.SHOW_INNER_GUIDES ? (
            <>
              <View
                pointerEvents="none"
                style={[
                  styles.innerGuide,
                  {
                    top: GAME_CONFIG.BALL_RADIUS * sy,
                    height: Math.max(
                      1,
                      GAME_CONFIG.STAGE_INNER_GUIDE_WIDTH * uiScale,
                    ),
                    backgroundColor: GAME_CONFIG.STAGE_INNER_GUIDE_COLOR,
                  },
                ]}
              />

              <View
                pointerEvents="none"
                style={[
                  styles.innerGuide,
                  {
                    top: GAME_CONFIG.BOTTOM_GROUND_TOP * sy,
                    height: Math.max(
                      1,
                      GAME_CONFIG.STAGE_INNER_GUIDE_WIDTH * uiScale,
                    ),
                    backgroundColor: GAME_CONFIG.STAGE_INNER_GUIDE_COLOR,
                  },
                ]}
              />
            </>
          ) : null}
        </View>
      </View>

      <GameResultOverlay
        visible={g.over}
        result="lose"
        title="Game Over"
        subtitle="P2 物理弹球"
        message="拖动瞄准并发射弹球，击碎不断上升的几何砖块。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "本局得分", value: g.score },
          { label: "关卡", value: g.level },
          { label: "球数", value: g.ballNum },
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
    backgroundColor: GAME_CONFIG.BG_COLOR,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GAME_CONFIG.BG_COLOR,
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: GAME_CONFIG.BG_COLOR,
  },
  abs: {
    position: "absolute",
  },
  topGround: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  bottomGround: {
    position: "absolute",
    left: 0,
    bottom: 0,
  },
  score: {
    position: "absolute",
    color: "#fff",
    fontWeight: "400",
    textAlignVertical: "center",
    zIndex: 30,
  },
  level: {
    position: "absolute",
    color: "#fff",
    fontWeight: "400",
    textAlign: "right",
    textAlignVertical: "center",
    zIndex: 30,
  },
  aimPivot: {
    position: "absolute",
    width: 0,
    height: 0,
    overflow: "visible",
    zIndex: 20,
  },
  brickWrap: {
    position: "absolute",
    zIndex: 10,
  },
  brickHp: {
    position: "absolute",
    color: "#f00",
    textAlign: "center",
    fontWeight: "400",
    zIndex: 12,
  },
  levelToast: {
    position: "absolute",
    color: "#fff",
    textAlign: "center",
    fontWeight: "400",
    zIndex: 40,
  },
  stageBorder: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 60,
  },
  innerGuide: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 55,
  },
});
