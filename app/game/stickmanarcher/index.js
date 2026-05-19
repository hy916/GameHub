import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Line,
  LinearGradient,
  matchFont,
  Path,
  Rect,
  RoundedRect,
  Skia,
  Text as SkiaText,
  vec,
} from "@shopify/react-native-skia";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import * as ScreenOrientation from "expo-screen-orientation";
import { StatusBar } from "expo-status-bar";
import Matter from "matter-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { create } from "zustand";

// 技能池配置：title/desc 只负责 UI 展示；具体数值在下面的调试参数区统一调整。
const SKILLS = {
  split: { title: "分裂箭", desc: "每级额外增加 1 支箭" }, // 分裂箭 UI 文案，实际箭数由 getSplitAngleOffsets 控制，且不受技能削弱倍率影响。
  pierce: { title: "穿透箭", desc: "每级增加 1 层穿透" }, // 穿透箭 UI 文案，实际穿透层数在 createArrow 中按等级计算。
  crit: { title: "暴击", desc: "每级基础增加 20% 暴击率" }, // 暴击 UI 文案，实际概率会乘 SKILL_POWER_SCALE。
  leech: { title: "吸血", desc: "每级基础命中回复 2 点生命" }, // 吸血 UI 文案，实际回复量会乘 SKILL_POWER_SCALE。
  explosive: { title: "爆炸箭", desc: "每级扩大爆炸范围并提高溅射伤害" }, // 爆炸箭 UI 文案，范围由 EXPLOSION_RADIUS 控制。
  freeze: { title: "冰冻箭", desc: "命中敌人后减速 1 秒" }, // 冰冻箭 UI 文案，持续时间由 FREEZE_DURATION_MS 控制。
  lightning: { title: "闪电连锁", desc: "每级增加连锁范围和目标数" }, // 闪电 UI 文案，范围由 LIGHTNING_RADIUS 控制。
  homing: { title: "追踪箭", desc: "每级提高追踪范围和转向力度" }, // 追踪箭 UI 文案，转向力度在箭矢循环中控制。
  speed: { title: "疾速箭", desc: "每级基础箭速提升 6%" }, // 疾速箭 UI 文案，实际箭速增幅为 ARROW_SPEED_SKILL_STEP 再乘 SKILL_POWER_SCALE。
  multishot: { title: "多重齐发", desc: "10 秒内每次射出 5 支散箭" }, // 多重齐发 UI 文案，作为 10 秒倒计时技能生效。
  charge: { title: "蓄力增伤", desc: "按住越久，箭矢伤害越高" }, // 蓄力 UI 文案，最大蓄力时间由 CHARGE_MAX_MS 控制。
  shockwave: { title: "范围冲击波", desc: "每级扩大冲击范围并增强击退" }, // 冲击波 UI 文案，范围由 SHOCKWAVE_RADIUS 控制。
  boomerang: { title: "箭矢回旋", desc: "每级让箭矢更快折返" }, // 回旋箭 UI 文案，同时控制墙边反弹开关。
};

// 顶部技能栏的中文关键字标识；用于空间有限的局内 HUD，避免完整技能名过长挤压界面。
const SKILL_SHORT = {
  split: "分裂", // 分裂箭：每级额外增加一支箭。
  pierce: "穿透", // 穿透箭：提升箭矢可穿透敌人的层数。
  crit: "暴击", // 暴击：概率造成额外伤害。
  leech: "吸血", // 吸血：命中敌人后回复生命。
  explosive: "爆炸", // 爆炸箭：命中后造成范围伤害。
  freeze: "冰冻", // 冰冻箭：命中后短暂减速敌人。
  lightning: "闪电", // 闪电连锁：命中后连锁攻击周围敌人。
  homing: "追踪", // 追踪箭：箭矢飞行中自动修正方向。
  speed: "箭速", // 疾速箭：只通过技能等级提升我方箭矢飞行速度。
  multishot: "齐发", // 多重齐发：10 秒临时倒计时技能，无等级。
  charge: "蓄力", // 蓄力增伤：按住越久伤害越高。
  shockwave: "冲击", // 范围冲击波：射箭时震退近处敌人。
  boomerang: "回旋", // 箭矢回旋：箭矢折返并允许墙边反弹。
};

const ALL_SKILLS = Object.keys(SKILLS); // 当前技能池 key 列表，新增技能后会自动进入抽取候选。
const EMPTY_SKILLS = ALL_SKILLS.reduce((acc, key) => {
  // 初始化技能等级对象，所有技能默认 0 级。
  acc[key] = 0;
  return acc;
}, {});
const TIMED_SKILLS = ["multishot"]; // 倒计时技能列表：这类技能不保存等级，只保存到期时间。
const EMPTY_TIMED_SKILLS = {
  multishotUntil: 0, // 多重齐发结束时间戳，0 表示当前没有激活。
};
const isTimedSkill = (key) => TIMED_SKILLS.includes(key);

// ===== 音效资源配置 =====
// 四个音效会在游戏组件启动时预加载，战斗过程中只复用已加载对象，避免碰撞瞬间读文件造成卡顿。
const SOUND_ASSETS = {
  hit: require("../../../assets/audio/stickmanarcher/hit.mp3"), // 命中敌人身体/腿部时播放。
  shoot: require("../../../assets/audio/stickmanarcher/shoot.mp3"), // 玩家成功射出箭矢时播放。
  block: require("../../../assets/audio/stickmanarcher/block.mp3"), // 打中盾牌、头盔、空中平台时播放。
  headshot: require("../../../assets/audio/stickmanarcher/headshot.mp3"), // 命中无防御头部时播放。
};

const SOUND_VOLUME = {
  hit: 0.72, // 命中音量。
  shoot: 0.62, // 射箭音量。
  block: 0.76, // 格挡音量。
  headshot: 0.82, // 爆头音量。
};

const SOUND_COOLDOWN_MS = {
  hit: 70, // 命中音效最小间隔，避免穿透/连锁时过密。
  shoot: 110, // 射箭音效最小间隔，防止连点重复触发。
  block: 90, // 格挡音效最小间隔。
  headshot: 90, // 爆头音效最小间隔。
};

const PLAYER_HEALTH = 100; // 玩家初始生命值，也是初始生命上限。
// 横屏默认瞄准改为中低角度，开局轻点也能覆盖中远距离敌人。
const DEFAULT_ANGLE = 35; // 开局默认射击角度，越小越平射。
const DEFAULT_POWER = 1750; // 开局默认射击力度，越大射得越远。

// ===== 瞄准/射箭调试参数 =====
// MIN_ANGLE 设为 0，允许水平射击，修复横屏右下角低位敌人难命中的问题。
const MIN_ANGLE = 0; // 最低射击角度，0 为水平向右。
const MAX_ANGLE = 85; // 最高射击角度，接近垂直向上。
const MIN_POWER = 300; // 最低射击力度，防止轻点完全没速度。
const MAX_POWER = 3200; // 最高射击力度，影响最远射程上限。
// 数值越大，箭矢飞行越慢；当前大幅放慢飞行速度，方便看清弹道。
const ARROW_SPEED_DIVISOR = 115; // 力度转 Matter 初速度的除数，越大箭越慢。
// 连射冷却，数值越大射速越慢；当前大幅降低速射频率。
const PLAYER_FIRE_COOLDOWN_MS = 760; // 玩家两次射箭之间的最短间隔，单位毫秒。
const ARROW_SPEED_SKILL_STEP = 0.06; // 疾速箭每级基础箭速倍率增量，实际生效还会乘 SKILL_POWER_SCALE。

// ===== 实体数量/性能调试参数 =====
const MAX_ARROWS = 24; // 同屏最大箭矢/火球数量，超出会回收旧实体。
const MAX_ENEMIES = 34; // 同屏最大敌人数，降低上限，把难度更多放到属性成长，减少卡顿。
const MAX_SPARKS = 46; // 同屏最大特效数量，收紧特效池以降低低端机绘制压力。
const MAX_RENDERED_SPARKS = 34; // 每帧实际绘制的最新特效数量，旧特效会被轻量裁剪。
const RENDER_INTERVAL_MS = 1000 / 30; // React/Skia 快照刷新间隔，30FPS 显著减少重渲染压力。
const AIM_SYNC_INTERVAL_MS = 1000 / 30; // 手势瞄准同步到 React 状态的频率，最终发射仍用最新共享值。
const ENEMY_SPAWN_INTERVAL_MS = 900; // 敌人生成节流：每 900ms 最多放出 1 个，拉长每波时长但不减少总人数。
const WAVE_ADVANCE_DURATION_MS = 900; // 每波开始前的向前推进动画时长，结束后才开始刷敌人。
const AIR_SPAWN_COLUMNS = 5; // 空中怪物横向槽位数，防止空中平台叠层刷新。
const AIR_SPAWN_ROWS = 3; // 空中怪物纵向最多三排，列数保持 5 列不变。
const AIR_ENEMY_RATIO = 0.16; // 每波空中怪配额比例，剩余名额会替换成地面敌人，降低空中压力。
const MAX_AIR_ENEMIES_PER_WAVE = 4; // 普通波最多空中怪数量，避免天上单位过多造成卡顿。
const MAX_BOSS_SUPPORT_AIR_ENEMIES = 3; // BOSS 波护卫最多空中怪数量，BOSS 本体不计入该配额。

// ===== 战斗基础数值 =====
const PLAYER_DAMAGE = 10; // 玩家基础箭矢伤害，技能和属性会在此基础上增伤。
const ENEMY_WEAPON_DAMAGE = 10; // 敌方刀和弓箭的基础伤害，二者保持一致。
const ENEMY_ARROW_DAMAGE = ENEMY_WEAPON_DAMAGE; // 敌方弓箭伤害，绑定刀伤害方便统一调整。
const ENEMY_FIREBALL_DAMAGE = ENEMY_WEAPON_DAMAGE * 2; // 法师/BOSS 火球伤害，为普通武器的 2 倍。
const WALL_RESTITUTION = 0.8; // 回旋箭撞墙反弹系数，越高反弹损失越少。
const CHARACTER_DRAW_SCALE = 0.5; // 火柴人整体绘制缩放，玩家和敌人共用。
const MATTER_BASE_DELTA_MS = 1000 / 60; // Matter 默认 60FPS 步长，用于弹道预测同步。
const PLAYER_ARROW_FRICTION_AIR = 0.0025; // 玩家箭矢空气阻力，越大飞行衰减越快。
const ENEMY_PROJECTILE_AIM_STEER = 0.07; // 敌方弹道每帧向玩家方向修正 7%，较上一版 6% 微增约 16.7%。
const AIR_PROJECTILE_ACCURACY_GROWTH_PER_WAVE = 0.05; // 空中怪弹道每推进一波增加 5% 追踪修正倍率。
const AIR_PROJECTILE_ACCURACY_MAX = 1.45; // 空中怪弹道命中修正倍率上限，避免后期必中。
const BOSS_SKILL_HIT_RATE = 0.4; // BOSS 技能全局 40% 锁定玩家，不随章节/关卡/波数成长。
const ENEMY_ARROW_TRACK_SPEED = 5.2; // 敌方箭矢追踪目标时的目标速度。
const ENEMY_FIREBALL_TRACK_SPEED = 2.7; // 敌方火球追踪目标时的目标速度，保持慢速威胁。
// Matter 重力和瞄准线重力保持同一手感：0.00135 约等于 9.8m/s²视觉映射。
const GRAVITY_SCALE = 0.00135; // Matter 世界重力缩放，和瞄准线预测共用。
const TRAJECTORY_PREVIEW_STEPS = 5; // 白色虚线预测点数量，已大幅缩短，只显示近端辅助线。
const ARCHER_SHOT_INTERVAL = 6000; // 空中弓手/盾弓/盔弓/法师基础攻击间隔，单位毫秒。
const PLAYER_HIT_RADIUS = 27; // 玩家受击判定半径，越大敌方弹道越容易命中。
const ARROW_LENGTH = 30; // 箭矢绘制和碰撞体长度。
const PLAYER_ZONE_RATIO = 0.18; // 玩家近身区域占屏幕宽度比例，敌人越过后造成近战伤害。
const HEALTH_BAR_WIDTH = 146; // 玩家血条宽度。
const HEALTH_BAR_HEIGHT = 12; // 玩家血条高度。

// ===== 升级/技能等级调试参数 =====
// 每清空 2 波弹出一次技能选择；击杀数只保留为统计，不再触发技能。
const SKILL_REWARD_WAVE_INTERVAL = 2; // 技能选择间隔波数，2 表示第 2/4/6/8/10 波后弹出。
const MAX_SKILL_LEVEL = 3; // 单个技能最高等级。
const SKILL_POWER_SCALE = 0.5; // 技能强度统一倍率，0.5 表示所有技能效果下调 50%。
const MULTISHOT_DURATION_MS = 10000; // 多重齐发倒计时时长，单位毫秒。

// ===== 特殊机制调试参数 =====
const SHIELD_DURABILITY = 2; // 盾牌耐久，命中身体扣 1 点，归零后盾消失。
const HELMET_DURABILITY = 2; // 头盔耐久，命中头部扣 1 点，归零后头盔消失。
const CHARGE_MAX_MS = 1400; // 蓄力达到满收益所需时间，单位毫秒。
const FREEZE_DURATION_MS = 2000; // 冰冻减速持续时间，单位毫秒。
const EXPLOSION_RADIUS = 82; // 爆炸箭基础范围半径。
const LIGHTNING_RADIUS = 118; // 闪电连锁基础搜索半径。
const SHOCKWAVE_RADIUS = 118; // 射箭冲击波基础范围半径。
const CHAPTER_COUNT = 3; // 当前开放章节数量，后续新增章节时优先改这里和 CHAPTER_CONFIGS。
const STAGES_PER_CHAPTER = 20; // 每个章节包含的关卡数量。
const WAVES_PER_STAGE = 10; // 每一关包含的波数，第 10 波固定为 BOSS。
const BOSS_WAVE_INTERVAL = WAVES_PER_STAGE; // BOSS 波间隔，目前等于每关最后一波。
const BASE_ENEMY_COUNT = 5; // 第一波基础敌人数，略降初始压力，留出性能余量。
const ENEMY_COUNT_GROWTH_PER_WAVE = 2; // 每推进一波增加的敌人数，降低刷怪增长带来的卡顿。
const MAX_WAVE_ENEMY_COUNT = 30; // 单波敌人数上限，把后期难度更多交给属性成长。

// 临时金手指调试倍率：正式版可整体删除 DEBUG_TUNING_* 和调试面板。
const DEBUG_TUNING_DEFAULTS = {
  playerArrowSpeed: 1, // 玩家箭速倍率，越大射得越远。
  playerDamage: 1, // 玩家伤害倍率，越大击杀越快。
  playerCooldown: 1, // 玩家射击冷却倍率，越小射速越快。
  gravity: 0.88, // 全局重力倍率，越小箭矢下落越慢。
  arrowFriction: 1, // 玩家箭矢空气阻力倍率，越小速度衰减越少。
  enemyHp: 1, // 敌人血量倍率，越大敌人越耐打。
  enemySpeed: 1, // 敌人移动速度倍率，越大敌人越快。
  enemyDamage: 1, // 敌人伤害倍率，越大玩家越容易掉血。
  enemyProjectileSteer: 1, // 敌方弹道追踪修正倍率，越大越准。
};

const DEBUG_TUNING_FIELDS = [
  {
    key: "playerArrowSpeed",
    label: "玩家箭速",
    step: 0.05,
    min: 0.4,
    max: 3,
  },
  { key: "playerDamage", label: "玩家伤害", step: 0.05, min: 0.2, max: 5 },
  { key: "playerCooldown", label: "射击冷却", step: 0.05, min: 0.25, max: 3 },
  { key: "gravity", label: "重力倍率", step: 0.05, min: 0.25, max: 2 },
  { key: "arrowFriction", label: "箭阻力", step: 0.05, min: 0.1, max: 3 },
  { key: "enemyHp", label: "敌人血量", step: 0.05, min: 0.2, max: 5 },
  { key: "enemySpeed", label: "敌人速度", step: 0.05, min: 0.2, max: 4 },
  { key: "enemyDamage", label: "敌人伤害", step: 0.05, min: 0.1, max: 5 },
  {
    key: "enemyProjectileSteer",
    label: "敌弹修正",
    step: 0.05,
    min: 0,
    max: 4,
  },
];

