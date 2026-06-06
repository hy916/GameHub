import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

/**
 * ============================================================
 * 资源图片配置
 * ============================================================
 *
 * 注意：
 * 1. 这里的 require 路径需要和你项目里的图片目录保持一致。
 * 2. 原代码里定义的是 appleWaterFront / appleWaterBack，
 *    但是渲染时使用了 Images.applewaterHou / Images.applewaterQian。
 *    这里已统一修正为 appleWaterBack / appleWaterFront。
 */
const Images = {
  background: require("./img/bg_apple.png"),
  bg: require("./img/bg_lianxu.png"),
  start: require("./img/start.png"),
  restart: require("./img/restart.png"),
  player: require("./img/player1.png"),
  lemon: require("./img/lemon.png"),
  appleGround: require("./img/apple_ground.png"),
  appleWaterFront: require("./img/applewater_qian.png"),
  appleWaterBack: require("./img/applewater_hou.png"),
  water1: require("./img/water1.png"),
  water2: require("./img/water2.png"),
};

const DESIGN_W = 512;
const DESIGN_H = 1024;

const PLAYER_SRC = { w: 122, h: 180 };
const LEMON_SRC = { w: 170, h: 170 };
const START_SRC = { w: 308, h: 108 };
const RESTART_SRC = { w: 243, h: 80 };
const GROUND_SRC = { w: 1024, h: 184 };
const WATER_SRC = { w: 1024, h: 128 };
const SMALL_WATER_SRC = { w: 446, h: 90 };

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 后续调游戏效果，优先改这里。
 */
const GAME_CONFIG = {
  PLAYER_SCALE: 0.3, // 雪糕大小
  PLAYER_BOTTOM_OFFSET: 150, // 雪糕底部上下位置，越大越往上
  FRUIT_SCALE: 0.7, // 顶部水果 / 转动物体大小
  START_FRUIT_CENTER_Y: 100, // 开始页水果 Y 坐标
  PLAY_FRUIT_CENTER_Y: 100, // 游戏中水果 Y 坐标
  ROTATE_RADIUS: 60, // 雪糕围绕水果旋转半径
  ROTATE_SPEED: 3, // 转动速度，越大越快
  FIRST_SHOOT_SPEED: 1000, // 第一次向上发射速度
  NEXT_SHOOT_VECTOR_SCALE: 4, // 后续发射速度倍率
  CREATE_FRUIT_INTERVAL: 3.3, // 水果生成间隔，单位秒
  FRUIT_FALL_SPEED: 100, // 水果下落速度
  FRUIT_MOVE_TIME: 5, // 水果水平移动时间系数，越小越快
  BG_SCROLL_SPEED: 120, // 背景滚动速度
  WATER_STRIP_SPEED: 80, // 水波横向移动速度
  SMALL_WATER_FLOAT_RANGE: 10, // 小水波上下浮动幅度
  WATER1_BOTTOM_OFFSET: 100, //小水波1距离底部的高度
  WATER2_BOTTOM_OFFSET: 100, //小水波2距离底部的高度
  SMALL_WATER_SCALE: 1, //底部两个小水波的显示缩放
  WATER_BACK_BOTTOM_OFFSET: 100, //后层横向水波距离底部的高度
  WATER_FRONT_BOTTOM_OFFSET: 130, //前层横向水波距离底部的高度
  GROUND_SCALE: 0.5, // 底部苹果地面的高度缩放
  START_BUTTON_SCALE: 0.5, //开始按钮缩放
  RESTART_BUTTON_SCALE: 0.5, //重新开始按钮缩放
  RESTART_BUTTON_BOTTOM_OFFSET: 300, //重新开始按钮距离底部的高度
  PLAYER_HIT_RATIO: 0.35, //雪糕碰撞范围比例
  FRUIT_HIT_RATIO: 0.45, //水果碰撞范围比例
  MAX_DT: 0.066, //每帧最大时间间隔，单位秒
  FRUIT_SPAWN_CENTER_X_RATIO: 0.55, //水果生成中心位置
  FRUIT_SPAWN_RANGE: 200, //水果左右生成范围
  FRUIT_HORIZONTAL_DRIFT: 0.3, //水果水平移动强度
};

