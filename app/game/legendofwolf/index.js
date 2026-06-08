import AsyncStorage from "@react-native-async-storage/async-storage";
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

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";

/**
 * ============================================================
 * 素材
 * ============================================================
 */
const backgroundImg = require("./assets/images/background-skillshop.png");
const battlefieldImg = require("./assets/images/battlefield.png");
const underRailsImg = require("./assets/images/under-rails.png");
const railsImg = require("./assets/images/rails.png");
const skyImg = require("./assets/images/sky.png");
const earthImg = require("./assets/images/earth.png");
const skillsImg = require("./assets/images/skills.png");

const lifeBarImg = require("./assets/images/life-bar.png");
const lifeFillImg = require("./assets/images/life-bar-filled.png");
const energyBarImg = require("./assets/images/energy-bar.png");
const energyFillImg = require("./assets/images/energy-bar-filled.png");
const progressBackImg = require("./assets/images/progress-bar-below.png");
const progressFillImg = require("./assets/images/progress-bar-over.png");

const energyFullImg = require("./assets/images/energy-full.png");
const energyRegenImg = require("./assets/images/energy-regen.png");
const hearthFullImg = require("./assets/images/hearth-full.png");
const hearthRegenImg = require("./assets/images/hearth-regen.png");
const coinsImg = require("./assets/images/coins.png");
const goldCoinImg = require("./assets/images/gold-coin.png");

const wagonImg = require("./assets/sprites/wagon.png");
const wiresImg = require("./assets/sprites/wires.png");
const wolfImg = require("./assets/sprites/wolf.png");
const pigImg = require("./assets/sprites/pig.png");
const riddingImg = require("./assets/sprites/ridding.png");
const grannyImg = require("./assets/sprites/granny.png");
const octocatImg = require("./assets/sprites/octocat.png");

const axeImg = require("./assets/sprites/axe.png");
const forkImg = require("./assets/sprites/fork.png");
const stormImg = require("./assets/sprites/storm.png");
const stoneImg = require("./assets/sprites/stone.png");
const iceImg = require("./assets/sprites/ice.png");
const rattanImg = require("./assets/sprites/rattan.png");
const restoreImg = require("./assets/sprites/restore.png");
const pieImg = require("./assets/sprites/pie.png");
const rockImg = require("./assets/sprites/rock.png");
const fireballImg = require("./assets/sprites/fireball-sprite.png");
const bloodImg = require("./assets/sprites/blood-sprite-die.png");

/**
 * ============================================================
 * 游戏配置中心
 * ============================================================
 *
 * 原 Phaser 源码核心：
 * - 舞台 710 x 580
 * - 6 条轨道，每条 70px
 * - 狼开局只是 walk，不攻击；点技能 2 战斧后 attack = true
 * - weapon.fireRate = 60，wolf.bulletSpeed = 60；加速后 bulletSpeed = 30
 * - 敌人每 60 帧生成一次，buff 每 600 帧生成一次
 * - 能量不会自动恢复，只能靠随机 buff 恢复
 */
const GAME_CONFIG = {
  W: 710, // 原游戏宽度
  H: 580, // 原游戏高度

  STAGE_PADDING_X: 12, // 横屏游戏舞台横向适配边距
  STAGE_PADDING_Y: 12, // 横屏游戏舞台纵向适配边距；不再用固定 112，避免手机/平板横屏过小
  RESULT_STAGE_MAX_HEIGHT_RATIO: 0.5, // 竖屏结算时舞台最多占屏幕高度比例，避免压住结算弹窗
  KEEP_ASPECT_RATIO: true, // 始终保持 710x580 原始比例，禁止非等比拉伸

  LANE_COUNT: 6, // 轨道数量
  LANE_INPUT_TOP: 80, // 原源码触摸区域起始 y
  LANE_TOP: 35, // 原源码敌人生成 y = lane * 70 + 35，注意这是素材左上角 y
  LANE_GAP: 70, // 每条轨道间距

  RAILS_Y: 81, // rails / underRails 的 y
  WAGON_BASE_Y_OFFSET: -10, // wagon 第一道 y = underRails.y - 10
  WOLF_BASE_X: 7, // 狼 x
  WOLF_BASE_Y: 31, // 狼第一道 y
  WOLF_MOVE_TIME: 0.3, // 狼和车换轨动画时间

  INITIAL_LIFE: 100, // 初始生命
  INITIAL_ENERGY: 100, // 初始能量
  INITIAL_PROGRESS: 100, // 初始进度

  PROGRESS_DECAY_PER_SECOND: 0.6, // 原版 progress 每帧 -0.0001 总宽，约 166 秒结束
  SPAWN_INTERVAL: 1, // 原版每 60 帧生成一个敌人
  BUFF_INTERVAL: 10, // 原版每 600 帧生成一次 buff
  BUFF_FALL_SPEED: 60, // 原版 buff.y += 1 / frame，约 60px/s

  ENEMY_SPEEDS: [-100, -150, -200, -250], // 原版 enemySpeed
  ENEMY_SCORES: [10, 30, 50, 100], // 原版 scoreLevel
  ENEMY_BULLET_SPEED: -300, // 原版 enemyBullet.body.velocity.x = -300
  ENEMY_BULLET_INTERVAL: 2, // 敌人远程攻击间隔，RN 版近似处理
  ENEMY_TOUCH_RAIL_DAMAGE: 10, // 敌人碰到铁轨扣 10% 生命
  ENEMY_BULLET_DAMAGE: 1, // 敌方子弹碰到铁轨扣 1% 生命

  WOLF_BULLET_SPEED_X: 400, // 原版 weapon.bulletSpeed = 400
  WOLF_BULLET_SPEED_FRAMES: 60, // 原版 wolf.bulletSpeed = 60
  WOLF_BULLET_FAST_FRAMES: 30, // 加速技能后 wolf.bulletSpeed = 30
  AXE_HP: 1, // 战斧穿透数
  FORK_HP: 2, // 原源码 weaponReplace(..., 2)，这里按 2 个目标处理

  WIRES_X: 96, // 原版 wires.x = underRails.width，这里按当前素材视觉值
  WIRES_Y: 81, // 荆棘 y
  WIRES_W: 44, // 荆棘显示宽
  WIRES_H: 414, // 荆棘显示高
  WIRES_HP: 20, // 原版 wires.hp = 20
  WIRES_FADE_IN_TIME: 3, // 原版 tween alpha 3s

  SKILL_COOLDOWNS: [999999, 999999, 3, 10, 5, 5, 10, 12, 10], // 原版 skillMask 时间
  SKILL_COSTS: [0, 0, 3, 10, 5, 5, 10, 20, 15], // 原源码注释和能量扣减比例

  STORM_SPEED: 300, // 风暴向右速度
  STORM_DURATION: 3, // 风暴技能冷却 3s
  STONE_SPEED: 500, // 滚石向右速度
  STONE_DISABLE_ICE_TIME: 10, // 滚石期间 iceTo = false，结束后恢复
  RATTAN_SLOW_SPEED: -30, // 藤蔓后敌人速度
  RATTAN_TIME: 5, // 藤蔓效果时间
  ICE_TIME: 7 / 3, // 冰动画 7 帧 3fps，约 2.33s
  SPEED_TIME: 10, // 加速持续 10s
  FORK_TIME: 10, // 钢叉持续 10s
  RESTORE_TIME: 1.2, // 治疗动画近似时间

  MAX_DT: 1 / 30, // 单帧最大时间，防止后台回来瞬移
  BASE_FPS: 60, // Phaser 原版按 60fps 近似

  REWARD: { coins: 5, exp: 5 }, // 游戏结束奖励
  STORAGE_BEST: "legendOfWolfBestScore", // 最高分存储 key
};

