import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import Matter from "matter-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import {
  loadGameSoundAsync,
  replayGameSoundAsync,
  unloadGameSoundsAsync,
} from "../../../utils/gameAudio";
import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 素材
 * ============================================================
 *
 * 这里沿用你当前项目的素材路径。
 */
const marioImg = require("./assets/img/mario.png");
const birdImg = require("./assets/img/bird.png");
const downImg = require("./assets/img/down.png");

const btnSoundSrc = require("./assets/music/flap.wav");
const groundSoundSrc = require("./assets/music/ground-hit.wav");
const scoreSoundSrc = require("./assets/music/score.wav");

const BOX_IMAGES = {
  iBox: require("./assets/img/pc/IBox.png"),
  lBox: require("./assets/img/pc/LBox.png"),
  oBox: require("./assets/img/pc/OBox.png"),
  tBox: require("./assets/img/pc/TBox.png"),
  xBox: require("./assets/img/pc/XBox.png"),
  xBox_: require("./assets/img/pc/XBox_.png"),
  lBox_: require("./assets/img/pc/LBox_.png"),
};

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原项目 blockdown 的 PC 版主要逻辑：
 * - 使用 Phaser P2 物理
 * - gravity.y = 150
 * - 方块出生在 width / 2, 50
 * - 左右键给当前方块 velocity.x = -80 / 80
 * - 上键旋转 90 度
 * - 下键 velocity.y += 100
 * - 小鸟从左往右飞，碰到小鸟不落块
 * - 方块触底或堆太高结束
 */
const GAME_CONFIG = {
  /**
   * 舞台设计宽高
   *
   * 当前 RN 版固定使用 PC 版近似舞台：800 x 592。
   */
  STAGE_W: 800,
  STAGE_H: 592,

  /**
   * 瓦片尺寸
   */
  TILE: 16,

  /**
   * 舞台与屏幕边缘保留间距
   */
  STAGE_PADDING: 18,

  /**
   * Matter 最大单帧时间，单位毫秒
   *
   * 防止 App 切后台回来后，物理瞬移。
   */
  MAX_DELTA_MS: 32,

  /**
   * Matter 重力参数
   *
   * Matter.js 的 gravity.scale 和 Phaser P2 不完全等价，
   * 这里是按当前 RN 视图调好的可玩数值。
   */
  GRAVITY_Y: 1.12,
  GRAVITY_SCALE: 0.001,

  /**
   * 方块出生点
   *
   * 原项目：width / 2, 50
   */
  SPAWN_X: 400,
  SPAWN_Y: 50,

  /**
   * 平台位置和尺寸
   *
   * 当前 RN 版把原地图中 tile=40 的平台区域转换成一个静态 Matter 矩形。
   */
  PLATFORM_X: 16 * 16,
  PLATFORM_Y: 30 * 16,
  PLATFORM_W: 18 * 16,
  PLATFORM_H: 6 * 16,

  /**
   * 游戏结束触底传感器
   */
  BOTTOM_SENSOR_Y: 592 - 0.5,
  BOTTOM_SENSOR_STEP: 32,
  BOTTOM_SENSOR_WIDTH: 15,
  BOTTOM_SENSOR_HEIGHT: 15,

  /**
   * 堆叠过高结束线
   *
   * 当前堆叠最高点小于这个 Y，游戏结束。
   */
  TOP_DANGER_Y: 78,

  /**
   * 当前活动方块掉出底部多少后判定结束
   */
  ACTIVE_FALL_OUT_Y: 592 + 80,

  /**
   * 方块物理参数
   */
  BLOCK_FRICTION: 0.28,
  BLOCK_FRICTION_STATIC: 0.45,
  BLOCK_FRICTION_AIR: 0.035,
  BLOCK_RESTITUTION: 0,
  BLOCK_DENSITY: 0.003,

  /**
   * 操作力度
   *
   * Matter 里的 velocity 和 Phaser P2 不是同单位。
   * 这里让 -1.35 / 1.35 近似原来的 -80 / 80 px/s 操作手感。
   */
  MOVE_SPEED_X: 1.35,
  FAST_DROP_ADD_Y: 1.7,

  /**
   * 长按连续触发间隔
   *
   * 左 / 右 / 坠 支持长按。
   */
  HOLD_REPEAT_MS: 90,

  /**
   * 旋转角度
   *
   * 原项目每次旋转 90 度。
   */
  ROTATE_STEP_RAD: Math.PI / 2,

  /**
   * 小鸟尺寸和动画
   */
  BIRD_W: 34,
  BIRD_H: 24,
  BIRD_SPEED: 180,
  BIRD_START_X: 20,
  BIRD_BASE_Y: 190,
  BIRD_WAVE_RANGE: 10,
  BIRD_WAVE_DURATION: 0.9,
  BIRD_ANIMATION_FPS: 12,

  /**
   * 分数样式位置
   */
  SCORE_TOP: 50,
  SCORE_RIGHT: 100,
  SCORE_FONT_SIZE: 50,

  /**
   * 结束奖励
   */
  REWARD: { coins: 5, exp: 5 },

  /**
   * 存储 key
   */
  STORAGE_BEST: "blockdownBestScore",
};

