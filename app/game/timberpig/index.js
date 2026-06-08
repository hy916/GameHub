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
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 素材
 * ============================================================
 *
 * 只沿用你当前项目里已经存在的素材路径。
 */
const bgImg = require("./assets/background.png");
const groundImg = require("./assets/ground.png");
const cloudImg = require("./assets/cloud.png");
const heroImg = require("./assets/hiro.png");
const treeImg = require("./assets/tree.png");

const cutSound = require("./cut.mp3");
const dieSound = require("./die.mp3");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 这版不再使用上传代码里的 640 x 960。
 * 原仓库 mt.data.js 的 map.worldWidth/worldHeight 是 544 x 908。
 */
const GAME_CONFIG = {
  W: 544, // 原仓库 worldWidth
  H: 908, // 原仓库 worldHeight

  STAGE_PADDING_X: 0, // 全屏显示，不再给舞台额外预留横向边距
  STAGE_PADDING_Y: 0, // 全屏显示，不再给舞台额外预留纵向边距

  WIN_SCORE: 49, // 原源码 score == 49 胜利
  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励

  TREE_GROUP_Y: -5, // 原 tree group y
  TREE_MOVE_STEP: 57, // 原每次砍树后 tree child.y += 57
  TREE_BOTTOM_EPS: 1.2, // 判断最底部可砍树段的容差
  TREE_RENDER_SCALE_Y: 1.035, // 树段渲染时纵向轻微重叠，遮住树与树之间的白色缝线
  TREE_PIXEL_SNAP: true, // 树段坐标像素对齐，减少小数缩放造成的接缝

  TIME_X: 182, // 原 time 组里 top/middle/bottom x
  TIME_TOP_Y: 60, // 原 top.y
  TIME_BOTTOM_Y: 54, // 原 bottom.y
  TIME_W: 176, // 原 time.top.width
  TIME_H: 15, // 原 time.top.height
  TIME_MAX: 230, // 起始时间条长度；比原版 176 更长，开局时间更充足
  ENABLE_TIME_LIMIT: true, // 恢复时间限制
  TIME_DECAY_PER_SECOND: 40, // 时间条衰减速度；比原版慢，避免一局太快结束
  TIME_ADD_ON_CHOP: 5, // 每次砍树增加的时间；比原版更宽松，适合手机触控

  PLAYER_LEFT_X: 184, // 原 demo.js player.leftX
  PLAYER_RIGHT_X: 354, // 原 demo.js player.rightX
  PLAYER_Y: 640.3333333333333, // 原 mt.data.js player.y
  PLAYER_SCALE_X: 1, // 原 player.scaleX 初始值
  PLAYER_SCALE_Y: 0.8, // 原 mt.data.js player.scaleY
  PLAYER_ANCHOR_X: 0.5, // 原 demo.js player.anchor.set(0.5, 0)

  SCORE_X: 268, // 原 Score.x
  SCORE_Y: 130, // 原 Score.y
  SCORE_FONT_SIZE: 42, // 原字体资源近似尺寸

  GROUND_X: 0, // 原 ground.x
  GROUND_Y: 585, // 原 ground.y
  GROUND_W: 544, // 原 ground.width
  GROUND_H: 323, // 原 ground.height

  BACKGROUND_W: 544, // 原 background.width
  BACKGROUND_H: 908, // 原 background.height

  CLOUD_SPEED: 60, // 原 cloud.update 每帧 x--，按 60fps 约 60px/s
  CLOUD_RESET_X: 544, // 原离屏后 x = game.world.width
  CLOUD_RESET_Y_MIN: 227, // 原 centerY / 2
  CLOUD_RESET_Y_MAX: 302, // 原 centerY / 1.5

  CUT_FPS: 10, // 原 cutA.play(10, false)
  IDLE_FPS: 5, // 原 gif 动画 5fps
  DIE_FPS: 10, // 原 die 动画 10fps
  DIE_FRAMES: [12, 11, 10, 4, 3, 8, 9, 6, 5], // 原 demo.js 死亡帧
  RESULT_DELAY_ON_DEATH: 0.95, // 失败后先播放完整死亡/墓碑动画，再显示结果弹窗
  RESULT_DELAY_ON_WIN: 0, // 胜利时不延迟结果弹窗

  FLY_TIME_1: 0.3, // 原飞木第一段 tween 300ms
  FLY_TIME_2: 0.3, // 原飞木第二段 tween 300ms
  FLY_Y_1: -50, // 原第一段 y - 50
  FLY_Y_2: 50, // 原第二段 y + 50
  FLY_LEFT_DX_1: 50, // 原点击左侧 dx1 = 50
  FLY_LEFT_DX_2: 100, // 原点击左侧 dx2 = 100
  FLY_RIGHT_DX_1: -50, // 原点击右侧 dx1 = -50
  FLY_RIGHT_DX_2: -100, // 原点击右侧 dx2 = -100

  MAX_DT: 1 / 30, // 防止切后台回来后瞬移
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;

/**
 * ============================================================
 * 雪碧图帧
 * ============================================================
 */
const HERO_SHEET = { w: 86, h: 930 };
const TREE_SHEET = { w: 496, h: 57 };
const CLOUD_SHEET = { w: 122, h: 118 };

/**
 * hiro.json 完整 13 帧。
 */
const HERO = [
  { x: 0, y: 0, w: 74, h: 88 },
  { x: 0, y: 88, w: 86, h: 88 },
  { x: 0, y: 176, w: 74, h: 90 },
  { x: 0, y: 266, w: 68, h: 44 },
  { x: 0, y: 310, w: 78, h: 36 },
  { x: 0, y: 346, w: 70, h: 72 },
  { x: 0, y: 418, w: 70, h: 72 },
  { x: 0, y: 490, w: 74, h: 86 },
  { x: 0, y: 576, w: 84, h: 76 },
  { x: 0, y: 652, w: 70, h: 72 },
  { x: 0, y: 724, w: 70, h: 72 },
  { x: 0, y: 796, w: 70, h: 56 },
  { x: 0, y: 852, w: 80, h: 78 },
];

/**
 * tree.json 四帧。
 *
 * 关键修复：
 * frame 0 / frame 1 不是“纯树干”，而是带左右树枝的整段树；
 * frame 2 才是纯树干；
 * frame 3 是最底部树桩 / 被砍木块。
 */
const TREE = [
  { x: 0, y: 0, w: 170, h: 57 },
  { x: 170, y: 0, w: 170, h: 57 },
  { x: 340, y: 0, w: 72, h: 57 },
  { x: 412, y: 0, w: 84, h: 21 },
];

const CLOUD = [
  { x: 0, y: 0, w: 122, h: 54 },
  { x: 0, y: 54, w: 82, h: 38 },
  { x: 0, y: 92, w: 66, h: 26 },
];

/**
 * ============================================================
 * 原 mt.data.js 里的 tree 初始布局
 * ============================================================
 *
 * 不再随机生成树段。
 * 这些坐标来自原仓库 mt.data.js 的 tree.children。
 */
const ORIGINAL_TREE_PIECES = [
  { x: 234.0, y: 639.857, frame: 2 },
  { x: 234.0, y: 583.333, frame: 1 },
  { x: 233.667, y: 527.0, frame: 2 },
  { x: 233.667, y: 470, frame: 2 },
  { x: 234.1, y: 413.283, frame: 2 },
  { x: 234.186, y: 356.95, frame: 2 },
  { x: 234.186, y: 300.15, frame: 2 },
  { x: 234.052, y: 243.283, frame: 2 },
  { x: 136.239, y: 186.253, frame: 0 },
  { x: 234.652, y: 129.707, frame: 2 },
  { x: 235, y: 76.12, frame: 2 },
  { x: 137.238, y: 20.301, frame: 0 },
  { x: 235, y: -35.667, frame: 2 },
  { x: 235, y: -92.392, frame: 2 },
  { x: 235.459, y: -149.378, frame: 2 },
  { x: 235.969, y: -206.086, frame: 1 },
  { x: 235.599, y: -262.85, frame: 2 },
  { x: 235.699, y: -319.452, frame: 1 },
  { x: 235.991, y: -376.107, frame: 1 },
  { x: 235.523, y: -432.568, frame: 2 },
  { x: 235.598, y: -486.813, frame: 2 },
  { x: 235.812, y: -543.526, frame: 2 },
  { x: 137.919, y: -599.718, frame: 0 },
  { x: 137.867, y: -649.235, frame: 0 },
  { x: 236.111, y: -705.412, frame: 2 },
  { x: 236.143, y: -759.252, frame: 2 },
  { x: 236.143, y: -813.857, frame: 2 },
  { x: 236.143, y: -868.418, frame: 1 },
  { x: 236.143, y: -924.093, frame: 2 },
  { x: 235.571, y: -981.072, frame: 2 },
  { x: 235.571, y: -1037.246, frame: 2 },
  { x: 137.857, y: -1093.444, frame: 0 },
  { x: 236.143, y: -1149.883, frame: 2 },
  { x: 236.429, y: -1203.694, frame: 2 },
  { x: 137.792, y: -1256.87, frame: 0 },
  { x: 137.23, y: -1313.137, frame: 0 },
  { x: 234.98, y: -1368.022, frame: 2 },
  { x: 234.83, y: -1424.817, frame: 2 },
  { x: 234.903, y: -1475.783, frame: 2 },
  { x: 137.359, y: -1532.844, frame: 0 },
  { x: 137.257, y: -1590.025, frame: 0 },
  { x: 235, y: -1646.617, frame: 2 },
  { x: 235, y: -1703, frame: 2 },
  { x: 235, y: -1760, frame: 2 },
  { x: 235, y: -1817, frame: 1 },
  { x: 235, y: -1874, frame: 2 },
  { x: 235, y: -1930, frame: 1 },
  { x: 235, y: -1987.1, frame: 2 },
  { x: 235, y: -2043.6, frame: 2 },
  { x: 235, y: -2098.1, frame: 2 },
  { x: 235, y: -2146.6, frame: 2 },
  { x: 137, y: -2203.6, frame: 0 },
  { x: 235, y: -2260, frame: 2 },
];

const STUMP_PIECE = { x: 227.667, y: 696.667, frame: 3 }; // 原 tree.getChildAt(0) 的树桩基准位，砍树/下落都以它的 y 为边界

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random()}`;
}

function cloneTreePieces() {
  return ORIGINAL_TREE_PIECES.map((piece, index) => ({
    id: `tree-${index}`,
    x: piece.x,
    y: piece.y,
    frame: piece.frame,
  }));
}

function makeClouds() {
  return [
    { id: "c1", frame: 0, x: 18.333333333333396, y: 261.6666666666667 },
    { id: "c2", frame: 1, x: 365, y: 190 },
    { id: "c3", frame: 2, x: 472, y: 140 },
  ];
}

function makeGame() {
  return {
    status: "start",
    result: null,
    resultShown: false,
    overlayDelay: 0,
    overReason: null,

    side: "left",
    score: 0,
    timeWidth: GAME_CONFIG.TIME_MAX,

    playerAnim: "idle",
    playerAnimT: 0,
    playerFrame: 0,

    treePieces: cloneTreePieces(),
    flyingPieces: [],
    clouds: makeClouds(),
  };
}

function snapshot(game) {
  return {
    status: game.status,
    result: game.result,
    resultShown: game.resultShown,
    overlayDelay: game.overlayDelay,
    overReason: game.overReason,
    side: game.side,
    score: game.score,
    timeWidth: game.timeWidth,
    playerAnim: game.playerAnim,
    playerAnimT: game.playerAnimT,
    playerFrame: game.playerFrame,
    treePieces: game.treePieces.map((piece) => ({ ...piece })),
    flyingPieces: game.flyingPieces.map((piece) => ({ ...piece })),
    clouds: game.clouds.map((cloud) => ({ ...cloud })),
  };
}

function Sprite({
  source,
  sheet,
  frame,
  scale,
  style,
  flip = false,
  opacity = 1,
  rotation = 0,
  contentScaleY = 1,
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: frame.w * scale,
          height: frame.h * scale * contentScaleY,
          overflow: "hidden",
          opacity,
          transform: [
            ...(flip ? [{ scaleX: -1 }] : []),
            ...(rotation ? [{ rotate: `${rotation}deg` }] : []),
          ],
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
          top: -frame.y * scale * contentScaleY,
          width: sheet.w * scale,
          height: sheet.h * scale * contentScaleY,
        }}
      />
    </View>
  );
}

function playSound(soundRef) {
  soundRef.current?.replayAsync?.().catch(() => {});
}

function treeWorldRect(piece) {
  const frame = TREE[piece.frame];
  return {
    x: piece.x,
    y: piece.y + GAME_CONFIG.TREE_GROUP_Y,
    w: frame.w,
    h: frame.h,
  };
}

function playerWorldRect(side, frameIndex) {
  const frame = HERO[frameIndex] || HERO[0];
  const x =
    side === "left" ? GAME_CONFIG.PLAYER_LEFT_X : GAME_CONFIG.PLAYER_RIGHT_X;

  return {
    x: x - frame.w * GAME_CONFIG.PLAYER_ANCHOR_X * GAME_CONFIG.PLAYER_SCALE_X,
    y: GAME_CONFIG.PLAYER_Y,
    w: frame.w * GAME_CONFIG.PLAYER_SCALE_X,
    h: frame.h * GAME_CONFIG.PLAYER_SCALE_Y,
  };
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

function isDangerousTreePiece(piece) {
  return piece.frame === 0 || piece.frame === 1;
}

function pieceSide(piece) {
  if (piece.frame === 0) return "left";
  if (piece.frame === 1) return "right";
  return "none";
}

function bottomCuttablePieces(game) {
  return game.treePieces.filter((piece) => {
    const frame = TREE[piece.frame];

    /**
     * 原源码用 tree.getChildAt(0).y 作为树桩基准线。
     * 这里对应 STUMP_PIECE.y。上一版误写成 GAME_CONFIG.STUMP_Y，
     * 该值不存在，导致砍树段没有被正确移除，也不会生成飞出动画。
     */
    return piece.y + frame.h >= STUMP_PIECE.y - GAME_CONFIG.TREE_BOTTOM_EPS;
  });
}

function checkPlayerHit(game) {
  const playerRect = playerWorldRect(game.side, game.playerFrame);

  return game.treePieces.some((piece) => {
    if (!isDangerousTreePiece(piece)) return false;
    if (pieceSide(piece) !== game.side) return false;

    return rectsOverlap(playerRect, treeWorldRect(piece));
  });
}

export default function TimberpigGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;

  /**
   * 全屏适配：
   *
   * 1. 仍然使用 cover 缩放，让背景图铺满手机和平板屏幕。
   * 2. 计算 visibleGameX / visibleGameY，把时间条和分数放到“当前屏幕可见区域”里。
   *    否则平板横纵比不同，舞台上下被裁切时，UI 可能跑到屏幕外。
   */
  const scale = Math.max(0.1, Math.max(viewWidth / W, viewHeight / H));
  const stageW = W * scale;
  const stageH = H * scale;
  const visibleGameX = Math.max(0, (stageW - viewWidth) / 2) / scale;
  const visibleGameY = Math.max(0, (stageH - viewHeight) / 2) / scale;
  const visibleGameW = Math.min(W, viewWidth / scale);
  const uiTimeX =
    visibleGameX + Math.max(12, (visibleGameW - GAME_CONFIG.TIME_W) / 2);
  const uiTimeY = visibleGameY + GAME_CONFIG.TIME_BOTTOM_Y;
  const uiScoreY = visibleGameY + GAME_CONFIG.SCORE_Y;

  const gameRef = useRef(makeGame());
  const [game, setGame] = useState(() => snapshot(gameRef.current));
  const [rewardGiven, setRewardGiven] = useState(false);

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);
  const cutRef = useRef(null);
  const dieRef = useRef(null);

  const commit = useCallback(() => {
    setGame(snapshot(gameRef.current));
  }, []);

  const finish = useCallback(
    (result, reason) => {
      const g = gameRef.current;

      if (g.status === "over") return;

      g.status = "over";
      g.result = result;
      g.overReason = reason;
      g.resultShown = false;
      g.overlayDelay =
        result === "lose"
          ? GAME_CONFIG.RESULT_DELAY_ON_DEATH
          : GAME_CONFIG.RESULT_DELAY_ON_WIN;

      if (result === "lose") {
        g.playerAnim = "die";
        g.playerAnimT = 0;
        g.playerFrame = GAME_CONFIG.DIE_FRAMES[0];
        playSound(dieRef);
      }

      if (!rewardGivenRef.current) {
        rewardGivenRef.current = true;
        setRewardGiven(true);
        addGameReward(REWARD).catch(() => {});
      }

      commit();
    },
    [commit],
  );

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame();
    commit();
  }, [commit]);

  useEffect(() => {
    let mounted = true;

    Audio.Sound.createAsync(cutSound)
      .then(({ sound }) => {
        if (mounted) cutRef.current = sound;
      })
      .catch(() => {});

    Audio.Sound.createAsync(dieSound)
      .then(({ sound }) => {
        if (mounted) dieRef.current = sound;
      })
      .catch(() => {});

    return () => {
      mounted = false;
      cutRef.current?.unloadAsync?.();
      dieRef.current?.unloadAsync?.();
    };
  }, []);

  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;
      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );

      lastRef.current = now;

      g.clouds.forEach((cloud) => {
        const frame = CLOUD[cloud.frame];
        cloud.x -= GAME_CONFIG.CLOUD_SPEED * dt;

        if (cloud.x + frame.w < 0) {
          cloud.x = GAME_CONFIG.CLOUD_RESET_X;
          cloud.y = rand(
            GAME_CONFIG.CLOUD_RESET_Y_MIN,
            GAME_CONFIG.CLOUD_RESET_Y_MAX,
          );
        }
      });

      if (g.status === "over" && !g.resultShown) {
        g.overlayDelay = Math.max(0, g.overlayDelay - dt);

        if (g.overlayDelay <= 0) {
          g.resultShown = true;
        }
      }

      if (g.status === "playing" && GAME_CONFIG.ENABLE_TIME_LIMIT) {
        g.timeWidth = Math.max(
          0,
          g.timeWidth - GAME_CONFIG.TIME_DECAY_PER_SECOND * dt,
        );

        if (g.timeWidth <= 0) {
          finish("lose", "time");
        }
      }

      if (g.playerAnim === "idle") {
        g.playerAnimT += dt;
        const idleIndex = Math.floor(g.playerAnimT * GAME_CONFIG.IDLE_FPS) % 2;
        g.playerFrame = idleIndex === 0 ? 0 : 7;
      } else if (g.playerAnim === "cut") {
        g.playerAnimT += dt;
        const cutFrame = Math.floor(g.playerAnimT * GAME_CONFIG.CUT_FPS);

        if (cutFrame <= 2) {
          g.playerFrame = cutFrame;
        } else {
          g.playerAnim = "idle";
          g.playerAnimT = 0;
          g.playerFrame = 0;
        }
      } else if (g.playerAnim === "die") {
        g.playerAnimT += dt;
        const dieIndex = Math.min(
          GAME_CONFIG.DIE_FRAMES.length - 1,
          Math.floor(g.playerAnimT * GAME_CONFIG.DIE_FPS),
        );
        g.playerFrame = GAME_CONFIG.DIE_FRAMES[dieIndex];
      }

      g.flyingPieces.forEach((piece) => {
        piece.t += dt / (GAME_CONFIG.FLY_TIME_1 + GAME_CONFIG.FLY_TIME_2);
      });

      g.flyingPieces = g.flyingPieces.filter((piece) => piece.t < 1);

      commit();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [commit, finish]);

  const startGame = useCallback(() => {
    const g = gameRef.current;

    if (g.status !== "start") return;

    g.status = "playing";
    g.timeWidth = GAME_CONFIG.TIME_MAX;
    g.score = 0;
    g.playerAnim = "idle";
    g.playerAnimT = 0;
    g.playerFrame = 0;

    commit();
  }, [commit]);

  const chop = useCallback(
    (side) => {
      const g = gameRef.current;

      if (g.status === "start") {
        startGame();
        return;
      }

      if (g.status !== "playing") return;

      g.side = side;
      g.playerAnim = "cut";
      g.playerAnimT = 0;
      g.playerFrame = side === "left" ? 1 : 2;

      if (checkPlayerHit(g)) {
        finish("lose", "branch");
        return;
      }

      const cutPieces = bottomCuttablePieces(g);

      if (cutPieces.length > 0) {
        const direction =
          side === "left"
            ? {
                dx1: GAME_CONFIG.FLY_LEFT_DX_1,
                dx2: GAME_CONFIG.FLY_LEFT_DX_2,
              }
            : {
                dx1: GAME_CONFIG.FLY_RIGHT_DX_1,
                dx2: GAME_CONFIG.FLY_RIGHT_DX_2,
              };

        /**
         * 原源码：
         * for (...) {
         *   if (child.y + child.height >= tree.getChildAt(0).y) {
         *     animation = game.add.image(child.x, child.y, "");
         *     animation.texture = child.texture;
         *     tweenA -> tweenB -> destroy animation;
         *     child.destroy();
         *   }
         * }
         *
         * 这里必须把所有已经压到树桩位置的树段都移除，
         * 否则就会出现“砍掉的树卡在地底下不消失”。
         */
        const cutIds = new Set();

        cutPieces.forEach((piece) => {
          cutIds.add(piece.id);

          g.flyingPieces.push({
            id: makeId("wood"),
            x: piece.x,
            y: piece.y + GAME_CONFIG.TREE_GROUP_Y,
            frame: piece.frame,
            dx1: direction.dx1,
            dx2: direction.dx2,
            t: 0,
          });
        });

        g.treePieces = g.treePieces.filter((piece) => !cutIds.has(piece.id));
      }

      g.score += 1;
      if (GAME_CONFIG.ENABLE_TIME_LIMIT) {
        g.timeWidth = clamp(
          g.timeWidth + GAME_CONFIG.TIME_ADD_ON_CHOP,
          0,
          GAME_CONFIG.TIME_MAX,
        );
      }

      playSound(cutRef);

      if (g.score === GAME_CONFIG.WIN_SCORE) {
        finish("win", "score");
        return;
      }

      g.treePieces.forEach((piece) => {
        const frame = TREE[piece.frame];

        piece.y += GAME_CONFIG.TREE_MOVE_STEP;

        if (piece.y + frame.h > STUMP_PIECE.y) {
          piece.y = STUMP_PIECE.y - frame.h;
        }
      });

      if (checkPlayerHit(g)) {
        finish("lose", "branch");
        return;
      }

      commit();
    },
    [commit, finish, startGame],
  );

  const heroFrame = HERO[game.playerFrame] || HERO[0];
  const heroX =
    game.side === "left"
      ? GAME_CONFIG.PLAYER_LEFT_X
      : GAME_CONFIG.PLAYER_RIGHT_X;

  const heroLeft =
    (heroX -
      heroFrame.w * GAME_CONFIG.PLAYER_ANCHOR_X * GAME_CONFIG.PLAYER_SCALE_X) *
    scale;

  const heroTop = GAME_CONFIG.PLAYER_Y * scale;
  const playerWon = game.result === "win";

  return (
    <View style={styles.container}>
      <View style={styles.center}>
        <View style={[styles.stage, { width: stageW, height: stageH }]}>
          <Image
            pointerEvents="none"
            source={bgImg}
            style={[
              styles.abs,
              {
                left: 0,
                top: 0,
                width: GAME_CONFIG.BACKGROUND_W * scale,
                height: GAME_CONFIG.BACKGROUND_H * scale,
              },
            ]}
            resizeMode="stretch"
          />

          {game.clouds.map((cloud) => (
            <Sprite
              key={cloud.id}
              source={cloudImg}
              sheet={CLOUD_SHEET}
              frame={CLOUD[cloud.frame]}
              scale={scale}
              style={[
                styles.abs,
                {
                  left: cloud.x * scale,
                  top: cloud.y * scale,
                },
              ]}
            />
          ))}

          {game.treePieces
            .filter((piece) => {
              const frame = TREE[piece.frame];
              const y = (piece.y + GAME_CONFIG.TREE_GROUP_Y) * scale;
              return y + frame.h * scale > -80 * scale && y < H * scale;
            })
            .map((piece) => {
              const treeLeft = GAME_CONFIG.TREE_PIXEL_SNAP
                ? Math.round(piece.x * scale)
                : piece.x * scale;
              const treeTop = GAME_CONFIG.TREE_PIXEL_SNAP
                ? Math.round((piece.y + GAME_CONFIG.TREE_GROUP_Y) * scale)
                : (piece.y + GAME_CONFIG.TREE_GROUP_Y) * scale;

              return (
                <Sprite
                  key={piece.id}
                  source={treeImg}
                  sheet={TREE_SHEET}
                  frame={TREE[piece.frame]}
                  scale={scale}
                  contentScaleY={
                    piece.frame === 3 ? 1 : GAME_CONFIG.TREE_RENDER_SCALE_Y
                  }
                  style={[
                    styles.abs,
                    {
                      left: treeLeft,
                      top: treeTop,
                      zIndex: 4,
                    },
                  ]}
                />
              );
            })}

          <Sprite
            source={treeImg}
            sheet={TREE_SHEET}
            frame={TREE[STUMP_PIECE.frame]}
            scale={scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.TREE_PIXEL_SNAP
                  ? Math.round(STUMP_PIECE.x * scale)
                  : STUMP_PIECE.x * scale,
                top: GAME_CONFIG.TREE_PIXEL_SNAP
                  ? Math.round(
                      (STUMP_PIECE.y + GAME_CONFIG.TREE_GROUP_Y) * scale,
                    )
                  : (STUMP_PIECE.y + GAME_CONFIG.TREE_GROUP_Y) * scale,
                zIndex: 5,
              },
            ]}
          />

          <Image
            pointerEvents="none"
            source={groundImg}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.GROUND_X * scale,
                top: GAME_CONFIG.GROUND_Y * scale,
                width: GAME_CONFIG.GROUND_W * scale,
                height: GAME_CONFIG.GROUND_H * scale,
                zIndex: 3,
              },
            ]}
            resizeMode="stretch"
          />

          <Sprite
            source={heroImg}
            sheet={HERO_SHEET}
            frame={heroFrame}
            scale={scale}
            flip={game.side === "right"}
            contentScaleY={GAME_CONFIG.PLAYER_SCALE_Y}
            style={[
              styles.abs,
              {
                left: heroLeft,
                top: heroTop,
                zIndex: 10,
              },
            ]}
          />

          {game.flyingPieces.map((piece) => {
            const t = piece.t;
            const first = t <= 0.5;
            const local = first ? t / 0.5 : (t - 0.5) / 0.5;
            const x = first
              ? piece.x + piece.dx1 * local
              : piece.x + piece.dx1 + (piece.dx2 - piece.dx1) * local;
            const y = first
              ? piece.y + GAME_CONFIG.FLY_Y_1 * local
              : piece.y +
                GAME_CONFIG.FLY_Y_1 +
                (GAME_CONFIG.FLY_Y_2 - GAME_CONFIG.FLY_Y_1) * local;

            return (
              <Sprite
                key={piece.id}
                source={treeImg}
                sheet={TREE_SHEET}
                frame={TREE[piece.frame]}
                scale={scale}
                rotation={360 * t}
                style={[
                  styles.abs,
                  {
                    left: x * scale,
                    top: y * scale,
                    zIndex: 60,
                    elevation: 60,
                  },
                ]}
              />
            );
          })}

          {game.status !== "start" && GAME_CONFIG.ENABLE_TIME_LIMIT ? (
            <>
              <View
                pointerEvents="none"
                style={[
                  styles.timeBack,
                  {
                    left: uiTimeX * scale,
                    top: uiTimeY * scale,
                    width: GAME_CONFIG.TIME_W * scale,
                    height: 26 * scale,
                  },
                ]}
              >
                <View
                  style={[
                    styles.timeFill,
                    {
                      left: 0,
                      top:
                        (GAME_CONFIG.TIME_TOP_Y - GAME_CONFIG.TIME_BOTTOM_Y) *
                        scale,
                      width: Math.max(0, game.timeWidth) * scale,
                      height: GAME_CONFIG.TIME_H * scale,
                    },
                  ]}
                />
              </View>
            </>
          ) : null}

          {game.status !== "start" ? (
            <Text
              pointerEvents="none"
              style={[
                styles.score,
                {
                  left: 0,
                  top: GAME_CONFIG.SCORE_Y * scale,
                  width: W * scale,
                  fontSize: GAME_CONFIG.SCORE_FONT_SIZE * scale,
                },
              ]}
            >
              {game.score}
            </Text>
          ) : null}

          {game.status === "start" ? (
            <Pressable style={styles.startOverlay} onPress={startGame}>
              <Text style={[styles.startTitle, { fontSize: 48 * scale }]}>
                Timber Pig
              </Text>
              <Text style={[styles.startHint, { fontSize: 22 * scale }]}>
                点击开始
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            style={[styles.hitZone, { left: 0 }]}
            onPress={() => chop("left")}
          />

          <Pressable
            style={[styles.hitZone, { right: 0 }]}
            onPress={() => chop("right")}
          />
        </View>
      </View>

      <GameResultOverlay
        visible={game.status === "over" && game.resultShown}
        result={playerWon ? "win" : "lose"}
        title={playerWon ? "Win" : "Lost"}
        subtitle="伐木小猪"
        message="左右点击砍树，避开同侧树枝；时间条耗尽也会失败。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "本局得分", value: game.score },
          { label: "目标", value: GAME_CONFIG.WIN_SCORE },
          {
            label: "剩余时间",
            value: `${Math.round((game.timeWidth / GAME_CONFIG.TIME_MAX) * 100)}%`,
          },
        ]}
        primaryLabel="再来一局"
        onPrimaryPress={restart}
        secondaryLabel="返回详情"
        onSecondaryPress={() => router.back()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    overflow: "hidden",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#000",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#000",
  },
  abs: {
    position: "absolute",
  },
  score: {
    position: "absolute",
    color: "#ffffef",
    textAlign: "center",
    fontWeight: "900",
    zIndex: 20,
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowRadius: 3,
  },
  timeBack: {
    position: "absolute",
    zIndex: 20,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.24)",
    overflow: "hidden",
  },
  timeFill: {
    position: "absolute",
    backgroundColor: "#e83a32",
    borderRadius: 8,
  },
  hitZone: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "50%",
    zIndex: 40,
  },
  startOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.16)",
  },
  startTitle: {
    color: "#fff5be",
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 5,
  },
  startHint: {
    marginTop: 12,
    color: "#ffffff",
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 3,
  },
});