// 章节背景配置：后续新增章节时在这里追加主题色，不需要改绘制结构。
const CHAPTER_CONFIGS = [
  {
    id: 1, // 第一章 ID，用于章节选择和进度状态。
    title: "第一章", // 第一章显示标题。
    subtitle: "紫沙荒原", // 第一章副标题，描述当前背景主题。
    sky: ["#35229a", "#6243d7", "#8c65f4"], // 天空渐变色，从上到下。
    star: "#ddd7ff", // 星点颜色。
    cloud: "#7b64dd", // 云层颜色。
    farDune: "#8b6ff0", // 远景沙丘颜色。
    midDune: "#5f4db6", // 中景沙丘颜色。
    nearDune: "#292766", // 近景沙丘颜色。
    groundTop: "#17133b", // 陆地上层颜色。
    groundBottom: "#4a438a", // 陆地下层颜色。
    groundLine: "#0b0923", // 陆地顶部分割线颜色。
  },
  {
    id: 2, // 第二章 ID，用于章节选择和进度状态。
    title: "第二章", // 第二章显示标题。
    subtitle: "赤暮岩谷", // 第二章副标题，描述当前背景主题。
    sky: ["#2b1137", "#7d314f", "#d46a57"], // 天空渐变色，从上到下。
    star: "#ffe0c4", // 星点颜色。
    cloud: "#b85b72", // 云层颜色。
    farDune: "#dc8068", // 远景岩丘颜色。
    midDune: "#8c3f56", // 中景岩丘颜色。
    nearDune: "#382040", // 近景岩丘颜色。
    groundTop: "#211426", // 陆地上层颜色。
    groundBottom: "#5a3749", // 陆地下层颜色。
    groundLine: "#100a15", // 陆地顶部分割线颜色。
  },
  {
    id: 3, // 第三章 ID，用于章节选择和进度状态。
    title: "第三章", // 第三章显示标题。
    subtitle: "幽蓝冰原", // 第三章副标题，描述当前背景主题。
    sky: ["#08233f", "#155c8a", "#61aee7"], // 天空渐变色，从上到下。
    star: "#dff8ff", // 星点颜色。
    cloud: "#7cc7e8", // 云层颜色。
    farDune: "#9ddcff", // 远景冰丘颜色。
    midDune: "#438db5", // 中景冰丘颜色。
    nearDune: "#17395d", // 近景冰丘颜色。
    groundTop: "#0c263f", // 陆地上层颜色。
    groundBottom: "#2f6f8f", // 陆地下层颜色。
    groundLine: "#071625", // 陆地顶部分割线颜色。
  },
];

// 玩家永久基础属性。升级时会按 STAT_GROWTH 小幅成长。
const BASE_STATS = {
  attack: 1, // 攻击倍率，1 表示不额外增伤。
  maxHealth: PLAYER_HEALTH, // 初始生命上限，默认等于 PLAYER_HEALTH。
  moveSpeed: 1, // 瞄准手势灵敏度倍率，升级后滑动更灵敏。
};

// 每次选择技能时附带的属性成长；moveSpeed 影响瞄准滑动灵敏度。
const STAT_GROWTH = {
  attack: 0.08, // 每次升级增加的攻击倍率。
  maxHealth: 5, // 每次升级增加的生命上限，同时回复同等生命。
  moveSpeed: 0.03, // 每次升级增加的瞄准滑动灵敏度。
};

// 敌人池配置：score 为击杀得分，contactDamage 为近身触底/冲撞伤害。
const enemyConfig = {
  normal: {
    hp: 15, // 刀手生命值，和弓手保持一致。
    speed: 45, // 刀手地面移动速度，越大越快接近玩家。
    radius: 18, // 刀手视觉/命中体参考半径。
    score: 1, // 击杀刀手获得的分数。
    contactDamage: ENEMY_WEAPON_DAMAGE, // 刀手近身命中玩家造成的伤害。
    color: "#ffd05d", // 刀手 UI/特效代表色。
    label: "刀手", // 刀手中文名称，主要用于调试/后续 UI。
  },
  shield: {
    hp: 30, // 地面盾刀兵生命值。
    speed: 35, // 地面盾刀兵移动速度，略慢于普通刀手。
    radius: 20, // 地面盾刀兵视觉/命中体参考半径。
    score: 2, // 击杀地面盾刀兵获得的分数。
    contactDamage: ENEMY_WEAPON_DAMAGE, // 地面盾刀兵近身攻击伤害。
    color: "#caa06b", // 盾系敌人的代表色。
    label: "盾刀", // 地面盾刀兵中文名称。
  },
  shieldArcher: {
    hp: 24, // 空中盾弓兵生命值。
    speed: 64, // 空中盾弓兵上下移动速度。
    radius: 18, // 空中盾弓兵视觉/命中体参考半径。
    score: 3, // 击杀空中盾弓兵获得的分数。
    contactDamage: 0, // 远程单位不靠近玩家，近身伤害为 0。
    color: "#caa06b", // 盾弓兵代表色，和盾刀一致。
    label: "盾弓", // 空中盾弓兵中文名称。
  },
  archer: {
    hp: 15, // 空中弓手生命值。
    speed: 76, // 空中弓手上下移动速度。
    radius: 17, // 空中弓手视觉/命中体参考半径。
    score: 2, // 击杀空中弓手获得的分数。
    contactDamage: 0, // 弓手只远程射击，不造成近身伤害。
    color: "#e8b76d", // 弓手代表色。
    label: "弓手", // 空中弓手中文名称。
  },
  giant: {
    hp: 30, // 地面盔刀兵生命值。
    speed: 40, // 地面盔刀兵移动速度，偏慢。
    radius: 20, // 地面盔刀兵视觉/命中体参考半径。
    score: 2, // 击杀地面盔刀兵获得的分数。
    contactDamage: ENEMY_WEAPON_DAMAGE, // 盔刀兵近身攻击伤害。
    color: "#cfd6df", // 头盔系敌人的代表色。
    label: "盔刀", // 地面盔刀兵中文名称。
  },
  helmetArcher: {
    hp: 24, // 空中盔弓兵生命值。
    speed: 62, // 空中盔弓兵上下移动速度。
    radius: 18, // 空中盔弓兵视觉/命中体参考半径。
    score: 3, // 击杀空中盔弓兵获得的分数。
    contactDamage: 0, // 盔弓兵只远程射击，不造成近身伤害。
    color: "#cfd6df", // 盔弓兵代表色，和盔刀一致。
    label: "盔弓", // 空中盔弓兵中文名称。
  },
  mage: {
    hp: 8, // 法师生命值，为弓手血量的一半左右。
    speed: 42, // 法师上下移动速度。
    radius: 18, // 法师视觉/命中体参考半径。
    score: 3, // 击杀法师获得的分数。
    contactDamage: 0, // 法师只释放火球，不造成近身伤害。
    color: "#d87cff", // 法师代表色。
    label: "法师", // 法师中文名称。
  },
  flyer: {
    hp: 15, // 兼容旧类型的刀手生命值。
    speed: 55, // 兼容旧类型的刀手移动速度，略快。
    radius: 18, // 兼容旧类型的刀手视觉/命中体参考半径。
    score: 1, // 击杀兼容刀手获得的分数。
    contactDamage: ENEMY_WEAPON_DAMAGE, // 兼容刀手近身攻击伤害。
    color: "#ffd05d", // 兼容刀手代表色。
    label: "刀手", // 兼容旧 flyer 类型的中文名称。
  },
  boss: {
    hp: 300, // BOSS 生命值，会显示在右上角 BOSS 血条。
    speed: 18, // BOSS 移动速度，较慢但压迫感强。
    radius: 44, // BOSS 视觉/命中体参考半径。
    score: 20, // 击杀 BOSS 获得的分数。
    contactDamage: ENEMY_WEAPON_DAMAGE * 3, // BOSS 近身伤害，普通武器 3 倍。
    color: "#ff375d", // BOSS 代表色和血条颜色。
    label: "首领", // BOSS 中文名称。
  },
};

const clamp = (value, min, max) => {
  "worklet";
  return Math.max(min, Math.min(max, value));
};

const getChapterConfig = (chapter) =>
  CHAPTER_CONFIGS.find((item) => item.id === chapter) || CHAPTER_CONFIGS[0];

const getTunedGravityScale = (debugTuning) =>
  GRAVITY_SCALE * (debugTuning?.gravity ?? 1);

const getTunedPlayerArrowFriction = (debugTuning) =>
  PLAYER_ARROW_FRICTION_AIR * (debugTuning?.arrowFriction ?? 1);

const getProgressKey = (chapter, stage, wave) => `${chapter}-${stage}-${wave}`;

const getGlobalStageIndex = (chapter = 1, stage = 1) =>
  (Math.max(1, chapter) - 1) * STAGES_PER_CHAPTER + Math.max(1, stage);

const makeId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const getSkillLevel = (skills, key) => skills[key] || 0;

const scaleSkillCount = (value) =>
  Math.max(1, Math.ceil(value * SKILL_POWER_SCALE));

const FLYING_ENEMY_TYPES = ["archer", "shieldArcher", "helmetArcher", "mage"]; // 会站在空中平台并上下移动的敌人类型。
const RANGED_ENEMY_TYPES = [
  "archer", // 普通空中弓手，发射敌方箭矢。
  "shieldArcher", // 空中盾弓兵，身体有盾防御。
  "helmetArcher", // 空中盔弓兵，头部有头盔防御。
  "mage", // 空中法师，释放慢速高伤火球。
  "boss", // BOSS，远程释放火球并缓慢压进。
];
const BODY_SHIELD_TYPES = ["shield", "shieldArcher"]; // 拥有身体盾牌防御的敌人类型。
const HELMET_TYPES = ["giant", "helmetArcher"]; // 拥有头盔防御的敌人类型。
const SWORD_ENEMY_TYPES = ["normal", "flyer", "shield", "giant"]; // 绘制刀并进行地面近战的敌人类型。

const isFlyingEnemyType = (type) => FLYING_ENEMY_TYPES.includes(type);
const isRangedEnemyType = (type) => RANGED_ENEMY_TYPES.includes(type);
const hasBodyShield = (type) => BODY_SHIELD_TYPES.includes(type);
const hasHelmet = (type) => HELMET_TYPES.includes(type);
const hasSword = (type) => SWORD_ENEMY_TYPES.includes(type);

// 技能刷新权重：权重越高越容易出现在三选一。分裂箭刻意压到最低。
const SKILL_ROLL_WEIGHTS = {
  split: 1, // 分裂箭刷新权重，最低，避免太早滚雪球。
  pierce: 8, // 穿透箭刷新权重。
  crit: 9, // 暴击刷新权重，偏高，属于基础增伤。
  leech: 8, // 吸血刷新权重。
  explosive: 7, // 爆炸箭刷新权重。
  freeze: 7, // 冰冻箭刷新权重。
  lightning: 6, // 闪电连锁刷新权重。
  homing: 6, // 追踪箭刷新权重。
  speed: 8, // 疾速箭刷新权重，作为稳定射程成长技能。
  multishot: 1, // 多重齐发刷新权重，较低，避免弹幕过密。
  charge: 8, // 蓄力增伤刷新权重。
  shockwave: 6, // 冲击波刷新权重。
  boomerang: 5, // 回旋箭刷新权重，同时关系到墙边反弹。
};

const pickWeightedSkill = (candidates) => {
  const totalWeight = candidates.reduce(
    (sum, key) => sum + (SKILL_ROLL_WEIGHTS[key] || 1),
    0,
  );
  let roll = Math.random() * totalWeight;
  for (const key of candidates) {
    roll -= SKILL_ROLL_WEIGHTS[key] || 1;
    if (roll <= 0) return key;
  }
  return candidates[candidates.length - 1];
};

const pickSkillChoices = (skills) => {
  const candidates = ALL_SKILLS.filter(
    (key) => isTimedSkill(key) || getSkillLevel(skills, key) < MAX_SKILL_LEVEL,
  );
  const choices = [];

  while (choices.length < 3 && candidates.length > 0) {
    const picked = pickWeightedSkill(candidates);
    choices.push(picked);
    candidates.splice(candidates.indexOf(picked), 1);
  }

  return choices;
};

const getSplitAngleOffsets = (level) => {
  if (level <= 0) return [0];
  const arrowCount = Math.min(MAX_ARROWS, 1 + Math.min(level, MAX_SKILL_LEVEL));
  const center = (arrowCount - 1) / 2;
  return Array.from({ length: arrowCount }, (_, index) => (index - center) * 5);
};

const getEnemyDrawScale = (type) => {
  const typeScale = type === "boss" ? 1.45 : 1;
  return typeScale * CHARACTER_DRAW_SCALE;
};

const getEnemyHitbox = (config, type) => {
  const scale = getEnemyDrawScale(type);
  return {
    width: Math.max(20, (48 + config.radius * 0.6) * scale),
    height: Math.max(42, (76 + config.radius) * scale),
  };
};

const getEnemyHitZone = (enemy, arrow) => {
  const scale = getEnemyDrawScale(enemy.type);
  const relativeY = arrow.body.position.y - enemy.body.position.y;
  if (isFlyingEnemyType(enemy.type) && relativeY > 36 * scale) {
    return { zone: "platform", multiplier: 0, color: "#6a5bd6" };
  }
  if (relativeY < -16 * scale) {
    return { zone: "head", multiplier: 2, color: "#fff06a" };
  }
  if (relativeY > 16 * scale) {
    return { zone: "legs", multiplier: 0.5, color: "#9fb7cf" };
  }
  return { zone: "body", multiplier: 1, color: null };
};

const getWaveEnemyCount = (chapter, stage, wave) => {
  const globalStage = getGlobalStageIndex(chapter, stage);
  return Math.min(
    MAX_WAVE_ENEMY_COUNT,
    BASE_ENEMY_COUNT +
      (wave - 1) * ENEMY_COUNT_GROWTH_PER_WAVE +
      Math.floor((globalStage - 1) * 0.35),
  );
};

const getAirProjectileAccuracyScale = (wave) =>
  Math.min(
    AIR_PROJECTILE_ACCURACY_MAX,
    1 + (Math.max(1, wave) - 1) * AIR_PROJECTILE_ACCURACY_GROWTH_PER_WAVE,
  );

const createShuffledAirSpawnSlots = () => {
  const slots = Array.from(
    { length: AIR_SPAWN_COLUMNS * AIR_SPAWN_ROWS },
    (_, index) => index,
  );
  for (let index = slots.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const temp = slots[index];
    slots[index] = slots[swapIndex];
    slots[swapIndex] = temp;
  }
  return slots;
};

const createShuffledIndices = (count) => {
  const indices = Array.from({ length: count }, (_, index) => index);
  for (let index = indices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    const temp = indices[index];
    indices[index] = indices[swapIndex];
    indices[swapIndex] = temp;
  }
  return indices;
};

const getAirEnemyQuota = (count, isBossWave = false) => {
  if (count <= 0) return 0;
  const cap = isBossWave
    ? MAX_BOSS_SUPPORT_AIR_ENEMIES
    : MAX_AIR_ENEMIES_PER_WAVE;
  return Math.min(cap, count, Math.max(1, Math.floor(count * AIR_ENEMY_RATIO)));
};

const pickPoolType = (pool, index, wave) =>
  pool[(index + wave + Math.floor(Math.random() * pool.length)) % pool.length];

const buildWaveEnemyTypes = (count, pool, wave, isBossWave = false) => {
  const airPool = pool.filter((type) => isFlyingEnemyType(type));
  const groundPool = pool.filter((type) => !isFlyingEnemyType(type));
  if (airPool.length === 0 || groundPool.length === 0) {
    const fallbackPool = pool.length > 0 ? pool : ["normal"];
    return Array.from({ length: count }, (_, index) =>
      pickPoolType(fallbackPool, index, wave),
    );
  }

  const airQuota = getAirEnemyQuota(count, isBossWave);
  const airIndices = new Set(createShuffledIndices(count).slice(0, airQuota));
  return Array.from({ length: count }, (_, index) =>
    airIndices.has(index)
      ? pickPoolType(airPool, index, wave)
      : pickPoolType(groundPool, index, wave),
  );
};

// 箭矢颜色映射：命中特效和飞行拖尾共用这里，方便调视觉。
const EFFECT_COLORS = {
  normal: "#f8f8f8", // 普通箭颜色。
  split: "#5ed7ff", // 分裂箭颜色。
  explosive: "#ff4b3f", // 爆炸箭颜色。
  freeze: "#9eeeff", // 冰冻箭颜色。
  lightning: "#fff06a", // 闪电箭颜色。
  homing: "#b9ff7a", // 追踪箭颜色。
  boomerang: "#f7a7ff", // 回旋箭颜色。
  fireball: "#ff8d37", // 敌方法师/BOSS 火球颜色。
};

// 章节/关卡难度分层：敌人会随全局关卡递增，后续章节继承前一章节的强度。
const getDifficulty = (chapter = 1, stage = 1, wave = 1) => {
  const globalStage = getGlobalStageIndex(chapter, stage);
  const hpScale = 1 + (globalStage - 1) * 0.13 + (wave - 1) * 0.06;
  const speedScale = 1 + (globalStage - 1) * 0.04 + (wave - 1) * 0.014;
  const damageScale = 1 + (globalStage - 1) * 0.055 + (wave - 1) * 0.018;

  if (globalStage >= 45) {
    return {
      name: "地狱",
      color: "#ff375d",
      hpScale,
      speedScale,
      damageScale,
      globalStage,
    };
  }
  if (globalStage >= 25) {
    return {
      name: "困难",
      color: "#ffb13b",
      hpScale,
      speedScale,
      damageScale,
      globalStage,
    };
  }
  if (globalStage >= 9) {
    return {
      name: "普通",
      color: "#8dfcff",
      hpScale,
      speedScale,
      damageScale,
      globalStage,
    };
  }
  return {
    name: "简单",
    color: "#80e66f",
    hpScale,
    speedScale,
    damageScale,
    globalStage,
  };
};