const STAGE_W = GAME_CONFIG.STAGE_W;
const STAGE_H = GAME_CONFIG.STAGE_H;
const TILE = GAME_CONFIG.TILE;

const SHEET_W = 176;
const SHEET_H = 64;

const BIRD_W = GAME_CONFIG.BIRD_W;
const BIRD_H = GAME_CONFIG.BIRD_H;

const REWARD = GAME_CONFIG.REWARD;
const STORAGE_BEST = GAME_CONFIG.STORAGE_BEST;

/**
 * ============================================================
 * 地图瓦片
 * ============================================================
 *
 * 这里复刻原 PC tilemap 视觉。
 * 物理碰撞主要由下方 platform 和 bottom sensors 承担。
 */
const MAP_TILES = [
  [32, 0, 2],
  [33, 0, 3],
  [34, 0, 4],
  [36, 0, 6],
  [37, 0, 7],
  [38, 0, 8],

  [2, 1, 2],
  [3, 1, 3],
  [4, 1, 4],

  [4, 6, 2],
  [5, 6, 3],
  [6, 6, 4],

  [21, 7, 2],
  [22, 7, 3],
  [23, 7, 4],

  [45, 10, 2],
  [46, 10, 3],
  [47, 10, 4],

  [30, 13, 2],
  [31, 13, 3],
  [32, 13, 4],

  [19, 17, 2],
  [20, 17, 3],
  [21, 17, 4],

  [9, 21, 2],
  [10, 21, 3],
  [11, 21, 4],

  [46, 23, 2],
  [47, 23, 3],
  [48, 23, 4],

  /**
   * 主平台区域，对应 tile=40。
   */
  ...Array.from({ length: 6 }).flatMap((_, row) =>
    Array.from({ length: 18 }).map((__, col) => [16 + col, 30 + row, 40]),
  ),

  [0, 36, 36],
  [1, 36, 37],
  [2, 36, 38],

  [10, 36, 36],
  [11, 36, 37],
  [12, 36, 38],

  [38, 36, 36],
  [39, 36, 37],
  [40, 36, 38],

  [48, 36, 36],
  [49, 36, 37],
];

/**
 * ============================================================
 * 方块类型
 * ============================================================
 *
 * 使用 16x16 小格组合成近似原项目的 7 种方块。
 */
const BOX_TYPES = [
  {
    key: "iBox",
    width: 64,
    height: 16,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ],
  },
  {
    key: "lBox",
    width: 32,
    height: 48,
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ],
  },
  {
    key: "oBox",
    width: 32,
    height: 32,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  },
  {
    key: "tBox",
    width: 48,
    height: 32,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  {
    key: "xBox",
    width: 32,
    height: 48,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
  },
  {
    key: "xBox_",
    width: 32,
    height: 48,
    cells: [
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 2],
    ],
  },
  {
    key: "lBox_",
    width: 32,
    height: 48,
    cells: [
      [1, 0],
      [1, 1],
      [1, 2],
      [0, 2],
    ],
  },
];

/**
 * 手机按钮
 *
 * 停：把当前方块速度清零，方便玩家调整。
 */
const CONTROLS = [
  ["left", "左"],
  ["right", "右"],
  ["rotate", "转"],
  ["stop", "停"],
  ["down", "坠"],
];

function randomBoxType() {
  return BOX_TYPES[Math.floor(Math.random() * BOX_TYPES.length)];
}

