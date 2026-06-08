import { Audio } from "expo-av";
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
import GameHeader from "../../../components/game/GameHeader";

import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 素材
 * ============================================================
 */
const bgImg = require("./assets/images/bg.jpg");
const startImg = require("./assets/images/btn_start.png");
const potImg = require("./assets/images/pot.png");
const catImg = require("./assets/images/crazyCat.png");
const maskImg = require("./assets/images/mask.png");
const victoryImg = require("./assets/images/victory.png");
const failedImg = require("./assets/images/failed.png");
const replayImg = require("./assets/images/replay.png");

const stepSound = require("./sound/step.mp3");
const laughSound = require("./sound/laugh.mp3");
const crazySound = require("./sound/crazy.mp3");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原仓库核心来源：
 * - js/main.js 使用 mt.data.map.viewportWidth / viewportHeight 创建 Phaser.Game
 * - js/lib/mt.data.js 里 viewportWidth = 640，viewportHeight = 1136
 * - play.js 里通过 mt.create("pots") 直接使用 mt.data.js 里的 64 个 pot 坐标
 */
const GAME_CONFIG = {
  W: 640, // 原 mt.data.map.viewportWidth
  H: 1136, // 原 mt.data.map.viewportHeight

  STAGE_PADDING_X: 0, // 全屏模式不再给舞台额外留边
  STAGE_PADDING_Y: 0, // 全屏模式不再给舞台额外留边

  GRID_COLS: 8, // 原源码 8 列
  GRID_ROWS: 8, // 原源码 8 行
  INITIAL_BLOCK_RATE: 0.2, // 原源码 Math.random() < 0.2
  CAT_RESET_POSITIONS: [27, 28, 35, 36], // 原 resetPo

  POT_FRAME_W: 64, // pot.png 单帧宽
  POT_FRAME_H: 64, // pot.png 单帧高
  POT_PRESS_EXTRA: 6, // 点击热区额外扩大，提升手机触摸容错

  CAT_ANCHOR_X: 0.5172413793103449, // 原 mt.data.js crazeCat.anchorX
  CAT_ANCHOR_Y: 1, // 原 mt.data.js crazeCat.anchorY
  CAT_CENTER_OFFSET_X: 32, // 原 play.js: cat.x = pot.x + 32
  CAT_CENTER_OFFSET_Y: 32, // 原 play.js: cat.y = pot.y + 32
  CAT_LIVE_FRAMES: [0, 1, 2], // 原 live 动画
  CAT_DEAD_FRAMES: [3, 4, 5, 6], // 原 dead 动画
  CAT_FPS: 5, // 原 animations.add(..., 5, true)

  START_X: 111.66666666666666, // 原 btnStart.x
  START_Y: 448.33333333333326, // 原 btnStart.y
  START_W: 400, // 原 btn_start.png 宽
  START_H: 588, // 原 btn_start.png 高

  FAILED_X: 97.99999999999982, // 原 failed.x
  FAILED_Y: 409.333333333333, // 原 failed.y
  FAILED_W: 448, // 原 failed.png 宽
  FAILED_H: 361, // 原 failed.png 高

  VICTORY_X: 96.64285714285717, // 原 victory 图片视觉左上角近似
  VICTORY_Y: 431.9285714285713, // 原 victory 图片视觉左上角近似
  VICTORY_W: 448, // 原 victory.png 宽
  VICTORY_H: 338, // 原 victory.png 高

  RESULT_STEP_X: 220.14285714285677, // 原 victorygp/stepCount.x
  RESULT_STEP_Y: 603.4285714285718, // 原 victorygp/stepCount.y
  RESULT_NAME_X: 240.42857142857133, // 原 victorygp/nameshow.x
  RESULT_NAME_Y: 657.7142857142862, // 原 victorygp/nameshow.y

  REPLAY_X: 218.99999999999997, // 原 replay.x
  REPLAY_Y: 838.8333333333333, // 原 replay.y
  REPLAY_W: 200, // 原 replay.png 宽
  REPLAY_H: 103, // 原 replay.png 高

  REWARD: { coins: 5, exp: 5 }, // 项目奖励
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;

const MOVE_NO = -1;
const MOVE_L = 0;
const MOVE_LP = 1;
const MOVE_LD = 2;
const MOVE_R = 3;
const MOVE_RP = 4;
const MOVE_RD = 5;

/**
 * crazyCat.json 原始帧。
 */
const CAT_SHEET = { w: 427, h: 96 };
const CAT_FRAMES = [
  { x: 2, y: 2, w: 58, h: 87 },
  { x: 62, y: 2, w: 48, h: 92 },
  { x: 112, y: 2, w: 58, h: 87 },
  { x: 172, y: 2, w: 62, h: 85 },
  { x: 236, y: 2, w: 63, h: 85 },
  { x: 301, y: 2, w: 60, h: 70 },
  { x: 363, y: 2, w: 62, h: 68 },
];

/**
 * 原 mt.data.js 的 64 个 pot 坐标。
 *
 * 关键修复：
 * 不再用 GRID_START_X / GRID_GAP_X / GRID_GAP_Y 手写近似点阵。
 * Phaser 原版就是直接 mt.create('pots')，每个 pot 用 mt.data.js 里的 x/y。
 */
const POT_POSITIONS = [
  { x: 20, y: 458, w: 64, h: 64 },
  { x: 92, y: 459, w: 64, h: 64 },
  { x: 166, y: 459, w: 64, h: 64 },
  { x: 238, y: 459, w: 64, h: 64 },
  { x: 310, y: 459, w: 64, h: 64 },
  { x: 383, y: 459, w: 64, h: 64 },
  { x: 456, y: 459, w: 64, h: 64 },
  { x: 527, y: 459, w: 64, h: 64 },
  { x: 52, y: 529, w: 64, h: 64 },
  { x: 124, y: 529, w: 64, h: 64 },
  { x: 198, y: 529, w: 64, h: 64 },
  { x: 270, y: 529, w: 64, h: 64 },
  { x: 342, y: 529, w: 64, h: 64 },
  { x: 415, y: 529, w: 64, h: 64 },
  { x: 488, y: 529, w: 64, h: 64 },
  { x: 559, y: 529, w: 64, h: 64 },
  { x: 20, y: 601, w: 64, h: 64 },
  { x: 92, y: 601, w: 64, h: 64 },
  { x: 166, y: 601, w: 64, h: 64 },
  { x: 238, y: 601, w: 64, h: 64 },
  { x: 310, y: 601, w: 64, h: 64 },
  { x: 383, y: 601, w: 64, h: 64 },
  { x: 456, y: 601, w: 64, h: 64 },
  { x: 527, y: 601, w: 64, h: 64 },
  { x: 52, y: 675, w: 64, h: 64 },
  { x: 124, y: 675, w: 64, h: 64 },
  { x: 199.42857142857142, y: 675, w: 64, h: 64 },
  { x: 270, y: 675, w: 64, h: 64 },
  { x: 342, y: 675, w: 64, h: 64 },
  { x: 415, y: 675, w: 64, h: 64 },
  { x: 488, y: 675, w: 64, h: 64 },
  { x: 559, y: 675, w: 64, h: 64 },
  { x: 20, y: 745, w: 64, h: 64 },
  { x: 92, y: 747, w: 64, h: 64 },
  { x: 166, y: 747, w: 64, h: 64 },
  { x: 238, y: 747, w: 64, h: 64 },
  { x: 310, y: 747, w: 64, h: 64 },
  { x: 383, y: 747, w: 64, h: 64 },
  { x: 456, y: 747, w: 64, h: 64 },
  { x: 527, y: 747, w: 64, h: 64 },
  { x: 52, y: 823, w: 64, h: 64 },
  { x: 124, y: 823, w: 64, h: 64 },
  { x: 198, y: 823, w: 64, h: 64 },
  { x: 270, y: 823, w: 64, h: 64 },
  { x: 342, y: 823, w: 64, h: 64 },
  { x: 415, y: 823, w: 64, h: 64 },
  { x: 488, y: 823, w: 64, h: 64 },
  { x: 559, y: 823, w: 64, h: 64 },
  { x: 20, y: 895, w: 64, h: 64 },
  { x: 92, y: 895, w: 64, h: 64 },
  { x: 166, y: 895, w: 64, h: 64 },
  { x: 238, y: 895, w: 64, h: 64 },
  { x: 310, y: 895, w: 64, h: 64 },
  { x: 383, y: 895, w: 64, h: 64 },
  { x: 456, y: 895, w: 64, h: 64 },
  { x: 527, y: 895, w: 64, h: 64 },
  { x: 52, y: 965.5, w: 64, h: 64 },
  { x: 124.5, y: 965.5, w: 64, h: 64 },
  { x: 198.5, y: 965.5, w: 64, h: 64 },
  { x: 270.5, y: 965.5, w: 64, h: 64 },
  { x: 342.5, y: 965.5, w: 64, h: 64 },
  { x: 415.5, y: 965.5, w: 64, h: 64 },
  { x: 488.5, y: 965.5, w: 64, h: 64 },
  { x: 559.5, y: 965.5, w: 64, h: 64 },
];

function getXY(index) {
  return {
    y: Math.floor(index / GAME_CONFIG.GRID_COLS),
    x: index % GAME_CONFIG.GRID_COLS,
  };
}

function getIndex(x, y) {
  return y * GAME_CONFIG.GRID_COLS + x;
}

function inBoard(x, y) {
  return (
    x >= 0 && x < GAME_CONFIG.GRID_COLS && y >= 0 && y < GAME_CONFIG.GRID_ROWS
  );
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeBoard() {
  return Array.from({ length: 64 }, (_, index) => {
    const safe = GAME_CONFIG.CAT_RESET_POSITIONS.includes(index);
    return !safe && Math.random() < GAME_CONFIG.INITIAL_BLOCK_RATE;
  });
}

function makeGame() {
  const catIndex =
    GAME_CONFIG.CAT_RESET_POSITIONS[
      Math.floor(Math.random() * GAME_CONFIG.CAT_RESET_POSITIONS.length)
    ];

  return {
    mode: "menu",
    board: makeBoard(),
    catIndex,
    catAnim: "live",
    catAnimT: 0,
    stepCount: 0,
    over: false,
    result: null,
    titleName: "",
    rewardGiven: false,
  };
}

function makeSnapshot(game) {
  return {
    mode: game.mode,
    board: [...game.board],
    catIndex: game.catIndex,
    catAnim: game.catAnim,
    catAnimT: game.catAnimT,
    stepCount: game.stepCount,
    over: game.over,
    result: game.result,
    titleName: game.titleName,
    rewardGiven: game.rewardGiven,
  };
}

function playSound(ref) {
  ref.current?.replayAsync?.().catch(() => {});
}

function Sprite({
  source,
  sheet,
  frame,
  scale = 1,
  scaleX = scale,
  scaleY = scale,
  style,
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: frame.w * scaleX,
          height: frame.h * scaleY,
          overflow: "hidden",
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

function titleBySteps(stepCount) {
  const names = ["芙蓉姐称号", "见人疯称号", "凤姐夫称号", "凤姐称号"];
  const index = clamp(3 - Math.floor(stepCount / 16), 0, 3);
  return names[index];
}

function stepMoveDir(game) {
  const posArr = [-1, -1, -1, -1, -1, -1];
  const catXY = getXY(game.catIndex);
  const row = catXY.y;
  const col = catXY.x;

  let x;
  let y;
  let can;
  let nowBlocked;

  const blocked = (px, py) => {
    if (!inBoard(px, py)) return false;
    return game.board[getIndex(px, py)];
  };

  // left
  can = true;
  for (x = col; x >= 0; x -= 1) {
    nowBlocked = blocked(x, row);
    if (nowBlocked) {
      can = false;
      posArr[MOVE_L] = col - x - 1;
      break;
    }
  }
  if (can) return MOVE_L;

  // left-up
  can = true;
  x = col;
  y = row;
  while (true) {
    y -= 1;
    if (y % 2 === 1) x -= 1;
    if (!inBoard(x, y)) break;
    if (blocked(x, y)) {
      can = false;
      posArr[MOVE_LP] = row - y - 1;
      break;
    }
    if (x === 0 || y === 0) break;
  }
  if (can) return MOVE_LP;

  // left-down
  can = true;
  x = col;
  y = row;
  while (true) {
    y += 1;
    if (y % 2 === 1) x -= 1;
    if (!inBoard(x, y)) break;
    if (blocked(x, y)) {
      can = false;
      posArr[MOVE_LD] = y - row - 1;
      break;
    }
    if (x === 0 || y === 7) break;
  }
  if (can) return MOVE_LD;

  // right
  can = true;
  for (x = col; x < 8; x += 1) {
    nowBlocked = blocked(x, row);
    if (nowBlocked) {
      can = false;
      posArr[MOVE_R] = x - col - 1;
      break;
    }
  }
  if (can) return MOVE_R;

  // right-up
  can = true;
  x = col;
  y = row;
  while (true) {
    y -= 1;
    if (y % 2 === 0) x += 1;
    if (!inBoard(x, y)) break;
    if (blocked(x, y)) {
      can = false;
      posArr[MOVE_RP] = row - y - 1;
      break;
    }
    if (x === 7 || y === 0) break;
  }
  if (can) return MOVE_RP;

  // right-down
  can = true;
  x = col;
  y = row;
  while (true) {
    y += 1;
    if (y % 2 === 0) x += 1;
    if (!inBoard(x, y)) break;
    if (blocked(x, y)) {
      can = false;
      posArr[MOVE_RD] = y - row - 1;
      break;
    }
    if (x === 7 || y === 7) break;
  }
  if (can) return MOVE_RD;

  let maxValue = -1;
  let maxDir = -1;

  for (let i = 0; i < posArr.length; i += 1) {
    if (posArr[i] > maxValue) {
      maxValue = posArr[i];
      maxDir = i;
    }
  }

  if (maxValue > 0 && maxDir !== -1) return maxDir;
  return MOVE_NO;
}

function nextCatIndex(game, dir) {
  const { x, y } = getXY(game.catIndex);

  switch (dir) {
    case MOVE_L:
      return getIndex(x - 1, y);
    case MOVE_LP:
      return getIndex((y - 1) % 2 === 1 ? x - 1 : x, y - 1);
    case MOVE_LD:
      return getIndex((y + 1) % 2 === 1 ? x - 1 : x, y + 1);
    case MOVE_R:
      return getIndex(x + 1, y);
    case MOVE_RP:
      return getIndex((y - 1) % 2 === 0 ? x + 1 : x, y - 1);
    case MOVE_RD:
      return getIndex((y + 1) % 2 === 0 ? x + 1 : x, y + 1);
    default:
      return game.catIndex;
  }
}

export default function ShenjingmaoGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;
  const [playArea, setPlayArea] = useState({
    width: viewWidth,
    height: Math.max(320, viewHeight - 88),
  });

  /**
   * 手机 / 平板全屏适配：
   *
   * 黑块出现的原因是上一版按 contain 等比缩放：
   * 手机屏幕比原 640x1136 更“高窄”，游戏层会被居中，顶部自然留出黑边。
   *
   * 现在改为：
   * 1. 先用 onLayout 拿到 GameHeader 下面真实可用区域。
   * 2. 舞台铺满这个区域。
   * 3. 原 640x1136 坐标按 sx / sy 分别映射到舞台，确保导航栏下面没有黑边。
   */
  const screenW = Math.max(1, playArea.width || viewWidth);
  const screenH = Math.max(
    1,
    playArea.height || Math.max(320, viewHeight - 88),
  );
  const sx = screenW / W;
  const sy = screenH / H;
  const uiScale = Math.max(0.1, Math.min(sx, sy));

  const gameRef = useRef(makeGame());
  const [game, setGame] = useState(() => makeSnapshot(gameRef.current));
  const [rewardGiven, setRewardGiven] = useState(false);

  const stepRef = useRef(null);
  const laughRef = useRef(null);
  const crazyRef = useRef(null);
  const rafRef = useRef(null);
  const lastRef = useRef(0);

  const commit = useCallback(() => {
    setGame(makeSnapshot(gameRef.current));
  }, []);

  const finish = useCallback(
    (result) => {
      const g = gameRef.current;
      if (g.over) return;

      g.over = true;
      g.result = result;

      if (result === "win") {
        g.catAnim = "dead";
        g.catAnimT = 0;
        g.titleName = titleBySteps(g.stepCount);
        playSound(crazyRef);
      } else {
        playSound(laughRef);
      }

      if (!g.rewardGiven) {
        g.rewardGiven = true;
        setRewardGiven(true);
        addGameReward(REWARD).catch(() => {});
      }

      commit();
    },
    [commit],
  );

  const restart = useCallback(() => {
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame();
    gameRef.current.mode = "play";
    commit();
  }, [commit]);

  const startPlay = useCallback(() => {
    const next = makeGame();
    next.mode = "play";
    gameRef.current = next;
    setRewardGiven(false);
    commit();
  }, [commit]);

  useEffect(() => {
    let mounted = true;

    Audio.Sound.createAsync(stepSound)
      .then(({ sound }) => {
        if (mounted) stepRef.current = sound;
      })
      .catch(() => {});

    Audio.Sound.createAsync(laughSound)
      .then(({ sound }) => {
        if (mounted) laughRef.current = sound;
      })
      .catch(() => {});

    Audio.Sound.createAsync(crazySound)
      .then(({ sound }) => {
        if (mounted) crazyRef.current = sound;
      })
      .catch(() => {});

    return () => {
      mounted = false;
      stepRef.current?.unloadAsync?.();
      laughRef.current?.unloadAsync?.();
      crazyRef.current?.unloadAsync?.();
    };
  }, []);

  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;
      const dt = Math.min(
        1 / 30,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;
      g.catAnimT += dt;

      commit();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [commit]);

  const handlePotPress = useCallback(
    (index) => {
      const g = gameRef.current;

      if (g.mode !== "play" || g.over) return;
      if (g.board[index]) return;
      if (index === g.catIndex) return;

      g.board[index] = true;

      const dir = stepMoveDir(g);

      if (dir === MOVE_NO) {
        finish("win");
        return;
      }

      const nextIndex = nextCatIndex(g, dir);
      const nextXY = getXY(nextIndex);

      if (!inBoard(nextXY.x, nextXY.y)) {
        finish("lose");
        return;
      }

      g.catIndex = nextIndex;

      if (
        nextXY.x === 0 ||
        nextXY.x === 7 ||
        nextXY.y === 0 ||
        nextXY.y === 7
      ) {
        finish("lose");
        return;
      }

      g.stepCount += 1;
      playSound(stepRef);
      commit();
    },
    [commit, finish],
  );

  const catSequence =
    game.catAnim === "dead"
      ? GAME_CONFIG.CAT_DEAD_FRAMES
      : GAME_CONFIG.CAT_LIVE_FRAMES;

  const catFrameIndex =
    catSequence[
      Math.floor(game.catAnimT * GAME_CONFIG.CAT_FPS) % catSequence.length
    ];

  const catFrame = CAT_FRAMES[catFrameIndex] || CAT_FRAMES[0];
  const catPot = POT_POSITIONS[game.catIndex];
  const catX = catPot.x + GAME_CONFIG.CAT_CENTER_OFFSET_X;
  const catY = catPot.y + GAME_CONFIG.CAT_CENTER_OFFSET_Y;

  return (
    <View style={styles.container}>
      <GameHeader
        title="围住神经猫"
        onBack={() => router.back()}
        onRestart={game.mode === "menu" ? startPlay : restart}
      />
      <View
        style={styles.playArea}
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
        <View style={[styles.stage, { width: screenW, height: screenH }]}>
          <Image
            pointerEvents="none"
            source={bgImg}
            style={styles.full}
            resizeMode="stretch"
          />

          {game.mode === "menu" ? (
            <Pressable style={styles.menuLayer} onPress={startPlay}>
              <Image
                source={startImg}
                style={{
                  position: "absolute",
                  left: GAME_CONFIG.START_X * sx,
                  top: GAME_CONFIG.START_Y * sy,
                  width: GAME_CONFIG.START_W * sx,
                  height: GAME_CONFIG.START_H * sy,
                }}
                resizeMode="stretch"
              />
            </Pressable>
          ) : null}

          {game.mode === "play" ? (
            <>
              {POT_POSITIONS.map((p, index) => {
                const blocked = game.board[index];

                return (
                  <Pressable
                    key={index}
                    style={[
                      styles.potPress,
                      {
                        left: (p.x - GAME_CONFIG.POT_PRESS_EXTRA / 2) * sx,
                        top: (p.y - GAME_CONFIG.POT_PRESS_EXTRA / 2) * sy,
                        width: (p.w + GAME_CONFIG.POT_PRESS_EXTRA) * sx,
                        height: (p.h + GAME_CONFIG.POT_PRESS_EXTRA) * sy,
                      },
                    ]}
                    onPress={() => handlePotPress(index)}
                  >
                    <Sprite
                      source={potImg}
                      sheet={{ w: 128, h: 64 }}
                      frame={{
                        x: blocked ? GAME_CONFIG.POT_FRAME_W : 0,
                        y: 0,
                        w: GAME_CONFIG.POT_FRAME_W,
                        h: GAME_CONFIG.POT_FRAME_H,
                      }}
                      scaleX={sx}
                      scaleY={sy}
                      style={{
                        left: (GAME_CONFIG.POT_PRESS_EXTRA / 2) * sx,
                        top: (GAME_CONFIG.POT_PRESS_EXTRA / 2) * sy,
                      }}
                    />
                  </Pressable>
                );
              })}

              <Sprite
                source={catImg}
                sheet={CAT_SHEET}
                frame={catFrame}
                scaleX={sx}
                scaleY={sy}
                style={[
                  styles.cat,
                  {
                    left: (catX - catFrame.w * GAME_CONFIG.CAT_ANCHOR_X) * sx,
                    top: (catY - catFrame.h * GAME_CONFIG.CAT_ANCHOR_Y) * sy,
                  },
                ]}
              />

              <Text
                pointerEvents="none"
                style={[
                  styles.stepText,
                  {
                    top: 380 * sy,
                    fontSize: 26 * uiScale,
                  },
                ]}
              >
                步数：{game.stepCount}
              </Text>

              {game.over ? (
                <>
                  <Image
                    pointerEvents="none"
                    source={maskImg}
                    style={styles.full}
                    resizeMode="stretch"
                  />

                  <Image
                    pointerEvents="none"
                    source={game.result === "win" ? victoryImg : failedImg}
                    style={[
                      styles.resultImage,
                      game.result === "win"
                        ? {
                            left: GAME_CONFIG.VICTORY_X * sx,
                            top: GAME_CONFIG.VICTORY_Y * sy,
                            width: GAME_CONFIG.VICTORY_W * sx,
                            height: GAME_CONFIG.VICTORY_H * sy,
                          }
                        : {
                            left: GAME_CONFIG.FAILED_X * sx,
                            top: GAME_CONFIG.FAILED_Y * sy,
                            width: GAME_CONFIG.FAILED_W * sx,
                            height: GAME_CONFIG.FAILED_H * sy,
                          },
                    ]}
                    resizeMode="stretch"
                  />

                  {game.result === "win" ? (
                    <>
                      <Text
                        pointerEvents="none"
                        style={[
                          styles.resultStep,
                          {
                            left: GAME_CONFIG.RESULT_STEP_X * sx,
                            top: GAME_CONFIG.RESULT_STEP_Y * sy,
                            fontSize: 26 * uiScale,
                          },
                        ]}
                      >
                        {game.stepCount > 9
                          ? game.stepCount
                          : `0${game.stepCount}`}
                      </Text>

                      <Text
                        pointerEvents="none"
                        style={[
                          styles.resultName,
                          {
                            left: GAME_CONFIG.RESULT_NAME_X * sx,
                            top: GAME_CONFIG.RESULT_NAME_Y * sy,
                            width: 260 * sx,
                            fontSize: 24 * uiScale,
                          },
                        ]}
                      >
                        {game.titleName}
                      </Text>
                    </>
                  ) : null}

                  <Pressable
                    style={[
                      styles.replay,
                      {
                        left: GAME_CONFIG.REPLAY_X * sx,
                        top: GAME_CONFIG.REPLAY_Y * sy,
                        width: GAME_CONFIG.REPLAY_W * sx,
                        height: GAME_CONFIG.REPLAY_H * sy,
                      },
                    ]}
                    onPress={restart}
                  >
                    <Image
                      source={replayImg}
                      style={{ width: "100%", height: "100%" }}
                      resizeMode="stretch"
                    />
                  </Pressable>
                </>
              ) : null}
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    overflow: "hidden",
  },
  playArea: {
    flex: 1,
    backgroundColor: "#000",
    overflow: "hidden",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#000",
  },
  full: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  menuLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 20,
  },
  potPress: {
    position: "absolute",
    zIndex: 5,
  },
  cat: {
    position: "absolute",
    zIndex: 10,
  },
  stepText: {
    position: "absolute",
    left: 0,
    right: 0,
    color: "#ffffff",
    textAlign: "center",
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowRadius: 3,
    zIndex: 4,
  },
  resultImage: {
    position: "absolute",
    zIndex: 31,
  },
  resultStep: {
    position: "absolute",
    zIndex: 32,
    color: "#8fc6ff",
    fontWeight: "900",
  },
  resultName: {
    position: "absolute",
    zIndex: 32,
    color: "#8fc6ff",
    fontWeight: "900",
    textAlign: "left",
  },
  replay: {
    position: "absolute",
    zIndex: 33,
  },
});