const getHealthColor = (health, maxHealth) => {
  const percent = maxHealth > 0 ? health / maxHealth : 0;
  if (percent > 0.6) return "#35e06d";
  if (percent > 0.3) return "#ffd447";
  return "#ff375d";
};

const getArrowEffect = (skills, isSplitArrow = false) => {
  if (getSkillLevel(skills, "lightning") > 0) return "lightning";
  if (getSkillLevel(skills, "freeze") > 0) return "freeze";
  if (getSkillLevel(skills, "explosive") > 0) return "explosive";
  if (getSkillLevel(skills, "homing") > 0) return "homing";
  if (isSplitArrow) return "split";
  return "normal";
};

const getActiveSkillEntries = (skills, timedSkills) => {
  const entries = ALL_SKILLS.filter(
    (key) => !isTimedSkill(key) && getSkillLevel(skills, key) > 0,
  ).map((key) => ({
    key,
    level: getSkillLevel(skills, key),
  }));
  const multishotMs = Math.max(
    0,
    (timedSkills?.multishotUntil || 0) - Date.now(),
  );
  if (multishotMs > 0) {
    entries.push({
      key: "multishot",
      level: 0,
      secondsLeft: Math.ceil(multishotMs / 1000),
    });
  }
  return entries;
};

// Zustand 只保存全局游戏状态；高频物理实体放在 refs 中，避免每帧写全局 store。
const useArcherStore = create((set) => ({
  health: PLAYER_HEALTH,
  maxHealth: PLAYER_HEALTH,
  level: 1,
  paused: false,
  stats: { ...BASE_STATS },
  score: 0,
  chapter: null,
  stage: 1,
  wave: 1,
  kills: 0,
  gameOver: false,
  pausedForSkill: false,
  skillChoices: [],
  skills: { ...EMPTY_SKILLS },
  timedSkills: { ...EMPTY_TIMED_SKILLS },
  reset: () =>
    set({
      health: PLAYER_HEALTH,
      maxHealth: PLAYER_HEALTH,
      level: 1,
      paused: false,
      stats: { ...BASE_STATS },
      score: 0,
      chapter: null,
      stage: 1,
      wave: 1,
      kills: 0,
      gameOver: false,
      pausedForSkill: false,
      skillChoices: [],
      skills: { ...EMPTY_SKILLS },
      timedSkills: { ...EMPTY_TIMED_SKILLS },
    }),
  startChapter: (chapter, stage = 1) =>
    set({
      health: PLAYER_HEALTH,
      maxHealth: PLAYER_HEALTH,
      level: 1,
      paused: false,
      stats: { ...BASE_STATS },
      score: 0,
      chapter,
      stage,
      wave: 1,
      kills: 0,
      gameOver: false,
      pausedForSkill: false,
      skillChoices: [],
      skills: { ...EMPTY_SKILLS },
      timedSkills: { ...EMPTY_TIMED_SKILLS },
    }),
  setProgress: (chapter, stage, wave) => set({ chapter, stage, wave }),
  damagePlayer: (amount) =>
    set((state) => {
      const nextHealth = Math.max(0, state.health - amount);
      return {
        health: nextHealth,
        gameOver: nextHealth <= 0,
        pausedForSkill: nextHealth <= 0 ? false : state.pausedForSkill,
      };
    }),
  healPlayer: (amount) =>
    set((state) => ({
      health: Math.min(state.maxHealth, state.health + amount),
    })),
  togglePause: () =>
    set((state) => ({
      paused: !state.paused,
    })),
  setPaused: (paused) => set({ paused }),
  prepareLevelReward: () =>
    set((state) => {
      const skillChoices = pickSkillChoices(state.skills);
      if (state.gameOver || skillChoices.length === 0) {
        return {
          pausedForSkill: false,
          skillChoices: [],
        };
      }

      return {
        pausedForSkill: true,
        skillChoices,
      };
    }),
  registerKill: (points) =>
    set((state) => {
      const nextKills = state.kills + 1;
      return {
        kills: nextKills,
        score: state.score + points,
      };
    }),
  grantSkill: (skill) =>
    set((state) => {
      const nextMaxHealth = state.maxHealth + STAT_GROWTH.maxHealth;
      const isStageClear = state.wave >= WAVES_PER_STAGE;
      const nextStats = {
        attack: state.stats.attack + STAT_GROWTH.attack,
        maxHealth: nextMaxHealth,
        moveSpeed: state.stats.moveSpeed + STAT_GROWTH.moveSpeed,
      };
      const hasNextStage =
        !isStageClear ||
        state.stage < STAGES_PER_CHAPTER ||
        state.chapter < CHAPTER_COUNT;
      const nextChapter =
        isStageClear && state.stage >= STAGES_PER_CHAPTER
          ? state.chapter + 1
          : state.chapter;
      const nextStage = isStageClear
        ? state.stage >= STAGES_PER_CHAPTER
          ? 1
          : state.stage + 1
        : state.stage;
      const nextWave = isStageClear ? 1 : state.wave + 1;
      const nextSkills = isTimedSkill(skill)
        ? state.skills
        : {
            ...state.skills,
            [skill]: Math.min(
              MAX_SKILL_LEVEL,
              getSkillLevel(state.skills, skill) + 1,
            ),
          };
      const nextTimedSkills = {
        ...state.timedSkills,
        ...(skill === "multishot"
          ? { multishotUntil: Date.now() + MULTISHOT_DURATION_MS }
          : {}),
      };

      return {
        level: state.level + 1,
        maxHealth: nextMaxHealth,
        health: Math.min(nextMaxHealth, state.health + STAT_GROWTH.maxHealth),
        stats: nextStats,
        skills: nextSkills,
        timedSkills: nextTimedSkills,
        pausedForSkill: false,
        skillChoices: [],
        chapter: hasNextStage ? nextChapter : state.chapter,
        stage: hasNextStage ? nextStage : state.stage,
        wave: hasNextStage ? nextWave : state.wave,
        gameOver: hasNextStage ? state.gameOver : true,
      };
    }),
}));

function createSmallFont() {
  if (Platform.OS === "web") return null;
  try {
    return matchFont({
      fontFamily: Platform.select({
        ios: "Helvetica",
        android: "sans-serif",
        default: "Arial",
      }),
      fontSize: 11,
      fontWeight: "500",
    });
  } catch {
    return null;
  }
}

const smallFont = createSmallFont();

function velocityFromAim(angleDeg, power, speedMultiplier = 1) {
  const radians = (angleDeg * Math.PI) / 180;
  const speed = (power / ARROW_SPEED_DIVISOR) * speedMultiplier;
  return {
    x: Math.cos(radians) * speed,
    y: -Math.sin(radians) * speed,
  };
}

function makeTrajectoryPath(
  width,
  height,
  angle,
  power,
  canWallBounce,
  debugTuning,
) {
  // 轨迹预测使用 Matter 的同单位近似：速度按每帧位移、重力按 delta²、空气阻力按 frictionAir。
  const path = Skia.Path.Make();
  const player = getPlayerShotPoint(width, height);
  const velocity = velocityFromAim(
    angle,
    power,
    debugTuning?.playerArrowSpeed ?? 1,
  );
  let x = player.x;
  let y = player.y;
  let vx = velocity.x;
  let vy = velocity.y;
  const friction = 1 - getTunedPlayerArrowFriction(debugTuning);
  const gravityStep =
    getTunedGravityScale(debugTuning) *
    MATTER_BASE_DELTA_MS *
    MATTER_BASE_DELTA_MS;
  path.moveTo(x, y);

  for (let step = 1; step <= TRAJECTORY_PREVIEW_STEPS; step += 1) {
    vx *= friction;
    vy = vy * friction + gravityStep;
    x += vx;
    y += vy;

    if (x <= 8 || x >= width - 8) {
      if (!canWallBounce) break;
      vx *= -WALL_RESTITUTION;
      x = clamp(x, 8, width - 8);
    }

    if (y < 18 || y > height - 28) break;
    path.lineTo(x, y);
  }

  return path;
}

function getPlayerPoint(width, height) {
  return {
    x: Math.max(78, width * 0.1),
    y: height - 38,
  };
}

function getPlayerShotPoint(width, height) {
  const playerPoint = getPlayerPoint(width, height);
  return {
    x: playerPoint.x + 24 * CHARACTER_DRAW_SCALE,
    y: playerPoint.y - 42 * CHARACTER_DRAW_SCALE,
  };
}

function getPlayerTargetPoint(width, height) {
  const playerPoint = getPlayerPoint(width, height);
  return {
    x: playerPoint.x,
    y: playerPoint.y - 42 * CHARACTER_DRAW_SCALE,
  };
}

function isArrowBody(body) {
  return body.label === "player-arrow" || body.label === "enemy-arrow";
}

function isWallBody(body) {
  return body.label === "wall-left" || body.label === "wall-right";
}

function isEnemyBody(body) {
  return body.label === "enemy";
}

function makeDunePath(width, height, baseline, amplitude, offset = 0) {
  const path = Skia.Path.Make();
  path.moveTo(0, height);
  path.lineTo(0, baseline);
  path.cubicTo(
    width * 0.14,
    baseline - amplitude * 0.8 + offset,
    width * 0.22,
    baseline + amplitude * 0.65,
    width * 0.36,
    baseline - amplitude * 0.45,
  );
  path.cubicTo(
    width * 0.5,
    baseline - amplitude * 1.15,
    width * 0.55,
    baseline + amplitude * 0.75,
    width * 0.7,
    baseline - amplitude * 0.2,
  );
  path.cubicTo(
    width * 0.84,
    baseline - amplitude * 0.95,
    width * 0.9,
    baseline + amplitude * 0.7,
    width,
    baseline - amplitude * 0.35 + offset,
  );
  path.lineTo(width, height);
  path.close();
  return path;
}

function makeCloudPath(x, y, scale) {
  const path = Skia.Path.Make();
  path.moveTo(x - 52 * scale, y + 13 * scale);
  path.cubicTo(
    x - 32 * scale,
    y + 8 * scale,
    x - 30 * scale,
    y - 16 * scale,
    x - 9 * scale,
    y - 12 * scale,
  );
  path.cubicTo(
    x + 0 * scale,
    y - 35 * scale,
    x + 39 * scale,
    y - 26 * scale,
    x + 40 * scale,
    y - 3 * scale,
  );
  path.cubicTo(
    x + 59 * scale,
    y - 2 * scale,
    x + 66 * scale,
    y + 11 * scale,
    x + 86 * scale,
    y + 13 * scale,
  );
  path.lineTo(x - 52 * scale, y + 13 * scale);
  path.close();
  return path;
}

function DesertBackground({ width, height, chapter, advanceOffset = 0 }) {
  const chapterConfig = getChapterConfig(chapter);
  const wrapX = useCallback(
    (x, shift) => (((x - shift) % width) + width) % width,
    [width],
  );
  const farDunes = useMemo(
    () => makeDunePath(width, height, height * 0.66, height * 0.08, -8),
    [height, width],
  );
  const midDunes = useMemo(
    () => makeDunePath(width, height, height * 0.74, height * 0.13, 12),
    [height, width],
  );
  const nearDunes = useMemo(
    () => makeDunePath(width, height, height * 0.82, height * 0.17, -4),
    [height, width],
  );
  const cloudPoints = useMemo(
    () => [
      { x: width * 0.08, y: height * 0.28, scale: 0.72 },
      { x: width * 0.38, y: height * 0.42, scale: 0.86 },
      { x: width * 0.68, y: height * 0.2, scale: 0.64 },
      { x: width * 0.92, y: height * 0.36, scale: 0.78 },
    ],
    [height, width],
  );
  const stars = useMemo(
    () =>
      [
        [0.04, 0.1],
        [0.14, 0.22],
        [0.24, 0.12],
        [0.36, 0.26],
        [0.48, 0.1],
        [0.58, 0.29],
        [0.72, 0.18],
        [0.84, 0.31],
        [0.94, 0.15],
      ].map(([x, y], index) => ({ id: index, x: x * width, y: y * height })),
    [height, width],
  );
  const starShift = (advanceOffset * 0.12) % width;
  const cloudShift = (advanceOffset * 0.28) % width;
  const farShift = (advanceOffset * 0.42) % width;
  const midShift = (advanceOffset * 0.68) % width;
  const nearShift = advanceOffset % width;

  return (
    <Group>
      <Rect x={0} y={0} width={width} height={height}>
        <LinearGradient
          start={vec(width * 0.5, 0)}
          end={vec(width * 0.5, height)}
          colors={chapterConfig.sky}
        />
      </Rect>
      {stars.map((star) => (
        <Circle
          key={star.id}
          cx={wrapX(star.x, starShift)}
          cy={star.y}
          r={1.4}
          color={chapterConfig.star}
          opacity={0.75}
        />
      ))}
      {cloudPoints.map((cloud, index) => (
        <Path
          key={index}
          path={makeCloudPath(wrapX(cloud.x, cloudShift), cloud.y, cloud.scale)}
          color={chapterConfig.cloud}
          opacity={0.45}
        />
      ))}
      {[0, width].map((repeatOffset) => (
        <Group
          key={`far-${repeatOffset}`}
          transform={[{ translateX: repeatOffset - farShift }]}
        >
          <Path path={farDunes} color={chapterConfig.farDune} opacity={0.72} />
        </Group>
      ))}
      {[0, width].map((repeatOffset) => (
        <Group
          key={`mid-${repeatOffset}`}
          transform={[{ translateX: repeatOffset - midShift }]}
        >
          <Path path={midDunes} color={chapterConfig.midDune} opacity={0.84} />
        </Group>
      ))}
      {[0, width].map((repeatOffset) => (
        <Group
          key={`near-${repeatOffset}`}
          transform={[{ translateX: repeatOffset - nearShift }]}
        >
          <Path
            path={nearDunes}
            color={chapterConfig.nearDune}
            opacity={0.95}
          />
          <Rect
            x={0}
            y={height - 48}
            width={width}
            height={20}
            color={chapterConfig.groundTop}
          />
          <Rect
            x={0}
            y={height - 28}
            width={width}
            height={28}
            color={chapterConfig.groundBottom}
          />
          <Line
            p1={vec(0, height - 44)}
            p2={vec(width, height - 44)}
            color={chapterConfig.groundLine}
            strokeWidth={6}
          />
        </Group>
      ))}
    </Group>
  );
}

function StickmanArcherScene({
  width,
  height,
  health,
  maxHealth,
  angle,
  power,
  isAiming,
  canWallBounce,
  snapshot,
  chapter,
  debugTuning,
  advanceOffset,
  playerWalkOffset,
}) {
  const playerPoint = getPlayerPoint(width, height);
  const bossEnemy = snapshot.enemies.find((enemy) => enemy.type === "boss");
  const bossHealthPercent = bossEnemy
    ? Math.max(0, Math.min(1, bossEnemy.hp / bossEnemy.maxHp))
    : 0;
  const bossBarWidth = Math.min(440, Math.max(220, width - 92));
  const bossBarX = (width - bossBarWidth) * 0.5;
  const trajectoryPath = useMemo(
    () =>
      makeTrajectoryPath(
        width,
        height,
        angle,
        power,
        canWallBounce,
        debugTuning,
      ),
    [angle, canWallBounce, debugTuning, height, power, width],
  );
  const healthPercent = Math.max(0, Math.min(1, health / maxHealth));
  const aimStroke = 1.4 + ((power - MIN_POWER) / (MAX_POWER - MIN_POWER)) * 2.8;

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <DesertBackground
        width={width}
        height={height}
        chapter={chapter}
        advanceOffset={advanceOffset}
      />

      <RoundedRect
        x={16}
        y={24}
        width={HEALTH_BAR_WIDTH}
        height={HEALTH_BAR_HEIGHT}
        r={6}
        color="#2a1010"
      />
      <RoundedRect
        x={16}
        y={24}
        width={HEALTH_BAR_WIDTH * healthPercent}
        height={HEALTH_BAR_HEIGHT}
        r={6}
      >
        <LinearGradient
          start={vec(16, 24)}
          end={vec(16 + HEALTH_BAR_WIDTH, 24)}
          colors={[getHealthColor(health, maxHealth), "#ffd447", "#35e06d"]}
        />
      </RoundedRect>
      {bossEnemy && (
        <Group>
          <RoundedRect
            x={bossBarX}
            y={24}
            width={bossBarWidth}
            height={16}
            r={8}
            color="#2a0e20"
          />
          <RoundedRect
            x={bossBarX}
            y={24}
            width={bossBarWidth * bossHealthPercent}
            height={16}
            r={8}
            color="#ff375d"
          />
        </Group>
      )}

      {isAiming && (
        <Path
          path={trajectoryPath}
          color="#ffffff"
          style="stroke"
          strokeWidth={aimStroke}
        >
          <DashPathEffect intervals={[8, 8]} />
        </Path>
      )}

      {snapshot.sparks.map((spark) => (
        <Spark key={spark.id} spark={spark} />
      ))}

      {snapshot.enemies.map((enemy) => (
        <Enemy key={enemy.id} enemy={enemy} />
      ))}

      {snapshot.arrows.map((arrow) => (
        <Arrow key={arrow.id} arrow={arrow} />
      ))}

      <PlayerStickman
        x={playerPoint.x + playerWalkOffset}
        y={playerPoint.y}
        angle={angle}
      />
    </Canvas>
  );
}