function parentBody(body) {
  return body.parent && body.parent !== body ? body.parent : body;
}

function blockOptions(id, key) {
  return {
    label: `block:${id}`,
    friction: GAME_CONFIG.BLOCK_FRICTION,
    frictionStatic: GAME_CONFIG.BLOCK_FRICTION_STATIC,
    frictionAir: GAME_CONFIG.BLOCK_FRICTION_AIR,
    restitution: GAME_CONFIG.BLOCK_RESTITUTION,
    density: GAME_CONFIG.BLOCK_DENSITY,
    plugin: {
      blockId: id,
      boxKey: key,
    },
  };
}

/**
 * 创建一个 Matter 复合方块。
 */
function createBlock(id, type = randomBoxType()) {
  const options = blockOptions(id, type.key);

  const parts = type.cells.map(([cx, cy]) =>
    Matter.Bodies.rectangle(
      GAME_CONFIG.SPAWN_X - type.width / 2 + cx * TILE + TILE / 2,
      GAME_CONFIG.SPAWN_Y - type.height / 2 + cy * TILE + TILE / 2,
      TILE,
      TILE,
      options,
    ),
  );

  const body =
    parts.length === 1
      ? parts[0]
      : Matter.Body.create({
          parts,
          ...options,
        });

  Matter.Body.setPosition(body, {
    x: GAME_CONFIG.SPAWN_X,
    y: GAME_CONFIG.SPAWN_Y,
  });

  Matter.Body.setAngle(body, 0);
  Matter.Body.setVelocity(body, { x: 0, y: 0 });
  Matter.Body.setAngularVelocity(body, 0);

  return {
    id,
    key: type.key,
    width: type.width,
    height: type.height,
    body,
    settled: false,
    ignoredBirdOnce: false,
  };
}

/**
 * 根据实时 gameRef 创建用于 React 渲染的轻量快照。
 */
function makeSnapshot(game) {
  if (!game) {
    return {
      score: 0,
      best: 0,
      over: false,
      blocks: [],
      bird: {
        x: GAME_CONFIG.BIRD_START_X,
        y: GAME_CONFIG.BIRD_BASE_Y,
        angle: 10,
        frame: 0,
      },
    };
  }

  return {
    score: game.score,
    best: game.best,
    over: game.over,
    blocks: game.blocks.map((block) => ({
      id: block.id,
      key: block.key,
      width: block.width,
      height: block.height,
      x: block.body.position.x,
      y: block.body.position.y,
      angle: block.body.angle,
      settled: block.settled,
    })),
    bird: {
      x: game.bird.x,
      y: game.bird.y,
      angle: game.bird.angle,
      frame: game.bird.frame,
    },
  };
}

function TileSprite({ tile, x, y, scale }) {
  const index = tile - 1;
  const sx = (index % 11) * TILE;
  const sy = Math.floor(index / 11) * TILE;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.tileClip,
        {
          left: x * TILE * scale,
          top: y * TILE * scale,
          width: TILE * scale,
          height: TILE * scale,
        },
      ]}
    >
      <Image
        pointerEvents="none"
        source={marioImg}
        style={{
          position: "absolute",
          left: -sx * scale,
          top: -sy * scale,
          width: SHEET_W * scale,
          height: SHEET_H * scale,
        }}
      />
    </View>
  );
}

function BirdSprite({ bird, scale }) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.birdClip,
        {
          left: (bird.x - BIRD_W / 2) * scale,
          top: (bird.y - BIRD_H / 2) * scale,
          width: BIRD_W * scale,
          height: BIRD_H * scale,
          transform: [{ rotate: `${bird.angle}deg` }],
        },
      ]}
    >
      <Image
        pointerEvents="none"
        source={birdImg}
        style={{
          position: "absolute",
          left: -bird.frame * BIRD_W * scale,
          top: 0,
          width: BIRD_W * 3 * scale,
          height: BIRD_H * scale,
        }}
      />
    </View>
  );
}

