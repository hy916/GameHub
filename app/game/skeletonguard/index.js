import { router } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 背景 / UI 素材
 * ============================================================
 */
const backImg = require("./assets/backgrounds/back.png");
const skyImg = require("./assets/backgrounds/sky.png");
const rockImg = require("./assets/backgrounds/rock.png");
const towerImg = require("./assets/backgrounds/tower.png");
const stonesImg = require("./assets/backgrounds/stones.png");
const buttonsImg = require("./assets/buttons/buttons.png");

/**
 * ============================================================
 * 我方 18 帧素材
 * ============================================================
 *
 * 原源码会加载 m1/m2/m3 的 1~18.png：
 * - 0~3：行走
 * - 5~10：战斗/攻击
 * - 14~17：死亡
 */
const ALLY_FRAMES = {
  m1: [
    require("./assets/sprites/m1/1.png"),
    require("./assets/sprites/m1/2.png"),
    require("./assets/sprites/m1/3.png"),
    require("./assets/sprites/m1/4.png"),
    require("./assets/sprites/m1/5.png"),
    require("./assets/sprites/m1/6.png"),
    require("./assets/sprites/m1/7.png"),
    require("./assets/sprites/m1/8.png"),
    require("./assets/sprites/m1/9.png"),
    require("./assets/sprites/m1/10.png"),
    require("./assets/sprites/m1/11.png"),
    require("./assets/sprites/m1/12.png"),
    require("./assets/sprites/m1/13.png"),
    require("./assets/sprites/m1/14.png"),
    require("./assets/sprites/m1/15.png"),
    require("./assets/sprites/m1/16.png"),
    require("./assets/sprites/m1/17.png"),
    require("./assets/sprites/m1/18.png"),
  ],
  m2: [
    require("./assets/sprites/m2/1.png"),
    require("./assets/sprites/m2/2.png"),
    require("./assets/sprites/m2/3.png"),
    require("./assets/sprites/m2/4.png"),
    require("./assets/sprites/m2/5.png"),
    require("./assets/sprites/m2/6.png"),
    require("./assets/sprites/m2/7.png"),
    require("./assets/sprites/m2/8.png"),
    require("./assets/sprites/m2/9.png"),
    require("./assets/sprites/m2/10.png"),
    require("./assets/sprites/m2/11.png"),
    require("./assets/sprites/m2/12.png"),
    require("./assets/sprites/m2/13.png"),
    require("./assets/sprites/m2/14.png"),
    require("./assets/sprites/m2/15.png"),
    require("./assets/sprites/m2/16.png"),
    require("./assets/sprites/m2/17.png"),
    require("./assets/sprites/m2/18.png"),
  ],
  m3: [
    require("./assets/sprites/m3/1.png"),
    require("./assets/sprites/m3/2.png"),
    require("./assets/sprites/m3/3.png"),
    require("./assets/sprites/m3/4.png"),
    require("./assets/sprites/m3/5.png"),
    require("./assets/sprites/m3/6.png"),
    require("./assets/sprites/m3/7.png"),
    require("./assets/sprites/m3/8.png"),
    require("./assets/sprites/m3/9.png"),
    require("./assets/sprites/m3/10.png"),
    require("./assets/sprites/m3/11.png"),
    require("./assets/sprites/m3/12.png"),
    require("./assets/sprites/m3/13.png"),
    require("./assets/sprites/m3/14.png"),
    require("./assets/sprites/m3/15.png"),
    require("./assets/sprites/m3/16.png"),
    require("./assets/sprites/m3/17.png"),
    require("./assets/sprites/m3/18.png"),
  ],
};

/**
 * ============================================================
 * 骷髅 18 帧素材
 * ============================================================
 */
