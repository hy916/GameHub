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
import * as Haptics from "expo-haptics";
import * as ScreenOrientation from "expo-screen-orientation";
import { StatusBar } from "expo-status-bar";
import Matter from "matter-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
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
  split: { title: "分裂箭", desc: "每次发射多支箭，角度相差 5°" },
  pierce: { title: "穿透箭", desc: "箭矢最多穿透 2 个敌人" },
  crit: { title: "暴击", desc: "20% 概率造成 2 倍伤害" },
  leech: { title: "吸血", desc: "命中敌人时回复 2 点血量" },
  explosive: { title: "爆炸箭", desc: "命中后对周围敌人造成范围伤害" },
  freeze: { title: "冰冻箭", desc: "命中敌人后减速 2 秒" },
  lightning: { title: "闪电连锁", desc: "命中后电击周围多个敌人" },
  homing: { title: "追踪箭", desc: "箭矢飞行中自动微调追踪目标" },
  multishot: { title: "多重齐发", desc: "额外射出 5 支散箭" },
  charge: { title: "蓄力增伤", desc: "按住越久，箭矢伤害越高" },
  shockwave: { title: "范围冲击波", desc: "射箭时击退并伤害近处敌人" },
  boomerang: { title: "箭矢回旋", desc: "箭矢飞出后会折返回来一次" },
};

// 顶部技能栏的短字标识，新增技能时只需要同步补一个短名。
const SKILL_SHORT = {
  split: "分",
  pierce: "穿",
  crit: "暴",
  leech: "吸",
  explosive: "爆",
  freeze: "冰",
  lightning: "电",
  homing: "追",
  multishot: "齐",
  charge: "蓄",
  shockwave: "震",
  boomerang: "旋",
};

const ALL_SKILLS = Object.keys(SKILLS);
const EMPTY_SKILLS = ALL_SKILLS.reduce((acc, key) => {
  acc[key] = 0;
  return acc;
}, {});

const PLAYER_HEALTH = 100;
const DEFAULT_ANGLE = 55;
const DEFAULT_POWER = 620;

// ===== 瞄准/射箭调试参数 =====
// MIN_ANGLE 设为 0，允许水平射击，修复横屏右下角低位敌人难命中的问题。
const MIN_ANGLE = 0;
const MAX_ANGLE = 85;
const MIN_POWER = 300;
const MAX_POWER = 1600;
// 数值越大，箭矢飞行越慢；配合 MAX_POWER 保持远距离仍能命中。
const ARROW_SPEED_DIVISOR = 70;
// 连射冷却，避免轻点/手势结束导致射击频率过快。
const PLAYER_FIRE_COOLDOWN_MS = 260;

// ===== 实体数量/性能调试参数 =====
const MAX_ARROWS = 18;
const MAX_ENEMIES = 28;
const MAX_SPARKS = 70;

// ===== 战斗基础数值 =====
const PLAYER_DAMAGE = 10;
const ENEMY_ARROW_DAMAGE = 8;
const WALL_RESTITUTION = 0.8;
// Matter 重力和瞄准线重力保持同一手感：0.00135 约等于 9.8m/s²视觉映射。
const GRAVITY_SCALE = 0.00135;
const TRAJECTORY_GRAVITY = 980;
const ARCHER_SHOT_INTERVAL = 3000;
const PLAYER_HIT_RADIUS = 38;
const ARROW_LENGTH = 30;
const PLAYER_ZONE_RATIO = 0.18;
const HEALTH_BAR_WIDTH = 146;
const HEALTH_BAR_HEIGHT = 12;

// ===== 升级/技能等级调试参数 =====
const SKILL_TRIGGER_KILLS = 10;
const MAX_SKILL_LEVEL = 3;

// ===== 特殊机制调试参数 =====
const SHIELD_DURABILITY = 2;
const CHARGE_MAX_MS = 1400;
const FREEZE_DURATION_MS = 2000;
const EXPLOSION_RADIUS = 82;
const LIGHTNING_RADIUS = 118;
const SHOCKWAVE_RADIUS = 118;
const BOSS_WAVE_INTERVAL = 5;

// 玩家永久基础属性。升级时会按 STAT_GROWTH 小幅成长。
const BASE_STATS = {
  attack: 1,
  maxHealth: PLAYER_HEALTH,
  arrowSpeed: 1,
  moveSpeed: 1,
};

// 每次选择技能时附带的属性成长；moveSpeed 影响瞄准滑动灵敏度。
const STAT_GROWTH = {
  attack: 0.08,
  maxHealth: 5,
  arrowSpeed: 0.04,
  moveSpeed: 0.03,
};

// 敌人池配置：score 为击杀得分，contactDamage 为近身触底/冲撞伤害。
const enemyConfig = {
  normal: {
    hp: 20,
    speed: 42,
    radius: 18,
    score: 1,
    contactDamage: 10,
    color: "#ff6b5f",
    label: "小怪",
  },
  shield: {
    hp: 30,
    speed: 34,
    radius: 20,
    score: 2,
    contactDamage: 10,
    color: "#b56cff",
    label: "盾兵",
  },
  archer: {
    hp: 15,
    speed: 76,
    radius: 17,
    score: 2,
    contactDamage: 8,
    color: "#5ed7ff",
    label: "弓手",
  },
  giant: {
    hp: 95,
    speed: 22,
    radius: 32,
    score: 5,
    contactDamage: 25,
    color: "#ff8d58",
    label: "巨人",
  },
  mage: {
    hp: 24,
    speed: 38,
    radius: 18,
    score: 3,
    contactDamage: 10,
    color: "#d87cff",
    label: "法师",
  },
  flyer: {
    hp: 12,
    speed: 62,
    radius: 13,
    score: 1,
    contactDamage: 8,
    color: "#8dfcff",
    label: "飞怪",
  },
  boss: {
    hp: 260,
    speed: 18,
    radius: 44,
    score: 20,
    contactDamage: 35,
    color: "#ff375d",
    label: "BOSS",
  },
};

