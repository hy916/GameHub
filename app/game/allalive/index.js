import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

const areaImg = require("./assets/area.jpg");
const blockImg = require("./assets/block.jpg");
const line2Img = require("./assets/line2.png");
const playerImg = require("./assets/xiaoren.png");

/**
 * ============================================================
 * 游戏基础尺寸
 * ============================================================
 *
 * 原游戏舞台尺寸：320 x 480
 * 所有游戏内坐标都基于这个尺寸计算，再通过 scale 缩放到实际屏幕。
 */
const W = 320;
const H = 480;

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 后续调游戏难度 / 手感 / 显示效果，优先改这里。
 */
const GAME_CONFIG = {
  /**
   * 重力
   *
   * 数值越大，小人下落越快。
   * 原代码：300
   */
  GRAVITY: 300,

  /**
   * 跳跃初速度
   *
   * 负数表示向上跳。
   * 绝对值越大，跳得越高。
   * 原代码：-200
   */
  JUMP_SPEED: -200,

  /**
   * 障碍物向左移动速度
   *
   * 数值越大，障碍移动越快，难度越高。
   * 原代码：120
   */
  BLOCK_SPEED: 120,

  /**
   * 障碍物最小高度
   *
   * 原代码：5
   */
  BLOCK_MIN_H: 5,

  /**
   * 障碍物最大高度
   *
   * 原代码：50
   */
  BLOCK_MAX_H: 50,

  /**
   * 障碍物最小宽度
   *
   * 原代码：10
   */
  BLOCK_MIN_W: 10,

  /**
   * 障碍物最大宽度
   *
   * 原代码：50
   */
  BLOCK_MAX_W: 50,

  /**
   * 初始障碍物生成范围起点
   *
   * 原代码：randomBetween(W / 2, W)
   */
  INITIAL_BLOCK_MIN_X: W / 1,

  /**
   * 初始障碍物生成范围终点
   *
   * 原代码：randomBetween(W / 2, W)
   */
  INITIAL_BLOCK_MAX_X: W,

  /**
   * 障碍物重新生成时，距离屏幕右侧的最小额外间距
   *
   * 作用：避免障碍刚消失就立刻从右侧出现，节奏更自然。
   */
  BLOCK_RESPAWN_MIN_GAP: 20,

  /**
   * 障碍物重新生成时，距离屏幕右侧的最大额外间距
   */
  BLOCK_RESPAWN_MAX_GAP: 120,

  /**
   * 动画播放 FPS
   *
   * 原代码：Math.floor(g.elapsed * 10) % 3
   */
  ANIMATION_FPS: 10,

  /**
   * 每帧最大 dt，单位秒
   *
   * 原代码：1 / 20
   * 作用：防止 App 切后台回来后，dt 过大导致小人 / 障碍瞬移。
   */
  MAX_DT: 1 / 20,

  /**
   * 小人碰撞盒左侧内缩
   *
   * 图片通常有透明边缘，碰撞盒略小可以减少“看起来没碰到但判定撞到”。
   */
  PLAYER_HITBOX_INSET_X: 3,

  /**
   * 小人碰撞盒顶部 / 底部内缩
   */
  PLAYER_HITBOX_INSET_Y: 4,

  /**
   * 游戏容器缩放时，距离父容器边缘保留的空白
   *
   * 原代码：(layout.width - 18)、(layout.height - 18)
   */
  STAGE_PADDING: 18,
};

/**
 * ============================================================
 * 玩家精灵图配置
 * ============================================================
 *
 * 注意：
 * 原代码 PLAYER.w = 23，sheetW = 68，frame = 3。
 * 但 23 * 3 = 69，和 sheetW 68 不一致。
 *
 * 这里把：
 * - 碰撞宽度仍然保留为 23
 * - 精灵裁剪宽度改为 sheetW / frameCount
 *
 * 这样可以避免第三帧读取到精灵图外 1px 的问题。
 */
const PLAYER = {
  w: 23,
  h: 38,
  sheetW: 68,
  sheetH: 38,
  frameCount: 3,
};

const PLAYER_FRAME_W = PLAYER.sheetW / PLAYER.frameCount;

/**
 * ============================================================
 * 地面与初始位置
 * ============================================================
 */
const TOP_GROUND_Y = H / 2 - 14;
const BOTTOM_GROUND_Y = H - 14;
const PLAYER_X = -3;