const ENEMY_FRAMES = {
  s1: [
    require("./assets/sprites/s1/1.png"),
    require("./assets/sprites/s1/2.png"),
    require("./assets/sprites/s1/3.png"),
    require("./assets/sprites/s1/4.png"),
    require("./assets/sprites/s1/5.png"),
    require("./assets/sprites/s1/6.png"),
    require("./assets/sprites/s1/7.png"),
    require("./assets/sprites/s1/8.png"),
    require("./assets/sprites/s1/9.png"),
    require("./assets/sprites/s1/10.png"),
    require("./assets/sprites/s1/11.png"),
    require("./assets/sprites/s1/12.png"),
    require("./assets/sprites/s1/13.png"),
    require("./assets/sprites/s1/14.png"),
    require("./assets/sprites/s1/15.png"),
    require("./assets/sprites/s1/16.png"),
    require("./assets/sprites/s1/17.png"),
    require("./assets/sprites/s1/18.png"),
  ],
  s2: [
    require("./assets/sprites/s2/1.png"),
    require("./assets/sprites/s2/2.png"),
    require("./assets/sprites/s2/3.png"),
    require("./assets/sprites/s2/4.png"),
    require("./assets/sprites/s2/5.png"),
    require("./assets/sprites/s2/6.png"),
    require("./assets/sprites/s2/7.png"),
    require("./assets/sprites/s2/8.png"),
    require("./assets/sprites/s2/9.png"),
    require("./assets/sprites/s2/10.png"),
    require("./assets/sprites/s2/11.png"),
    require("./assets/sprites/s2/12.png"),
    require("./assets/sprites/s2/13.png"),
    require("./assets/sprites/s2/14.png"),
    require("./assets/sprites/s2/15.png"),
    require("./assets/sprites/s2/16.png"),
    require("./assets/sprites/s2/17.png"),
    require("./assets/sprites/s2/18.png"),
  ],
  s3: [
    require("./assets/sprites/s3/1.png"),
    require("./assets/sprites/s3/2.png"),
    require("./assets/sprites/s3/3.png"),
    require("./assets/sprites/s3/4.png"),
    require("./assets/sprites/s3/5.png"),
    require("./assets/sprites/s3/6.png"),
    require("./assets/sprites/s3/7.png"),
    require("./assets/sprites/s3/8.png"),
    require("./assets/sprites/s3/9.png"),
    require("./assets/sprites/s3/10.png"),
    require("./assets/sprites/s3/11.png"),
    require("./assets/sprites/s3/12.png"),
    require("./assets/sprites/s3/13.png"),
    require("./assets/sprites/s3/14.png"),
    require("./assets/sprites/s3/15.png"),
    require("./assets/sprites/s3/16.png"),
    require("./assets/sprites/s3/17.png"),
    require("./assets/sprites/s3/18.png"),
  ],
};

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 源码：
 * - Phaser.Game(512, 256)
 * - sky tileSprite(0, 0, 335, 87).autoScroll(9, 0)
 * - tower spritesheet 139 x 261.5，scale 0.9，x=330
 * - stones spritesheet 170 x 128，scale 0.9，x=150，y=-15
 * - rock x=260，y=-10，scale 0.9
 * - 我方出兵 x=400，底部 y=game.height - 40 - unit.height
 * - 骷髅 x=30，第一路 y=50，然后到 rock.x 后转到第二路 y=170
 */