const clamp = (value, min, max) => {
  "worklet";
  return Math.max(min, Math.min(max, value));
};

const makeId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const pickSkillChoices = (skills) =>
  ALL_SKILLS.filter((key) => getSkillLevel(skills, key) < MAX_SKILL_LEVEL)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3);

const getSkillLevel = (skills, key) => skills[key] || 0;

const getSplitAngleOffsets = (level) => {
  if (level <= 0) return [0];
  const arrowCount = Math.min(
    MAX_ARROWS,
    1 + Math.min(level, MAX_SKILL_LEVEL) * 2,
  );
  const center = (arrowCount - 1) / 2;
  return Array.from({ length: arrowCount }, (_, index) => (index - center) * 5);
};

// 箭矢颜色映射：命中特效和飞行拖尾共用这里，方便调视觉。
const EFFECT_COLORS = {
  normal: "#f8f8f8",
  split: "#5ed7ff",
  explosive: "#ff4b3f",
  freeze: "#9eeeff",
  lightning: "#fff06a",
  homing: "#b9ff7a",
  boomerang: "#f7a7ff",
  fireball: "#ff8d37",
};

// 波次难度分层：只改 hpScale/speedScale 就能调整整体难度曲线。
const getDifficulty = (wave) => {
  if (wave >= 15) {
    return { name: "地狱", color: "#ff375d", hpScale: 1.75, speedScale: 1.28 };
  }
  if (wave >= 10) {
    return { name: "困难", color: "#ffb13b", hpScale: 1.42, speedScale: 1.16 };
  }
  if (wave >= 5) {
    return { name: "普通", color: "#8dfcff", hpScale: 1.16, speedScale: 1.06 };
  }
  return { name: "简单", color: "#80e66f", hpScale: 1, speedScale: 1 };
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

const getActiveSkillEntries = (skills) =>
  ALL_SKILLS.filter((key) => getSkillLevel(skills, key) > 0).map((key) => ({
    key,
    level: getSkillLevel(skills, key),
  }));

// Zustand 只保存全局游戏状态；高频物理实体放在 refs 中，避免每帧写全局 store。
const useArcherStore = create((set) => ({
  health: PLAYER_HEALTH,
  maxHealth: PLAYER_HEALTH,
  level: 1,
  paused: false,
  stats: { ...BASE_STATS },
  score: 0,
  wave: 1,
  kills: 0,
  gameOver: false,
  pausedForSkill: false,
  skillChoices: [],
  skills: { ...EMPTY_SKILLS },
  reset: () =>
    set({
      health: PLAYER_HEALTH,
      maxHealth: PLAYER_HEALTH,
      level: 1,
      paused: false,
      stats: { ...BASE_STATS },
      score: 0,
      wave: 1,
      kills: 0,
      gameOver: false,
      pausedForSkill: false,
      skillChoices: [],
      skills: { ...EMPTY_SKILLS },
    }),
  setWave: (wave) => set({ wave }),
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
  registerKill: (points) =>
    set((state) => {
      const nextKills = state.kills + 1;
      const skillChoices = pickSkillChoices(state.skills);
      const shouldChooseSkill =
        nextKills % SKILL_TRIGGER_KILLS === 0 &&
        !state.gameOver &&
        skillChoices.length > 0;
      return {
        kills: nextKills,
        score: state.score + points,
        pausedForSkill: shouldChooseSkill ? true : state.pausedForSkill,
        skillChoices: shouldChooseSkill ? skillChoices : state.skillChoices,
      };
    }),
  grantSkill: (skill) =>
    set((state) => {
      const nextMaxHealth = state.maxHealth + STAT_GROWTH.maxHealth;
      const nextStats = {
        attack: state.stats.attack + STAT_GROWTH.attack,
        maxHealth: nextMaxHealth,
        arrowSpeed: state.stats.arrowSpeed + STAT_GROWTH.arrowSpeed,
        moveSpeed: state.stats.moveSpeed + STAT_GROWTH.moveSpeed,
      };

      return {
        level: state.level + 1,
        maxHealth: nextMaxHealth,
        health: Math.min(nextMaxHealth, state.health + STAT_GROWTH.maxHealth),
        stats: nextStats,
        skills: {
          ...state.skills,
          [skill]: Math.min(
            MAX_SKILL_LEVEL,
            getSkillLevel(state.skills, skill) + 1,
          ),
        },
        pausedForSkill: false,
        skillChoices: [],
      };
    }),
}));

const baseFont = matchFont({
  fontFamily: Platform.select({
    ios: "Helvetica",
    android: "sans-serif",
    default: "Arial",
  }),
  fontSize: 14,
  fontWeight: "600",
});

const smallFont = matchFont({
  fontFamily: Platform.select({
    ios: "Helvetica",
    android: "sans-serif",
    default: "Arial",
  }),
  fontSize: 11,
  fontWeight: "500",
});

function velocityFromAim(angleDeg, power) {
  const radians = (angleDeg * Math.PI) / 180;
  const speed = power / ARROW_SPEED_DIVISOR;
  return {
    x: Math.cos(radians) * speed,
    y: -Math.sin(radians) * speed,
  };
}

function makeTrajectoryPath(width, height, angle, power) {
  // 轨迹预测使用和发射相同的角度/力度映射，并近似模拟左右墙反弹。
  const path = Skia.Path.Make();
  const player = getPlayerPoint(width, height);
  const velocity = velocityFromAim(angle, power);
  let x = player.x;
  let y = player.y;
  let vx = velocity.x * 60;
  let vy = velocity.y * 60;
  const gravity = TRAJECTORY_GRAVITY;
  path.moveTo(x, y);

  for (let step = 1; step <= 46; step += 1) {
    const dt = 0.045;
    x += vx * dt;
    y += vy * dt + 0.5 * gravity * dt * dt;
    vy += gravity * dt;

    if (x <= 8 || x >= width - 8) {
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

function isArrowBody(body) {
  return body.label === "player-arrow" || body.label === "enemy-arrow";
}

function isWallBody(body) {
  return body.label === "wall-left" || body.label === "wall-right";
}

function isEnemyBody(body) {
  return body.label === "enemy";
}

function StickmanArcherScene({
  width,
  height,
  health,
  maxHealth,
  level,
  score,
  wave,
  angle,
  power,
  isAiming,
  difficulty,
  activeSkills,
  snapshot,
}) {
  const playerPoint = getPlayerPoint(width, height);
  const trajectoryPath = useMemo(
    () => makeTrajectoryPath(width, height, angle, power),
    [angle, height, power, width],
  );
  const playerZoneWidth = Math.max(116, width * PLAYER_ZONE_RATIO);
  const healthPercent = Math.max(0, Math.min(1, health / maxHealth));
  const aimStroke = 1.4 + ((power - MIN_POWER) / (MAX_POWER - MIN_POWER)) * 2.8;

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height} color="#050505" />
      <Rect
        x={0}
        y={0}
        width={playerZoneWidth}
        height={height}
        color="#080b0f"
      />
      <Line
        p1={vec(playerZoneWidth, 0)}
        p2={vec(playerZoneWidth, height)}
        color="#1c2733"
        strokeWidth={1}
      />
      <Line
        p1={vec(0, height - 30)}
        p2={vec(width, height - 30)}
        color="#1c2733"
        strokeWidth={1}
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
      <SkiaText
        x={16}
        y={53}
        text={`Lv.${level}  HP ${Math.round(health)}/${maxHealth}`}
        color="#f7f7f7"
        font={smallFont}
      />
      <SkiaText
        x={Math.max(170, width - 142)}
        y={34}
        text={`分数 ${score}`}
        color="#f7f7f7"
        font={baseFont}
      />
      <SkiaText
        x={Math.max(170, width - 142)}
        y={56}
        text={`第 ${wave} 波  ${difficulty.name}`}
        color={difficulty.color}
        font={smallFont}
      />
      <SkiaText
        x={Math.max(170, width - 142)}
        y={78}
        text={`剩余 ${snapshot.remainingEnemies ?? snapshot.enemies.length}`}
        color="#c7d7ff"
        font={smallFont}
      />
      {activeSkills.slice(0, 9).map((skill, index) => (
        <Group key={skill.key}>
          <RoundedRect
            x={16 + index * 30}
            y={62}
            width={24}
            height={22}
            r={6}
            color="#17202b"
          />
          <SkiaText
            x={22 + index * 30}
            y={78}
            text={SKILL_SHORT[skill.key]}
            color="#8dfcff"
            font={smallFont}
          />
        </Group>
      ))}
      <SkiaText
        x={16}
        y={height - 10}
        text={`角度 ${Math.round(angle)}°  力度 ${Math.round(power)}`}
        color="#9fb7cf"
        font={smallFont}
      />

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

      <PlayerStickman x={playerPoint.x} y={playerPoint.y} angle={angle} />
    </Canvas>
  );
}

function PlayerStickman({ x, y, angle }) {
  const bow = Skia.Path.Make();
  const radians = (angle * Math.PI) / 180;
  const handX = x + 18;
  const handY = y - 37;
  const aimX = handX + Math.cos(radians) * 34;
  const aimY = handY - Math.sin(radians) * 34;

  bow.moveTo(x + 28, y - 67);
  bow.quadTo(x + 50, y - 43, x + 26, y - 17);

  return (
    <Group>
      <Circle cx={x} cy={y - 74} r={12} color="#eeeeee" />
      <Line
        p1={vec(x, y - 62)}
        p2={vec(x, y - 28)}
        color="#eeeeee"
        strokeWidth={5}
      />
      <Line
        p1={vec(x, y - 50)}
        p2={vec(handX, handY)}
        color="#eeeeee"
        strokeWidth={4}
      />
      <Line
        p1={vec(x, y - 49)}
        p2={vec(x - 19, y - 37)}
        color="#d8d8d8"
        strokeWidth={4}
      />
      <Line
        p1={vec(x, y - 28)}
        p2={vec(x - 18, y - 4)}
        color="#eeeeee"
        strokeWidth={5}
      />
      <Line
        p1={vec(x, y - 28)}
        p2={vec(x + 18, y - 4)}
        color="#eeeeee"
        strokeWidth={5}
      />
      <Path path={bow} color="#d7a45e" style="stroke" strokeWidth={4} />
      <Line
        p1={vec(x + 28, y - 67)}
        p2={vec(x + 26, y - 17)}
        color="#f4eadc"
        strokeWidth={1.5}
      />
      <Line
        p1={vec(handX, handY)}
        p2={vec(aimX, aimY)}
        color="#ffffff"
        strokeWidth={2.5}
      />
    </Group>
  );
}

function Enemy({ enemy }) {
  const config = enemyConfig[enemy.type];
  const hpPercent = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
  const x = enemy.x;
  const y = enemy.y;
  const scale =
    enemy.type === "boss"
      ? 1.55
      : enemy.type === "giant"
        ? 1.3
        : enemy.type === "flyer"
          ? 0.82
          : 1;
  const drawColor = enemy.flashing
    ? "#ffffff"
    : enemy.frozen
      ? "#9eeeff"
      : config.color;
  const barWidth = 40 * scale;

  return (
    <Group>
      <RoundedRect
        x={x - barWidth / 2}
        y={y - 45 * scale}
        width={barWidth}
        height={5}
        r={3}
        color="#321015"
      />
      <RoundedRect
        x={x - barWidth / 2}
        y={y - 45 * scale}
        width={barWidth * hpPercent}
        height={5}
        r={3}
        color={enemy.type === "boss" ? "#ff375d" : "#ff7a59"}
      />
      <Circle
        cx={x}
        cy={y - 26 * scale}
        r={config.radius * 0.55}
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
      {enemy.type === "shield" && enemy.shieldHp > 0 && (
        <Shield x={x} y={y} hp={enemy.shieldHp} />
      )}
      {enemy.type === "archer" && <EnemyBow x={x} y={y} />}
      {enemy.type === "mage" && <MageStaff x={x} y={y} />}
      {enemy.type === "flyer" && <FlyerWings x={x} y={y} color={drawColor} />}
      {enemy.type === "boss" && <BossMark x={x} y={y} />}
      <SkiaText
        x={x - 23 * scale}
        y={y + 55 * scale}
        text={config.label}
        color="#a9b8c8"
        font={smallFont}
      />
    </Group>
  );
}

function Shield({ x, y, hp }) {
  const shield = Skia.Path.Make();
  shield.moveTo(x - 24, y - 14);
  shield.quadTo(x, y - 26, x + 24, y - 14);
  shield.lineTo(x + 18, y + 20);
  shield.quadTo(x, y + 34, x - 18, y + 20);
  shield.close();
  const shieldColor = hp === 1 ? "#8e99a7" : "#b8c2cf";
  return (
    <Group>
      <Path path={shield} color={shieldColor} />
      <Path path={shield} color="#eff6ff" style="stroke" strokeWidth={2} />
      <Line
        p1={vec(x, y - 20)}
        p2={vec(x, y + 28)}
        color="#7d8792"
        strokeWidth={2}
      />
      <SkiaText
        x={x - 4}
        y={y + 6}
        text={`${hp}`}
        color="#17202b"
        font={smallFont}
      />
    </Group>
  );
}

function EnemyBow({ x, y }) {
  const bow = Skia.Path.Make();
  bow.moveTo(x - 28, y - 18);
  bow.quadTo(x - 42, y + 3, x - 24, y + 24);
  return (
    <Group>
      <Path path={bow} color="#e8b76d" style="stroke" strokeWidth={3} />
      <Line
        p1={vec(x - 28, y - 18)}
        p2={vec(x - 24, y + 24)}
        color="#fff3df"
        strokeWidth={1}
      />
    </Group>
  );
}

function MageStaff({ x, y }) {
  return (
    <Group>
      <Line
        p1={vec(x + 24, y - 24)}
        p2={vec(x + 16, y + 28)}
        color="#ead8ff"
        strokeWidth={3}
      />
      <Circle cx={x + 25} cy={y - 26} r={6} color="#d87cff" />
      <Circle
        cx={x + 25}
        cy={y - 26}
        r={10}
        color="#7d37ff"
        style="stroke"
        strokeWidth={1.5}
      />
    </Group>
  );
}

function FlyerWings({ x, y, color }) {
  return (
    <Group>
      <Line
        p1={vec(x - 12, y - 18)}
        p2={vec(x - 34, y - 34)}
        color={color}
        strokeWidth={3}
      />
      <Line
        p1={vec(x - 12, y - 12)}
        p2={vec(x - 36, y - 8)}
        color={color}
        strokeWidth={3}
      />
      <Line
        p1={vec(x + 12, y - 18)}
        p2={vec(x + 34, y - 34)}
        color={color}
        strokeWidth={3}
      />
      <Line
        p1={vec(x + 12, y - 12)}
        p2={vec(x + 36, y - 8)}
        color={color}
        strokeWidth={3}
      />
    </Group>
  );
}

function BossMark({ x, y }) {
  return (
    <Group>
      <Line
        p1={vec(x - 18, y - 50)}
        p2={vec(x, y - 66)}
        color="#ffd447"
        strokeWidth={4}
      />
      <Line
        p1={vec(x, y - 66)}
        p2={vec(x + 18, y - 50)}
        color="#ffd447"
        strokeWidth={4}
      />
      <Circle cx={x} cy={y - 66} r={5} color="#ffd447" />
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
  const wave = useArcherStore((state) => state.wave);
  const gameOver = useArcherStore((state) => state.gameOver);
  const paused = useArcherStore((state) => state.paused);
  const pausedForSkill = useArcherStore((state) => state.pausedForSkill);
  const skillChoices = useArcherStore((state) => state.skillChoices);
  const skills = useArcherStore((state) => state.skills);
  const stats = useArcherStore((state) => state.stats);
  const grantSkill = useArcherStore((state) => state.grantSkill);
  const togglePause = useArcherStore((state) => state.togglePause);
  const difficulty = useMemo(() => getDifficulty(wave), [wave]);
  const activeSkillEntries = useMemo(
    () => getActiveSkillEntries(skills),
    [skills],
  );

  const [angle, setAngle] = useState(DEFAULT_ANGLE);
  const [power, setPower] = useState(DEFAULT_POWER);
  const [isAiming, setIsAiming] = useState(false);
  const [runId, setRunId] = useState(0);
  const [snapshot, setSnapshot] = useState({
    arrows: [],
    enemies: [],
    sparks: [],
    remainingEnemies: 0,
  });

  const engineRef = useRef(null);
  const worldRef = useRef(null);
  const arrowsRef = useRef([]);
  const enemiesRef = useRef([]);
  const sparksRef = useRef([]);
  const waveRef = useRef(1);
  const nextWaveAtRef = useRef(null);
  const spawnQueueRef = useRef([]);
  const lastPlayerShotAtRef = useRef(0);
  const pausedRef = useRef(false);
  const gameOverRef = useRef(false);
  const skillsRef = useRef({ ...EMPTY_SKILLS });
  const statsRef = useRef({ ...BASE_STATS });
  const chargeStartRef = useRef(Date.now());

  const angleShared = useSharedValue(DEFAULT_ANGLE);
  const powerShared = useSharedValue(DEFAULT_POWER);
  const startAngleShared = useSharedValue(DEFAULT_ANGLE);
  const startPowerShared = useSharedValue(DEFAULT_POWER);
  const aimingShared = useSharedValue(false);
  const shotPulse = useSharedValue(0);
  const aimSensitivityShared = useSharedValue(BASE_STATS.moveSpeed);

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

  useEffect(() => {
    pausedRef.current = pausedForSkill || paused;
  }, [paused, pausedForSkill]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    skillsRef.current = skills;
  }, [skills]);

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

  const syncAimFromGesture = useCallback((nextAngle, nextPower, active) => {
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
    arrowsRef.current = arrowsRef.current.filter(
      (item) => item.id !== arrow.id,
    );
  }, []);

  const removeEnemy = useCallback((enemy) => {
    if (worldRef.current) {
      Matter.World.remove(worldRef.current, enemy.body);
    }
    enemiesRef.current = enemiesRef.current.filter(
      (item) => item.id !== enemy.id,
    );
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

      if (enemy.type === "giant" || enemy.type === "boss") {
        const style =
          enemy.type === "boss"
            ? Haptics.ImpactFeedbackStyle.Heavy
            : Haptics.ImpactFeedbackStyle.Medium;
        Haptics.impactAsync(style).catch(() => undefined);
      }

      if (enemy.hp > 0) return false;

      enemy.dead = true;
      createBurst(
        enemy.body.position.x,
        enemy.body.position.y,
        enemyConfig[enemy.type].color,
        enemy.type === "boss" ? 16 : 8,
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

      // 横版中盾牌面向左侧玩家：前两次正面命中只削盾，盾碎后才能伤害本体。
      const blockedByShield =
        enemy.type === "shield" &&
        enemy.shieldHp > 0 &&
        !arrow.bounced &&
        arrow.body.velocity.x > 0;

      if (blockedByShield) {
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

      const currentSkills = skillsRef.current;
      const critChance = Math.min(
        1,
        getSkillLevel(currentSkills, "crit") * 0.2,
      );
      const isCrit = Math.random() < critChance;
      const fromShieldBack =
        enemy.type === "shield" && (arrow.bounced || arrow.body.velocity.x < 0);
      const sideShieldHit =
        enemy.type === "shield" &&
        !fromShieldBack &&
        Math.abs(arrow.body.velocity.y) >
          Math.abs(arrow.body.velocity.x) * 0.55;
      const shieldMultiplier = fromShieldBack ? 2 : sideShieldHit ? 0.7 : 1;
      const damage = arrow.damage * (isCrit ? 2 : 1) * shieldMultiplier;
      const effectColor = arrow.color || (isCrit ? "#fff06a" : "#ff6b5f");
      const freezeMs =
        getSkillLevel(currentSkills, "freeze") > 0 ? FREEZE_DURATION_MS : 0;
      applyDamageToEnemy(enemy, damage, effectColor, { freezeMs });

      const leechLevel = getSkillLevel(currentSkills, "leech");
      if (leechLevel > 0) {
        useArcherStore.getState().healPlayer(2 * leechLevel);
      }

      const explosionLevel = getSkillLevel(currentSkills, "explosive");
      if (explosionLevel > 0) {
        createSpark(
          enemy.body.position.x,
          enemy.body.position.y,
          "#ff4b3f",
          420,
        );
        for (const nearby of [...enemiesRef.current]) {
          if (nearby.id === enemy.id || nearby.dead) continue;
          const distance = Math.hypot(
            nearby.body.position.x - enemy.body.position.x,
            nearby.body.position.y - enemy.body.position.y,
          );
          if (distance <= EXPLOSION_RADIUS + explosionLevel * 14) {
            applyDamageToEnemy(
              nearby,
              damage * (0.35 + explosionLevel * 0.08),
              "#ff4b3f",
            );
          }
        }
      }

      const lightningLevel = getSkillLevel(currentSkills, "lightning");
      if (lightningLevel > 0) {
        const chained = enemiesRef.current
          .filter((target) => target.id !== enemy.id && !target.dead)
          .map((target) => ({
            target,
            distance: Math.hypot(
              target.body.position.x - enemy.body.position.x,
              target.body.position.y - enemy.body.position.y,
            ),
          }))
          .filter(
            (item) => item.distance <= LIGHTNING_RADIUS + lightningLevel * 18,
          )
          .sort((a, b) => a.distance - b.distance)
          .slice(0, lightningLevel + 1);

        chained.forEach((item) => {
          createSpark(
            item.target.body.position.x,
            item.target.body.position.y,
            "#fff06a",
            260,
            "line",
          );
          applyDamageToEnemy(item.target, damage * 0.45, "#fff06a");
        });
      }

      if (arrow.pierceRemaining > 0) {
        arrow.pierceRemaining -= 1;
        return;
      }

      markArrowForRemoval(arrow, 300);
    },
    [applyDamageToEnemy, createSpark, markArrowForRemoval],
  );

  const handleCollision = useCallback(
    (event) => {
      // Matter 只负责箭、敌人、墙和玩家受击区；UI 与 HUD 不进入物理世界。
      for (const pair of event.pairs) {
        const bodies = [pair.bodyA, pair.bodyB];
        const arrowBody = bodies.find(isArrowBody);
        const otherBody = bodies.find((body) => body !== arrowBody);

        if (!arrowBody || !otherBody) continue;

        const arrowId = arrowBody.plugin?.entityId;
        const arrow = arrowsRef.current.find((item) => item.id === arrowId);
        if (!arrow) continue;

        if (isWallBody(otherBody) && arrow.owner === "player") {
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
    [createSpark, damageEnemy, markArrowForRemoval],
  );

  const spawnEnemy = useCallback(
    (type, index, total) => {
      if (!worldRef.current) return;
      if (enemiesRef.current.length >= MAX_ENEMIES) return;
      const config = enemyConfig[type];
      const difficulty = getDifficulty(waveRef.current);
      const lane = (index + 1) / (total + 1);
      const y = clamp(
        (type === "flyer" ? 48 : 76) +
          lane * Math.max(120, height - (type === "flyer" ? 142 : 168)) +
          (Math.random() - 0.5) * 58,
        type === "flyer" ? 44 : 72,
        type === "flyer" ? height - 118 : height - 80,
      );
      // 远程单位固定在右侧活动，近战单位从屏幕外分批进入，减少扎堆。
      const x =
        type === "archer" || type === "mage" || type === "boss"
          ? width - 110 - Math.random() * Math.min(180, width * 0.2)
          : width + 44 + index * 32;
      const body = Matter.Bodies.circle(x, y, config.radius, {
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
        hp: Math.round(config.hp * difficulty.hpScale),
        maxHp: Math.round(config.hp * difficulty.hpScale),
        shieldHp: type === "shield" ? SHIELD_DURABILITY : 0,
        speed: config.speed * difficulty.speedScale,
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

  const spawnWave = useCallback((nextWave) => {
    waveRef.current = nextWave;
    nextWaveAtRef.current = null;
    useArcherStore.getState().setWave(nextWave);
    const count = Math.min(18, 3 + (nextWave - 1) * 2);

    // BOSS 波只刷一个大目标，避免和普通分批刷怪互相挤占实体上限。
    if (nextWave % BOSS_WAVE_INTERVAL === 0) {
      spawnQueueRef.current = [
        { type: "boss", index: 0, total: 1, spawnAt: Date.now() + 360 },
      ];
      return;
    }

    const pool = ["normal"];
    if (nextWave >= 2) pool.push("shield");
    if (nextWave >= 3) pool.push("archer");
    if (nextWave >= 4) pool.push("flyer");
    if (nextWave >= 6) pool.push("mage");
    if (nextWave >= 8) pool.push("giant");

    // 分批刷怪：每 3 个一组延迟出现，低端机不会瞬间生成大量物理体。
    spawnQueueRef.current = Array.from({ length: count }, (_, index) => ({
      type: pool[
        (index + nextWave + Math.floor(Math.random() * pool.length)) %
          pool.length
      ],
      index,
      total: count,
      spawnAt: Date.now() + Math.floor(index / 3) * 780 + (index % 3) * 140,
    }));
  }, []);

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
              restitution: 0.2,
              label: "enemy-arrow",
            })
          : Matter.Bodies.rectangle(x, y, ARROW_LENGTH, 4, {
              frictionAir: 0.006,
              restitution: WALL_RESTITUTION,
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
            ? getSkillLevel(skillsRef.current, "pierce") * 2
            : 0,
        kind: options.kind || "arrow",
        color: options.color || EFFECT_COLORS.normal,
        effect: options.effect || "normal",
        bornAt: Date.now(),
        returnAt: options.returnAt || null,
        returned: false,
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
      const playerPoint = getPlayerPoint(width, height);
      const from = enemy.body.position;
      const dx = playerPoint.x - from.x;
      const dy = playerPoint.y - 42 - from.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const isFireball = kind === "fireball";
      const speed = isFireball ? 3.7 : 4.3;
      createArrow(
        "enemy",
        from.x,
        from.y,
        { x: (dx / distance) * speed, y: (dy / distance) * speed },
        isFireball ? ENEMY_ARROW_DAMAGE + 5 : ENEMY_ARROW_DAMAGE,
        {
          kind: isFireball ? "fireball" : "arrow",
          color: isFireball ? EFFECT_COLORS.fireball : "#ffb45a",
          effect: isFireball ? "fireball" : "normal",
        },
      );
    },
    [createArrow, height, width],
  );

  const firePlayerArrow = useCallback(
    (fireAngle, firePower, chargeMs = 0) => {
      if (gameOverRef.current || pausedRef.current) return;
      const now = Date.now();
      if (now - lastPlayerShotAtRef.current < PLAYER_FIRE_COOLDOWN_MS) return;
      lastPlayerShotAtRef.current = now;

      const activeArrows = arrowsRef.current.filter((arrow) => !arrow.dead);
      const availableSlots = MAX_ARROWS - activeArrows.length;
      if (availableSlots <= 0) return;

      const playerPoint = getPlayerPoint(width, height);
      const currentSkills = skillsRef.current;
      const currentStats = statsRef.current;
      const splitOffsets = getSplitAngleOffsets(
        getSkillLevel(currentSkills, "split"),
      );
      const multishotOffsets =
        getSkillLevel(currentSkills, "multishot") > 0
          ? [-12, -6, 0, 6, 12]
          : [];
      const angleOffsets = [...new Set([...splitOffsets, ...multishotOffsets])];
      const chargeLevel = getSkillLevel(currentSkills, "charge");
      const chargeRatio = Math.min(1, Math.max(0, chargeMs) / CHARGE_MAX_MS);
      const chargeMultiplier = 1 + chargeRatio * chargeLevel * 0.45;
      const baseDamage = PLAYER_DAMAGE * currentStats.attack * chargeMultiplier;
      const homingLevel = getSkillLevel(currentSkills, "homing");
      const boomerangLevel = getSkillLevel(currentSkills, "boomerang");
      const primaryEffect = getArrowEffect(currentSkills, false);

      const shockwaveLevel = getSkillLevel(currentSkills, "shockwave");
      if (shockwaveLevel > 0) {
        // 冲击波只检查玩家附近敌人，不创建额外物理体，成本稳定。
        enemiesRef.current.forEach((enemy) => {
          const distance = Math.hypot(
            enemy.body.position.x - playerPoint.x,
            enemy.body.position.y - (playerPoint.y - 42),
          );
          if (distance <= SHOCKWAVE_RADIUS + shockwaveLevel * 18) {
            applyDamageToEnemy(enemy, baseDamage * 0.55, "#d8f6ff");
            Matter.Body.setPosition(enemy.body, {
              x: enemy.body.position.x + 22 + shockwaveLevel * 8,
              y: enemy.body.position.y,
            });
          }
        });
        createSpark(playerPoint.x + 36, playerPoint.y - 42, "#d8f6ff", 320);
      }

      angleOffsets.slice(0, availableSlots).forEach((offset, index) => {
        // 分裂/多重齐发复用同一次发射，只改变角度偏移，便于控制上限。
        const isSplitArrow =
          angleOffsets.length > 1 &&
          index !== Math.floor(angleOffsets.length / 2);
        const effect =
          primaryEffect === "normal" && isSplitArrow ? "split" : primaryEffect;
        const velocity = velocityFromAim(
          clamp(fireAngle + offset, MIN_ANGLE, MAX_ANGLE),
          firePower * currentStats.arrowSpeed,
        );
        createArrow(
          "player",
          playerPoint.x + 24,
          playerPoint.y - 42,
          velocity,
          baseDamage,
          {
            color: EFFECT_COLORS[effect] || EFFECT_COLORS.normal,
            effect,
            homingLevel,
            returnAt:
              boomerangLevel > 0
                ? now + Math.max(480, 860 - boomerangLevel * 90)
                : null,
          },
        );
      });

      Haptics.impactAsync(
        chargeMs > 450
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      ).catch(() => undefined);
      shotPulse.value = 1;
      shotPulse.value = withTiming(0, { duration: 220 });
    },
    [applyDamageToEnemy, createArrow, createSpark, height, shotPulse, width],
  );

  const handleGestureEnd = useCallback(
    (finalAngle, finalPower) => {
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
    lastPlayerShotAtRef.current = 0;
    setAngle(DEFAULT_ANGLE);
    setPower(DEFAULT_POWER);
    setIsAiming(false);
    angleShared.value = DEFAULT_ANGLE;
    powerShared.value = DEFAULT_POWER;
    aimingShared.value = false;
    setRunId((value) => value + 1);
  }, [aimingShared, angleShared, powerShared]);

  useEffect(() => {
    if (width <= 0 || height <= 0) return undefined;

    const engine = Matter.Engine.create({ enableSleeping: false });
    engine.gravity.y = 1;
    engine.gravity.scale = GRAVITY_SCALE;
    const world = engine.world;
    engineRef.current = engine;
    worldRef.current = world;
    arrowsRef.current = [];
    enemiesRef.current = [];
    sparksRef.current = [];
    spawnQueueRef.current = [];
    nextWaveAtRef.current = null;

    const wallThickness = 32;
    const leftWall = Matter.Bodies.rectangle(
      -wallThickness / 2,
      height / 2,
      wallThickness,
      height * 2,
      {
        isStatic: true,
        restitution: WALL_RESTITUTION,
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
        restitution: WALL_RESTITUTION,
        label: "wall-right",
      },
    );
    const playerPoint = getPlayerPoint(width, height);
    const playerBody = Matter.Bodies.circle(
      playerPoint.x,
      playerPoint.y - 42,
      PLAYER_HIT_RADIUS,
      {
        isStatic: true,
        isSensor: true,
        label: "player",
      },
    );

    Matter.World.add(world, [leftWall, rightWall, playerBody]);
    Matter.Events.on(engine, "collisionStart", handleCollision);
    spawnWave(1);

    let frameId = 0;
    let lastTime = Date.now();

    const step = () => {
      // Matter 运行在 JS 侧，手势/瞄准动画由 Reanimated 共享值驱动。
      const now = Date.now();
      const dtMs = Math.min(32, now - lastTime || 16);
      const dt = dtMs / 1000;
      lastTime = now;

      if (!pausedRef.current && !gameOverRef.current) {
        Matter.Engine.update(engine, dtMs);

        if (spawnQueueRef.current.length > 0) {
          const dueSpawns = spawnQueueRef.current.filter(
            (item) => item.spawnAt <= now,
          );
          spawnQueueRef.current = spawnQueueRef.current.filter(
            (item) => item.spawnAt > now,
          );
          dueSpawns.forEach((item) =>
            spawnEnemy(item.type, item.index, item.total),
          );
        }

        for (const enemy of [...enemiesRef.current]) {
          const pos = enemy.body.position;
          const isFrozen = now < (enemy.frozenUntil || 0);
          const speedFactor = isFrozen ? 0.28 : 1;

          if (
            enemy.type === "archer" ||
            enemy.type === "mage" ||
            enemy.type === "boss"
          ) {
            let nextY =
              pos.y + enemy.direction * enemy.speed * speedFactor * dt;
            if (nextY < 72 || nextY > height - 82) {
              enemy.direction *= -1;
              nextY = clamp(nextY, 72, height - 82);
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
                ? 2300
                : enemy.type === "boss"
                  ? 1700
                  : ARCHER_SHOT_INTERVAL;
            if (!isFrozen && now - enemy.lastShotAt > attackInterval) {
              enemy.lastShotAt = now;
              fireEnemyArrow(
                enemy,
                enemy.type === "archer" ? "arrow" : "fireball",
              );
            }
          } else if (enemy.type === "flyer") {
            Matter.Body.setPosition(enemy.body, {
              x: pos.x - enemy.speed * speedFactor * dt,
              y: clamp(
                pos.y + Math.sin(now / 260 + enemy.phase) * 1.9,
                44,
                height - 112,
              ),
            });
          } else {
            Matter.Body.setPosition(enemy.body, {
              x: pos.x - enemy.speed * speedFactor * dt,
              y: pos.y,
            });
          }

          if (
            enemy.type !== "archer" &&
            enemy.type !== "mage" &&
            enemy.type !== "boss"
          ) {
            if (
              enemy.body.position.x < Math.max(116, width * PLAYER_ZONE_RATIO)
            ) {
              removeEnemy(enemy);
              useArcherStore
                .getState()
                .damagePlayer(enemyConfig[enemy.type].contactDamage);
              if (enemy.type === "giant") {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
                  () => undefined,
                );
              }
              createSpark(
                getPlayerPoint(width, height).x + 18,
                pos.y,
                "#ff375d",
                260,
              );
            }
          }
        }

        for (const arrow of [...arrowsRef.current]) {
          const pos = arrow.body.position;

          if (arrow.owner === "player" && !arrow.dead) {
            if (arrow.homingLevel > 0 && enemiesRef.current.length > 0) {
              const nearest = enemiesRef.current
                .filter((enemy) => !enemy.dead)
                .map((enemy) => ({
                  enemy,
                  distance: Math.hypot(
                    enemy.body.position.x - pos.x,
                    enemy.body.position.y - pos.y,
                  ),
                }))
                .sort((a, b) => a.distance - b.distance)[0];

              if (nearest && nearest.distance < 260 + arrow.homingLevel * 80) {
                const speed = Math.max(
                  4.8,
                  Math.hypot(arrow.body.velocity.x, arrow.body.velocity.y),
                );
                const dx = nearest.enemy.body.position.x - pos.x;
                const dy = nearest.enemy.body.position.y - pos.y;
                const distance = Math.max(1, Math.hypot(dx, dy));
                const steer = 0.035 + arrow.homingLevel * 0.018;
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
              const playerPoint = getPlayerPoint(width, height);
              const dx = playerPoint.x - pos.x;
              const dy = playerPoint.y - 44 - pos.y;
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

        sparksRef.current = sparksRef.current.filter(
          (spark) => now - spark.createdAt < spark.duration,
        );

        if (
          enemiesRef.current.length === 0 &&
          spawnQueueRef.current.length === 0
        ) {
          if (nextWaveAtRef.current === null) {
            nextWaveAtRef.current = now + 760;
          } else if (now >= nextWaveAtRef.current) {
            spawnWave(waveRef.current + 1);
          }
        }
      }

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
          frozen: now < (enemy.frozenUntil || 0),
          flashing: now < (enemy.flashUntil || 0),
        })),
        sparks: [...sparksRef.current],
        remainingEnemies:
          enemiesRef.current.length + spawnQueueRef.current.length,
      });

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
            level={level}
            score={score}
            wave={wave}
            angle={angle}
            power={power}
            isAiming={isAiming}
            difficulty={difficulty}
            activeSkills={activeSkillEntries}
            snapshot={snapshot}
          />
          <Animated.View
            pointerEvents="none"
            style={[styles.aimBadge, aimBadgeStyle]}
          >
            <Text style={styles.aimBadgeTitle}>AIM</Text>
            <Text style={styles.aimBadgeText}>
              {Math.round(angle)}° / {Math.round(power)}
            </Text>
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

      {!gameOver && !pausedForSkill && (
        <TouchableOpacity
          activeOpacity={0.82}
          style={styles.pauseButton}
          onPress={togglePause}
        >
          <Text style={styles.pauseButtonText}>{paused ? "继续" : "暂停"}</Text>
        </TouchableOpacity>
      )}

      {paused && !gameOver && !pausedForSkill && (
        <View pointerEvents="box-none" style={styles.pauseOverlay}>
          <View style={styles.pausePanel}>
            <Text style={styles.pauseTitle}>已暂停</Text>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.resumeButton}
              onPress={togglePause}
            >
              <Text style={styles.restartText}>继续游戏</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {pausedForSkill && (
        <View style={styles.modalOverlay}>
          <View style={styles.skillPanel}>
            <Text style={styles.panelTitle}>选择技能</Text>
            <Text style={styles.panelSubtitle}>
              每消灭 10 个敌人获得一次强化，重复选择可叠加，并提升基础属性
            </Text>
            {skillChoices.map((skill) => (
              <TouchableOpacity
                key={skill}
                activeOpacity={0.85}
                style={[
                  styles.skillButton,
                  skills[skill] && styles.skillButtonOwned,
                ]}
                onPress={() => grantSkill(skill)}
              >
                <View style={styles.skillTitleRow}>
                  <Text style={styles.skillTitle}>{SKILLS[skill].title}</Text>
                  <Text style={styles.skillLevel}>
                    Lv.{skills[skill] || 0}/{MAX_SKILL_LEVEL}
                  </Text>
                </View>
                <Text style={styles.skillDesc}>
                  {SKILLS[skill].desc}
                  {skills[skill] ? "（再次选择后效果叠加）" : ""}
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
            <Text style={styles.gameOverScore}>到达波次：{wave}</Text>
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
  aimBadgeText: {
    color: "#c8ddff",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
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
  pauseButton: {
    position: "absolute",
    right: 18,
    bottom: 18,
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
  skillTitle: {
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