const W = GAME_CONFIG.W;
const H = GAME_CONFIG.H;
const REWARD = GAME_CONFIG.REWARD;
const STORAGE_BEST = GAME_CONFIG.STORAGE_BEST;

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
 * 动态读取素材尺寸
 * ============================================================
 */
function assetSize(source, fallback) {
  const resolved = Image.resolveAssetSource(source);
  return {
    w: resolved?.width || fallback.w,
    h: resolved?.height || fallback.h,
  };
}

const ASSETS = {
  skills: assetSize(skillsImg, { w: 477, h: 53 }),
  wolf: assetSize(wolfImg, { w: 585, h: 108 }),
  pig: assetSize(pigImg, { w: 54, h: 342 }),
  ridding: assetSize(riddingImg, { w: 111, h: 233 }),
  granny: assetSize(grannyImg, { w: 685, h: 92 }),
  octocat: assetSize(octocatImg, { w: 685, h: 92 }),
  storm: assetSize(stormImg, { w: 128, h: 31 }),
  stone: assetSize(stoneImg, { w: 1520, h: 101 }),
  ice: assetSize(iceImg, { w: 679, h: 102 }),
  rattan: assetSize(rattanImg, RATTAN_SHEET),
  restore: assetSize(restoreImg, RESTORE_SHEET),
  blood: assetSize(bloodImg, { w: 1265, h: 115 }),
  pie: assetSize(pieImg, { w: 14, h: 13 }),
  rock: assetSize(rockImg, { w: 625, h: 119 }),
  fireball: assetSize(fireballImg, { w: 120, h: 30 }),
};

const SPRITES = {
  skill: { w: 53, h: 53 },
  pig: { w: 54, h: 342 / 4 },
  ridding: { w: 37, h: 77 },
  granny: { w: 85.625, h: 92 },
  octocat: { w: 85.625, h: 92 },
  storm: { w: 32, h: 31 },
  stone: { w: 152, h: 101 },
  ice: { w: 679 / 7, h: 102 },
  blood: { w: 115, h: 115 },
  pie: { w: 14, h: 13 },
  rock: { w: 125, h: 119 },
  fireball: { w: 30, h: 30 },
};

/**
 * ============================================================
 * Atlas 帧
 * ============================================================
 *
 * 原源码：
 * - wolf 使用 atlas_Wolf，walk = [4,5,6,7]，attack = [0,1,2,3]
 * - rattan 使用 atlas_Rattan，共 4 帧
 * - restore 使用 atlas_Restore，共 4 帧
 *
 * 这里直接按原 atlas JS 里的 frame 坐标写死，避免当成整图显示。
 */
const WOLF_ATTACK_FRAMES = [
  { x: 0, y: 0, w: 70, h: 106 },
  { x: 70, y: 0, w: 77, h: 106 },
  { x: 147, y: 0, w: 70, h: 106 },
  { x: 217, y: 0, w: 96, h: 106 },
];

const WOLF_WALK_FRAMES = [
  { x: 313, y: 0, w: 68, h: 105 },
  { x: 381, y: 0, w: 68, h: 108 },
  { x: 449, y: 0, w: 68, h: 108 },
  { x: 517, y: 0, w: 68, h: 105 },
];

const RATTAN_FRAMES = [
  { x: 0, y: 0, w: 205, h: 193 },
  { x: 205, y: 0, w: 199, h: 192 },
  { x: 404, y: 0, w: 183, h: 190 },
  { x: 587, y: 0, w: 180, h: 183 },
];

const RESTORE_FRAMES = [
  { x: 0, y: 0, w: 45, h: 48 },
  { x: 45, y: 0, w: 108, h: 99 },
  { x: 0, y: 99, w: 135, h: 135 },
  { x: 0, y: 234, w: 139, h: 151 },
];

const RATTAN_SHEET = { w: 767, h: 193 };
const RESTORE_SHEET = { w: 153, h: 385 };

const SKILL_LABELS = ["墙", "斧", "风", "石", "藤", "冰", "速", "血", "叉"];

function laneY(lane) {
  return GAME_CONFIG.LANE_TOP + lane * GAME_CONFIG.LANE_GAP;
}

function wolfY(lane) {
  return GAME_CONFIG.WOLF_BASE_Y + lane * GAME_CONFIG.LANE_GAP;
}