const GAME_CONFIG = {
  W: 512, // 原游戏宽度
  H: 256, // 原游戏高度

  STAGE_PADDING_X: 18, // 横屏游戏舞台横向适配边距
  STAGE_PADDING_Y: 18, // 横屏游戏舞台纵向适配边距；去掉原来的 112，避免平板/手机横屏舞台过小
  PORTRAIT_STAGE_PADDING_X: 12, // 竖屏结算时舞台预览横向边距
  PORTRAIT_STAGE_PADDING_Y: 96, // 竖屏结算时给顶部/底部 UI 预留空间

  SKY_W: 335, // 原 sky tileSprite 宽度
  SKY_H: 87, // 原 sky tileSprite 高度
  SKY_SCROLL_SPEED: 9, // 原 sky.autoScroll(9, 0)

  TOWER_X: 330, // 原 tower.x
  TOWER_Y: 0, // 原 tower.y
  TOWER_FRAME_W: 139, // 原 tower spritesheet 单帧宽
  TOWER_FRAME_H: 261.5, // 原 tower spritesheet 单帧高
  TOWER_SCALE: 0.9, // 原 tower.scale.setTo(.9)

  NEST_X: 150, // 原 stones/nest.x
  NEST_Y: -15, // 原 stones/nest.y
  NEST_FRAME_W: 170, // 原 stones 单帧宽
  NEST_FRAME_H: 128, // 原 stones 单帧高
  NEST_SCALE: 0.9, // 原 nest.scale.setTo(.9)

  ROCK_X: 260, // 原 rock.x
  ROCK_Y: -10, // 原 rock.y
  ROCK_W: 63, // rock 显示宽，接近原 scale 0.9
  ROCK_H: 112, // rock 显示高，接近原 scale 0.9

  ENEMY_START_X: 0, // 原 skeleton x
  ENEMY_FIRST_Y: 50, // 原 s_f[0]
  ENEMY_SECOND_Y: 170, // 原 s_f[1]
  ENEMY_S1_Y_OFFSET: -15, // 原 s1 在路径上 y = s_f - 15
  /**
   * 洞口 / 塔口视觉修正
   *
   * 原代码为了还原 Phaser 逻辑，直接用了：
   * - 骷髅到 ROCK_X 后瞬移到 ENEMY_ROUTE_RESET_X
   * - 我方从 ALLY_START_X 生成
   * - 骷髅到 TOWER_HIT_X 后扣塔血
   * - 我方 x < 0 后扣巢穴血
   *
   * 这样逻辑能跑，但视觉上会像“从石头/塔后面穿出来”。
   * 下面这些点改成“洞口 / 塔门”的视觉坐标。
   */
  CAVE_TOP_ENTER_X: 260, // 上路骷髅进入山洞的洞口 x；保持上一版稳定位置，不提前触发切路
  CAVE_TOP_HIDE_X: 276, // 仅在洞口前极短距离隐藏单位边缘，避免石头透明边缘穿模
  CAVE_BOTTOM_EXIT_X: 0, // 下路骷髅从洞口出来的 x；太小会像从屏幕边缘冒出来
  TOWER_DOOR_X: 364, // 塔门口 x；我方从这里出来，骷髅到这里算进塔
  NEST_DAMAGE_X: 0, // 我方士兵走到下路尽头后才扣巢穴血；不在洞口提前隐藏/扣血

  ENEMY_ROUTE_RESET_X: 0, // 下路洞口出生点，保留字段但改为洞口坐标
  TOWER_HIT_X: 364, // 塔门口命中点，不再用 tower.x + 75 深入塔身

  ALLY_START_X: 364, // 我方从塔门口出来，不再从塔身后方出来
  ALLY_BOTTOM_OFFSET: 40, // 原 y = game.height - 40 - unit.height

  MOVE_SPEED: 60, // 原 update 里 x++/x--，约 60px/s
  SPAWN_MIN_TIME: 2, // 原随机 2~4 秒生成
  SPAWN_MAX_TIME: 4, // 原随机 2~4 秒生成
  MAX_ENEMY_SPAWNS: 100, // 原 repeat 100 次

  MAX_SAME_ALLY: 2, // 原同类我方士兵最多 2 个
  INITIAL_TOWER_HP: 5, // 原 t_hp = 5
  INITIAL_NEST_HP: 10, // 原 n_hp = 10

  WALK_FPS: 6, // 行走动画速度，接近 dt%10
  COMBAT_FPS: 30, // 原碰撞中 Phaser.Timer.SECOND / 30
  COMBAT_TIME: 0.22, // 攻击/死亡动画近似时间

  BUTTON_FRAME_W: 50, // 原 buttons spritesheet 50x50
  BUTTON_FRAME_H: 50, // 原 buttons spritesheet 50x50
  BUTTON_SCALE: 0.8, // 原按钮 scale 0.8
  BUTTON_GAP: 0, // 原按钮紧贴

  SHOW_STATUS_PANEL: true, // 是否显示血量/分数面板；原版主要靠塔/巢穴帧表现

  MAX_DT: 1 / 30, // 单帧最大时间，防止切后台瞬移
  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;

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

function assetSize(source, fallback = { w: 50, h: 50 }) {
  const resolved = Image.resolveAssetSource(source);
  return {
    w: resolved?.width || fallback.w,
    h: resolved?.height || fallback.h,
  };
}

const TOWER_SHEET = assetSize(towerImg, {
  w: GAME_CONFIG.TOWER_FRAME_W,
  h: GAME_CONFIG.TOWER_FRAME_H * 6,
});

const NEST_SHEET = assetSize(stonesImg, {
  w: GAME_CONFIG.NEST_FRAME_W,
  h: GAME_CONFIG.NEST_FRAME_H * 11,
});

const BUTTON_SHEET = assetSize(buttonsImg, { w: 200, h: 250 });

function frameByIndex(sheet, frameW, frameH, index) {
  const columns = Math.max(1, Math.floor(sheet.w / frameW));
  return {
    x: (index % columns) * frameW,
    y: Math.floor(index / columns) * frameH,
    w: frameW,
    h: frameH,
  };
}

function SpriteSheet({
  source,
  sheet,
  frame,
  scale,
  style,
  opacity = 1,
  pointerEvents = "none",
}) {
  return (
    <View
      pointerEvents={pointerEvents}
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

function ButtonSprite({ frameIndex, scale }) {
  const frame = frameByIndex(
    BUTTON_SHEET,
    GAME_CONFIG.BUTTON_FRAME_W,
    GAME_CONFIG.BUTTON_FRAME_H,
    frameIndex,
  );

  return (
    <SpriteSheet
      source={buttonsImg}
      sheet={BUTTON_SHEET}
      frame={frame}
      scale={GAME_CONFIG.BUTTON_SCALE * scale}
    />
  );
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random()}`;
}

function unitFrameIndex(unit) {
  if (unit.state === "attack") return 5 + (unit.animFrame % 6);
  if (unit.state === "death") return 14 + (unit.animFrame % 4);
  return unit.animFrame % 4;
}

function unitImage(unit) {
  const index = Math.max(0, Math.min(17, unitFrameIndex(unit)));

  if (unit.side === "ally") {
    return ALLY_FRAMES[unit.kind][index];
  }

  return ENEMY_FRAMES[unit.kind][index];
}

function unitSize(unit) {
  return assetSize(unitImage(unit), {
    w: unit.side === "ally" ? 46 : 50,
    h: unit.side === "ally" ? 46 : 50,
  });
}

function enemyKind() {
  return ["s1", "s2", "s3"][randInt(0, 2)];
}

function matchingType(allyKind, enemyKindValue) {
  return allyKind.replace("m", "") === enemyKindValue.replace("s", "");
}

function allyWins(allyKind, enemyKindValue) {
  return (
    (allyKind === "m3" && enemyKindValue === "s2") ||
    (allyKind === "m1" && enemyKindValue === "s3") ||
    (allyKind === "m2" && enemyKindValue === "s1")
  );
}

function enemyWins(enemyKindValue, allyKind) {
  return (
    (enemyKindValue === "s3" && allyKind === "m2") ||
    (enemyKindValue === "s1" && allyKind === "m3") ||
    (enemyKindValue === "s2" && allyKind === "m1")
  );
}

function enemyPathY(kind, stage) {
  const offset = kind === "s1" ? GAME_CONFIG.ENEMY_S1_Y_OFFSET : 0;
  return (
    (stage === 0 ? GAME_CONFIG.ENEMY_FIRST_Y : GAME_CONFIG.ENEMY_SECOND_Y) +
    offset
  );
}

function allySpawnY(kind) {
  const size = assetSize(ALLY_FRAMES[kind][0], { w: 46, h: 46 });
  return H - GAME_CONFIG.ALLY_BOTTOM_OFFSET - size.h;
}

function makeGame() {
  return {
    towerHp: GAME_CONFIG.INITIAL_TOWER_HP,
    nestHp: GAME_CONFIG.INITIAL_NEST_HP,
    towerFrame: 0,
    nestFrame: 0,
    score: 0,

    skyX: 0,
    time: 0,
    spawnTimer: rand(GAME_CONFIG.SPAWN_MIN_TIME, GAME_CONFIG.SPAWN_MAX_TIME),
    enemySpawned: 0,

    allies: [],
    enemies: [],
    counts: { m1: 0, m2: 0, m3: 0 },

    over: false,
    result: null,
  };
}

function snapshot(game) {
  return {
    towerHp: game.towerHp,
    nestHp: game.nestHp,
    towerFrame: game.towerFrame,
    nestFrame: game.nestFrame,
    score: game.score,
    skyX: game.skyX,
    time: game.time,
    allies: game.allies.map((unit) => ({ ...unit })),
    enemies: game.enemies.map((unit) => ({ ...unit })),
    counts: { ...game.counts },
    over: game.over,
    result: game.result,
  };
}

function makeAlly(kind) {
  return {
    id: makeId(kind),
    side: "ally",
    kind,
    x: GAME_CONFIG.TOWER_DOOR_X,
    y: allySpawnY(kind),
    state: "walk",
    animFrame: 0,
    animT: 0,
    deathT: 0,
    hitLocked: false,
    dead: false,
  };
}

function makeEnemy(kind) {
  return {
    id: makeId(kind),
    side: "enemy",
    kind,
    x: GAME_CONFIG.ENEMY_START_X,
    y: enemyPathY(kind, 0),
    routeStage: 0,
    routeSwitchCount: 0,
    state: "walk",
    animFrame: 0,
    animT: 0,
    deathT: 0,
    dead: false,
  };
}

function markDeath(unit) {
  if (unit.dead || unit.state === "death") return;
  unit.state = "death";
  unit.animFrame = 0;
  unit.animT = 0;
  unit.deathT = GAME_CONFIG.COMBAT_TIME;
}

function markAttack(unit) {
  if (unit.dead || unit.state === "death") return;
  unit.state = "attack";
  unit.animFrame = 0;
  unit.animT = 0;
  unit.deathT = GAME_CONFIG.COMBAT_TIME;
}

function resolveCombat(ally, enemy, game) {
  if (
    ally.hitLocked ||
    enemy.hitLocked ||
    ally.state === "death" ||
    enemy.state === "death"
  ) {
    return;
  }

  ally.hitLocked = true;
  enemy.hitLocked = true;

  if (matchingType(ally.kind, enemy.kind)) {
    markDeath(ally);
    markDeath(enemy);
    game.score += 1;
    return;
  }

  if (allyWins(ally.kind, enemy.kind)) {
    markAttack(ally);
    markDeath(enemy);
    game.score += 2;
    return;
  }

  if (enemyWins(enemy.kind, ally.kind)) {
    markAttack(enemy);
    markDeath(ally);
    return;
  }

  markDeath(ally);
  markDeath(enemy);
}

function Unit({ unit, scale }) {
  const source = unitImage(unit);
  const size = assetSize(source, {
    w: unit.side === "ally" ? 46 : 50,
    h: unit.side === "ally" ? 46 : 50,
  });

  /**
   * 原源码我方和骷髅都 scale.x = -1。
   */
  const flipX = -1;

  const hiddenByMask =
    unit.side === "enemy" &&
    unit.routeStage === 0 &&
    unit.x >= GAME_CONFIG.CAVE_TOP_HIDE_X;

  return (
    <Image
      pointerEvents="none"
      source={source}
      style={[
        styles.unit,
        {
          left: unit.x * scale,
          top: unit.y * scale,
          width: size.w * scale,
          height: size.h * scale,
          opacity: hiddenByMask ? 0 : 1,
          transform: [{ scaleX: flipX }],
        },
      ]}
      resizeMode="contain"
    />
  );
}

export default function SkeletonGuardGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");

  const gameRef = useRef(makeGame());
  const [game, setGame] = useState(() => snapshot(gameRef.current));
  const [rewardGiven, setRewardGiven] = useState(false);

  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;
  const isPortraitLayout = viewHeight >= viewWidth;
  const isResultLayout = game.over;

  /**
   * 手机 / 平板适配：
   *
   * - 游戏中默认横屏，按 512x256 等比 fit 到可见区域。
   * - 结算时自动切竖屏，舞台只作为背景预览，给 GameResultOverlay 留空间。
   * - 不再使用固定 112 的纵向留白，否则平板和大屏手机横屏时舞台会偏小。
   */
  const availableW = Math.max(
    220,
    viewWidth -
      (isPortraitLayout
        ? GAME_CONFIG.PORTRAIT_STAGE_PADDING_X
        : GAME_CONFIG.STAGE_PADDING_X),
  );
  const availableH = Math.max(
    160,
    viewHeight -
      (isResultLayout || isPortraitLayout
        ? GAME_CONFIG.PORTRAIT_STAGE_PADDING_Y
        : GAME_CONFIG.STAGE_PADDING_Y),
  );
  const scale = Math.max(0.1, Math.min(availableW / W, availableH / H));

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(null);
  const lastRef = useRef(0);

  const commit = useCallback(() => {
    setGame(snapshot(gameRef.current));
  }, []);

  const finish = useCallback(
    (result) => {
      const g = gameRef.current;
      if (g.over) return;

      g.over = true;
      g.result = result;

      // 游戏结束后自动切换竖屏，让结算弹窗按手机/平板竖屏展示。
      lockPortraitAsync();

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
    // 重新开始时恢复横屏游戏布局。
    lockLandscapeAsync();

    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame();
    commit();
  }, [commit]);

  useEffect(() => {
    lockLandscapeAsync();

    return () => {
      unlockOrientationAsync();
    };
  }, []);

  const spawnAlly = useCallback(
    (kind) => {
      const g = gameRef.current;
      if (g.over) return;

      if (g.counts[kind] >= GAME_CONFIG.MAX_SAME_ALLY) return;

      const unit = makeAlly(kind);
      g.counts[kind] += 1;
      g.allies.push(unit);

      commit();
    },
    [commit],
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
        g.time += dt;
        g.skyX =
          (g.skyX + GAME_CONFIG.SKY_SCROLL_SPEED * dt) % GAME_CONFIG.SKY_W;

        /**
         * 原版每 2~4 秒生成骷髅，最多 100 个。
         */
        if (g.enemySpawned < GAME_CONFIG.MAX_ENEMY_SPAWNS) {
          g.spawnTimer -= dt;
          if (g.spawnTimer <= 0) {
            const kind = enemyKind();
            g.enemies.push(makeEnemy(kind));
            g.enemySpawned += 1;
            g.spawnTimer = rand(
              GAME_CONFIG.SPAWN_MIN_TIME,
              GAME_CONFIG.SPAWN_MAX_TIME,
            );
          }
        }

        const walkFrame = Math.floor(g.time * GAME_CONFIG.WALK_FPS) % 4;

        /**
         * 更新动画状态。
         */
        [...g.allies, ...g.enemies].forEach((unit) => {
          if (unit.state === "walk") {
            unit.animFrame = walkFrame;
            unit.hitLocked = false;
          } else {
            unit.animT += dt;
            unit.animFrame = Math.floor(unit.animT * GAME_CONFIG.COMBAT_FPS);

            if (unit.deathT > 0) {
              unit.deathT -= dt;
            }

            if (unit.deathT <= 0) {
              if (unit.state === "death") {
                unit.dead = true;
              } else {
                unit.state = "walk";
                unit.hitLocked = false;
              }
            }
          }
        });

        /**
         * 我方单位：从右下角向左进入骷髅巢穴。
         */
        g.allies.forEach((unit) => {
          if (unit.dead || unit.state === "death") return;

          if (unit.state === "walk") {
            unit.x -= GAME_CONFIG.MOVE_SPEED * dt;
          }

          /**
           * 我方进入巢穴：
           *
           * 不再在洞口隐藏士兵。
           * 士兵必须继续走到下路尽头 NEST_DAMAGE_X 后，才真正扣巢穴血/切换巢穴帧。
           */
          if (unit.x <= GAME_CONFIG.NEST_DAMAGE_X) {
            unit.dead = true;
            g.counts[unit.kind] = Math.max(0, g.counts[unit.kind] - 1);
            g.nestHp -= 1;
            g.nestFrame = Math.min(10, g.nestFrame + 1);
            g.score += 5;
          }
        });

        /**
         * 骷髅单位：上路从左向右，撞到石头后回到左侧下路，再继续向右打塔。
         */
        g.enemies.forEach((unit) => {
          if (unit.dead || unit.state === "death") return;

          if (unit.state === "walk") {
            unit.x += GAME_CONFIG.MOVE_SPEED * dt;
          }

          /**
           * 骷髅进入上路山洞：
           * 原来用 ROCK_X 作为切路点，视觉上会进入石头后方。
           * 改成 CAVE_TOP_ENTER_X；CAVE_TOP_HIDE_X 只做视觉隐藏，不影响扣血/巢穴帧。
           */
          if (unit.routeStage === 0 && unit.x >= GAME_CONFIG.CAVE_TOP_ENTER_X) {
            unit.routeSwitchCount += 1;
            if (unit.routeSwitchCount === 1) {
              unit.routeStage = 1;
              unit.x = GAME_CONFIG.CAVE_BOTTOM_EXIT_X;
              unit.y = enemyPathY(unit.kind, 1);
            }
          }

          /**
           * 骷髅进入塔门：
           * 原来 TOWER_HIT_X 在塔体内部，骷髅会像穿到塔后面才消失。
           * 现在到塔门 x 就扣血并消失。
           */
          if (unit.x >= GAME_CONFIG.TOWER_DOOR_X) {
            unit.dead = true;
            g.towerHp -= 1;
            g.towerFrame = Math.min(5, g.towerFrame + 1);
          }
        });

        /**
         * 碰撞判定：
         * 原版 Phaser arcade.collide 使用不同 group 的碰撞。
         * 这里用同一路径 y 接近 + x 接近模拟。
         */
        g.allies.forEach((ally) => {
          g.enemies.forEach((enemy) => {
            if (ally.dead || enemy.dead) return;
            if (ally.state === "death" || enemy.state === "death") return;

            const sameLane = Math.abs(ally.y - enemy.y) < 40;
            const closeX = Math.abs(ally.x - enemy.x) < 30;

            if (sameLane && closeX) {
              resolveCombat(ally, enemy, g);
            }
          });
        });

        /**
         * 清理死亡单位，扣回我方出兵数量。
         */
        g.allies = g.allies.filter((unit) => {
          if (!unit.dead) return true;
          g.counts[unit.kind] = Math.max(0, g.counts[unit.kind] - 1);
          return false;
        });

        g.enemies = g.enemies.filter((unit) => !unit.dead);

        if (g.nestHp <= 0) {
          finish("win");
        } else if (g.towerHp <= 0) {
          finish("lose");
        }

        commit();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [commit, finish]);

  const towerFrame = frameByIndex(
    TOWER_SHEET,
    GAME_CONFIG.TOWER_FRAME_W,
    GAME_CONFIG.TOWER_FRAME_H,
    game.towerFrame,
  );

  const nestFrame = frameByIndex(
    NEST_SHEET,
    GAME_CONFIG.NEST_FRAME_W,
    GAME_CONFIG.NEST_FRAME_H,
    game.nestFrame,
  );

  const playerWon = game.result === "win";

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      {/* <GameHeader
        title="骷髅防塔"
        onBack={() => router.back()}
        onRestart={restart}
      /> */}

      <View style={styles.center}>
        <View
          style={[
            styles.stage,
            {
              width: W * scale,
              height: H * scale,
            },
          ]}
        >
          {/*
            原版 sky 是 tileSprite(0,0,335,87).autoScroll(9,0)。
            这里用两张 sky 横向循环模拟。
          */}
          <View
            pointerEvents="none"
            style={[
              styles.skyClip,
              {
                width: GAME_CONFIG.SKY_W * scale,
                height: GAME_CONFIG.SKY_H * scale,
              },
            ]}
          >
            <Image
              source={skyImg}
              style={{
                position: "absolute",
                left: -game.skyX * scale,
                top: 0,
                width: GAME_CONFIG.SKY_W * scale,
                height: GAME_CONFIG.SKY_H * scale,
              }}
              resizeMode="stretch"
            />
            <Image
              source={skyImg}
              style={{
                position: "absolute",
                left: (GAME_CONFIG.SKY_W - game.skyX) * scale,
                top: 0,
                width: GAME_CONFIG.SKY_W * scale,
                height: GAME_CONFIG.SKY_H * scale,
              }}
              resizeMode="stretch"
            />
          </View>

          <Image
            pointerEvents="none"
            source={backImg}
            style={styles.full}
            resizeMode="stretch"
          />

          <SpriteSheet
            source={towerImg}
            sheet={TOWER_SHEET}
            frame={towerFrame}
            scale={GAME_CONFIG.TOWER_SCALE * scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.TOWER_X * scale,
                top: GAME_CONFIG.TOWER_Y * scale,
                zIndex: 2,
              },
            ]}
          />

          <Image
            pointerEvents="none"
            source={rockImg}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.ROCK_X * scale,
                top: GAME_CONFIG.ROCK_Y * scale,
                width: GAME_CONFIG.ROCK_W * scale,
                height: GAME_CONFIG.ROCK_H * scale,
                zIndex: 3,
              },
            ]}
            resizeMode="contain"
          />

          <SpriteSheet
            source={stonesImg}
            sheet={NEST_SHEET}
            frame={nestFrame}
            scale={GAME_CONFIG.NEST_SCALE * scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.NEST_X * scale,
                top: GAME_CONFIG.NEST_Y * scale,
                zIndex: 3,
              },
            ]}
          />

          {[...game.enemies, ...game.allies]
            .sort((a, b) => a.y - b.y)
            .map((unit) => (
              <Unit key={unit.id} unit={unit} scale={scale} />
            ))}

          {/*
            前景遮挡层：
            单位本身在道路层移动，但洞口/塔门需要盖住单位的一部分，
            否则会看起来像从石头后方、塔后方“穿膜”出来。
            这里把洞、石头、塔再绘制一遍作为前景遮罩。
            PNG 透明区域仍然能露出单位，非透明区域会盖住单位身体。
          */}
          <SpriteSheet
            pointerEvents="none"
            source={towerImg}
            sheet={TOWER_SHEET}
            frame={towerFrame}
            scale={GAME_CONFIG.TOWER_SCALE * scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.TOWER_X * scale,
                top: GAME_CONFIG.TOWER_Y * scale,
                zIndex: 8,
              },
            ]}
          />

          <Image
            pointerEvents="none"
            source={rockImg}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.ROCK_X * scale,
                top: GAME_CONFIG.ROCK_Y * scale,
                width: GAME_CONFIG.ROCK_W * scale,
                height: GAME_CONFIG.ROCK_H * scale,
                zIndex: 9,
              },
            ]}
            resizeMode="contain"
          />

          <SpriteSheet
            pointerEvents="none"
            source={stonesImg}
            sheet={NEST_SHEET}
            frame={nestFrame}
            scale={GAME_CONFIG.NEST_SCALE * scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.NEST_X * scale,
                top: GAME_CONFIG.NEST_Y * scale,
                zIndex: 9,
              },
            ]}
          />

          {GAME_CONFIG.SHOW_STATUS_PANEL ? (
            <View
              pointerEvents="none"
              style={[
                styles.statusPanel,
                {
                  left: 8 * scale,
                  top: 8 * scale,
                  paddingHorizontal: 8 * scale,
                  paddingVertical: 5 * scale,
                  borderRadius: 6 * scale,
                },
              ]}
            >
              <Text style={[styles.statusText, { fontSize: 12 * scale }]}>
                塔 {Math.max(0, game.towerHp)} / {GAME_CONFIG.INITIAL_TOWER_HP}
              </Text>
              <Text style={[styles.statusText, { fontSize: 12 * scale }]}>
                巢 {Math.max(0, game.nestHp)} / {GAME_CONFIG.INITIAL_NEST_HP}
              </Text>
              <Text style={[styles.statusText, { fontSize: 12 * scale }]}>
                分 {game.score}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.buttons,
              {
                right: 0,
                bottom: 0,
                gap: GAME_CONFIG.BUTTON_GAP * scale,
              },
            ]}
          >
            {[
              ["m3", 2],
              ["m2", 1],
              ["m1", 0],
            ].map(([kind, frameIndex]) => {
              const disabled = game.counts[kind] >= GAME_CONFIG.MAX_SAME_ALLY;

              return (
                <Pressable
                  key={kind}
                  style={({ pressed }) => [
                    styles.unitButton,
                    {
                      width:
                        GAME_CONFIG.BUTTON_FRAME_W *
                        GAME_CONFIG.BUTTON_SCALE *
                        scale,
                      height:
                        GAME_CONFIG.BUTTON_FRAME_H *
                        GAME_CONFIG.BUTTON_SCALE *
                        scale,
                    },
                    pressed && styles.unitButtonPressed,
                    disabled && styles.unitButtonDisabled,
                  ]}
                  onPress={() => spawnAlly(kind)}
                >
                  <ButtonSprite frameIndex={frameIndex} scale={scale} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <GameResultOverlay
        visible={game.over}
        result={playerWon ? "win" : "lose"}
        title={playerWon ? "守卫成功" : "塔楼陷落"}
        subtitle="骷髅防塔"
        message="派出骑兵、长枪兵和弓兵，利用同归与克制关系摧毁骷髅巢穴。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "得分", value: game.score },
          { label: "塔血", value: Math.max(0, game.towerHp) },
          { label: "巢穴", value: Math.max(0, game.nestHp) },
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
    backgroundColor: "#1a2433",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#90d3ff",
  },
  full: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  abs: {
    position: "absolute",
  },
  skyClip: {
    position: "absolute",
    left: 0,
    top: 0,
    overflow: "hidden",
  },
  unit: {
    position: "absolute",
    zIndex: 5,
  },
  statusPanel: {
    position: "absolute",
    zIndex: 20,
    backgroundColor: "rgba(0,0,0,0.38)",
    gap: 2,
  },
  statusText: {
    color: "#fff",
    fontWeight: "900",
  },
  buttons: {
    position: "absolute",
    flexDirection: "row",
    zIndex: 30,
  },
  unitButton: {
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  unitButtonPressed: {
    opacity: 0.65,
  },
  unitButtonDisabled: {
    opacity: 0.38,
  },
});