/**
 * 计算两个点之间的距离
 */
function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 计算点 a 指向点 b 的角度
 */
function angleBetween(a, b) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/**
 * 生成 min 到 max 之间的随机数
 */
function rand(min, max) {
  return min + Math.random() * (max - min);
}

export default function App() {
  const { width, height } = useWindowDimensions();

  // 横向缩放比例
  const sx = width / DESIGN_W;

  // 纵向缩放比例
  const sy = height / DESIGN_H;

  // 等比缩放比例，用于雪糕、水果等需要保持比例的物体
  const s = Math.min(sx, sy);

  // 游戏状态，避免每帧 setState 存大量数据
  const game = useRef(null);

  // requestAnimationFrame id
  const raf = useRef(0);

  // 强制刷新页面
  const [, force] = useState(0);

  /**
   * 重置游戏
   *
   * mode:
   * - start：开始页
   * - play：游戏中
   */
  const reset = (mode = "start") => {
    const lemonSize = LEMON_SRC.w * GAME_CONFIG.FRUIT_SCALE * s;
    const playerW = PLAYER_SRC.w * GAME_CONFIG.PLAYER_SCALE * s;
    const playerH = PLAYER_SRC.h * GAME_CONFIG.PLAYER_SCALE * s;

    const centerY =
      mode === "start"
        ? GAME_CONFIG.START_FRUIT_CENTER_Y * sy
        : GAME_CONFIG.PLAY_FRUIT_CENTER_Y * sy;

    // 初始水果，也是第一个旋转目标
    const lemon = {
      id: 1,
      x: width / 2,
      y: centerY,
      vx: 0,
      vy: 0,
      size: lemonSize,
      ff: true, // 是否可以被碰撞
      rotation: 0,
      alive: true,
      tweenDir: 0,
    };

    game.current = {
      mode,
      time: 0,
      lastFruitTime: 0,
      bgScrollY: 0,
      qianX: 0,
      houX: 0,
      waterPhase: 0,
      fruitRotation: 0,
      fruitAngle: true,
      angleDeg: GAME_CONFIG.ROTATE_SPEED,
      lemonF: false, // 是否挂在水果上旋转
      overlapFlag: false, // 是否开启碰撞检测
      tapdownFlag: false, // 点击锁，防止飞行中重复点击
      firstFlag: 1, // 第一次发射标记
      target: lemon,
      tcenter: lemon,
      playerSpeed: 0,
      player: {
        x: width / 2,
        y: height - GAME_CONFIG.PLAYER_BOTTOM_OFFSET * sy,
        vx: 0,
        vy: 0,
        w: playerW,
        h: playerH,
        rotation: 0,
      },
      fruits: [lemon],
      gameOver: false,
    };

    force((v) => v + 1);
  };

  useEffect(() => {
    reset("start");
    return () => cancelAnimationFrame(raf.current);
  }, [width, height]);

  useEffect(() => {
    let last = Date.now();

    const tick = () => {
      const nowMs = Date.now();
      const dt = Math.min((nowMs - last) / 1000, GAME_CONFIG.MAX_DT);
      last = nowMs;

      step(dt);
      force((v) => v + 1);

      raf.current = requestAnimationFrame(tick);
    };

    raf.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf.current);
  }, [width, height]);

  /**
   * 点击开始按钮
   */
  const startPlay = () => reset("play");

  /**
   * 点击屏幕发射雪糕
   */
  const tap = () => {
    const g = game.current;

    if (!g || g.mode !== "play" || g.gameOver || g.tapdownFlag) return;

    const p = g.player;
    const c = g.tcenter;

    const Xvector = (p.x - c.x) * GAME_CONFIG.NEXT_SHOOT_VECTOR_SCALE;
    const Yvector = (p.y - c.y) * GAME_CONFIG.NEXT_SHOOT_VECTOR_SCALE;

    g.lemonF = false;
    g.tapdownFlag = true;
    g.overlapFlag = true;

    if (g.firstFlag === 1) {
      p.vx = 0;
      p.vy = -GAME_CONFIG.FIRST_SHOOT_SPEED * sy;
      g.firstFlag = 2;
    } else {
      p.vx = Xvector;
      p.vy = Yvector;
    }
  };

  /**
   * 创建新的下落水果
   */
  const createFruit = () => {
    const g = game.current;
    if (!g) return;

    if (g.time - g.lastFruitTime > GAME_CONFIG.CREATE_FRUIT_INTERVAL) {
      const size = LEMON_SRC.w * GAME_CONFIG.FRUIT_SCALE * s;
      /**
       * 水果生成中心点
       *
       * 默认在屏幕中间。
       */
      const fruitSpawnCenterX = width * GAME_CONFIG.FRUIT_SPAWN_CENTER_X_RATIO;

      /**
       * 水果左右生成范围
       *
       * 例如 FRUIT_SPAWN_RANGE = 120，
       * 就表示水果大概只会在中心点左右 60 的范围内生成。
       */
      const fruitSpawnRange = GAME_CONFIG.FRUIT_SPAWN_RANGE * sx;

      /**
       * 限制水果生成的最小 / 最大 X
       *
       * 这样可以避免水果太靠左或太靠右。
       */
      const minX = Math.max(size / 2, fruitSpawnCenterX - fruitSpawnRange / 2);

      const maxX = Math.min(
        width - size / 2,
        fruitSpawnCenterX + fruitSpawnRange / 2,
      );

      /**
       * 最终水果出生 X
       */
      const x = rand(minX, maxX);

      /**
       * 水果水平移动速度
       *
       * 原来是往左右边界移动，幅度太大。
       * 现在改成只围绕中心点轻微移动。
       */
      const vx =
        ((fruitSpawnCenterX - x) / GAME_CONFIG.FRUIT_MOVE_TIME) *
        GAME_CONFIG.FRUIT_HORIZONTAL_DRIFT;

      const fruit = {
        id: Date.now() + Math.random(),
        x,
        y: -size / 2,
        vx,
        vy: GAME_CONFIG.FRUIT_FALL_SPEED * sy,
        size,
        ff: true,
        rotation: g.fruitRotation,
        alive: true,
      };
      g.fruits.push(fruit);
      g.lastFruitTime = g.time;
    }

    g.fruits.forEach((f) => {
      if (f.alive) {
        f.vy = GAME_CONFIG.FRUIT_FALL_SPEED * sy;
      }
    });
  };

  /**
   * 游戏结束
   */
  const endGame = () => {
    const g = game.current;
    if (!g) return;

    g.gameOver = true;
    g.lemonF = false;
    g.overlapFlag = false;

    g.player.vx = 0;
    g.player.vy = 0;

    g.fruits.forEach((f) => {
      f.vx = 0;
      f.vy = 0;
      f.rotation = 0;
    });

    g.fruitAngle = false;
  };

  /**
   * 游戏主循环
   */
  const step = (dt) => {
    const g = game.current;
    if (!g) return;

    g.time += dt;

    g.qianX =
      (g.qianX - GAME_CONFIG.WATER_STRIP_SPEED * dt * sx) %
      (WATER_SRC.w * sx * 2);

    g.houX =
      (g.houX + GAME_CONFIG.WATER_STRIP_SPEED * dt * sx) %
      (WATER_SRC.w * sx * 2);

    g.waterPhase += dt;

    if (g.mode !== "play" || g.gameOver) return;

    const p = g.player;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // 撞到屏幕边缘，游戏结束
    if (
      p.x - p.w / 2 <= 0 ||
      p.x + p.w / 2 >= width ||
      p.y - p.h / 2 <= 0 ||
      p.y + p.h / 2 >= height
    ) {
      endGame();
      return;
    }

    // 水果自转
    if (g.fruitAngle) {
      g.fruitRotation += (Math.PI / 180) * g.angleDeg;

      g.fruits.forEach((f) => {
        if (f.alive) {
          f.rotation = g.fruitRotation;
        }
      });
    }

    // 雪糕围绕水果旋转
    if (g.lemonF) {
      createFruit();

      g.playerSpeed += (Math.PI / 180) * g.angleDeg;

      const r = GAME_CONFIG.ROTATE_RADIUS * s;

      p.x = g.tcenter.x + Math.sin(-g.playerSpeed) * r;
      p.y = g.tcenter.y + Math.cos(-g.playerSpeed) * r;

      p.rotation = -Math.PI / 2 + angleBetween(p, g.target);
    }

    // 更新水果位置
    g.fruits.forEach((f) => {
      if (!f.alive) return;

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      if (f.y - f.size / 2 > height) {
        f.alive = false;
      }
    });

    g.fruits = g.fruits.filter((f) => f.alive);

    // 碰撞检测
    if (g.overlapFlag) {
      for (const f of g.fruits) {
        if (
          f.ff &&
          dist(p, f) <
            Math.max(p.w, p.h) * GAME_CONFIG.PLAYER_HIT_RATIO +
              f.size * GAME_CONFIG.FRUIT_HIT_RATIO
        ) {
          p.vx = 0;
          p.vy = 0;

          const overangle = angleBetween(p, f) + Math.PI / 2;

          g.playerSpeed = overangle;
          g.lemonF = true;
          g.overlapFlag = false;
          g.tapdownFlag = false;

          f.ff = false;

          g.tcenter = f;
          g.target = f;

          break;
        }
      }
    }
  };

  const g = game.current;
  if (!g) return null;

  const water1Y =
    height -
    GAME_CONFIG.WATER1_BOTTOM_OFFSET * sy +
    Math.sin((g.waterPhase * Math.PI) / 2) *
      GAME_CONFIG.SMALL_WATER_FLOAT_RANGE *
      sy;

  const water2Y =
    height -
    GAME_CONFIG.WATER2_BOTTOM_OFFSET * sy -
    Math.sin((g.waterPhase * Math.PI) / 2) *
      GAME_CONFIG.SMALL_WATER_FLOAT_RANGE *
      sy;

  return (
    <Pressable
      style={styles.root}
      onPress={g.mode === "start" ? undefined : tap}
    >
      <Image
        source={Images.background}
        style={[styles.abs, { width, height }]}
        resizeMode="stretch"
      />

      <ScrollingStrip
        source={Images.bg}
        x={0}
        y={0}
        w={width}
        h={height}
        offsetY={g.gameOver ? 0 : g.time * GAME_CONFIG.BG_SCROLL_SPEED * sy}
        opacity={1}
      />

      {g.fruits.map((f) => (
        <Image
          key={f.id}
          source={Images.lemon}
          style={[
            styles.abs,
            {
              width: f.size,
              height: f.size,
              left: f.x - f.size / 2,
              top: f.y - f.size / 2,
              transform: [{ rotate: `${f.rotation}rad` }],
            },
          ]}
        />
      ))}

      <Image
        source={Images.player}
        style={[
          styles.abs,
          {
            width: g.player.w,
            height: g.player.h,
            left: g.player.x - g.player.w / 2,
            top: g.player.y - g.player.h / 2,
            transform: [{ rotate: `${g.player.rotation}rad` }],
          },
        ]}
      />

      <WaterStrip
        source={Images.appleWaterBack}
        y={height - GAME_CONFIG.WATER_BACK_BOTTOM_OFFSET * sy}
        offsetX={g.houX}
        sx={sx}
      />

      <WaterStrip
        source={Images.appleWaterFront}
        y={height - GAME_CONFIG.WATER_FRONT_BOTTOM_OFFSET * sy}
        offsetX={g.qianX}
        sx={sx}
      />

      <Image
        source={Images.water1}
        style={[
          styles.abs,
          {
            left: 0,
            top: water1Y,
            width: SMALL_WATER_SRC.w * GAME_CONFIG.SMALL_WATER_SCALE * sx,
            height: SMALL_WATER_SRC.h * GAME_CONFIG.SMALL_WATER_SCALE * sy,
          },
        ]}
        resizeMode="stretch"
      />

      <Image
        source={Images.water2}
        style={[
          styles.abs,
          {
            left: 0,
            top: water2Y,
            width: SMALL_WATER_SRC.w * GAME_CONFIG.SMALL_WATER_SCALE * sx,
            height: SMALL_WATER_SRC.h * GAME_CONFIG.SMALL_WATER_SCALE * sy,
          },
        ]}
        resizeMode="stretch"
      />

      <Image
        source={Images.appleGround}
        style={[
          styles.abs,
          {
            left: 0,
            top: height - GAME_CONFIG.PLAYER_BOTTOM_OFFSET * sy,
            width,
            height: GROUND_SRC.h * GAME_CONFIG.GROUND_SCALE * sy,
          },
        ]}
        resizeMode="stretch"
      />

      {g.mode === "start" && (
        <Pressable
          onPress={startPlay}
          style={[
            styles.abs,
            styles.centerButton,
            {
              left:
                width / 2 -
                (START_SRC.w * GAME_CONFIG.START_BUTTON_SCALE * sx) / 2,
              top:
                height / 2 -
                (START_SRC.h * GAME_CONFIG.START_BUTTON_SCALE * sy) / 2,
            },
          ]}
        >
          <Image
            source={Images.start}
            style={{
              width: START_SRC.w * GAME_CONFIG.START_BUTTON_SCALE * sx,
              height: START_SRC.h * GAME_CONFIG.START_BUTTON_SCALE * sy,
            }}
            resizeMode="contain"
          />
        </Pressable>
      )}

      {g.gameOver && (
        <Pressable
          onPress={() => reset("play")}
          style={[
            styles.abs,
            styles.centerButton,
            {
              left:
                width / 2 -
                (RESTART_SRC.w * GAME_CONFIG.RESTART_BUTTON_SCALE * sx) / 2,
              top:
                height -
                GAME_CONFIG.RESTART_BUTTON_BOTTOM_OFFSET * sy -
                (RESTART_SRC.h * GAME_CONFIG.RESTART_BUTTON_SCALE * sy) / 2,
            },
          ]}
        >
          <Image
            source={Images.restart}
            style={{
              width: RESTART_SRC.w * GAME_CONFIG.RESTART_BUTTON_SCALE * sx,
              height: RESTART_SRC.h * GAME_CONFIG.RESTART_BUTTON_SCALE * sy,
            }}
            resizeMode="contain"
          />
        </Pressable>
      )}
    </Pressable>
  );
}