function GameHud({
  health,
  maxHealth,
  level,
  score,
  chapter,
  stage,
  wave,
  difficulty,
  activeSkills,
  snapshot,
}) {
  const bossEnemy = snapshot.enemies.find((enemy) => enemy.type === "boss");
  const remainingEnemies = snapshot.remainingEnemies ?? snapshot.enemies.length;

  return (
    <View pointerEvents="none" style={styles.hudLayer}>
      <View style={styles.hudLeft}>
        <Text style={styles.hudPrimary}>
          等级 {level} 生命 {Math.round(health)}/{maxHealth}
        </Text>
        {activeSkills.length > 0 && (
          <View style={styles.skillChipRow}>
            {activeSkills.slice(0, 9).map((skill) => (
              <View key={skill.key} style={styles.skillChip}>
                <Text style={styles.skillChipText}>
                  {SKILL_SHORT[skill.key]}
                  {skill.secondsLeft
                    ? `${skill.secondsLeft}秒`
                    : skill.level > 1
                      ? skill.level
                      : ""}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.hudRight}>
        <Text style={styles.hudPrimary}>分数 {score}</Text>
        <Text style={[styles.hudSecondary, { color: difficulty.color }]}>
          第 {chapter} 章 第 {stage} 关
        </Text>
        <Text style={[styles.hudSecondary, { color: difficulty.color }]}>
          第 {wave}/{WAVES_PER_STAGE} 波
        </Text>
        <Text style={styles.hudSecondary}>剩余 {remainingEnemies}</Text>
      </View>

      {bossEnemy && (
        <Text style={styles.bossHudText}>
          首领血量 {Math.ceil(bossEnemy.hp)}/{bossEnemy.maxHp}
        </Text>
      )}
    </View>
  );
}

function PlayerStickman({ x, y, angle }) {
  const s = CHARACTER_DRAW_SCALE;
  const bow = Skia.Path.Make();
  const radians = (angle * Math.PI) / 180;
  const handX = x + 18 * s;
  const handY = y - 37 * s;
  const aimX = handX + Math.cos(radians) * 34 * s;
  const aimY = handY - Math.sin(radians) * 34 * s;

  bow.moveTo(x + 28 * s, y - 67 * s);
  bow.quadTo(x + 50 * s, y - 43 * s, x + 26 * s, y - 17 * s);

  return (
    <Group>
      <Circle cx={x} cy={y - 74 * s} r={12 * s} color="#eeeeee" />
      <Line
        p1={vec(x, y - 62 * s)}
        p2={vec(x, y - 28 * s)}
        color="#eeeeee"
        strokeWidth={Math.max(2, 5 * s)}
      />
      <Line
        p1={vec(x, y - 50 * s)}
        p2={vec(handX, handY)}
        color="#eeeeee"
        strokeWidth={Math.max(2, 4 * s)}
      />
      <Line
        p1={vec(x, y - 49 * s)}
        p2={vec(x - 19 * s, y - 37 * s)}
        color="#d8d8d8"
        strokeWidth={Math.max(2, 4 * s)}
      />
      <Line
        p1={vec(x, y - 28 * s)}
        p2={vec(x - 18 * s, y - 4 * s)}
        color="#eeeeee"
        strokeWidth={Math.max(2, 5 * s)}
      />
      <Line
        p1={vec(x, y - 28 * s)}
        p2={vec(x + 18 * s, y - 4 * s)}
        color="#eeeeee"
        strokeWidth={Math.max(2, 5 * s)}
      />
      <Path
        path={bow}
        color="#d7a45e"
        style="stroke"
        strokeWidth={Math.max(2, 4 * s)}
      />
      <Line
        p1={vec(x + 28 * s, y - 67 * s)}
        p2={vec(x + 26 * s, y - 17 * s)}
        color="#f4eadc"
        strokeWidth={1.5}
      />
      <Line
        p1={vec(handX, handY)}
        p2={vec(aimX, aimY)}
        color="#ffffff"
        strokeWidth={2}
      />
    </Group>
  );
}

function Enemy({ enemy }) {
  const config = enemyConfig[enemy.type];
  const x = enemy.x;
  const y = enemy.y;
  const scale = getEnemyDrawScale(enemy.type);
  const isFlying = isFlyingEnemyType(enemy.type);
  const drawColor = enemy.flashing
    ? "#ffffff"
    : enemy.frozen
      ? "#9eeeff"
      : "#05030a";

  return (
    <Group>
      {isFlying && <SkyPlatform x={x} y={y} scale={scale} />}
      <Circle
        cx={x}
        cy={y - 26 * scale}
        r={config.radius * 0.55 * scale}
        color={drawColor}
      />
      <Line
        p1={vec(x, y - 16 * scale)}
        p2={vec(x, y + 16 * scale)}
        color={drawColor}
        strokeWidth={4 * scale}
      />
      <Line
        p1={vec(x, y - 5 * scale)}
        p2={vec(x - 17 * scale, y + 7 * scale)}
        color={drawColor}
        strokeWidth={4 * scale}
      />
      <Line
        p1={vec(x, y - 5 * scale)}
        p2={vec(x + 17 * scale, y + 7 * scale)}
        color={drawColor}
        strokeWidth={4 * scale}
      />
      <Line
        p1={vec(x, y + 16 * scale)}
        p2={vec(x - 14 * scale, y + 38 * scale)}
        color={drawColor}
        strokeWidth={4 * scale}
      />
      <Line
        p1={vec(x, y + 16 * scale)}
        p2={vec(x + 14 * scale, y + 38 * scale)}
        color={drawColor}
        strokeWidth={4 * scale}
      />
      {hasBodyShield(enemy.type) && enemy.shieldHp > 0 && (
        <Shield x={x} y={y} hp={enemy.shieldHp} scale={scale} />
      )}
      {hasHelmet(enemy.type) && enemy.helmetHp > 0 && (
        <Helmet x={x} y={y} hp={enemy.helmetHp} scale={scale} />
      )}
      {hasSword(enemy.type) && <EnemySword x={x} y={y} scale={scale} />}
      {isRangedEnemyType(enemy.type) &&
        enemy.type !== "mage" &&
        enemy.type !== "boss" && <EnemyBow x={x} y={y} scale={scale} />}
      {enemy.type === "mage" && <MageStaff x={x} y={y} scale={scale} />}
      {enemy.type === "boss" && <BossMark x={x} y={y} scale={scale} />}
    </Group>
  );
}

function Shield({ x, y, hp, scale }) {
  const shield = Skia.Path.Make();
  const shieldX = x - 22 * scale;
  shield.moveTo(shieldX - 14 * scale, y - 12 * scale);
  shield.quadTo(shieldX, y - 23 * scale, shieldX + 14 * scale, y - 12 * scale);
  shield.lineTo(shieldX + 11 * scale, y + 17 * scale);
  shield.quadTo(shieldX, y + 29 * scale, shieldX - 11 * scale, y + 17 * scale);
  shield.close();
  const shieldColor = hp === 1 ? "#8e99a7" : "#b8c2cf";
  return (
    <Group>
      <Path path={shield} color={shieldColor} />
      <Path
        path={shield}
        color="#eff6ff"
        style="stroke"
        strokeWidth={Math.max(1, 2 * scale)}
      />
      <Line
        p1={vec(shieldX, y - 18 * scale)}
        p2={vec(shieldX, y + 24 * scale)}
        color="#7d8792"
        strokeWidth={Math.max(1, 2 * scale)}
      />
      {smallFont && (
        <SkiaText
          x={shieldX - 4 * scale}
          y={y + 6 * scale}
          text={`${hp}`}
          color="#17202b"
          font={smallFont}
        />
      )}
    </Group>
  );
}

function Helmet({ x, y, hp, scale }) {
  const helmet = Skia.Path.Make();
  helmet.moveTo(x - 13 * scale, y - 30 * scale);
  helmet.quadTo(x, y - 45 * scale, x + 13 * scale, y - 30 * scale);
  helmet.lineTo(x + 11 * scale, y - 22 * scale);
  helmet.lineTo(x - 11 * scale, y - 22 * scale);
  helmet.close();
  return (
    <Group>
      <Path path={helmet} color={hp === 1 ? "#89919c" : "#d5dce4"} />
      <Path
        path={helmet}
        color="#f8fbff"
        style="stroke"
        strokeWidth={Math.max(1, 2 * scale)}
      />
      {smallFont && (
        <SkiaText
          x={x - 4 * scale}
          y={y - 25 * scale}
          text={`${hp}`}
          color="#1b1f27"
          font={smallFont}
        />
      )}
    </Group>
  );
}

function EnemySword({ x, y, scale }) {
  return (
    <Group>
      <Line
        p1={vec(x + 17 * scale, y - 4 * scale)}
        p2={vec(x + 42 * scale, y - 29 * scale)}
        color="#f0d7a7"
        strokeWidth={Math.max(1.5, 3 * scale)}
      />
      <Line
        p1={vec(x + 15 * scale, y - 1 * scale)}
        p2={vec(x + 24 * scale, y + 6 * scale)}
        color="#b26b35"
        strokeWidth={Math.max(1.5, 4 * scale)}
      />
      <Line
        p1={vec(x + 30 * scale, y - 17 * scale)}
        p2={vec(x + 39 * scale, y - 26 * scale)}
        color="#ffffff"
        strokeWidth={1}
        opacity={0.7}
      />
    </Group>
  );
}

function EnemyBow({ x, y, scale }) {
  const bow = Skia.Path.Make();
  bow.moveTo(x + 26 * scale, y - 23 * scale);
  bow.quadTo(x + 44 * scale, y + 2 * scale, x + 24 * scale, y + 27 * scale);
  return (
    <Group>
      <Path
        path={bow}
        color="#e8b76d"
        style="stroke"
        strokeWidth={Math.max(1.5, 3 * scale)}
      />
      <Line
        p1={vec(x + 26 * scale, y - 23 * scale)}
        p2={vec(x + 24 * scale, y + 27 * scale)}
        color="#fff3df"
        strokeWidth={1}
      />
    </Group>
  );
}

function SkyPlatform({ x, y, scale }) {
  return (
    <Group>
      <Rect
        x={x - 35 * scale}
        y={y + 40 * scale}
        width={70 * scale}
        height={9 * scale}
        color="#08060d"
      />
      <Line
        p1={vec(x - 35 * scale, y + 49 * scale)}
        p2={vec(x + 35 * scale, y + 49 * scale)}
        color="#31256a"
        strokeWidth={Math.max(1, 2 * scale)}
      />
    </Group>
  );
}

function MageStaff({ x, y, scale }) {
  return (
    <Group>
      <Line
        p1={vec(x + 24 * scale, y - 24 * scale)}
        p2={vec(x + 16 * scale, y + 28 * scale)}
        color="#ead8ff"
        strokeWidth={Math.max(1.5, 3 * scale)}
      />
      <Circle
        cx={x + 25 * scale}
        cy={y - 26 * scale}
        r={6 * scale}
        color="#d87cff"
      />
      <Circle
        cx={x + 25 * scale}
        cy={y - 26 * scale}
        r={10 * scale}
        color="#7d37ff"
        style="stroke"
        strokeWidth={1.5}
      />
    </Group>
  );
}

function BossMark({ x, y, scale }) {
  return (
    <Group>
      <Line
        p1={vec(x - 18 * scale, y - 50 * scale)}
        p2={vec(x, y - 66 * scale)}
        color="#ffd447"
        strokeWidth={Math.max(2, 4 * scale)}
      />
      <Line
        p1={vec(x, y - 66 * scale)}
        p2={vec(x + 18 * scale, y - 50 * scale)}
        color="#ffd447"
        strokeWidth={Math.max(2, 4 * scale)}
      />
      <Circle cx={x} cy={y - 66 * scale} r={5 * scale} color="#ffd447" />
    </Group>
  );
}

function Arrow({ arrow }) {
  if (arrow.kind === "fireball") {
    return (
      <Group opacity={arrow.dead ? 0.45 : 1}>
        <Circle cx={arrow.x} cy={arrow.y} r={12} color="#ff8d37" />
        <Circle cx={arrow.x - 3} cy={arrow.y - 3} r={5} color="#ffd447" />
      </Group>
    );
  }

  const angle = Math.atan2(arrow.vy, arrow.vx);
  const tipX = arrow.x + Math.cos(angle) * ARROW_LENGTH * 0.5;
  const tipY = arrow.y + Math.sin(angle) * ARROW_LENGTH * 0.5;
  const tailX = arrow.x - Math.cos(angle) * ARROW_LENGTH * 0.5;
  const tailY = arrow.y - Math.sin(angle) * ARROW_LENGTH * 0.5;
  const leftWing = angle + Math.PI * 0.82;
  const rightWing = angle - Math.PI * 0.82;
  const color =
    arrow.color ||
    (arrow.owner === "player"
      ? arrow.bounced
        ? "#8dfcff"
        : "#f8f8f8"
      : "#ffb45a");

  return (
    <Group opacity={arrow.dead ? 0.45 : 1}>
      {arrow.effect !== "normal" && (
        <Line
          p1={vec(tailX - Math.cos(angle) * 10, tailY - Math.sin(angle) * 10)}
          p2={vec(tailX, tailY)}
          color={color}
          strokeWidth={5}
          opacity={0.28}
        />
      )}
      <Line
        p1={vec(tailX, tailY)}
        p2={vec(tipX, tipY)}
        color={color}
        strokeWidth={3}
      />
      <Line
        p1={vec(tipX, tipY)}
        p2={vec(tipX + Math.cos(leftWing) * 8, tipY + Math.sin(leftWing) * 8)}
        color={color}
        strokeWidth={2}
      />
      <Line
        p1={vec(tipX, tipY)}
        p2={vec(tipX + Math.cos(rightWing) * 8, tipY + Math.sin(rightWing) * 8)}
        color={color}
        strokeWidth={2}
      />
    </Group>
  );
}

function Spark({ spark }) {
  const now = Date.now();
  const progress = Math.max(
    0,
    Math.min(1, (now - spark.createdAt) / spark.duration),
  );
  const radius = 6 + progress * 22;
  const x = spark.x + (spark.vx || 0) * progress;
  const y = spark.y + (spark.vy || 0) * progress;

  if (spark.kind === "line") {
    return (
      <Group opacity={1 - progress}>
        <Line
          p1={vec(x, y)}
          p2={vec(x + (spark.vx || 12) * 0.35, y + (spark.vy || 12) * 0.35)}
          color={spark.color}
          strokeWidth={2}
        />
      </Group>
    );
  }

  return (
    <Group opacity={1 - progress}>
      <Circle
        cx={x}
        cy={y}
        r={radius}
        color={spark.color}
        style="stroke"
        strokeWidth={2}
      />
      <Circle cx={x} cy={y} r={3} color={spark.color} />
    </Group>
  );
}

export default function StickmanArcherGame() {
  const { width, height } = useWindowDimensions();
  const isPortrait = height > width;
  const health = useArcherStore((state) => state.health);
  const maxHealth = useArcherStore((state) => state.maxHealth);
  const level = useArcherStore((state) => state.level);
  const score = useArcherStore((state) => state.score);
  const chapter = useArcherStore((state) => state.chapter);
  const stage = useArcherStore((state) => state.stage);
  const wave = useArcherStore((state) => state.wave);
  const gameOver = useArcherStore((state) => state.gameOver);
  const paused = useArcherStore((state) => state.paused);
  const pausedForSkill = useArcherStore((state) => state.pausedForSkill);
  const skillChoices = useArcherStore((state) => state.skillChoices);
  const skills = useArcherStore((state) => state.skills);
  const timedSkills = useArcherStore((state) => state.timedSkills);
  const stats = useArcherStore((state) => state.stats);
  const grantSkill = useArcherStore((state) => state.grantSkill);
  const startChapter = useArcherStore((state) => state.startChapter);
  const setPaused = useArcherStore((state) => state.setPaused);
  const difficulty = useMemo(
    () => getDifficulty(chapter || 1, stage, wave),
    [chapter, stage, wave],
  );
  const canWallBounce = getSkillLevel(skills, "boomerang") > 0;

  const [angle, setAngle] = useState(DEFAULT_ANGLE);
  const [power, setPower] = useState(DEFAULT_POWER);
  const [isAiming, setIsAiming] = useState(false);
  const [runId, setRunId] = useState(0);
  const [selectedChapterId, setSelectedChapterId] = useState(1);
  const [, setWaveAdvanceVisible] = useState(false);
  const [worldAdvanceOffset, setWorldAdvanceOffset] = useState(0);
  const [waveAdvanceOffset, setWaveAdvanceOffset] = useState(0);
  const [playerWalkOffset, setPlayerWalkOffset] = useState(0);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [debugPanelVisible, setDebugPanelVisible] = useState(false);
  const [debugTuning, setDebugTuning] = useState({
    ...DEBUG_TUNING_DEFAULTS,
  });
  const [snapshot, setSnapshot] = useState({
    arrows: [],
    enemies: [],
    sparks: [],
    remainingEnemies: 0,
  });
  const activeSkillEntries = getActiveSkillEntries(skills, timedSkills);

  const engineRef = useRef(null);
  const worldRef = useRef(null);
  const arrowsRef = useRef([]);
  const enemiesRef = useRef([]);
  const sparksRef = useRef([]);
  const chapterRef = useRef(1);
  const stageRef = useRef(1);
  const waveRef = useRef(1);
  const activeProgressKeyRef = useRef("");
  const nextWaveAtRef = useRef(null);
  const spawnQueueRef = useRef([]);
  const airSpawnSlotRef = useRef(0);
  const airSpawnSlotsRef = useRef([]);
  const lastEnemySpawnAtRef = useRef(0);
  const lastPlayerShotAtRef = useRef(0);
  const lastAimSyncAtRef = useRef(0);
  const lastHeavyHapticAtRef = useRef(0);
  const lastHealthTapAtRef = useRef(0);
  const soundsRef = useRef({});
  const lastSoundAtRef = useRef({
    hit: 0,
    shoot: 0,
    block: 0,
    headshot: 0,
  });
  const pausedRef = useRef(false);
  const gameOverRef = useRef(false);
  const skillsRef = useRef({ ...EMPTY_SKILLS });
  const timedSkillsRef = useRef({ ...EMPTY_TIMED_SKILLS });
  const debugTuningRef = useRef({ ...DEBUG_TUNING_DEFAULTS });
  const statsRef = useRef({ ...BASE_STATS });
  const chargeStartRef = useRef(Date.now());

  const angleShared = useSharedValue(DEFAULT_ANGLE);
  const powerShared = useSharedValue(DEFAULT_POWER);
  const startAngleShared = useSharedValue(DEFAULT_ANGLE);
  const startPowerShared = useSharedValue(DEFAULT_POWER);
  const aimingShared = useSharedValue(false);
  const shotPulse = useSharedValue(0);
  const aimSensitivityShared = useSharedValue(BASE_STATS.moveSpeed);
  const advanceFrameRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const loadedSounds = {};

    const loadSounds = async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
          staysActiveInBackground: false,
          playThroughEarpieceAndroid: false,
        });

        for (const [key, source] of Object.entries(SOUND_ASSETS)) {
          const { sound } = await Audio.Sound.createAsync(source, {
            shouldPlay: false,
            volume: SOUND_VOLUME[key] ?? 0.7,
          });

          if (!mounted) {
            sound.unloadAsync().catch(() => undefined);
            continue;
          }

          loadedSounds[key] = sound;
          soundsRef.current[key] = sound;
        }
      } catch {
        // 音效加载失败时直接静音，不影响游戏主循环。
      }
    };

    loadSounds();

    return () => {
      mounted = false;
      const sounds = { ...loadedSounds, ...soundsRef.current };
      soundsRef.current = {};
      Object.values(sounds).forEach((sound) => {
        sound?.unloadAsync?.().catch(() => undefined);
      });
    };
  }, []);

  const playSound = useCallback((key) => {
    const sound = soundsRef.current[key];
    if (!sound) return;

    const now = Date.now();
    const cooldown = SOUND_COOLDOWN_MS[key] ?? 80;
    if (now - (lastSoundAtRef.current[key] || 0) < cooldown) return;

    lastSoundAtRef.current[key] = now;
    sound.replayAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return undefined;

    ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE,
    ).catch(() => undefined);

    return () => {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.DEFAULT,
      ).catch(() => undefined);
    };
  }, []);

  useEffect(
    () => () => {
      if (advanceFrameRef.current) {
        cancelAnimationFrame(advanceFrameRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    pausedRef.current =
      pausedForSkill || paused || debugPanelVisible || settingsVisible;
  }, [debugPanelVisible, paused, pausedForSkill, settingsVisible]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    skillsRef.current = skills;
  }, [skills]);

  useEffect(() => {
    timedSkillsRef.current = timedSkills;
  }, [timedSkills]);

  useEffect(() => {
    debugTuningRef.current = debugTuning;
    if (engineRef.current) {
      engineRef.current.gravity.scale = getTunedGravityScale(debugTuning);
    }
  }, [debugTuning]);

  useEffect(() => {
    statsRef.current = stats;
    aimSensitivityShared.value = stats.moveSpeed;
  }, [aimSensitivityShared, stats]);

  const aimScale = useDerivedValue(
    () =>
      1 + ((powerShared.value - MIN_POWER) / (MAX_POWER - MIN_POWER)) * 0.08,
  );
  const aimBadgeStyle = useAnimatedStyle(() => ({
    opacity: aimingShared.value ? 1 : withTiming(0, { duration: 140 }),
    transform: [{ scale: aimScale.value }],
  }));
  const shotPulseStyle = useAnimatedStyle(() => ({
    opacity: shotPulse.value,
    transform: [{ scale: 1 + shotPulse.value * 0.22 }],
  }));

  const playWaveAdvanceEffect = useCallback(() => {
    if (advanceFrameRef.current) {
      cancelAnimationFrame(advanceFrameRef.current);
      advanceFrameRef.current = null;
    }
    const startAt = Date.now();
    const distance = 92;
    setWaveAdvanceVisible(true);
    const tick = () => {
      const progress = Math.min(
        1,
        (Date.now() - startAt) / WAVE_ADVANCE_DURATION_MS,
      );
      const eased = 1 - (1 - progress) * (1 - progress);
      setWaveAdvanceOffset(distance * eased);
      setPlayerWalkOffset(Math.sin(progress * Math.PI) * 16);

      if (progress < 1) {
        advanceFrameRef.current = requestAnimationFrame(tick);
        return;
      }

      setWorldAdvanceOffset((value) => value + distance);
      setWaveAdvanceOffset(0);
      setPlayerWalkOffset(0);
      setWaveAdvanceVisible(false);
      advanceFrameRef.current = null;
    };
    tick();
  }, []);

  const syncAimFromGesture = useCallback((nextAngle, nextPower, active) => {
    const now = Date.now();
    if (active && now - lastAimSyncAtRef.current < AIM_SYNC_INTERVAL_MS) {
      return;
    }
    lastAimSyncAtRef.current = now;
    setAngle(nextAngle);
    setPower(nextPower);
    setIsAiming(active);
  }, []);

  const startCharging = useCallback(() => {
    chargeStartRef.current = Date.now();
    setIsAiming(true);
  }, []);

  const removeArrow = useCallback((arrow) => {
    if (worldRef.current) {
      Matter.World.remove(worldRef.current, arrow.body);
    }
    const index = arrowsRef.current.findIndex((item) => item.id === arrow.id);
    if (index >= 0) arrowsRef.current.splice(index, 1);
  }, []);

  const removeEnemy = useCallback((enemy) => {
    if (worldRef.current) {
      Matter.World.remove(worldRef.current, enemy.body);
    }
    const index = enemiesRef.current.findIndex((item) => item.id === enemy.id);
    if (index >= 0) enemiesRef.current.splice(index, 1);
  }, []);

  const createSpark = useCallback(
    (x, y, color, duration = 360, kind = "ring") => {
      sparksRef.current.push({
        id: makeId("spark"),
        x,
        y,
        color,
        createdAt: Date.now(),
        duration,
        kind,
        vx: (Math.random() - 0.5) * 38,
        vy: (Math.random() - 0.5) * 38,
      });
      if (sparksRef.current.length > MAX_SPARKS) {
        sparksRef.current = sparksRef.current.slice(-MAX_SPARKS);
      }
    },
    [],
  );

  const createBurst = useCallback(
    (x, y, color, count = 6) => {
      for (let index = 0; index < count; index += 1) {
        createSpark(x, y, color, 360 + index * 22, "line");
      }
    },
    [createSpark],
  );

  const markArrowForRemoval = useCallback((arrow, delay = 300) => {
    if (arrow.removeAt !== null) return;
    arrow.dead = true;
    arrow.removeAt = Date.now() + delay;
    arrow.body.isSensor = true;
    Matter.Body.setVelocity(arrow.body, {
      x: arrow.body.velocity.x * 0.25,
      y: arrow.body.velocity.y * 0.25,
    });
  }, []);

  const applyDamageToEnemy = useCallback(
    (enemy, amount, color = "#ff6b5f", options = {}) => {
      if (!enemy || enemy.dead) return false;

      enemy.hp -= amount;
      enemy.flashUntil = Date.now() + 140;
      createSpark(enemy.body.position.x, enemy.body.position.y, color, 260);

      if (options.freezeMs) {
        enemy.frozenUntil = Math.max(
          enemy.frozenUntil || 0,
          Date.now() + options.freezeMs,
        );
      }

      if (
        enemy.type === "boss" &&
        Date.now() - lastHeavyHapticAtRef.current > 520
      ) {
        lastHeavyHapticAtRef.current = Date.now();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
          () => undefined,
        );
      }

      if (enemy.hp > 0) return false;

      enemy.dead = true;
      createBurst(
        enemy.body.position.x,
        enemy.body.position.y,
        enemyConfig[enemy.type].color,
        enemy.type === "boss" ? 10 : 5,
      );
      removeEnemy(enemy);
      useArcherStore.getState().registerKill(enemyConfig[enemy.type].score);
      return true;
    },
    [createBurst, createSpark, removeEnemy],
  );

  const damageEnemy = useCallback(
    (arrow, enemy) => {
      if (
        arrow.dead ||
        arrow.owner !== "player" ||
        arrow.hitEnemyIds.has(enemy.id)
      )
        return;
      arrow.hitEnemyIds.add(enemy.id);

      const hitZone = getEnemyHitZone(enemy, arrow);
      if (hitZone.zone === "platform") {
        playSound("block");
        createSpark(
          arrow.body.position.x,
          arrow.body.position.y,
          hitZone.color,
          180,
        );
        markArrowForRemoval(arrow, 100);
        return;
      }
      // 盾只保护身体部位；头部和腿部命中会绕过盾牌直接结算伤害。
      const blockedByShield =
        hasBodyShield(enemy.type) &&
        enemy.shieldHp > 0 &&
        hitZone.zone === "body";

      if (blockedByShield) {
        playSound("block");
        enemy.shieldHp = Math.max(0, enemy.shieldHp - 1);
        createSpark(
          enemy.body.position.x,
          enemy.body.position.y + 8,
          enemy.shieldHp === 0 ? "#fff06a" : "#dce9ff",
          enemy.shieldHp === 0 ? 360 : 220,
        );
        markArrowForRemoval(arrow, 180);
        return;
      }

      // 盔兵只保护头部，头盔 2 点耐久，碎掉后头部才会吃满暴击伤害。
      const blockedByHelmet =
        hasHelmet(enemy.type) && enemy.helmetHp > 0 && hitZone.zone === "head";

      if (blockedByHelmet) {
        playSound("block");
        enemy.helmetHp = Math.max(0, enemy.helmetHp - 1);
        createSpark(
          enemy.body.position.x,
          enemy.body.position.y - 18,
          enemy.helmetHp === 0 ? "#fff06a" : "#dfe6ef",
          enemy.helmetHp === 0 ? 360 : 220,
        );
        markArrowForRemoval(arrow, 180);
        return;
      }

      const currentSkills = skillsRef.current;
      const critChance = Math.min(
        1,
        getSkillLevel(currentSkills, "crit") * 0.2 * SKILL_POWER_SCALE,
      );
      const isCrit = Math.random() < critChance;
      // 命中头部必定按暴击倍率结算；命中脚部只有身体一半伤害。
      const critMultiplier = hitZone.zone === "head" ? 1 : isCrit ? 2 : 1;
      const damage = arrow.damage * critMultiplier * hitZone.multiplier;
      const effectColor =
        hitZone.color || arrow.color || (isCrit ? "#fff06a" : "#ff6b5f");
      const freezeMs =
        getSkillLevel(currentSkills, "freeze") > 0
          ? FREEZE_DURATION_MS * SKILL_POWER_SCALE
          : 0;
      playSound(hitZone.zone === "head" ? "headshot" : "hit");
      applyDamageToEnemy(enemy, damage, effectColor, { freezeMs });

      const leechLevel = getSkillLevel(currentSkills, "leech");
      if (leechLevel > 0) {
        useArcherStore
          .getState()
          .healPlayer(2 * leechLevel * SKILL_POWER_SCALE);
      }

      const explosionLevel = getSkillLevel(currentSkills, "explosive");
      if (explosionLevel > 0) {
        createSpark(
          enemy.body.position.x,
          enemy.body.position.y,
          "#ff4b3f",
          420,
        );
        const explosionRadius =
          (EXPLOSION_RADIUS + explosionLevel * 14) * SKILL_POWER_SCALE;
        const explosionRadiusSq = explosionRadius * explosionRadius;
        for (const nearby of enemiesRef.current) {
          if (nearby.id === enemy.id || nearby.dead) continue;
          const dx = nearby.body.position.x - enemy.body.position.x;
          const dy = nearby.body.position.y - enemy.body.position.y;
          if (dx * dx + dy * dy <= explosionRadiusSq) {
            applyDamageToEnemy(
              nearby,
              damage * (0.35 + explosionLevel * 0.08) * SKILL_POWER_SCALE,
              "#ff4b3f",
            );
          }
        }
      }

      const lightningLevel = getSkillLevel(currentSkills, "lightning");
      if (lightningLevel > 0) {
        const chainLimit = scaleSkillCount(lightningLevel + 1);
        const lightningRadius =
          (LIGHTNING_RADIUS + lightningLevel * 18) * SKILL_POWER_SCALE;
        const lightningRadiusSq = lightningRadius * lightningRadius;
        const chained = [];
        for (const target of enemiesRef.current) {
          if (target.id === enemy.id || target.dead) continue;
          const dx = target.body.position.x - enemy.body.position.x;
          const dy = target.body.position.y - enemy.body.position.y;
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq > lightningRadiusSq) continue;
          chained.push({ target, distanceSq });
          chained.sort((a, b) => a.distanceSq - b.distanceSq);
          if (chained.length > chainLimit) chained.pop();
        }

        chained.forEach(({ target }) => {
          createSpark(
            target.body.position.x,
            target.body.position.y,
            "#fff06a",
            260,
            "line",
          );
          applyDamageToEnemy(
            target,
            damage * 0.45 * SKILL_POWER_SCALE,
            "#fff06a",
          );
        });
      }

      if (arrow.pierceRemaining > 0) {
        arrow.pierceRemaining -= 1;
        return;
      }

      markArrowForRemoval(arrow, 300);
    },
    [applyDamageToEnemy, createSpark, markArrowForRemoval, playSound],
  );

  const handleCollision = useCallback(
    (event) => {
      // Matter 只负责箭、敌人、墙和玩家受击区；UI 与 HUD 不进入物理世界。
      for (const pair of event.pairs) {
        const bodies = [pair.bodyA, pair.bodyB];
        const arrowBodies = bodies.filter(isArrowBody);
        if (arrowBodies.length === 2) {
          const collidedArrows = arrowBodies
            .map((body) =>
              arrowsRef.current.find(
                (item) => item.id === body.plugin?.entityId,
              ),
            )
            .filter(Boolean);
          const playerArrow = collidedArrows.find(
            (item) => item.owner === "player" && !item.dead,
          );
          const fireball = collidedArrows.find(
            (item) =>
              item.owner === "enemy" && item.kind === "fireball" && !item.dead,
          );

          if (playerArrow && fireball) {
            createBurst(
              fireball.body.position.x,
              fireball.body.position.y,
              EFFECT_COLORS.fireball,
              7,
            );
            markArrowForRemoval(playerArrow, 60);
            markArrowForRemoval(fireball, 60);
            continue;
          }
        }

        const arrowBody = bodies.find(isArrowBody);
        const otherBody = bodies.find((body) => body !== arrowBody);

        if (!arrowBody || !otherBody) continue;

        const arrowId = arrowBody.plugin?.entityId;
        const arrow = arrowsRef.current.find((item) => item.id === arrowId);
        if (!arrow) continue;

        if (isWallBody(otherBody) && arrow.owner === "player") {
          if (!arrow.canBounce) {
            markArrowForRemoval(arrow, 80);
            continue;
          }
          arrow.bounced = true;
          createSpark(
            arrow.body.position.x,
            arrow.body.position.y,
            "#8dfcff",
            180,
          );
          continue;
        }

        if (isEnemyBody(otherBody) && arrow.owner === "player") {
          const enemyId = otherBody.plugin?.entityId;
          const enemy = enemiesRef.current.find((item) => item.id === enemyId);
          if (enemy) damageEnemy(arrow, enemy);
          continue;
        }

        if (otherBody.label === "player" && arrow.owner === "enemy") {
          useArcherStore
            .getState()
            .damagePlayer(arrow.damage || ENEMY_ARROW_DAMAGE);
          createSpark(
            arrow.body.position.x,
            arrow.body.position.y,
            arrow.color || "#ffb45a",
            240,
          );
          markArrowForRemoval(arrow, 120);
        }
      }
    },
    [createBurst, createSpark, damageEnemy, markArrowForRemoval],
  );

  const spawnEnemy = useCallback(
    (type, index, total) => {
      if (!worldRef.current) return;
      if (enemiesRef.current.length >= MAX_ENEMIES) return;
      const config = enemyConfig[type];
      const difficulty = getDifficulty(
        chapterRef.current,
        stageRef.current,
        waveRef.current,
      );
      const tuning = debugTuningRef.current;
      const isFlying = isFlyingEnemyType(type);
      let airSlot = index % (AIR_SPAWN_COLUMNS * AIR_SPAWN_ROWS);
      if (isFlying) {
        if (airSpawnSlotsRef.current.length === 0) {
          airSpawnSlotsRef.current = createShuffledAirSpawnSlots();
          airSpawnSlotRef.current += 1;
        }
        airSlot = airSpawnSlotsRef.current.shift() ?? airSlot;
      }
      const airColumn = airSlot % AIR_SPAWN_COLUMNS;
      const airRow = Math.floor(airSlot / AIR_SPAWN_COLUMNS) % AIR_SPAWN_ROWS;
      const airXMin = width * 0.34;
      const airXMax = Math.max(airXMin, width - 82);
      const airYMin = 58;
      const airYMax = Math.max(airYMin, height - 150);
      const airXStep =
        AIR_SPAWN_COLUMNS > 1
          ? (airXMax - airXMin) / (AIR_SPAWN_COLUMNS - 1)
          : 0;
      const airYStep =
        AIR_SPAWN_ROWS > 1 ? (airYMax - airYMin) / (AIR_SPAWN_ROWS - 1) : 0;
      const airX = clamp(
        airXMin + airColumn * airXStep + (Math.random() - 0.5) * 16,
        airXMin,
        airXMax,
      );
      const airY = clamp(
        airYMin + airRow * airYStep + (Math.random() - 0.5) * 14,
        airYMin,
        airYMax,
      );
      const groundY = height - 64 + (Math.random() - 0.5) * 8;
      const y = isFlying ? airY : groundY;
      // 空中远程按行列分散；地面远程靠近战斗区右侧；近战从屏幕边缘更近处进入。
      const x = isFlying
        ? airX
        : isRangedEnemyType(type)
          ? clamp(
              width * 0.58 +
                (index % 4) * Math.max(42, width * 0.055) +
                Math.random() * 28,
              width * 0.48,
              width - 82,
            )
          : width + 22 + index * 24;
      const hitbox = getEnemyHitbox(config, type);
      const body = Matter.Bodies.rectangle(x, y, hitbox.width, hitbox.height, {
        isStatic: true,
        isSensor: true,
        label: "enemy",
      });
      const id = makeId(type);
      body.plugin = { entityId: id };
      Matter.World.add(worldRef.current, body);
      enemiesRef.current.push({
        id,
        type,
        body,
        hp: Math.round(config.hp * difficulty.hpScale * tuning.enemyHp),
        maxHp: Math.round(config.hp * difficulty.hpScale * tuning.enemyHp),
        shieldHp: hasBodyShield(type) ? SHIELD_DURABILITY : 0,
        helmetHp: hasHelmet(type) ? HELMET_DURABILITY : 0,
        speed: config.speed * difficulty.speedScale * tuning.enemySpeed,
        damageScale: difficulty.damageScale * tuning.enemyDamage,
        contactDamage:
          config.contactDamage * difficulty.damageScale * tuning.enemyDamage,
        direction: Math.random() > 0.5 ? 1 : -1,
        lastShotAt: Date.now() + Math.random() * 1200,
        frozenUntil: 0,
        flashUntil: 0,
        phase: Math.random() * Math.PI * 2,
        dead: false,
      });
    },
    [height, width],
  );

  const spawnWave = useCallback(
    (nextChapter, nextStage, nextWave) => {
      chapterRef.current = nextChapter;
      stageRef.current = nextStage;
      waveRef.current = nextWave;
      activeProgressKeyRef.current = getProgressKey(
        nextChapter,
        nextStage,
        nextWave,
      );
      nextWaveAtRef.current = null;
      airSpawnSlotRef.current = 0;
      airSpawnSlotsRef.current = createShuffledAirSpawnSlots();
      lastEnemySpawnAtRef.current = 0;
      useArcherStore.getState().setProgress(nextChapter, nextStage, nextWave);
      const count = getWaveEnemyCount(nextChapter, nextStage, nextWave);
      const globalStage = getGlobalStageIndex(nextChapter, nextStage);
      const waveSpawnStartAt = Date.now() + WAVE_ADVANCE_DURATION_MS;
      playWaveAdvanceEffect();

      // 每关第 10 波固定为 BOSS：1 个 BOSS + 若干护卫，保持关卡压轴感。
      if (nextWave === BOSS_WAVE_INTERVAL) {
        const supportPool = ["normal", "shield", "archer", "flyer"];
        if (globalStage >= 2) supportPool.push("shieldArcher");
        if (globalStage >= 3) supportPool.push("mage", "giant");
        if (globalStage >= 5) supportPool.push("helmetArcher");
        const supportTypes = buildWaveEnemyTypes(
          Math.max(0, count - 1),
          supportPool,
          nextWave,
          true,
        );

        spawnQueueRef.current = [
          {
            type: "boss",
            index: 0,
            total: count,
            spawnAt: waveSpawnStartAt + 360,
          },
          ...supportTypes.map((type, index) => ({
            type,
            index: index + 1,
            total: count,
            spawnAt: waveSpawnStartAt + 860 + index * ENEMY_SPAWN_INTERVAL_MS,
          })),
        ];
        return;
      }

      const pool = ["normal", "flyer"];
      if (nextWave >= 2 || globalStage >= 2) pool.push("shield");
      if (nextWave >= 3 || globalStage >= 2) pool.push("archer");
      if (nextWave >= 4 || globalStage >= 3) pool.push("shieldArcher");
      if (nextWave >= 5 || globalStage >= 4) pool.push("giant");
      if (nextWave >= 6 || globalStage >= 5) pool.push("mage");
      if (nextWave >= 8 || globalStage >= 6) pool.push("helmetArcher");
      const waveTypes = buildWaveEnemyTypes(count, pool, nextWave);

      // 分批刷怪：严格按 ENEMY_SPAWN_INTERVAL_MS 间隔排队，总人数不变，只拉长每波时间。
      spawnQueueRef.current = waveTypes.map((type, index) => ({
        type,
        index,
        total: count,
        spawnAt: waveSpawnStartAt + 260 + index * ENEMY_SPAWN_INTERVAL_MS,
      }));
    },
    [playWaveAdvanceEffect],
  );

  useEffect(() => {
    if (!chapter) return;
    const progressKey = getProgressKey(chapter, stage, wave);
    if (
      !pausedForSkill &&
      !gameOver &&
      enemiesRef.current.length === 0 &&
      spawnQueueRef.current.length === 0 &&
      activeProgressKeyRef.current !== progressKey
    ) {
      spawnWave(chapter, stage, wave);
    }
  }, [chapter, gameOver, pausedForSkill, spawnWave, stage, wave]);

  const createArrow = useCallback(
    (owner, x, y, velocity, damage, options = {}) => {
      if (!worldRef.current) return null;
      if (arrowsRef.current.length >= MAX_ARROWS) {
        const overflow =
          arrowsRef.current.find((arrow) => arrow.dead) ??
          arrowsRef.current.find((arrow) => arrow.owner === "enemy") ??
          arrowsRef.current[0];
        Matter.World.remove(worldRef.current, overflow.body);
        arrowsRef.current = arrowsRef.current.filter(
          (arrow) => arrow.id !== overflow.id,
        );
      }

      const body =
        options.kind === "fireball"
          ? Matter.Bodies.circle(x, y, 9, {
              frictionAir: 0.004,
              restitution: 0,
              label: "enemy-arrow",
            })
          : Matter.Bodies.rectangle(x, y, ARROW_LENGTH, 4, {
              frictionAir:
                owner === "player"
                  ? getTunedPlayerArrowFriction(debugTuningRef.current)
                  : 0.004,
              restitution: options.canBounce ? WALL_RESTITUTION : 0,
              label: owner === "player" ? "player-arrow" : "enemy-arrow",
            });
      const id = makeId(owner === "player" ? "arrow" : "enemy-arrow");
      body.plugin = { entityId: id };
      Matter.Body.setVelocity(body, velocity);
      Matter.World.add(worldRef.current, body);

      const arrow = {
        id,
        body,
        owner,
        damage,
        pierceRemaining:
          owner === "player"
            ? Math.ceil(
                getSkillLevel(skillsRef.current, "pierce") *
                  2 *
                  SKILL_POWER_SCALE,
              )
            : 0,
        kind: options.kind || "arrow",
        color: options.color || EFFECT_COLORS.normal,
        effect: options.effect || "normal",
        bornAt: Date.now(),
        returnAt: options.returnAt || null,
        returned: false,
        canBounce: !!options.canBounce,
        trackPlayer: !!options.trackPlayer,
        trackSpeed: options.trackSpeed || 0,
        fixedSteer: options.fixedSteer ?? null,
        steerMultiplier: options.steerMultiplier || 1,
        homingLevel: options.homingLevel || 0,
        bounced: false,
        dead: false,
        removeAt: null,
        hitEnemyIds: new Set(),
      };
      arrowsRef.current.push(arrow);
      return arrow;
    },
    [],
  );

  const fireEnemyArrow = useCallback(
    (enemy, kind = "arrow") => {
      const playerPoint = getPlayerTargetPoint(width, height);
      const isBoss = enemy.type === "boss";
      const bossLocksOn = !isBoss || Math.random() < BOSS_SKILL_HIT_RATE;
      const missDirection = Math.random() > 0.5 ? 1 : -1;
      const targetPoint =
        isBoss && !bossLocksOn
          ? {
              x: playerPoint.x,
              y: clamp(
                playerPoint.y +
                  missDirection *
                    (height * 0.22 + Math.random() * height * 0.1),
                42,
                height - 48,
              ),
            }
          : playerPoint;
      const from = enemy.body.position;
      const dx = targetPoint.x - from.x;
      const dy = targetPoint.y - from.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const isFireball = kind === "fireball";
      const speed = isFireball ? 2.2 : 4.3;
      const steerMultiplier = isBoss
        ? 1
        : isFlyingEnemyType(enemy.type)
          ? getAirProjectileAccuracyScale(waveRef.current)
          : 1;
      createArrow(
        "enemy",
        from.x,
        from.y,
        { x: (dx / distance) * speed, y: (dy / distance) * speed },
        (isFireball ? ENEMY_FIREBALL_DAMAGE : ENEMY_ARROW_DAMAGE) *
          (enemy.damageScale || 1),
        {
          kind: isFireball ? "fireball" : "arrow",
          color: isFireball ? EFFECT_COLORS.fireball : "#ffb45a",
          effect: isFireball ? "fireball" : "normal",
          trackPlayer: !isBoss || bossLocksOn,
          trackSpeed: isFireball
            ? ENEMY_FIREBALL_TRACK_SPEED
            : ENEMY_ARROW_TRACK_SPEED,
          fixedSteer: isBoss && bossLocksOn ? ENEMY_PROJECTILE_AIM_STEER : null,
          steerMultiplier,
        },
      );
    },
    [createArrow, height, width],
  );

  const firePlayerArrow = useCallback(
    (fireAngle, firePower, chargeMs = 0) => {
      if (gameOverRef.current || pausedRef.current) return;
      const now = Date.now();
      const tuning = debugTuningRef.current;
      if (
        now - lastPlayerShotAtRef.current <
        PLAYER_FIRE_COOLDOWN_MS * tuning.playerCooldown
      )
        return;
      lastPlayerShotAtRef.current = now;

      const activeArrows = arrowsRef.current.filter((arrow) => !arrow.dead);
      const availableSlots = MAX_ARROWS - activeArrows.length;
      if (availableSlots <= 0) return;

      const playerShotPoint = getPlayerShotPoint(width, height);
      const playerTargetPoint = getPlayerTargetPoint(width, height);
      const currentSkills = skillsRef.current;
      const currentTimedSkills = timedSkillsRef.current;
      const currentStats = statsRef.current;
      const splitOffsets = getSplitAngleOffsets(
        getSkillLevel(currentSkills, "split"),
      );
      const multishotOffsets =
        (currentTimedSkills.multishotUntil || 0) > now
          ? [-12, -6, 0, 6, 12]
          : [];
      const angleOffsets = [...new Set([...splitOffsets, ...multishotOffsets])];
      const chargeLevel = getSkillLevel(currentSkills, "charge");
      const chargeRatio = Math.min(1, Math.max(0, chargeMs) / CHARGE_MAX_MS);
      const chargeMultiplier =
        1 + chargeRatio * chargeLevel * 0.45 * SKILL_POWER_SCALE;
      const baseDamage =
        PLAYER_DAMAGE *
        currentStats.attack *
        chargeMultiplier *
        tuning.playerDamage;
      const homingLevel = getSkillLevel(currentSkills, "homing");
      const boomerangLevel = getSkillLevel(currentSkills, "boomerang");
      const arrowSpeedMultiplier =
        1 +
        getSkillLevel(currentSkills, "speed") *
          ARROW_SPEED_SKILL_STEP *
          SKILL_POWER_SCALE;
      const tunedArrowSpeedMultiplier =
        arrowSpeedMultiplier * tuning.playerArrowSpeed;
      const primaryEffect = getArrowEffect(currentSkills, false);

      const shockwaveLevel = getSkillLevel(currentSkills, "shockwave");
      if (shockwaveLevel > 0) {
        // 冲击波只检查玩家附近敌人，不创建额外物理体，成本稳定。
        enemiesRef.current.forEach((enemy) => {
          const distance = Math.hypot(
            enemy.body.position.x - playerTargetPoint.x,
            enemy.body.position.y - playerTargetPoint.y,
          );
          if (
            distance <=
            (SHOCKWAVE_RADIUS + shockwaveLevel * 18) * SKILL_POWER_SCALE
          ) {
            applyDamageToEnemy(
              enemy,
              baseDamage * 0.55 * SKILL_POWER_SCALE,
              "#d8f6ff",
            );
            Matter.Body.setPosition(enemy.body, {
              x:
                enemy.body.position.x +
                (22 + shockwaveLevel * 8) * SKILL_POWER_SCALE,
              y: enemy.body.position.y,
            });
          }
        });
        createSpark(
          playerTargetPoint.x + 18 * CHARACTER_DRAW_SCALE,
          playerTargetPoint.y,
          "#d8f6ff",
          320,
        );
      }

      let firedAnyArrow = false;
      angleOffsets.slice(0, availableSlots).forEach((offset, index) => {
        // 分裂/多重齐发复用同一次发射，只改变角度偏移，便于控制上限。
        const isSplitArrow =
          angleOffsets.length > 1 &&
          index !== Math.floor(angleOffsets.length / 2);
        const effect =
          primaryEffect === "normal" && isSplitArrow ? "split" : primaryEffect;
        const velocity = velocityFromAim(
          clamp(fireAngle + offset, MIN_ANGLE, MAX_ANGLE),
          firePower,
          tunedArrowSpeedMultiplier,
        );
        const createdArrow = createArrow(
          "player",
          playerShotPoint.x,
          playerShotPoint.y,
          velocity,
          baseDamage,
          {
            color: EFFECT_COLORS[effect] || EFFECT_COLORS.normal,
            effect,
            homingLevel,
            canBounce: boomerangLevel > 0,
            returnAt:
              boomerangLevel > 0
                ? now +
                  Math.max(480, 860 - boomerangLevel * 90 * SKILL_POWER_SCALE)
                : null,
          },
        );
        if (createdArrow) firedAnyArrow = true;
      });

      if (!firedAnyArrow) return;
      playSound("shoot");
      Haptics.impactAsync(
        chargeMs > 450
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      ).catch(() => undefined);
      shotPulse.value = 1;
      shotPulse.value = withTiming(0, { duration: 220 });
    },
    [
      applyDamageToEnemy,
      createArrow,
      createSpark,
      height,
      playSound,
      shotPulse,
      width,
    ],
  );

  const handleGestureEnd = useCallback(
    (finalAngle, finalPower) => {
      lastAimSyncAtRef.current = Date.now();
      setAngle(finalAngle);
      setPower(finalPower);
      setIsAiming(false);
      firePlayerArrow(
        finalAngle,
        finalPower,
        Date.now() - chargeStartRef.current,
      );
    },
    [firePlayerArrow],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(4)
        .onBegin(() => {
          startAngleShared.value = angleShared.value;
          startPowerShared.value = powerShared.value;
          aimingShared.value = true;
          runOnJS(startCharging)();
        })
        .onUpdate((event) => {
          const nextAngle = clamp(
            startAngleShared.value -
              event.translationY * 0.18 * aimSensitivityShared.value,
            MIN_ANGLE,
            MAX_ANGLE,
          );
          const nextPower = clamp(
            startPowerShared.value +
              event.translationX * 1.7 * aimSensitivityShared.value,
            MIN_POWER,
            MAX_POWER,
          );
          angleShared.value = nextAngle;
          powerShared.value = nextPower;
          runOnJS(syncAimFromGesture)(nextAngle, nextPower, true);
        })
        .onEnd(() => {
          aimingShared.value = false;
          runOnJS(handleGestureEnd)(angleShared.value, powerShared.value);
        })
        .onFinalize(() => {
          aimingShared.value = false;
        }),
    [
      aimingShared,
      aimSensitivityShared,
      angleShared,
      handleGestureEnd,
      powerShared,
      startAngleShared,
      startPowerShared,
      startCharging,
      syncAimFromGesture,
    ],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .maxDuration(180)
        .maxDistance(8)
        .onEnd(() => {
          runOnJS(firePlayerArrow)(angleShared.value, powerShared.value, 0);
        }),
    [angleShared, firePlayerArrow, powerShared],
  );

  const longPressGesture = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(220)
        .maxDistance(18)
        .onStart(() => {
          startAngleShared.value = angleShared.value;
          startPowerShared.value = powerShared.value;
          aimingShared.value = true;
          runOnJS(startCharging)();
        })
        .onEnd((_event, success) => {
          aimingShared.value = false;
          if (success) {
            runOnJS(handleGestureEnd)(angleShared.value, powerShared.value);
          }
        }),
    [
      aimingShared,
      angleShared,
      handleGestureEnd,
      powerShared,
      startAngleShared,
      startCharging,
      startPowerShared,
    ],
  );

  const shootGesture = useMemo(
    () => Gesture.Simultaneous(panGesture, tapGesture, longPressGesture),
    [longPressGesture, panGesture, tapGesture],
  );

  const resetGame = useCallback(() => {
    useArcherStore.getState().reset();
    chapterRef.current = 1;
    stageRef.current = 1;
    waveRef.current = 1;
    activeProgressKeyRef.current = "";
    timedSkillsRef.current = { ...EMPTY_TIMED_SKILLS };
    airSpawnSlotRef.current = 0;
    airSpawnSlotsRef.current = [];
    lastEnemySpawnAtRef.current = 0;
    lastPlayerShotAtRef.current = 0;
    setWaveAdvanceVisible(false);
    setWaveAdvanceOffset(0);
    setPlayerWalkOffset(0);
    setDebugPanelVisible(false);
    setSettingsVisible(false);
    setAngle(DEFAULT_ANGLE);
    setPower(DEFAULT_POWER);
    setIsAiming(false);
    setSnapshot({
      arrows: [],
      enemies: [],
      sparks: [],
      remainingEnemies: 0,
    });
    angleShared.value = DEFAULT_ANGLE;
    powerShared.value = DEFAULT_POWER;
    aimingShared.value = false;
    setRunId((value) => value + 1);
  }, [aimingShared, angleShared, powerShared]);

  const beginChapter = useCallback(
    (chapterId, stageId = 1) => {
      startChapter(chapterId, stageId);
      chapterRef.current = chapterId;
      stageRef.current = stageId;
      waveRef.current = 1;
      activeProgressKeyRef.current = "";
      timedSkillsRef.current = { ...EMPTY_TIMED_SKILLS };
      airSpawnSlotRef.current = 0;
      airSpawnSlotsRef.current = [];
      lastEnemySpawnAtRef.current = 0;
      lastPlayerShotAtRef.current = 0;
      setWaveAdvanceVisible(false);
      setWaveAdvanceOffset(0);
      setPlayerWalkOffset(0);
      setDebugPanelVisible(false);
      setSettingsVisible(false);
      setAngle(DEFAULT_ANGLE);
      setPower(DEFAULT_POWER);
      setIsAiming(false);
      setSnapshot({
        arrows: [],
        enemies: [],
        sparks: [],
        remainingEnemies: 0,
      });
      angleShared.value = DEFAULT_ANGLE;
      powerShared.value = DEFAULT_POWER;
      aimingShared.value = false;
      setRunId((value) => value + 1);
    },
    [aimingShared, angleShared, powerShared, startChapter],
  );

  const openSettings = useCallback(() => {
    setPaused(true);
    setSettingsVisible(true);
  }, [setPaused]);

  const resumeFromSettings = useCallback(() => {
    setSettingsVisible(false);
    setPaused(false);
  }, [setPaused]);

  const returnToStageSelect = useCallback(() => {
    setSettingsVisible(false);
    resetGame();
  }, [resetGame]);

  const exitGame = useCallback(() => {
    if (Platform.OS === "android") {
      BackHandler.exitApp();
      return;
    }
    resetGame();
  }, [resetGame]);

  const updateDebugValue = useCallback((key, rawValue) => {
    const field = DEBUG_TUNING_FIELDS.find((item) => item.key === key);
    if (!field) return;
    const parsed = Number(String(rawValue).replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    setDebugTuning((current) => ({
      ...current,
      [key]: clamp(parsed, field.min, field.max),
    }));
  }, []);

  const nudgeDebugValue = useCallback((key, direction) => {
    const field = DEBUG_TUNING_FIELDS.find((item) => item.key === key);
    if (!field) return;
    setDebugTuning((current) => ({
      ...current,
      [key]: clamp(
        (current[key] ?? DEBUG_TUNING_DEFAULTS[key]) + field.step * direction,
        field.min,
        field.max,
      ),
    }));
  }, []);

  const applyDebugPreset = useCallback((preset) => {
    setDebugTuning((current) => {
      if (preset === "reset") return { ...DEBUG_TUNING_DEFAULTS };
      if (preset === "playerUp") {
        return {
          ...current,
          playerArrowSpeed: clamp(current.playerArrowSpeed * 1.08, 0.4, 3),
          playerDamage: clamp(current.playerDamage * 1.1, 0.2, 5),
          playerCooldown: clamp(current.playerCooldown * 0.92, 0.25, 3),
          gravity: clamp(current.gravity * 0.95, 0.25, 2),
          arrowFriction: clamp(current.arrowFriction * 0.9, 0.1, 3),
        };
      }
      if (preset === "playerDown") {
        return {
          ...current,
          playerArrowSpeed: clamp(current.playerArrowSpeed * 0.93, 0.4, 3),
          playerDamage: clamp(current.playerDamage * 0.9, 0.2, 5),
          playerCooldown: clamp(current.playerCooldown * 1.08, 0.25, 3),
          gravity: clamp(current.gravity * 1.05, 0.25, 2),
          arrowFriction: clamp(current.arrowFriction * 1.1, 0.1, 3),
        };
      }
      if (preset === "enemyUp") {
        return {
          ...current,
          enemyHp: clamp(current.enemyHp * 1.12, 0.2, 5),
          enemySpeed: clamp(current.enemySpeed * 1.08, 0.2, 4),
          enemyDamage: clamp(current.enemyDamage * 1.12, 0.1, 5),
          enemyProjectileSteer: clamp(
            current.enemyProjectileSteer * 1.08,
            0,
            4,
          ),
        };
      }
      if (preset === "enemyDown") {
        return {
          ...current,
          enemyHp: clamp(current.enemyHp * 0.9, 0.2, 5),
          enemySpeed: clamp(current.enemySpeed * 0.92, 0.2, 4),
          enemyDamage: clamp(current.enemyDamage * 0.9, 0.1, 5),
          enemyProjectileSteer: clamp(
            current.enemyProjectileSteer * 0.85,
            0,
            4,
          ),
        };
      }
      return current;
    });
  }, []);

  const handleHealthBarPress = useCallback(() => {
    const now = Date.now();
    if (now - lastHealthTapAtRef.current < 360) {
      lastHealthTapAtRef.current = 0;
      setDebugPanelVisible((visible) => !visible);
      return;
    }
    lastHealthTapAtRef.current = now;
  }, []);

  useEffect(() => {
    if (width <= 0 || height <= 0 || !chapter) return undefined;

    const engine = Matter.Engine.create({ enableSleeping: false });
    engine.gravity.y = 1;
    engine.gravity.scale = getTunedGravityScale(debugTuningRef.current);
    const world = engine.world;
    engineRef.current = engine;
    worldRef.current = world;
    arrowsRef.current = [];
    enemiesRef.current = [];
    sparksRef.current = [];
    spawnQueueRef.current = [];
    airSpawnSlotRef.current = 0;
    airSpawnSlotsRef.current = [];
    lastEnemySpawnAtRef.current = 0;
    nextWaveAtRef.current = null;

    const wallThickness = 32;
    const leftWall = Matter.Bodies.rectangle(
      -wallThickness / 2,
      height / 2,
      wallThickness,
      height * 2,
      {
        isStatic: true,
        restitution: 0,
        label: "wall-left",
      },
    );
    const rightWall = Matter.Bodies.rectangle(
      width + wallThickness / 2,
      height / 2,
      wallThickness,
      height * 2,
      {
        isStatic: true,
        restitution: 0,
        label: "wall-right",
      },
    );
    const playerPoint = getPlayerTargetPoint(width, height);
    const playerBody = Matter.Bodies.circle(
      playerPoint.x,
      playerPoint.y,
      PLAYER_HIT_RADIUS,
      {
        isStatic: true,
        isSensor: true,
        label: "player",
      },
    );

    Matter.World.add(world, [leftWall, rightWall, playerBody]);
    Matter.Events.on(engine, "collisionStart", handleCollision);
    spawnWave(chapterRef.current, stageRef.current, 1);

    let frameId = 0;
    let lastTime = Date.now();
    let lastSnapshotAt = 0;

    const step = () => {
      // Matter 运行在 JS 侧，手势/瞄准动画由 Reanimated 共享值驱动。
      const now = Date.now();
      const dtMs = Math.min(32, now - lastTime || 16);
      const dt = dtMs / 1000;
      lastTime = now;

      if (!pausedRef.current && !gameOverRef.current) {
        engine.gravity.scale = getTunedGravityScale(debugTuningRef.current);
        Matter.Engine.update(engine, dtMs);

        if (spawnQueueRef.current.length > 0) {
          const nextSpawn = spawnQueueRef.current[0];
          const canSpawnBySchedule = nextSpawn.spawnAt <= now;
          const canSpawnByThrottle =
            lastEnemySpawnAtRef.current === 0 ||
            now - lastEnemySpawnAtRef.current >= ENEMY_SPAWN_INTERVAL_MS;

          if (canSpawnBySchedule && canSpawnByThrottle) {
            spawnQueueRef.current.shift();
            lastEnemySpawnAtRef.current = now;
            spawnEnemy(nextSpawn.type, nextSpawn.index, nextSpawn.total);
          }
        }

        const activeEnemies = enemiesRef.current;
        for (let index = activeEnemies.length - 1; index >= 0; index -= 1) {
          const enemy = activeEnemies[index];
          if (!enemy || enemy.dead) continue;
          const pos = enemy.body.position;
          const isFrozen = now < (enemy.frozenUntil || 0);
          const speedFactor = isFrozen ? 0.28 : 1;

          if (isRangedEnemyType(enemy.type)) {
            const isFlying = isFlyingEnemyType(enemy.type);
            const lockFlyingPosition = chapterRef.current === 1 && isFlying;
            let nextY = pos.y;
            if (isFlying && !lockFlyingPosition) {
              nextY = pos.y + enemy.direction * enemy.speed * speedFactor * dt;
              if (nextY < 68 || nextY > height - 150) {
                enemy.direction *= -1;
                nextY = clamp(nextY, 68, height - 150);
              }
            }
            const nextX =
              enemy.type === "boss"
                ? Math.max(
                    width * 0.58,
                    pos.x - enemy.speed * 0.28 * speedFactor * dt,
                  )
                : pos.x;
            Matter.Body.setPosition(enemy.body, { x: nextX, y: nextY });

            const attackInterval =
              enemy.type === "mage"
                ? ARCHER_SHOT_INTERVAL
                : enemy.type === "boss"
                  ? 1700
                  : ARCHER_SHOT_INTERVAL;
            if (!isFrozen && now - enemy.lastShotAt > attackInterval) {
              enemy.lastShotAt = now;
              fireEnemyArrow(
                enemy,
                enemy.type === "mage" || enemy.type === "boss"
                  ? "fireball"
                  : "arrow",
              );
            }
          } else {
            Matter.Body.setPosition(enemy.body, {
              x: pos.x - enemy.speed * speedFactor * dt,
              y: pos.y,
            });
          }

          if (!isRangedEnemyType(enemy.type)) {
            if (
              enemy.body.position.x < Math.max(116, width * PLAYER_ZONE_RATIO)
            ) {
              removeEnemy(enemy);
              useArcherStore
                .getState()
                .damagePlayer(
                  enemy.contactDamage || enemyConfig[enemy.type].contactDamage,
                );
              createSpark(
                getPlayerPoint(width, height).x + 18,
                pos.y,
                "#ff375d",
                260,
              );
            }
          }
        }

        const activeArrows = arrowsRef.current;
        for (let index = activeArrows.length - 1; index >= 0; index -= 1) {
          const arrow = activeArrows[index];
          if (!arrow) continue;
          const pos = arrow.body.position;

          if (arrow.owner === "enemy" && !arrow.dead && arrow.trackPlayer) {
            const playerPoint = getPlayerTargetPoint(width, height);
            const dx = playerPoint.x - pos.x;
            const dy = playerPoint.y - pos.y;
            const distance = Math.max(1, Math.hypot(dx, dy));
            const targetSpeed =
              arrow.trackSpeed ||
              (arrow.kind === "fireball"
                ? ENEMY_FIREBALL_TRACK_SPEED
                : ENEMY_ARROW_TRACK_SPEED);
            const steer =
              arrow.fixedSteer ??
              ENEMY_PROJECTILE_AIM_STEER *
                debugTuningRef.current.enemyProjectileSteer *
                (arrow.steerMultiplier || 1);
            Matter.Body.setVelocity(arrow.body, {
              x:
                arrow.body.velocity.x * (1 - steer) +
                (dx / distance) * targetSpeed * steer,
              y:
                arrow.body.velocity.y * (1 - steer) +
                (dy / distance) * targetSpeed * steer,
            });
          }

          if (arrow.owner === "player" && !arrow.dead) {
            if (arrow.homingLevel > 0 && enemiesRef.current.length > 0) {
              let nearestEnemy = null;
              let nearestDistanceSq = Infinity;
              for (const enemy of enemiesRef.current) {
                if (enemy.dead) continue;
                const dx = enemy.body.position.x - pos.x;
                const dy = enemy.body.position.y - pos.y;
                const distanceSq = dx * dx + dy * dy;
                if (distanceSq < nearestDistanceSq) {
                  nearestDistanceSq = distanceSq;
                  nearestEnemy = enemy;
                }
              }
              const homingDistance =
                (260 + arrow.homingLevel * 80) * SKILL_POWER_SCALE;

              if (
                nearestEnemy &&
                nearestDistanceSq < homingDistance * homingDistance
              ) {
                const speed = Math.max(
                  4.8,
                  Math.hypot(arrow.body.velocity.x, arrow.body.velocity.y),
                );
                const dx = nearestEnemy.body.position.x - pos.x;
                const dy = nearestEnemy.body.position.y - pos.y;
                const distance = Math.max(1, Math.hypot(dx, dy));
                const steer =
                  (0.035 + arrow.homingLevel * 0.018) * SKILL_POWER_SCALE;
                Matter.Body.setVelocity(arrow.body, {
                  x:
                    arrow.body.velocity.x * (1 - steer) +
                    (dx / distance) * speed * steer,
                  y:
                    arrow.body.velocity.y * (1 - steer) +
                    (dy / distance) * speed * steer,
                });
              }
            }

            if (arrow.returnAt && !arrow.returned && now >= arrow.returnAt) {
              arrow.returned = true;
              const playerPoint = getPlayerTargetPoint(width, height);
              const dx = playerPoint.x - pos.x;
              const dy = playerPoint.y - pos.y;
              const distance = Math.max(1, Math.hypot(dx, dy));
              const speed = Math.max(
                6,
                Math.hypot(arrow.body.velocity.x, arrow.body.velocity.y),
              );
              Matter.Body.setVelocity(arrow.body, {
                x: (dx / distance) * speed,
                y: (dy / distance) * speed,
              });
            }
          }

          const removeDueToLife =
            arrow.removeAt !== null && now >= arrow.removeAt;
          const hitGround = pos.y > height - 28;
          const offscreen =
            pos.x < -90 ||
            pos.x > width + 90 ||
            pos.y < -130 ||
            pos.y > height + 120;
          if (removeDueToLife || offscreen || hitGround) {
            removeArrow(arrow);
          }
        }

        const activeSparks = sparksRef.current;
        let sparkWriteIndex = 0;
        for (let index = 0; index < activeSparks.length; index += 1) {
          const spark = activeSparks[index];
          if (now - spark.createdAt < spark.duration) {
            activeSparks[sparkWriteIndex] = spark;
            sparkWriteIndex += 1;
          }
        }
        activeSparks.length = sparkWriteIndex;

        if (
          enemiesRef.current.length === 0 &&
          spawnQueueRef.current.length === 0
        ) {
          if (nextWaveAtRef.current === null) {
            nextWaveAtRef.current = now + 760;
          } else if (now >= nextWaveAtRef.current) {
            const state = useArcherStore.getState();
            if (!state.pausedForSkill) {
              const shouldChooseSkill =
                waveRef.current % SKILL_REWARD_WAVE_INTERVAL === 0 ||
                waveRef.current >= WAVES_PER_STAGE;
              if (shouldChooseSkill) {
                nextWaveAtRef.current = null;
                state.prepareLevelReward();
              } else if (waveRef.current < WAVES_PER_STAGE) {
                spawnWave(
                  chapterRef.current,
                  stageRef.current,
                  waveRef.current + 1,
                );
              }
            }
          }
        }
      }

      if (now - lastSnapshotAt >= RENDER_INTERVAL_MS) {
        lastSnapshotAt = now;
        const renderedSparks = sparksRef.current.slice(-MAX_RENDERED_SPARKS);

        setSnapshot({
          arrows: arrowsRef.current.map((arrow) => ({
            id: arrow.id,
            owner: arrow.owner,
            x: arrow.body.position.x,
            y: arrow.body.position.y,
            vx: arrow.body.velocity.x,
            vy: arrow.body.velocity.y,
            kind: arrow.kind,
            color: arrow.color,
            effect: arrow.effect,
            bounced: arrow.bounced,
            dead: arrow.dead,
          })),
          enemies: enemiesRef.current.map((enemy) => ({
            id: enemy.id,
            type: enemy.type,
            x: enemy.body.position.x,
            y: enemy.body.position.y,
            hp: enemy.hp,
            maxHp: enemy.maxHp,
            shieldHp: enemy.shieldHp,
            helmetHp: enemy.helmetHp,
            frozen: now < (enemy.frozenUntil || 0),
            flashing: now < (enemy.flashUntil || 0),
          })),
          sparks: renderedSparks,
          remainingEnemies:
            enemiesRef.current.length + spawnQueueRef.current.length,
        });
      }

      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(frameId);
      Matter.Events.off(engine, "collisionStart", handleCollision);
      Matter.World.clear(world, false);
      Matter.Engine.clear(engine);
      engineRef.current = null;
      worldRef.current = null;
    };
  }, [
    chapter,
    createSpark,
    fireEnemyArrow,
    handleCollision,
    height,
    removeArrow,
    removeEnemy,
    runId,
    spawnEnemy,
    spawnWave,
    width,
  ]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar hidden />
      <GestureDetector gesture={shootGesture}>
        <View style={styles.root}>
          <StickmanArcherScene
            width={width}
            height={height}
            health={health}
            maxHealth={maxHealth}
            angle={angle}
            power={power}
            isAiming={isAiming}
            canWallBounce={canWallBounce}
            snapshot={snapshot}
            chapter={chapter || 1}
            debugTuning={debugTuning}
            advanceOffset={worldAdvanceOffset + waveAdvanceOffset}
            playerWalkOffset={playerWalkOffset}
          />
          {chapter && (
            <GameHud
              health={health}
              maxHealth={maxHealth}
              level={level}
              score={score}
              chapter={chapter}
              stage={stage}
              wave={wave}
              difficulty={difficulty}
              activeSkills={activeSkillEntries}
              snapshot={snapshot}
            />
          )}
          <Animated.View
            pointerEvents="none"
            style={[styles.aimBadge, aimBadgeStyle]}
          >
            <Text style={styles.aimBadgeTitle}>瞄准</Text>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[styles.shotPulse, shotPulseStyle]}
          />
          {isPortrait && (
            <View pointerEvents="none" style={styles.rotateHint}>
              <Text style={styles.rotateTitle}>请横屏操作</Text>
              <Text style={styles.rotateText}>旋转设备后从左向右瞄准射箭</Text>
            </View>
          )}
        </View>
      </GestureDetector>

      {chapter && (
        <TouchableOpacity
          activeOpacity={1}
          style={styles.debugHotspot}
          onPress={handleHealthBarPress}
        />
      )}

      {!chapter && (
        <View style={styles.modalOverlay}>
          <View style={styles.chapterPanel}>
            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.chapterExitButton}
              onPress={exitGame}
            >
              <Text style={styles.chapterExitText}>退出游戏</Text>
            </TouchableOpacity>
            <Text style={styles.panelTitle}>选择章节</Text>
            <Text style={styles.panelSubtitle}>
              先选章节，再选择关卡。每关 10 波，每 2 波选择一次技能
            </Text>
            <View style={styles.chapterButtonRow}>
              {CHAPTER_CONFIGS.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.86}
                  style={[
                    styles.chapterButton,
                    selectedChapterId === item.id && styles.chapterButtonActive,
                  ]}
                  onPress={() => setSelectedChapterId(item.id)}
                >
                  <Text style={styles.chapterTitle}>{item.title}</Text>
                  <Text style={styles.chapterSubtitle}>{item.subtitle}</Text>
                  <Text style={styles.chapterMeta}>20 关 / 200 波</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.stageSelectHeader}>
              <Text style={styles.stageSelectTitle}>
                {getChapterConfig(selectedChapterId).title} 选择关卡
              </Text>
              <Text style={styles.stageSelectHint}>点击关卡开始游戏</Text>
            </View>
            <View style={styles.stageGrid}>
              {Array.from({ length: STAGES_PER_CHAPTER }, (_, index) => {
                const stageId = index + 1;
                return (
                  <TouchableOpacity
                    key={stageId}
                    activeOpacity={0.82}
                    style={styles.stageButton}
                    onPress={() => beginChapter(selectedChapterId, stageId)}
                  >
                    <Text style={styles.stageButtonText}>{stageId}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      )}

      {chapter && !gameOver && !pausedForSkill && (
        <TouchableOpacity
          activeOpacity={0.82}
          style={styles.settingsButton}
          onPress={openSettings}
        >
          <Text style={styles.pauseButtonText}>设置</Text>
        </TouchableOpacity>
      )}

      {chapter &&
        paused &&
        !settingsVisible &&
        !gameOver &&
        !pausedForSkill && (
          <View pointerEvents="box-none" style={styles.pauseOverlay}>
            <View style={styles.pausePanel}>
              <Text style={styles.pauseTitle}>已暂停</Text>
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.resumeButton}
                onPress={() => setPaused(false)}
              >
                <Text style={styles.restartText}>继续游戏</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

      {settingsVisible && (
        <View style={styles.modalOverlay}>
          <View style={styles.settingsPanel}>
            <Text style={styles.panelTitle}>设置</Text>
            <Text style={styles.panelSubtitle}>游戏已暂停</Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.settingsMenuButton}
              onPress={resumeFromSettings}
            >
              <Text style={styles.restartText}>继续游戏</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.settingsMenuButton}
              onPress={returnToStageSelect}
            >
              <Text style={styles.restartText}>返回关卡</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.settingsMenuButton, styles.exitMenuButton]}
              onPress={exitGame}
            >
              <Text style={styles.restartText}>退出游戏</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {debugPanelVisible && (
        <View style={styles.modalOverlay}>
          <View style={styles.debugPanel}>
            <View style={styles.debugHeader}>
              <Text style={styles.debugTitle}>调试金手指</Text>
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.debugCloseButton}
                onPress={() => setDebugPanelVisible(false)}
              >
                <Text style={styles.debugCloseText}>关闭</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.debugSummary}>
              第 {chapter} 章 第 {stage} 关 第 {wave}/{WAVES_PER_STAGE} 波 ·
              生命 {Math.round(health)}/{maxHealth} · 分数 {score}
            </Text>
            <Text style={styles.debugSummary}>
              玩家攻击 {stats.attack.toFixed(2)} · 敌人血量{" "}
              {(difficulty.hpScale * debugTuning.enemyHp).toFixed(2)} · 敌速{" "}
              {(difficulty.speedScale * debugTuning.enemySpeed).toFixed(2)} ·
              敌伤{" "}
              {(difficulty.damageScale * debugTuning.enemyDamage).toFixed(2)}
            </Text>
            <View style={styles.debugPresetRow}>
              <TouchableOpacity
                style={styles.debugPresetButton}
                onPress={() => applyDebugPreset("playerUp")}
              >
                <Text style={styles.debugPresetText}>玩家增强</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.debugPresetButton}
                onPress={() => applyDebugPreset("playerDown")}
              >
                <Text style={styles.debugPresetText}>玩家削弱</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.debugPresetButton}
                onPress={() => applyDebugPreset("enemyUp")}
              >
                <Text style={styles.debugPresetText}>敌人增强</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.debugPresetButton}
                onPress={() => applyDebugPreset("enemyDown")}
              >
                <Text style={styles.debugPresetText}>敌人削弱</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.debugPresetButton}
                onPress={() => applyDebugPreset("reset")}
              >
                <Text style={styles.debugPresetText}>重置</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.debugFieldList}>
              {DEBUG_TUNING_FIELDS.map((field) => (
                <View key={field.key} style={styles.debugFieldRow}>
                  <Text style={styles.debugFieldLabel}>{field.label}</Text>
                  <TouchableOpacity
                    style={styles.debugStepButton}
                    onPress={() => nudgeDebugValue(field.key, -1)}
                  >
                    <Text style={styles.debugStepText}>-</Text>
                  </TouchableOpacity>
                  <TextInput
                    keyboardType="decimal-pad"
                    value={(debugTuning[field.key] ?? 1).toFixed(2)}
                    onChangeText={(text) => updateDebugValue(field.key, text)}
                    style={styles.debugInput}
                    selectTextOnFocus
                  />
                  <TouchableOpacity
                    style={styles.debugStepButton}
                    onPress={() => nudgeDebugValue(field.key, 1)}
                  >
                    <Text style={styles.debugStepText}>+</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <Text style={styles.debugTip}>
              临时工具：双击左上角血条可再次打开或关闭，正式版可整体删除。
            </Text>
          </View>
        </View>
      )}

      {chapter && pausedForSkill && (
        <View style={styles.modalOverlay}>
          <View style={styles.skillPanel}>
            <Text style={styles.panelTitle}>选择技能</Text>
            <Text style={styles.panelSubtitle}>
              每清空 2 波获得一次强化，重复选择可叠加，并提升基础属性
            </Text>
            {skillChoices.map((skill) => (
              <TouchableOpacity
                key={skill}
                activeOpacity={0.85}
                style={[
                  styles.skillButton,
                  (isTimedSkill(skill)
                    ? timedSkills.multishotUntil > Date.now()
                    : skills[skill]) && styles.skillButtonOwned,
                ]}
                onPress={() => grantSkill(skill)}
              >
                <View style={styles.skillTitleRow}>
                  <View style={styles.skillTitleLeft}>
                    <Text style={styles.skillKeyword}>
                      {SKILL_SHORT[skill]}
                    </Text>
                    <Text style={styles.skillTitle} numberOfLines={1}>
                      {SKILLS[skill].title}
                    </Text>
                  </View>
                  <Text style={styles.skillLevel}>
                    {isTimedSkill(skill)
                      ? "临时 10秒"
                      : `等级 ${skills[skill] || 0}/${MAX_SKILL_LEVEL}`}
                  </Text>
                </View>
                <Text style={styles.skillDesc}>
                  {SKILLS[skill].desc}
                  {isTimedSkill(skill)
                    ? "（选择后立即生效 10 秒）"
                    : skills[skill]
                      ? "（再次选择后效果叠加）"
                      : ""}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {gameOver && (
        <View style={styles.modalOverlay}>
          <View style={styles.gameOverPanel}>
            <Text style={styles.gameOverTitle}>游戏结束</Text>
            <Text style={styles.gameOverScore}>最终分数：{score}</Text>
            <Text style={styles.gameOverScore}>
              到达进度：第 {chapter} 章 第 {stage} 关 第 {wave}/
              {WAVES_PER_STAGE} 波
            </Text>
            <TouchableOpacity
              activeOpacity={0.86}
              style={styles.restartButton}
              onPress={resetGame}
            >
              <Text style={styles.restartText}>重新开始</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#050505",
  },
  hudLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  hudLeft: {
    position: "absolute",
    left: 16,
    top: 40,
  },
  hudRight: {
    position: "absolute",
    right: 18,
    top: 24,
    alignItems: "flex-end",
  },
  hudPrimary: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.72)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  hudSecondary: {
    color: "#d8e4ff",
    fontSize: 12,
    fontWeight: "800",
    marginTop: 4,
    textShadowColor: "rgba(0,0,0,0.72)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  skillChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    maxWidth: 310,
    marginTop: 10,
    gap: 6,
  },
  skillChip: {
    minWidth: 34,
    borderRadius: 6,
    backgroundColor: "rgba(23,32,43,0.86)",
    borderWidth: 1,
    borderColor: "rgba(141,252,255,0.42)",
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  skillChipText: {
    color: "#8dfcff",
    fontSize: 11,
    fontWeight: "900",
    textAlign: "center",
  },
  bossHudText: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 43,
    color: "#ffd447",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.72)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  debugHotspot: {
    position: "absolute",
    left: 8,
    top: 12,
    width: HEALTH_BAR_WIDTH + 32,
    height: 44,
  },
  aimBadge: {
    position: "absolute",
    left: 18,
    top: 62,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.26)",
    backgroundColor: "rgba(10,14,18,0.78)",
  },
  aimBadgeTitle: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0,
  },
  shotPulse: {
    position: "absolute",
    left: 42,
    bottom: 28,
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.42)",
  },
  settingsButton: {
    position: "absolute",
    right: 18,
    top: 18,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(16,21,29,0.84)",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pauseButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
  },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.38)",
  },
  pausePanel: {
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#10151d",
    paddingHorizontal: 28,
    paddingVertical: 20,
  },
  settingsPanel: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#10151d",
    padding: 20,
  },
  settingsMenuButton: {
    width: "100%",
    alignItems: "center",
    borderRadius: 8,
    backgroundColor: "#35a0ff",
    paddingHorizontal: 20,
    paddingVertical: 11,
    marginTop: 10,
  },
  exitMenuButton: {
    backgroundColor: "#ff375d",
  },
  pauseTitle: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "900",
    marginBottom: 14,
  },
  resumeButton: {
    borderRadius: 8,
    backgroundColor: "#35a0ff",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  debugPanel: {
    width: "100%",
    maxWidth: 680,
    maxHeight: "92%",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#10151d",
    padding: 16,
  },
  debugHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  debugTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "900",
  },
  debugCloseButton: {
    borderRadius: 8,
    backgroundColor: "#253044",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  debugCloseText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
  },
  debugSummary: {
    color: "#b6c7d8",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
  },
  debugPresetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  debugPresetButton: {
    borderRadius: 8,
    backgroundColor: "#203246",
    borderWidth: 1,
    borderColor: "#31435c",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  debugPresetText: {
    color: "#8dfcff",
    fontSize: 12,
    fontWeight: "900",
  },
  debugFieldList: {
    marginTop: 12,
    maxHeight: 220,
  },
  debugFieldRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  debugFieldLabel: {
    width: 92,
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
  },
  debugStepButton: {
    width: 34,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#253044",
  },
  debugStepText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900",
  },
  debugInput: {
    width: 74,
    height: 32,
    marginHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#17202b",
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900",
    paddingHorizontal: 8,
    textAlign: "center",
  },
  debugTip: {
    color: "#8fa4ba",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 8,
  },
  rotateHint: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "rgba(0,0,0,0.78)",
  },
  rotateTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900",
  },
  rotateText: {
    color: "#b6c7d8",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 8,
  },
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  skillPanel: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#253044",
    backgroundColor: "#10151d",
    padding: 18,
  },
  chapterPanel: {
    width: "100%",
    maxWidth: 680,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#253044",
    backgroundColor: "#10151d",
    padding: 18,
    paddingTop: 42,
  },
  chapterExitButton: {
    position: "absolute",
    left: 12,
    top: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#3a2630",
    backgroundColor: "#2a1520",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chapterExitText: {
    color: "#ffb3c0",
    fontSize: 11,
    fontWeight: "900",
  },
  chapterButtonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  chapterButton: {
    flex: 1,
    minHeight: 92,
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#17202b",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  chapterButtonActive: {
    borderColor: "#8dfcff",
    backgroundColor: "#203246",
  },
  chapterTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900",
    textAlign: "center",
  },
  chapterSubtitle: {
    color: "#8dfcff",
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 8,
  },
  chapterMeta: {
    color: "#8fa4ba",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 8,
  },
  stageSelectHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 8,
  },
  stageSelectTitle: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "900",
  },
  stageSelectHint: {
    color: "#8fa4ba",
    fontSize: 11,
    fontWeight: "700",
  },
  stageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  stageButton: {
    width: 44,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#17202b",
  },
  stageButtonText: {
    color: "#d8e4ff",
    fontSize: 13,
    fontWeight: "900",
  },
  panelTitle: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  panelSubtitle: {
    color: "#8fa4ba",
    fontSize: 12,
    marginTop: 6,
    marginBottom: 12,
    textAlign: "center",
  },
  skillButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#31435c",
    backgroundColor: "#17202b",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 10,
  },
  skillButtonOwned: {
    borderColor: "#63758a",
    backgroundColor: "#1d2530",
  },
  skillTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  skillTitleLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  skillKeyword: {
    minWidth: 42,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#253044",
    color: "#8dfcff",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center",
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  skillTitle: {
    flex: 1,
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "800",
  },
  skillLevel: {
    color: "#8dfcff",
    fontSize: 13,
    fontWeight: "900",
  },
  skillDesc: {
    color: "#b6c7d8",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  gameOverPanel: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#3a2630",
    backgroundColor: "#140f13",
    padding: 22,
  },
  gameOverTitle: {
    color: "#ffffff",
    fontSize: 26,
    fontWeight: "900",
    marginBottom: 14,
  },
  gameOverScore: {
    color: "#d6e1ee",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 6,
  },
  restartButton: {
    marginTop: 22,
    borderRadius: 8,
    backgroundColor: "#ff375d",
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  restartText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900",
  },
});