export default function BlockdownGame() {
  const { width, height } = useWindowDimensions();

  const [layout, setLayout] = useState({ width, height });
  const [view, setView] = useState(() => makeSnapshot(null));
  const [rewardGiven, setRewardGiven] = useState(false);

  const gameRef = useRef(null);
  const idRef = useRef(1);
  const bestRef = useRef(0);

  const rewardGivenRef = useRef(false);
  const lastFrameRef = useRef(0);
  const repeatTimerRef = useRef(null);

  const soundsRef = useRef({
    btn: null,
    ground: null,
    score: null,
  });

  const scale = useMemo(
    () =>
      Math.max(
        0.1,
        Math.min(
          (layout.width - GAME_CONFIG.STAGE_PADDING) / STAGE_W,
          (layout.height - GAME_CONFIG.STAGE_PADDING) / STAGE_H,
        ),
      ),
    [layout.height, layout.width],
  );

  const publish = useCallback(() => {
    setView(makeSnapshot(gameRef.current));
  }, []);

  const playSound = useCallback((name) => {
    replayGameSoundAsync(soundsRef.current[name]).catch(() => {});
  }, []);

  const clearRepeatTimer = useCallback(() => {
    if (repeatTimerRef.current) {
      clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  }, []);

  const disposeGame = useCallback(
    (game) => {
      clearRepeatTimer();

      if (!game) return;

      if (game.onCollision) {
        Matter.Events.off(game.engine, "collisionStart", game.onCollision);
      }

      Matter.World.clear(game.engine.world, false);
      Matter.Engine.clear(game.engine);
    },
    [clearRepeatTimer],
  );

  const finish = useCallback(() => {
    const game = gameRef.current;

    if (!game || game.over) return;

    game.over = true;
    game.activeId = null;
    game.best = Math.max(game.best, game.score);
    bestRef.current = game.best;

    playSound("score");

    AsyncStorage.setItem(STORAGE_BEST, String(game.best)).catch(() => {});

    if (!rewardGivenRef.current) {
      rewardGivenRef.current = true;
      setRewardGiven(true);
      addGameReward(REWARD).catch(() => {});
    }

    publish();
  }, [playSound, publish]);

  const spawnBlock = useCallback((game) => {
    const block = createBlock(idRef.current);
    idRef.current += 1;

    game.blocks.push(block);
    game.activeId = block.id;

    Matter.World.add(game.engine.world, block.body);

    return block;
  }, []);

  const settleActiveBlock = useCallback(() => {
    const game = gameRef.current;

    if (!game || game.over || game.activeId == null) return;

    const active = game.blocks.find((block) => block.id === game.activeId);

    if (!active || active.settled) return;

    active.settled = true;
    game.activeId = null;
    game.score += 1;
    game.best = Math.max(game.best, game.score);
    bestRef.current = game.best;

    playSound("ground");

    /**
     * 只统计已落定方块的最高点。
     * 这样刚生成的新方块不会误判堆叠过高。
     */
    const settledBlocks = game.blocks.filter((block) => block.settled);
    const topY = settledBlocks.length
      ? Math.min(...settledBlocks.map((block) => block.body.bounds.min.y))
      : STAGE_H;

    if (topY < GAME_CONFIG.TOP_DANGER_Y) {
      finish();
      return;
    }

    spawnBlock(game);
    publish();
  }, [finish, playSound, publish, spawnBlock]);

  const restart = useCallback(() => {
    disposeGame(gameRef.current);

    clearRepeatTimer();

    rewardGivenRef.current = false;
    setRewardGiven(false);

    idRef.current = 1;
    lastFrameRef.current = 0;

    const engine = Matter.Engine.create({
      enableSleeping: false,
    });

    engine.gravity.x = 0;
    engine.gravity.y = GAME_CONFIG.GRAVITY_Y;
    engine.gravity.scale = GAME_CONFIG.GRAVITY_SCALE;

    /**
     * 主平台，对应原 tilemap 中 tile=40 的地面平台。
     */
    const platform = Matter.Bodies.rectangle(
      GAME_CONFIG.PLATFORM_X + GAME_CONFIG.PLATFORM_W / 2,
      GAME_CONFIG.PLATFORM_Y + GAME_CONFIG.PLATFORM_H / 2,
      GAME_CONFIG.PLATFORM_W,
      GAME_CONFIG.PLATFORM_H,
      {
        isStatic: true,
        label: "platform",
        friction: 0.65,
        restitution: 0,
      },
    );

    /**
     * 底部触底检测。
     * 方块碰到底部 down 区域，游戏结束。
     */
    const bottomSensors = Array.from(
      { length: Math.floor(STAGE_W / GAME_CONFIG.BOTTOM_SENSOR_STEP) },
      (_, index) =>
        Matter.Bodies.rectangle(
          index * GAME_CONFIG.BOTTOM_SENSOR_STEP + 17.5,
          GAME_CONFIG.BOTTOM_SENSOR_Y,
          GAME_CONFIG.BOTTOM_SENSOR_WIDTH,
          GAME_CONFIG.BOTTOM_SENSOR_HEIGHT,
          {
            isStatic: true,
            isSensor: true,
            label: "bottom",
          },
        ),
    );

    /**
     * 小鸟传感器。
     * 方块碰到小鸟时不落定，不生成新方块。
     */
    const birdBody = Matter.Bodies.rectangle(
      GAME_CONFIG.BIRD_START_X,
      200,
      BIRD_W,
      BIRD_H,
      {
        isStatic: true,
        isSensor: true,
        label: "bird",
      },
    );

    const game = {
      engine,
      blocks: [],
      activeId: null,
      score: 0,
      best: bestRef.current,
      over: false,
      birdBody,
      birdTime: 0,
      bird: {
        x: GAME_CONFIG.BIRD_START_X,
        y: 200,
        angle: 10,
        frame: 0,
      },
      onCollision: null,
    };

    game.onCollision = (event) => {
      if (game.over) return;

      for (const pair of event.pairs) {
        const a = parentBody(pair.bodyA);
        const b = parentBody(pair.bodyB);
        const bodies = [a, b];

        const active = game.blocks.find((block) => block.id === game.activeId);
        const activeBody = active?.body;

        const blockBody = bodies.find(
          (body) =>
            typeof body.label === "string" && body.label.startsWith("block:"),
        );

        const hasBottom = bodies.some((body) => body.label === "bottom");
        const hasBird = bodies.some((body) => body.label === "bird");

        /**
         * 任意方块碰到底部，游戏结束。
         */
        if (hasBottom && blockBody) {
          finish();
          return;
        }

        /**
         * 如果当前没有活动方块，后续不用处理落定。
         */
        if (!activeBody || !bodies.includes(activeBody)) continue;

        /**
         * 碰到小鸟只播放音效，不落定，不生成新方块。
         */
        if (hasBird) {
          playSound("ground");
          continue;
        }

        /**
         * 活动方块碰到平台或其它方块后落定。
         */
        settleActiveBlock();
        return;
      }
    };

    Matter.Events.on(engine, "collisionStart", game.onCollision);
    Matter.World.add(engine.world, [platform, birdBody, ...bottomSensors]);

    gameRef.current = game;

    spawnBlock(game);
    publish();
  }, [
    clearRepeatTimer,
    disposeGame,
    finish,
    playSound,
    publish,
    settleActiveBlock,
    spawnBlock,
  ]);

  /**
   * 单次执行操作。
   */
  const action = useCallback(
    (key) => {
      const game = gameRef.current;

      if (!game || game.over) return;

      const active = game.blocks.find((block) => block.id === game.activeId);

      if (!active || active.settled) return;

      const { body } = active;

      playSound("btn");

      if (key === "left") {
        Matter.Body.setVelocity(body, {
          x: -GAME_CONFIG.MOVE_SPEED_X,
          y: body.velocity.y,
        });
      } else if (key === "right") {
        Matter.Body.setVelocity(body, {
          x: GAME_CONFIG.MOVE_SPEED_X,
          y: body.velocity.y,
        });
      } else if (key === "stop") {
        Matter.Body.setVelocity(body, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(body, 0);
      } else if (key === "down") {
        Matter.Body.setVelocity(body, {
          x: body.velocity.x,
          y: body.velocity.y + GAME_CONFIG.FAST_DROP_ADD_Y,
        });
      } else if (key === "rotate") {
        /**
         * 旋转后略微清掉角速度，避免旋转过头。
         */
        Matter.Body.rotate(body, GAME_CONFIG.ROTATE_STEP_RAD);
        Matter.Body.setAngularVelocity(body, 0);
      }

      publish();
    },
    [playSound, publish],
  );

  /**
   * 长按控制。
   *
   * left/right/down 支持长按连续触发。
   * rotate/stop 只触发一次。
   */
  const startControl = useCallback(
    (key) => {
      action(key);

      clearRepeatTimer();

      if (key === "left" || key === "right" || key === "down") {
        repeatTimerRef.current = setInterval(() => {
          action(key);
        }, GAME_CONFIG.HOLD_REPEAT_MS);
      }
    },
    [action, clearRepeatTimer],
  );

  const endControl = useCallback(() => {
    clearRepeatTimer();
  }, [clearRepeatTimer]);

  /**
   * 读取最高分。
   */
  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_BEST)
      .then((value) => {
        if (!mounted) return;

        const nextBest = Number(value) || 0;

        bestRef.current = nextBest;

        if (gameRef.current) {
          gameRef.current.best = Math.max(gameRef.current.best, nextBest);
        }

        setView((prev) => ({ ...prev, best: nextBest }));
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  /**
   * 加载音效。
   */
  useEffect(() => {
    let mounted = true;

    Promise.all([
      loadGameSoundAsync(btnSoundSrc),
      loadGameSoundAsync(groundSoundSrc),
      loadGameSoundAsync(scoreSoundSrc),
    ])
      .then(([btn, ground, score]) => {
        if (!mounted) {
          unloadGameSoundsAsync([btn, ground, score]).catch(() => {});
          return;
        }

        soundsRef.current = { btn, ground, score };
      })
      .catch(() => {});

    return () => {
      mounted = false;
      unloadGameSoundsAsync(Object.values(soundsRef.current)).catch(() => {});
      soundsRef.current = { btn: null, ground: null, score: null };
    };
  }, []);

  /**
   * 创建 / 销毁游戏。
   */
  useEffect(() => {
    restart();

    return () => {
      disposeGame(gameRef.current);
      gameRef.current = null;
    };
  }, [disposeGame, restart]);

  /**
   * 游戏主循环。
   */
  useEffect(() => {
    let frame = 0;

    const tick = (time) => {
      const game = gameRef.current;

      if (game && !game.over) {
        const last = lastFrameRef.current || time;
        const dtMs = Math.min(GAME_CONFIG.MAX_DELTA_MS, time - last);
        const dt = dtMs / 1000;

        lastFrameRef.current = time;

        /**
         * 小鸟移动与上下摆动。
         */
        game.birdTime += dt;
        game.bird.x += GAME_CONFIG.BIRD_SPEED * dt;

        if (game.bird.x > STAGE_W + 20) {
          game.bird.x = 0;
        }

        const wave = Math.cos(
          (game.birdTime / GAME_CONFIG.BIRD_WAVE_DURATION) * Math.PI * 2,
        );

        game.bird.y =
          GAME_CONFIG.BIRD_BASE_Y + wave * GAME_CONFIG.BIRD_WAVE_RANGE;
        game.bird.angle = wave * 10;
        game.bird.frame =
          Math.floor(game.birdTime * GAME_CONFIG.BIRD_ANIMATION_FPS) % 3;

        Matter.Body.setPosition(game.birdBody, {
          x: game.bird.x,
          y: game.bird.y,
        });

        Matter.Body.setAngle(game.birdBody, (game.bird.angle * Math.PI) / 180);

        /**
         * 更新物理世界。
         */
        Matter.Engine.update(game.engine, dtMs);

        /**
         * 当前活动方块掉出屏幕，游戏结束。
         */
        const active = game.blocks.find((block) => block.id === game.activeId);

        if (active && active.body.position.y > GAME_CONFIG.ACTIVE_FALL_OUT_Y) {
          finish();
        }

        publish();
      }

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(frame);
  }, [finish, publish]);

  /**
   * Web 键盘控制。
   */
  useEffect(() => {
    if (typeof window === "undefined" || !window.addEventListener) return;

    const onKeyDown = (event) => {
      const key = event.key;

      if (key === "ArrowLeft") action("left");
      if (key === "ArrowRight") action("right");
      if (key === "ArrowUp") action("stop");
      if (key === "ArrowDown") action("down");

      if (key === " " || key === "Spacebar") {
        event.preventDefault();
        action("rotate");
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [action]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="方块坠落"
        onBack={() => router.back()}
        onRestart={restart}
      />

      <View
        style={styles.center}
        onLayout={(event) => {
          const { width: nextWidth, height: nextHeight } =
            event.nativeEvent.layout;

          if (nextWidth <= 0 || nextHeight <= 0) return;

          setLayout((prev) =>
            Math.abs(prev.width - nextWidth) > 0.5 ||
            Math.abs(prev.height - nextHeight) > 0.5
              ? { width: nextWidth, height: nextHeight }
              : prev,
          );
        }}
      >
        <View
          style={[
            styles.stage,
            {
              width: STAGE_W * scale,
              height: STAGE_H * scale,
            },
          ]}
        >
          {MAP_TILES.map(([x, y, tile], index) => (
            <TileSprite
              key={`${x}-${y}-${tile}-${index}`}
              x={x}
              y={y}
              tile={tile}
              scale={scale}
            />
          ))}

          {Array.from({
            length: Math.floor(STAGE_W / GAME_CONFIG.BOTTOM_SENSOR_STEP),
          }).map((_, index) => (
            <Image
              pointerEvents="none"
              key={`down-${index}`}
              source={downImg}
              style={[
                styles.down,
                {
                  left: (index * GAME_CONFIG.BOTTOM_SENSOR_STEP + 10) * scale,
                  top: (STAGE_H - 8) * scale,
                  width: 15 * scale,
                  height: 15 * scale,
                },
              ]}
            />
          ))}

          <BirdSprite bird={view.bird} scale={scale} />

          <Text
            pointerEvents="none"
            style={[
              styles.score,
              {
                top: GAME_CONFIG.SCORE_TOP * scale,
                right: GAME_CONFIG.SCORE_RIGHT * scale,
                fontSize: GAME_CONFIG.SCORE_FONT_SIZE * scale,
                textShadowOffset: {
                  width: 2 * scale,
                  height: 2 * scale,
                },
                textShadowRadius: 2 * scale,
              },
            ]}
          >
            {view.score}
          </Text>

          {view.blocks.map((block) => (
            <Image
              pointerEvents="none"
              key={block.id}
              source={BOX_IMAGES[block.key]}
              style={[
                styles.block,
                {
                  left: (block.x - block.width / 2) * scale,
                  top: (block.y - block.height / 2) * scale,
                  width: block.width * scale,
                  height: block.height * scale,
                  transform: [{ rotate: `${block.angle}rad` }],
                },
              ]}
              resizeMode="contain"
            />
          ))}

          {/* 堆叠过高提示线，不影响游戏逻辑 */}
          <View
            pointerEvents="none"
            style={[
              styles.dangerLine,
              {
                top: GAME_CONFIG.TOP_DANGER_Y * scale,
                height: Math.max(1, 2 * scale),
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.controls}>
        {CONTROLS.map(([key, label]) => (
          <Pressable
            key={key}
            style={({ pressed }) => [
              styles.controlButton,
              pressed && styles.controlButtonPressed,
            ]}
            onPressIn={() => startControl(key)}
            onPressOut={endControl}
          >
            <Text style={styles.controlText}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <GameResultOverlay
        visible={view.over}
        result="lose"
        title="游戏结束"
        subtitle="方块坠落"
        message="方块触底或堆叠过高时挑战结束。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "本局得分", value: view.score },
          { label: "最高得分", value: view.best },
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
    backgroundColor: "#111321",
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
    backgroundColor: "#6888ff",
  },
  tileClip: {
    position: "absolute",
    overflow: "hidden",
  },
  birdClip: {
    position: "absolute",
    overflow: "hidden",
    zIndex: 5,
  },
  down: {
    position: "absolute",
    zIndex: 2,
  },
  block: {
    position: "absolute",
    zIndex: 4,
  },
  score: {
    position: "absolute",
    zIndex: 7,
    color: "#ec008c",
    fontFamily: "Arial",
    fontWeight: "900",
    textShadowColor: "rgba(0, 0, 0, 0.5)",
  },
  dangerLine: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 8,
    backgroundColor: "rgba(236, 0, 140, 0.5)",
  },
  controls: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: "#111321",
  },
  controlButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1f2847",
    borderWidth: 1,
    borderColor: "rgba(236, 0, 140, 0.72)",
  },
  controlButtonPressed: {
    backgroundColor: "#ec008c",
  },
  controlText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900",
  },
});