function WaterStrip({ source, y, offsetX, sx }) {
  const w = WATER_SRC.w * 2 * sx;
  const h = WATER_SRC.h * 2 * sx;
  const x = -w + (offsetX % w);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: 0,
          top: y,
          width: "100%",
          height: h,
          overflow: "hidden",
        },
      ]}
    >
      {[0, 1, 2].map((i) => (
        <Image
          key={i}
          source={source}
          style={[
            styles.abs,
            {
              left: x + i * w,
              top: 0,
              width: w,
              height: h,
            },
          ]}
          resizeMode="stretch"
        />
      ))}
    </View>
  );
}

function ScrollingStrip({ source, x, y, w, h, offsetY, opacity }) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.abs,
        {
          left: x,
          top: y,
          width: w,
          height: h,
          opacity,
          overflow: "hidden",
        },
      ]}
    >
      <Image
        source={source}
        style={[
          styles.abs,
          {
            left: 0,
            top: -h + (offsetY % h),
            width: w,
            height: h,
          },
        ]}
        resizeMode="repeat"
      />

      <Image
        source={source}
        style={[
          styles.abs,
          {
            left: 0,
            top: offsetY % h,
            width: w,
            height: h,
          },
        ]}
        resizeMode="repeat"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000",
    overflow: "hidden",
  },
  abs: {
    position: "absolute",
  },
  centerButton: {
    alignItems: "center",
    justifyContent: "center",
  },
});