/**
 * ============================================================
 * 存储 Key
 * ============================================================
 *
 * 不再使用通用的 score / topScore。
 * 避免和项目里其它小游戏的数据互相覆盖。
 */
const STORAGE_SCORE = "allAlive_score";
const STORAGE_TOP_SCORE = "allAlive_topScore";

/**
 * 游戏奖励
 */
const REWARD = { coins: 5, exp: 5 };

/**
 * 生成 min 到 max 之间的随机数
 */
function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

/**
 * 创建障碍物
 *
 * lane:
 * - 0：上半区
 * - 1：下半区
 *
 * x:
 * - 可选，传入时使用指定 X 坐标
 * - 不传时使用初始随机范围
 */
function makeBlock(lane, x) {
  const h = randomBetween(GAME_CONFIG.BLOCK_MIN_H, GAME_CONFIG.BLOCK_MAX_H);
  const w = randomBetween(GAME_CONFIG.BLOCK_MIN_W, GAME_CONFIG.BLOCK_MAX_W);
  const groundY = lane === 0 ? TOP_GROUND_Y : BOTTOM_GROUND_Y;

  return {
    lane,
    x:
      typeof x === "number"
        ? x
        : randomBetween(
            GAME_CONFIG.INITIAL_BLOCK_MIN_X,
            GAME_CONFIG.INITIAL_BLOCK_MAX_X,
          ),
    y: groundY - h,
    w,
    h,
  };
}

/**
 * 初始化游戏状态
 *
 * 注意：
 * 这里保留你想要的“开局掉落”效果：
 * - 上方小人从 y = 0 开始下落
 * - 下方小人从 y = H / 2 开始下落
 */
function makePlayState() {
  return {
    elapsed: 0,
    frame: 0,
    over: false,
    players: [
      { x: PLAYER_X, y: 0, vy: 0, airJumped: false },
      { x: PLAYER_X, y: H / 2, vy: 0, airJumped: false },
    ],
    blocks: [makeBlock(0), makeBlock(1)],
  };
}

/**
 * 矩形碰撞检测
 */
function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

/**
 * 根据小人位置计算更合理的碰撞盒
 *
 * 目的：
 * 小人图片可能有透明边缘，如果用完整图片宽高做碰撞，
 * 会出现“视觉上还没碰到，但已经判定失败”的情况。
 */
function getPlayerHitBox(player) {
  return {
    x: player.x + GAME_CONFIG.PLAYER_HITBOX_INSET_X,
    y: player.y + GAME_CONFIG.PLAYER_HITBOX_INSET_Y,
    w: PLAYER.w - GAME_CONFIG.PLAYER_HITBOX_INSET_X * 2,
    h: PLAYER.h - GAME_CONFIG.PLAYER_HITBOX_INSET_Y * 2,
  };
}

/**
 * 精灵图组件
 *
 * 使用 memo 降低不必要的组件重渲染成本。
 */
const Sprite = memo(function Sprite({
  source,
  sheetW,
  sheetH,
  frame,
  scale,
  style,
}) {
  return (
    <View
      style={[
        styles.clip,
        {
          width: frame.w * scale,
          height: frame.h * scale,
        },
        style,
      ]}
    >
      <Image
        source={source}
        style={{
          position: "absolute",
          left: -frame.x * scale,
          top: -frame.y * scale,
          width: sheetW * scale,
          height: sheetH * scale,
        }}
      />
    </View>
  );
});

/**
 * 背景图层
 *
 * 两个区域背景 + 两条地面线。
 * 抽成 memo 组件，避免和业务逻辑混在一起。
 */
const StageBackground = memo(function StageBackground({ pos }) {
  return (
    <>
      <Image source={areaImg} style={[styles.abs, pos(0, 0, W, H / 2)]} />
      <Image source={areaImg} style={[styles.abs, pos(0, H / 2, W, H / 2)]} />
      <Image
        source={line2Img}
        style={[styles.abs, pos(0, TOP_GROUND_Y, 463, 14)]}
      />
      <Image
        source={line2Img}
        style={[styles.abs, pos(0, BOTTOM_GROUND_Y, 463, 14)]}
      />
    </>
  );
});

/**
 * 障碍物组件
 */
const BlockSprite = memo(function BlockSprite({ block, pos }) {
  return (
    <Image
      source={blockImg}
      style={[styles.abs, pos(block.x, block.y, block.w, block.h)]}
    />
  );
});