function wagonY(lane) {
  return (
    GAME_CONFIG.RAILS_Y +
    GAME_CONFIG.WAGON_BASE_Y_OFFSET +
    lane * GAME_CONFIG.LANE_GAP
  );
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random()}`;
}

function frameByIndex(sheet, frame, index) {
  const columns = Math.max(1, Math.floor(sheet.w / frame.w));
  return {
    x: (index % columns) * frame.w,
    y: Math.floor(index / columns) * frame.h,
    w: frame.w,
    h: frame.h,
  };
}

function SpriteClip({
  source,
  sheet,
  frame,
  scale,
  style,
  opacity = 1,
  resizeMode = "stretch",
}) {
  return (
    <View
      pointerEvents="none"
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
        resizeMode={resizeMode}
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

function SkillIcon({ index, scale }) {
  const frame = frameByIndex(ASSETS.skills, SPRITES.skill, index);
  return (
    <SpriteClip
      source={skillsImg}
      sheet={ASSETS.skills}
      frame={frame}
      scale={scale}
    />
  );
}

function enemyType(level) {
  return ["pig", "ridding", "granny", "octocat"][level] || "pig";
}

function enemyFrame(enemy) {
  const f = enemy.frame;
  if (enemy.type === "pig")
    return { ...SPRITES.pig, x: 0, y: (f % 4) * SPRITES.pig.h };
  if (enemy.type === "ridding")
    return { ...SPRITES.ridding, x: (f % 3) * SPRITES.ridding.w, y: 0 };
  if (enemy.type === "granny")
    return { ...SPRITES.granny, x: (f % 8) * SPRITES.granny.w, y: 0 };
  return { ...SPRITES.octocat, x: (f % 8) * SPRITES.octocat.w, y: 0 };
}

function enemySheet(type) {
  if (type === "pig") return ASSETS.pig;
  if (type === "ridding") return ASSETS.ridding;
  if (type === "granny") return ASSETS.granny;
  return ASSETS.octocat;
}

function enemySource(type) {
  if (type === "pig") return pigImg;
  if (type === "ridding") return riddingImg;
  if (type === "granny") return grannyImg;
  return octocatImg;
}

function enemyVisualWidth(type) {
  if (type === "pig") return SPRITES.pig.w;
  if (type === "ridding") return SPRITES.ridding.w;
  if (type === "granny") return SPRITES.granny.w;
  return SPRITES.octocat.w;
}

function enemyBulletSource(level) {
  if (level === 1) return pieImg;
  if (level === 2) return rockImg;
  if (level === 3) return fireballImg;
  return pieImg;
}

function enemyBulletFrame(level, frame) {
  if (level === 1) return frameByIndex(ASSETS.pie, SPRITES.pie, 0);
  if (level === 2) return frameByIndex(ASSETS.rock, SPRITES.rock, frame % 4);
  return frameByIndex(ASSETS.fireball, SPRITES.fireball, frame % 4);
}

function buffSource(type) {
  if (type === "energyRegen") return energyRegenImg;
  if (type === "energyFull") return energyFullImg;
  if (type === "hearthRegen") return hearthRegenImg;
  return hearthFullImg;
}

function makeGame(best = 0) {
  return {
    life: GAME_CONFIG.INITIAL_LIFE,
    energy: GAME_CONFIG.INITIAL_ENERGY,
    energyEnabled: true,
    progress: GAME_CONFIG.INITIAL_PROGRESS,

    lane: 0,
    targetLane: 0,
    wolfY: wolfY(0),
    wagonY: wagonY(0),
    laneTween: null,

    attack: false,
    weaponType: "axe",
    weaponHp: GAME_CONFIG.AXE_HP,
    wolfBulletSpeedFrames: GAME_CONFIG.WOLF_BULLET_SPEED_FRAMES,

    forkUntil: 0,
    speedUntil: 0,
    iceTo: true,
    stoneIceLock: 0,

    wiresActive: false,
    wiresAct: false,
    wiresAlpha: 0,
    wiresHp: GAME_CONFIG.WIRES_HP,
    wiresFade: 0,

    dtFrames: 0,
    time: 0,
    spawnTimer: GAME_CONFIG.SPAWN_INTERVAL,
    buffTimer: GAME_CONFIG.BUFF_INTERVAL,

    score: 0,
    best,
    level: 0,

    cooldowns: Array.from({ length: 9 }, () => 0),

    enemies: [],
    wolfShots: [],
    enemyShots: [],
    storms: [],
    stones: [],
    rattans: [],
    ices: [],
    effects: [],
    coins: [],
    buffs: [],
    restore: null,

    over: false,
    result: null,
  };
}

function snapshot(g) {
  return {
    life: g.life,
    energy: g.energy,
    energyEnabled: g.energyEnabled,
    progress: g.progress,
    lane: g.lane,
    targetLane: g.targetLane,
    wolfY: g.wolfY,
    wagonY: g.wagonY,
    attack: g.attack,
    weaponType: g.weaponType,
    forkUntil: g.forkUntil,
    speedUntil: g.speedUntil,
    wiresActive: g.wiresActive,
    wiresAlpha: g.wiresAlpha,
    wiresHp: g.wiresHp,
    score: g.score,
    best: g.best,
    level: g.level,
    cooldowns: [...g.cooldowns],
    enemies: g.enemies.map((x) => ({ ...x })),
    wolfShots: g.wolfShots.map((x) => ({ ...x })),
    enemyShots: g.enemyShots.map((x) => ({ ...x })),
    storms: g.storms.map((x) => ({ ...x })),
    stones: g.stones.map((x) => ({ ...x })),
    rattans: g.rattans.map((x) => ({ ...x })),
    ices: g.ices.map((x) => ({ ...x })),
    effects: g.effects.map((x) => ({ ...x })),
    coins: g.coins.map((x) => ({ ...x })),
    buffs: g.buffs.map((x) => ({ ...x })),
    restore: g.restore ? { ...g.restore } : null,
    time: g.time,
    over: g.over,
    result: g.result,
  };
}

export default function LegendOfWolfGame() {
  const { width, height } = useWindowDimensions();
  const fallbackWindow = Dimensions.get("window");
  const viewWidth = width || fallbackWindow.width || 390;
  const viewHeight = height || fallbackWindow.height || 640;
  const [playArea, setPlayArea] = useState({
    width: viewWidth,
    height: Math.max(240, viewHeight),
  });

  const [best, setBest] = useState(0);
  const gameRef = useRef(makeGame(0));
  const [game, setGame] = useState(() => snapshot(gameRef.current));
  const [rewardGiven, setRewardGiven] = useState(false);

  const isPortraitLayout = viewHeight >= viewWidth;
  const isTabletLayout = Math.min(viewWidth, viewHeight) >= 600;
  const showGameHeader = isTabletLayout;
  const resultLayout = game.over;
  const playW = Math.max(220, playArea.width || viewWidth);
  const playH = Math.max(240, playArea.height || Math.max(240, viewHeight));
  const availableW = Math.max(220, playW - GAME_CONFIG.STAGE_PADDING_X);
  const availableH = Math.max(
    180,
    resultLayout && isPortraitLayout
      ? Math.min(
          playH - GAME_CONFIG.STAGE_PADDING_Y,
          viewHeight * GAME_CONFIG.RESULT_STAGE_MAX_HEIGHT_RATIO,
        )
      : playH - GAME_CONFIG.STAGE_PADDING_Y,
  );

  /**
   * 手机 / 平板适配：
   * - 游戏中默认横屏。
   * - 手机上隐藏顶部导航栏，平板保留顶部导航栏。
   * - 舞台始终按 710x580 等比最大化，不使用 sx/sy 分别拉伸。
   * - 这样人物、轨道、背景、技能图标都不会被横向拉长或纵向压扁。
   * - 结算时切竖屏，舞台作为背景预览缩小，GameResultOverlay 负责竖屏结算。
   */
  const scale = GAME_CONFIG.KEEP_ASPECT_RATIO
    ? Math.max(0.1, Math.min(availableW / W, availableH / H))
    : Math.max(0.1, Math.min(availableW / W, availableH / H));

  const rewardGivenRef = useRef(false);
  const rafRef = useRef(0);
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
      g.best = Math.max(g.best, g.score);

      // 游戏结束后切换竖屏，用竖屏结算弹窗展示结果。
      lockPortraitAsync();
      setTimeout(commit, 120);

      if (g.best > best) {
        setBest(g.best);
        AsyncStorage.setItem(STORAGE_BEST, String(g.best)).catch(() => {});
      }

      if (!rewardGivenRef.current) {
        rewardGivenRef.current = true;
        setRewardGiven(true);
        addGameReward(REWARD).catch(() => {});
      }

      commit();
    },
    [best, commit],
  );

  const restart = useCallback(() => {
    // 再来一局时恢复横屏游戏。
    lockLandscapeAsync();

    rewardGivenRef.current = false;
    setRewardGiven(false);
    lastRef.current = 0;
    gameRef.current = makeGame(best);
    commit();

    // 部分手机横屏切换后第一帧 layout 还没稳定，延迟刷新一次避免导航栏/舞台尺寸异常。
    setTimeout(commit, 120);
  }, [best, commit]);

  useEffect(() => {
    lockLandscapeAsync();
    const timer = setTimeout(commit, 120);

    return () => {
      clearTimeout(timer);
      unlockOrientationAsync();
    };
  }, [commit]);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(STORAGE_BEST)
      .then((value) => {
        if (!mounted) return;
        const nextBest = Number(value) || 0;
        setBest(nextBest);
        gameRef.current.best = nextBest;
        commit();
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [commit]);

  function spendEnergy(g, skillId) {
    const cost = GAME_CONFIG.SKILL_COSTS[skillId] || 0;
    if (cost <= 0) return true;
    if (!g.energyEnabled || g.energy < cost) return false;

    g.energy = clamp(g.energy - cost, 0, 100);
    if (g.energy <= 0) g.energyEnabled = false;
    return true;
  }

  function setSkillCooldown(g, skillId) {
    g.cooldowns[skillId] = GAME_CONFIG.SKILL_COOLDOWNS[skillId] || 0;
  }

  function replaceWeapon(g, type, hp) {
    g.weaponType = type;
    g.weaponHp = hp;
  }

  function fireWolfShot(g) {
    const lane = g.lane;
    const type = g.weaponType;
    const isFork = type === "fork";

    g.wolfShots.push({
      id: makeId("shot"),
      type,
      x: 7 + 68,
      y: g.wolfY + 76,
      lane,
      hp: isFork ? GAME_CONFIG.FORK_HP : GAME_CONFIG.AXE_HP,
      vx: GAME_CONFIG.WOLF_BULLET_SPEED_X,
      frame: 0,
    });
  }

  function killEnemy(g, enemy, reason = "weapon") {
    if (enemy.dead) return;

    enemy.dead = true;
    enemy.active = false;

    const scoreAdd = GAME_CONFIG.ENEMY_SCORES[enemy.level] || 10;
    g.score += scoreAdd;
    g.best = Math.max(g.best, g.score);

    g.effects.push({
      id: makeId("blood"),
      type: "blood",
      x: enemy.x,
      y: enemy.y,
      frame: 0,
      t: 0.5,
    });

    g.coins.push({
      id: makeId("coin"),
      x: enemy.x,
      y: enemy.y,
      fromX: enemy.x,
      fromY: enemy.y,
      toX: W / 2 / 2,
      toY: 49,
      t: 0,
    });

    if (enemy.ice) {
      g.ices = g.ices.filter((fx) => fx.enemyId !== enemy.id);
    }
  }

  function spawnEnemy(g) {
    const lane = randInt(0, 5);
    const level = g.level;
    const type = enemyType(level);

    g.enemies.push({
      id: makeId("enemy"),
      type,
      level,
      x: W,
      y: laneY(lane),
      lane,
      courseFlag: lane,
      frame: 0,
      dt: 0,
      active: true,
      ice: false,
      frozen: 0,
      slow: 0,
      dead: false,
      bulletTimer: 1.2 + Math.random(),
    });
  }

  function spawnBuff(g) {
    const rnd = randInt(1, 4);
    const type =
      rnd === 1
        ? "energyRegen"
        : rnd === 2
          ? "energyFull"
          : rnd === 3
            ? "hearthRegen"
            : "hearthFull";

    g.buffs.push({
      id: makeId("buff"),
      type,
      x: randInt(
        GAME_CONFIG.WIRES_X + GAME_CONFIG.WIRES_W,
        W - GAME_CONFIG.WIRES_X,
      ),
      y: -40,
    });
  }

  function applyBuff(id) {
    const g = gameRef.current;
    if (g.over) return;

    const buff = g.buffs.find((item) => item.id === id);
    if (!buff) return;

    if (buff.type === "energyRegen") g.energy = clamp(g.energy + 5, 0, 100);
    else if (buff.type === "energyFull") g.energy = 100;
    else if (buff.type === "hearthRegen") g.life = clamp(g.life + 5, 0, 100);
    else g.life = 100;

    if (g.energy > 0) g.energyEnabled = true;
    g.buffs = g.buffs.filter((item) => item.id !== id);

    commit();
  }

  const activateSkill = useCallback(
    (id) => {
      const g = gameRef.current;
      if (g.over) return;
      if (g.cooldowns[id] > 0) return;

      if (id === 0) {
        g.wiresActive = true;
        g.wiresAct = false;
        g.wiresHp = GAME_CONFIG.WIRES_HP;
        g.wiresFade = GAME_CONFIG.WIRES_FADE_IN_TIME;
        setSkillCooldown(g, 0);
        commit();
        return;
      }

      if (id === 1) {
        g.attack = true;
        replaceWeapon(g, "axe", GAME_CONFIG.AXE_HP);
        setSkillCooldown(g, 1);
        commit();
        return;
      }

      if (!spendEnergy(g, id)) {
        commit();
        return;
      }

      if (id === 2) {
        for (let lane = 0; lane < GAME_CONFIG.LANE_COUNT; lane += 1) {
          g.storms.push({
            id: makeId("storm"),
            x: GAME_CONFIG.WIRES_X,
            y: 70 + lane * GAME_CONFIG.LANE_GAP,
            lane,
            frame: 0,
            vx: GAME_CONFIG.STORM_SPEED,
          });
        }
        setSkillCooldown(g, 2);
      } else if (id === 3) {
        g.iceTo = false;
        g.stoneIceLock = GAME_CONFIG.STONE_DISABLE_ICE_TIME;
        for (let lane = 0; lane < GAME_CONFIG.LANE_COUNT; lane += 1) {
          g.stones.push({
            id: makeId("stone"),
            x: GAME_CONFIG.WIRES_X + GAME_CONFIG.WIRES_W - 152,
            y: lane * GAME_CONFIG.LANE_GAP,
            lane,
            frame: 0,
            vx: GAME_CONFIG.STONE_SPEED,
          });
        }
        setSkillCooldown(g, 3);
      } else if (id === 4) {
        g.enemies.forEach((enemy) => {
          if (!enemy.active) return;
          enemy.slow = Math.max(enemy.slow, GAME_CONFIG.RATTAN_TIME);
          g.rattans.push({
            id: makeId("rattan"),
            enemyId: enemy.id,
            x: enemy.x - enemyVisualWidth(enemy.type) / 2,
            y: enemy.y,
            frame: 0,
            t: GAME_CONFIG.RATTAN_TIME,
          });
        });
        setSkillCooldown(g, 4);
      } else if (id === 5) {
        if (!g.iceTo) {
          commit();
          return;
        }

        g.ices = [];
        g.enemies.forEach((enemy) => {
          if (!enemy.active) return;
          enemy.frozen = Math.max(enemy.frozen, GAME_CONFIG.ICE_TIME);
          enemy.ice = true;
          g.ices.push({
            id: makeId("ice"),
            enemyId: enemy.id,
            x: enemy.x - enemyVisualWidth(enemy.type) / 2,
            y: enemy.y,
            frame: 0,
            t: GAME_CONFIG.ICE_TIME,
          });
        });
        setSkillCooldown(g, 5);
      } else if (id === 6) {
        g.speedUntil = GAME_CONFIG.SPEED_TIME;
        g.wolfBulletSpeedFrames = GAME_CONFIG.WOLF_BULLET_FAST_FRAMES;
        setSkillCooldown(g, 6);
      } else if (id === 7) {
        g.restore = {
          id: makeId("restore"),
          x: 300,
          y: 230,
          t: GAME_CONFIG.RESTORE_TIME,
          frame: 0,
        };
        setSkillCooldown(g, 7);
      } else if (id === 8) {
        replaceWeapon(g, "fork", GAME_CONFIG.FORK_HP);
        g.forkUntil = GAME_CONFIG.FORK_TIME;
        setSkillCooldown(g, 8);
      }

      commit();
    },
    [commit],
  );

  const selectLane = useCallback(
    (eventOrLane) => {
      const g = gameRef.current;
      if (g.over) return;

      let lane;
      if (typeof eventOrLane === "number") {
        lane = eventOrLane;
      } else {
        const y = eventOrLane.nativeEvent.locationY / scale;
        if (
          y < GAME_CONFIG.LANE_INPUT_TOP ||
          y >=
            GAME_CONFIG.LANE_INPUT_TOP +
              GAME_CONFIG.LANE_COUNT * GAME_CONFIG.LANE_GAP
        ) {
          return;
        }
        lane = clamp(
          Math.floor((y - GAME_CONFIG.LANE_INPUT_TOP) / GAME_CONFIG.LANE_GAP),
          0,
          5,
        );
      }

      g.targetLane = lane;
      g.lane = lane;
      g.laneTween = {
        t: 0,
        duration: GAME_CONFIG.WOLF_MOVE_TIME,
        startWolfY: g.wolfY,
        startWagonY: g.wagonY,
        endWolfY: wolfY(lane),
        endWagonY: wagonY(lane),
      };

      commit();
    },
    [commit, scale],
  );

  useEffect(() => {
    const tick = (now) => {
      const g = gameRef.current;
      const dt = Math.min(
        GAME_CONFIG.MAX_DT,
        lastRef.current ? (now - lastRef.current) / 1000 : 0,
      );
      const frameFactor = dt * GAME_CONFIG.BASE_FPS;

      lastRef.current = now;

      if (!g.over) {
        g.time += dt;
        g.dtFrames += frameFactor;

        const animFrame = Math.floor(g.time * 3);

        if (g.laneTween) {
          g.laneTween.t += dt / g.laneTween.duration;
          const t = Math.min(1, g.laneTween.t);
          g.wolfY =
            g.laneTween.startWolfY +
            (g.laneTween.endWolfY - g.laneTween.startWolfY) * t;
          g.wagonY =
            g.laneTween.startWagonY +
            (g.laneTween.endWagonY - g.laneTween.startWagonY) * t;
          if (t >= 1) g.laneTween = null;
        }

        g.progress = Math.max(
          0,
          g.progress - GAME_CONFIG.PROGRESS_DECAY_PER_SECOND * dt,
        );

        g.level =
          g.progress <= 25
            ? 3
            : g.progress <= 50
              ? 2
              : g.progress <= 75
                ? 1
                : 0;

        g.cooldowns = g.cooldowns.map((v) => Math.max(0, v - dt));

        if (g.wiresActive && g.wiresFade > 0) {
          g.wiresFade = Math.max(0, g.wiresFade - dt);
          g.wiresAlpha = 1 - g.wiresFade / GAME_CONFIG.WIRES_FADE_IN_TIME;
          if (g.wiresFade <= 0) g.wiresAct = true;
        }

        if (g.speedUntil > 0) {
          g.speedUntil = Math.max(0, g.speedUntil - dt);
          if (g.speedUntil <= 0)
            g.wolfBulletSpeedFrames = GAME_CONFIG.WOLF_BULLET_SPEED_FRAMES;
        }

        if (g.forkUntil > 0) {
          g.forkUntil = Math.max(0, g.forkUntil - dt);
          if (g.forkUntil <= 0) replaceWeapon(g, "axe", GAME_CONFIG.AXE_HP);
        }

        if (g.stoneIceLock > 0) {
          g.stoneIceLock = Math.max(0, g.stoneIceLock - dt);
          if (g.stoneIceLock <= 0) g.iceTo = true;
        }

        g.spawnTimer -= dt;
        if (g.spawnTimer <= 0) {
          g.spawnTimer += GAME_CONFIG.SPAWN_INTERVAL;
          spawnEnemy(g);
        }

        g.buffTimer -= dt;
        if (g.buffTimer <= 0) {
          g.buffTimer += GAME_CONFIG.BUFF_INTERVAL;
          spawnBuff(g);
        }

        if (g.attack && g.enemies.length > 0) {
          if (Math.floor(g.dtFrames) % g.wolfBulletSpeedFrames < frameFactor) {
            fireWolfShot(g);
          }
        }

        g.enemies.forEach((enemy) => {
          enemy.frame = animFrame;
          enemy.dt += frameFactor;

          if (enemy.frozen > 0) {
            enemy.frozen = Math.max(0, enemy.frozen - dt);
            if (enemy.frozen <= 0) {
              enemy.ice = false;
              g.ices = g.ices.filter((fx) => fx.enemyId !== enemy.id);
            }
          }

          if (enemy.slow > 0) enemy.slow = Math.max(0, enemy.slow - dt);

          let vx = GAME_CONFIG.ENEMY_SPEEDS[enemy.level];
          if (enemy.frozen > 0) vx = 0;
          else if (enemy.slow > 0) vx = GAME_CONFIG.RATTAN_SLOW_SPEED;

          enemy.x += vx * dt;

          if (enemy.level > 0 && enemy.active && enemy.frozen <= 0) {
            enemy.bulletTimer -= dt;
            if (enemy.bulletTimer <= 0) {
              enemy.bulletTimer += GAME_CONFIG.ENEMY_BULLET_INTERVAL;
              g.enemyShots.push({
                id: makeId("enemyBullet"),
                type:
                  enemy.level === 1
                    ? "pie"
                    : enemy.level === 2
                      ? "rock"
                      : "fireball",
                level: enemy.level,
                x: enemy.x - 20,
                y: enemy.y + (enemy.level === 2 ? -30 : 30),
                lane: enemy.lane,
                vx: GAME_CONFIG.ENEMY_BULLET_SPEED,
                frame: 0,
              });
            }
          }

          if (
            !enemy.dead &&
            enemy.x < GAME_CONFIG.WIRES_X + GAME_CONFIG.WIRES_W &&
            g.wiresActive
          ) {
            g.wiresHp -= 1;
            enemy.dead = true;
            if (g.wiresHp <= 0) {
              g.wiresActive = false;
              g.wiresAct = false;
              g.wiresAlpha = 0;
            }
          } else if (!enemy.dead && enemy.x < 88) {
            enemy.dead = true;
            g.life = Math.max(0, g.life - GAME_CONFIG.ENEMY_TOUCH_RAIL_DAMAGE);
          }
        });

        g.enemyShots.forEach((shot) => {
          shot.x += shot.vx * dt;
          shot.frame = animFrame;

          if (
            shot.x < GAME_CONFIG.WIRES_X + GAME_CONFIG.WIRES_W &&
            g.wiresActive
          ) {
            g.wiresHp -= 0.1;
            shot.dead = true;
            if (g.wiresHp <= 0) {
              g.wiresActive = false;
              g.wiresAct = false;
              g.wiresAlpha = 0;
            }
          } else if (shot.x < 88) {
            shot.dead = true;
            g.life = Math.max(0, g.life - GAME_CONFIG.ENEMY_BULLET_DAMAGE);
          }

          if (shot.x < -80) shot.dead = true;
        });

        g.wolfShots.forEach((shot) => {
          shot.x += shot.vx * dt;
          shot.frame = animFrame;

          g.enemies.forEach((enemy) => {
            if (shot.dead || enemy.dead || !enemy.active) return;
            if (shot.lane !== enemy.lane) return;

            const dx = Math.abs(shot.x - enemy.x);
            if (dx < 34) {
              killEnemy(g, enemy, "weapon");
              shot.hp -= 1;
              if (shot.hp <= 0) shot.dead = true;
            }
          });

          if (shot.x > W + 80) shot.dead = true;
        });

        g.storms.forEach((storm) => {
          storm.x += storm.vx * dt;
          storm.frame = animFrame;

          g.enemies.forEach((enemy) => {
            if (enemy.dead || enemy.lane !== storm.lane) return;
            if (Math.abs(storm.x - enemy.x) < 60) {
              enemy.x += 180 * dt;
              if (enemy.ice) {
                enemy.ice = false;
                enemy.frozen = 0;
                g.ices = g.ices.filter((fx) => fx.enemyId !== enemy.id);
              }
            }
          });

          if (storm.x > W + 100) storm.dead = true;
        });

        g.stones.forEach((stone) => {
          stone.x += stone.vx * dt;
          stone.frame = animFrame;

          g.enemies.forEach((enemy) => {
            if (enemy.dead || enemy.lane !== stone.lane) return;
            if (Math.abs(stone.x - enemy.x) < 70) {
              killEnemy(g, enemy, "stone");
            }
          });

          if (stone.x > W + 120) stone.dead = true;
        });

        g.rattans.forEach((fx) => {
          fx.t -= dt;
          const enemy = g.enemies.find((e) => e.id === fx.enemyId);
          if (enemy) {
            fx.x = enemy.x - enemyVisualWidth(enemy.type) / 2;
            fx.y = enemy.y;
            fx.frame = animFrame;
          }
        });

        g.ices.forEach((fx) => {
          fx.t -= dt;
          fx.frame = animFrame;
          const enemy = g.enemies.find((e) => e.id === fx.enemyId);
          if (enemy) {
            fx.x = enemy.x - enemyVisualWidth(enemy.type) / 2;
            fx.y = enemy.y;
          }
        });

        if (g.restore) {
          g.restore.t -= dt;
          g.restore.frame = Math.floor(g.time * 3);
          if (g.restore.t <= 0) {
            g.restore = null;
            g.life = 100;
          }
        }

        g.effects.forEach((fx) => {
          fx.t -= dt;
          fx.frame = animFrame;
        });

        g.coins.forEach((coin) => {
          coin.t += dt / 0.3;
          const t = Math.min(1, coin.t);
          coin.x = coin.fromX + (coin.toX - coin.fromX) * t;
          coin.y = coin.fromY + (coin.toY - coin.fromY) * t;
          if (t >= 1) coin.dead = true;
        });

        g.buffs.forEach((buff) => {
          buff.y += GAME_CONFIG.BUFF_FALL_SPEED * dt;
          if (buff.y > H) buff.dead = true;
        });

        g.enemies = g.enemies.filter((enemy) => !enemy.dead);
        g.enemyShots = g.enemyShots.filter((shot) => !shot.dead);
        g.wolfShots = g.wolfShots.filter((shot) => !shot.dead);
        g.storms = g.storms.filter((storm) => !storm.dead);
        g.stones = g.stones.filter((stone) => !stone.dead);
        g.rattans = g.rattans.filter((fx) => fx.t > 0);
        g.ices = g.ices.filter((fx) => fx.t > 0);
        g.effects = g.effects.filter((fx) => fx.t > 0);
        g.coins = g.coins.filter((coin) => !coin.dead);
        g.buffs = g.buffs.filter((buff) => !buff.dead);

        if (g.life <= 0) finish("lose");
        if (g.progress <= 0) finish("win");

        commit();
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafRef.current);
  }, [best, commit, finish]);

  const wolfFrame = game.attack
    ? WOLF_ATTACK_FRAMES[Math.floor(game.time * 5) % WOLF_ATTACK_FRAMES.length]
    : WOLF_WALK_FRAMES[Math.floor(game.time * 3) % WOLF_WALK_FRAMES.length];

  const playerWon = game.result === "win";

  return (
    <SafeAreaView
      style={styles.container}
      edges={
        showGameHeader
          ? ["top", "left", "right", "bottom"]
          : ["left", "right", "bottom"]
      }
    >
      {showGameHeader ? (
        <View style={styles.headerWrap}>
          <GameHeader
            title="狼之传说"
            onBack={() => {
              unlockOrientationAsync();
              router.back();
            }}
            onRestart={restart}
          />
        </View>
      ) : null}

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
        <View style={[styles.stage, { width: W * scale, height: H * scale }]}>
          <Image
            pointerEvents="none"
            source={backgroundImg}
            style={styles.full}
            resizeMode="stretch"
          />
          <Image
            pointerEvents="none"
            source={battlefieldImg}
            style={styles.full}
            resizeMode="stretch"
          />

          <Image
            pointerEvents="none"
            source={underRailsImg}
            style={[
              styles.abs,
              {
                left: 0,
                top: 81 * scale,
                width: 96 * scale,
                height: 428 * scale,
              },
            ]}
            resizeMode="stretch"
          />
          <Image
            pointerEvents="none"
            source={railsImg}
            style={[
              styles.abs,
              {
                left: 0,
                top: 81 * scale,
                width: 74 * scale,
                height: 444 * scale,
              },
            ]}
            resizeMode="stretch"
          />
          <Image
            pointerEvents="none"
            source={skyImg}
            style={styles.full}
            resizeMode="stretch"
          />
          <Image
            pointerEvents="none"
            source={earthImg}
            style={styles.full}
            resizeMode="stretch"
          />

          {game.wiresActive ? (
            <Image
              pointerEvents="none"
              source={wiresImg}
              style={[
                styles.abs,
                {
                  left: GAME_CONFIG.WIRES_X * scale,
                  top: GAME_CONFIG.WIRES_Y * scale,
                  width: GAME_CONFIG.WIRES_W * scale,
                  height: GAME_CONFIG.WIRES_H * scale,
                  opacity: game.wiresAlpha,
                },
              ]}
              resizeMode="stretch"
            />
          ) : null}

          {Array.from({ length: GAME_CONFIG.LANE_COUNT }).map(
            (_, laneIndex) => (
              <Pressable
                key={`lane-${laneIndex}`}
                style={[
                  styles.laneTouch,
                  {
                    left: 0,
                    top:
                      (GAME_CONFIG.LANE_INPUT_TOP +
                        laneIndex * GAME_CONFIG.LANE_GAP) *
                      scale,
                    width: W * scale,
                    height: GAME_CONFIG.LANE_GAP * scale,
                  },
                ]}
                onPressIn={() => selectLane(laneIndex)}
              />
            ),
          )}

          <Image
            pointerEvents="none"
            source={wagonImg}
            style={[
              styles.abs,
              {
                left: 0,
                top: game.wagonY * scale,
                width: 71 * scale,
                height: 83 * scale,
              },
            ]}
            resizeMode="contain"
          />

          <SpriteClip
            source={wolfImg}
            sheet={ASSETS.wolf}
            frame={wolfFrame}
            scale={scale}
            style={[
              styles.abs,
              {
                left: GAME_CONFIG.WOLF_BASE_X * scale,
                top: game.wolfY * scale,
              },
            ]}
          />

          {game.enemies.map((enemy) => {
            const frame = enemyFrame(enemy);
            return (
              <SpriteClip
                key={enemy.id}
                source={enemySource(enemy.type)}
                sheet={enemySheet(enemy.type)}
                frame={frame}
                scale={scale}
                style={[
                  styles.abs,
                  {
                    left: enemy.x * scale,
                    top: enemy.y * scale,
                    opacity: enemy.frozen > 0 ? 0.55 : 1,
                  },
                ]}
              />
            );
          })}

          {game.storms.map((storm) => {
            const frame = frameByIndex(
              ASSETS.storm,
              SPRITES.storm,
              storm.frame % 4,
            );
            return (
              <SpriteClip
                key={storm.id}
                source={stormImg}
                sheet={ASSETS.storm}
                frame={frame}
                scale={2.5 * scale}
                style={[
                  styles.abs,
                  { left: storm.x * scale, top: storm.y * scale },
                ]}
              />
            );
          })}

          {game.stones.map((stone) => {
            const frame = frameByIndex(
              ASSETS.stone,
              SPRITES.stone,
              stone.frame % 10,
            );
            return (
              <SpriteClip
                key={stone.id}
                source={stoneImg}
                sheet={ASSETS.stone}
                frame={frame}
                scale={2 * scale}
                style={[
                  styles.abs,
                  { left: stone.x * scale, top: stone.y * scale },
                ]}
              />
            );
          })}

          {game.rattans.map((fx) => {
            const frame = RATTAN_FRAMES[fx.frame % RATTAN_FRAMES.length];
            return (
              <SpriteClip
                key={fx.id}
                source={rattanImg}
                sheet={ASSETS.rattan}
                frame={frame}
                scale={0.5 * scale}
                style={[
                  styles.abs,
                  {
                    left: fx.x * scale,
                    top: fx.y * scale,
                    opacity: Math.max(0.15, fx.t / GAME_CONFIG.RATTAN_TIME),
                  },
                ]}
              />
            );
          })}

          {game.ices.map((fx) => {
            const frame = frameByIndex(ASSETS.ice, SPRITES.ice, fx.frame % 7);
            return (
              <SpriteClip
                key={fx.id}
                source={iceImg}
                sheet={ASSETS.ice}
                frame={frame}
                scale={scale}
                style={[styles.abs, { left: fx.x * scale, top: fx.y * scale }]}
              />
            );
          })}

          {game.wolfShots.map((shot) => (
            <Image
              pointerEvents="none"
              key={shot.id}
              source={shot.type === "fork" ? forkImg : axeImg}
              style={[
                styles.abs,
                {
                  left: shot.x * scale,
                  top: (shot.y - 22) * scale,
                  width: (shot.type === "fork" ? 25 : 41) * scale,
                  height: (shot.type === "fork" ? 90 : 44) * scale,
                  transform: [{ rotate: "90deg" }],
                },
              ]}
              resizeMode="contain"
            />
          ))}

          {game.enemyShots.map((shot) => {
            const frame = enemyBulletFrame(shot.level, shot.frame);
            return (
              <SpriteClip
                key={shot.id}
                source={enemyBulletSource(shot.level)}
                sheet={
                  shot.level === 1
                    ? ASSETS.pie
                    : shot.level === 2
                      ? ASSETS.rock
                      : ASSETS.fireball
                }
                frame={frame}
                scale={scale}
                style={[
                  styles.abs,
                  {
                    left: shot.x * scale,
                    top: shot.y * scale,
                  },
                ]}
              />
            );
          })}

          {game.effects.map((fx) => {
            if (fx.type === "blood") {
              const frame = frameByIndex(
                ASSETS.blood,
                SPRITES.blood,
                fx.frame % 11,
              );
              return (
                <SpriteClip
                  key={fx.id}
                  source={bloodImg}
                  sheet={ASSETS.blood}
                  frame={frame}
                  scale={scale}
                  style={[
                    styles.abs,
                    { left: (fx.x - 50) * scale, top: (fx.y - 55) * scale },
                  ]}
                />
              );
            }
            return null;
          })}

          {game.coins.map((coin) => (
            <Image
              pointerEvents="none"
              key={coin.id}
              source={goldCoinImg}
              style={[
                styles.abs,
                {
                  left: coin.x * scale,
                  top: coin.y * scale,
                  width: 24 * scale,
                  height: 24 * scale,
                },
              ]}
              resizeMode="contain"
            />
          ))}

          {game.restore ? (
            <SpriteClip
              source={restoreImg}
              sheet={ASSETS.restore}
              frame={RESTORE_FRAMES[game.restore.frame % RESTORE_FRAMES.length]}
              scale={3 * scale}
              opacity={Math.max(0, game.restore.t / GAME_CONFIG.RESTORE_TIME)}
              style={[
                styles.abs,
                {
                  left: 220 * scale,
                  top: 120 * scale,
                },
              ]}
            />
          ) : null}

          {game.buffs.map((buff) => (
            <Pressable
              key={buff.id}
              onPress={() => applyBuff(buff.id)}
              style={[
                styles.abs,
                {
                  left: buff.x * scale,
                  top: buff.y * scale,
                  width: 42 * scale,
                  height: 42 * scale,
                  zIndex: 30,
                },
              ]}
            >
              <Image
                source={buffSource(buff.type)}
                style={{ width: "100%", height: "100%" }}
                resizeMode="contain"
              />
            </Pressable>
          ))}

          <Image
            pointerEvents="none"
            source={lifeBarImg}
            style={[
              styles.abs,
              { left: 0, top: 0, width: 130 * scale, height: 17 * scale },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.barClip,
              {
                left: 0,
                top: 0,
                width: 130 * Math.max(0, game.life / 100) * scale,
                height: 17 * scale,
              },
            ]}
          >
            <Image
              source={lifeFillImg}
              style={{ width: 130 * scale, height: 17 * scale }}
              resizeMode="stretch"
            />
          </View>

          <Image
            pointerEvents="none"
            source={energyBarImg}
            style={[
              styles.abs,
              {
                left: 0,
                top: 17 * scale,
                width: 129 * scale,
                height: 17 * scale,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.barClip,
              {
                left: 0,
                top: 17 * scale,
                width: 129 * Math.max(0, game.energy / 100) * scale,
                height: 17 * scale,
              },
            ]}
          >
            <Image
              source={energyFillImg}
              style={{ width: 129 * scale, height: 17 * scale }}
              resizeMode="stretch"
            />
          </View>

          <Image
            pointerEvents="none"
            source={progressBackImg}
            style={[
              styles.abs,
              { right: 0, top: 0, width: 468 * scale, height: 26 * scale },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.progressClip,
              {
                right: 0,
                top: 0,
                width: 468 * Math.max(0, game.progress / 100) * scale,
                height: 26 * scale,
              },
            ]}
          >
            <Image
              source={progressFillImg}
              style={{ width: 468 * scale, height: 26 * scale }}
              resizeMode="stretch"
            />
          </View>

          <Image
            pointerEvents="none"
            source={coinsImg}
            style={[
              styles.abs,
              {
                left: 100 * scale,
                top: 37 * scale,
                width: 32 * scale,
                height: 32 * scale,
              },
            ]}
            resizeMode="contain"
          />
          <Text
            pointerEvents="none"
            style={[
              styles.score,
              {
                left: 145 * scale,
                top: 38 * scale,
                fontSize: 26 * scale,
              },
            ]}
          >
            {game.score}
          </Text>

          <View
            style={[
              styles.skills,
              {
                left: 13 * scale,
                bottom: 13 * scale,
                gap: 13 * scale,
              },
            ]}
          >
            {SKILL_LABELS.map((label, index) => {
              const disabled =
                game.cooldowns[index] > 0 ||
                ((GAME_CONFIG.SKILL_COSTS[index] || 0) > 0 &&
                  (!game.energyEnabled ||
                    game.energy < GAME_CONFIG.SKILL_COSTS[index])) ||
                (index === 5 && !game.iceTo);

              return (
                <Pressable
                  key={label}
                  style={({ pressed }) => [
                    styles.skillButton,
                    {
                      width: 53 * scale,
                      height: 53 * scale,
                    },
                    pressed && styles.skillPressed,
                    disabled && styles.skillDisabled,
                  ]}
                  onPress={() => activateSkill(index)}
                >
                  <SkillIcon index={index} scale={scale} />
                  {game.cooldowns[index] > 0 ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.skillMask,
                        {
                          height:
                            53 *
                            Math.min(
                              1,
                              game.cooldowns[index] /
                                Math.max(1, GAME_CONFIG.SKILL_COOLDOWNS[index]),
                            ) *
                            scale,
                        },
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <GameResultOverlay
        visible={game.over}
        result={playerWon ? "win" : "lose"}
        title={playerWon ? "守住阵地" : "阵地失守"}
        subtitle="狼之传说"
        message="点击轨道移动狼。先点战斧开始攻击，再使用技能和随机道具守住阵地。"
        reward={rewardGiven ? REWARD : null}
        stats={[
          { label: "得分", value: game.score },
          { label: "生命", value: Math.max(0, Math.round(game.life)) },
          { label: "进度", value: `${Math.round(game.progress)}%` },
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
  container: { flex: 1, backgroundColor: "#374649" },
  headerWrap: {
    width: "100%",
    backgroundColor: "#374649",
    zIndex: 100,
    elevation: 100,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#374649",
    overflow: "hidden",
    zIndex: 1,
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#374649",
  },
  full: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  abs: { position: "absolute" },
  laneTouch: {
    position: "absolute",
    zIndex: 5,
    backgroundColor: "transparent",
  },
  score: {
    position: "absolute",
    color: "#fff",
    fontWeight: "900",
  },
  barClip: {
    position: "absolute",
    overflow: "hidden",
  },
  progressClip: {
    position: "absolute",
    overflow: "hidden",
  },
  skills: {
    position: "absolute",
    flexDirection: "row",
    zIndex: 50,
  },
  skillButton: {
    overflow: "hidden",
  },
  skillPressed: { opacity: 0.65 },
  skillDisabled: { opacity: 0.35 },
  skillMask: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
});