export default function AllAliveGame() {
  const [layout, setLayout] = useState({ width: W, height: H });
  const [play, setPlay] = useState(makePlayState);
  const [lastScore, setLastScore] = useState(0);
  const [topScore, setTopScore] = useState(0);
  const [rewardGiven, setRewardGiven] = useState(false);

  /**
   * playRef 存放实时游戏状态。
   * 每帧直接修改 ref，最后通过 commit 同步到 state 渲染。
   */
  const playRef = useRef(play);

  /**
   * topScoreRef 用于在动画循环里读取最新最高分。
   */
  const topScoreRef = useRef(0);

  /**
   * 上一帧时间戳。
   */
  const lastRef = useRef(0);

  /**
   * 防止一局游戏多次结算 / 多次发奖励。
   */
  const finishedRef = useRef(false);

  /**
   * 当前游戏局数标记。
   * 用于防止上一局的异步奖励回调影响新一局。
   */
  const roundRef = useRef(0);

  playRef.current = play;
  topScoreRef.current = topScore;

  /**
   * 舞台缩放比例
   */
  const scale = Math.max(
    0.1,
    Math.min(
      (layout.width - GAME_CONFIG.STAGE_PADDING) / W,
      (layout.height - GAME_CONFIG.STAGE_PADDING) / H,
    ),
  );

  /**
   * 缩放后的舞台尺寸
   */
  const stage = useMemo(
    () => ({
      width: W * scale,
      height: H * scale,
    }),
    [scale],
  );

  /**
   * 坐标换算函数
   */
  const pos = useCallback(
    (x, y, w, h) => ({
      left: x * scale,
      top: y * scale,
      width: w * scale,
      height: h * scale,
    }),
    [scale],
  );

  /**
   * 读取历史最高分
   */
  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_TOP_SCORE)
      .then((value) => {
        if (!mounted || !value) return;

        const score = Number(value) || 0;

        topScoreRef.current = score;
        setTopScore(score);
      })
      .catch(() => {
        // 读取失败不影响游戏本身
      });

    return () => {
      mounted = false;
    };
  }, []);

  /**
   * 把 ref 里的游戏状态同步到 React state。
   *
   * 这里只做浅拷贝，保证 React 能感知对象引用变化。
   */
  const commit = useCallback(() => {
    const g = playRef.current;

    setPlay({
      ...g,
      players: g.players.map((p) => ({ ...p })),
      blocks: g.blocks.map((b) => ({ ...b })),
    });
  }, []);

  /**
   * 游戏结算
   *
   * 优化点：
   * 1. 防止同一帧多个障碍同时碰撞导致重复结算。
   * 2. AsyncStorage 增加 catch，避免未处理 Promise。
   * 3. 奖励发放成功后再展示 reward。
   * 4. 通过 roundRef 防止异步回调串局。
   */
  const finishGame = useCallback((score) => {
    if (finishedRef.current) return;

    finishedRef.current = true;

    const currentRound = roundRef.current;
    const fixed = Number(score.toFixed(3));
    const nextTop = Math.max(fixed, topScoreRef.current);

    topScoreRef.current = nextTop;

    setLastScore(fixed);
    setTopScore(nextTop);
    setRewardGiven(false);

    AsyncStorage.multiSet([
      [STORAGE_SCORE, String(fixed)],
      [STORAGE_TOP_SCORE, String(nextTop)],
    ]).catch(() => {
      // 存储失败不阻断游戏结算
    });

    addGameReward(REWARD)
      .then(() => {
        if (roundRef.current === currentRound) {
          setRewardGiven(true);
        }
      })
      .catch(() => {
        if (roundRef.current === currentRound) {
          setRewardGiven(false);
        }
      });
  }, []);

  /**
   * 重新开始
   */
  const restart = useCallback(() => {
    lastRef.current = 0;
    finishedRef.current = false;
    roundRef.current += 1;
    setRewardGiven(false);
    setPlay(makePlayState());
  }, []);

  /**
   * 游戏主循环
   */
  useEffect(() => {
    let raf;

    const tick = (now) => {
      const g = playRef.current;

      if (!g.over) {
        const dt = Math.min(
          GAME_CONFIG.MAX_DT,
          lastRef.current ? (now - lastRef.current) / 1000 : 0,
        );

        lastRef.current = now;

        /**
         * 更新时间和动画帧
         */
        g.elapsed += dt;
        g.frame =
          Math.floor(g.elapsed * GAME_CONFIG.ANIMATION_FPS) % PLAYER.frameCount;

        /**
         * 更新两个小人的物理状态
         */
        g.players.forEach((player, lane) => {
          const groundY = lane === 0 ? TOP_GROUND_Y : BOTTOM_GROUND_Y;

          player.vy += GAME_CONFIG.GRAVITY * dt;
          player.y += player.vy * dt;

          /**
           * 落地检测
           */
          if (player.y + PLAYER.h > groundY) {
            player.y = groundY - PLAYER.h;
            player.vy = 0;
            player.airJumped = false;
          }
        });

        /**
         * 更新障碍物和碰撞
         *
         * 不再使用 forEach，因为 forEach 无法 break。
         * 这样可以在第一次碰撞后立即停止检测，防止重复结算。
         */
        for (const block of g.blocks) {
          block.x -= GAME_CONFIG.BLOCK_SPEED * dt;

          /**
           * 障碍物完全离开屏幕后再刷新。
           *
           * 原代码是 block.x < 0，会导致障碍物还没完全离开就突然消失。
           */
          if (block.x + block.w < 0) {
            const nextX =
              W +
              randomBetween(
                GAME_CONFIG.BLOCK_RESPAWN_MIN_GAP,
                GAME_CONFIG.BLOCK_RESPAWN_MAX_GAP,
              );

            const next = makeBlock(block.lane, nextX);
            Object.assign(block, next);
          }

          const player = g.players[block.lane];
          const playerHitBox = getPlayerHitBox(player);

          if (rectsOverlap(playerHitBox, block)) {
            g.over = true;
            finishGame(g.elapsed);
            break;
          }
        }

        commit();
      } else {
        /**
         * 游戏结束后继续更新时间戳，避免重开时 dt 过大。
         */
        lastRef.current = now;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(raf);
  }, [commit, finishGame]);

  /**
   * 点击上半区 / 下半区跳跃
   */
  const jump = useCallback(
    (lane) => {
      const g = playRef.current;
      if (g.over) return;

      const player = g.players[lane];
      const groundY = lane === 0 ? TOP_GROUND_Y : BOTTOM_GROUND_Y;

      /**
       * 是否站在地面上
       */
      const grounded = player.vy === 0 && player.y + PLAYER.h >= groundY - 1;

      /**
       * 非落地状态下，如果已经二段跳过，就不允许再跳。
       */
      if (!grounded && player.airJumped) return;

      player.vy = GAME_CONFIG.JUMP_SPEED;

      /**
       * 空中跳跃后，记录已经二段跳。
       */
      if (!grounded) {
        player.airJumped = true;
      }

      commit();
    },
    [commit],
  );

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="一个都不能死"
        onBack={() => router.back()}
        onRestart={restart}
      />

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
          }
        }}
      >
        <View style={[styles.stage, stage]}>
          <StageBackground pos={pos} />

          <Text style={[styles.timer, { fontSize: 16 * scale }]}>
            {play.elapsed.toFixed(3)}&quot;
          </Text>

          {play.blocks.map((block, index) => (
            <BlockSprite key={index} block={block} pos={pos} />
          ))}

          {play.players.map((player, index) => (
            <Sprite
              key={index}
              source={playerImg}
              sheetW={PLAYER.sheetW}
              sheetH={PLAYER.sheetH}
              frame={{
                x: play.frame * PLAYER_FRAME_W,
                y: 0,
                w: PLAYER_FRAME_W,
                h: PLAYER.h,
              }}
              scale={scale}
              style={[
                styles.abs,
                {
                  left: player.x * scale,
                  top: player.y * scale,
                },
              ]}
            />
          ))}

          <Pressable
            style={[styles.tapZone, { top: 0 }]}
            onPress={() => jump(0)}
          />
          <Pressable
            style={[styles.tapZone, { bottom: 0 }]}
            onPress={() => jump(1)}
          />
        </View>
      </View>

      <GameResultOverlay
        visible={play.over}
        result="lose"
        title="游戏结束"
        subtitle="一个都不能死"
        message="任意一个小人撞到障碍都会结束。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "坚持时间", value: `${lastScore.toFixed(3)}秒` },
          { label: "最佳成绩", value: `${topScore.toFixed(3)}秒` },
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
    backgroundColor: "#1c1c1c",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  abs: {
    position: "absolute",
  },
  clip: {
    overflow: "hidden",
  },
  tapZone: {
    position: "absolute",
    left: 0,
    right: 0,
    height: "50%",
  },
  timer: {
    position: "absolute",
    right: 0,
    top: 0,
    color: "#111",
    fontWeight: "400",
  },
});
