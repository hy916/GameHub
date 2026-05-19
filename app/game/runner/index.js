import { Asset } from "expo-asset";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

// 用横屏虚拟尺寸做游戏坐标，避免手机未完成旋转时仍按竖屏比例计算。
const { width: rawWidth, height: rawHeight } = Dimensions.get("window");
// 横屏宽度，所有水平移动、出生点和背景瓦片宽度都基于它。
const width = Math.max(rawWidth, rawHeight);
// 横屏高度，主要用于推导跑酷画布和控制按钮的垂直空间。
const height = Math.min(rawWidth, rawHeight);
// 大屏设备允许稍大缩放，小屏横屏限制在 1 倍，避免人物和障碍过大。
const isTablet = width >= 900 || height >= 700;
// 全局基础缩放。844x390 作为横屏参考尺寸，所有角色/障碍/按钮会跟着它缩放。
const scale = Math.min(width / 844, height / 390, isTablet ? 1.14 : 1);
// 原始背景素材的单张宽高。当前无缝图实际是双倍宽，瓦片宽度会按 2 倍计算。
const BG_SOURCE_WIDTH = 2732;
const BG_SOURCE_HEIGHT = 1534;
// 原图里道路上沿的大致 Y 坐标，用来把陆地层对齐到游戏画布中的路面位置。
const BG_ROAD_TOP = 910;
// 底部圆形控制按钮需要的命中空间，虽然按钮浮在画面上，但这里仍用于计算跑酷视觉区域。
const CONTROL_PANEL_HEIGHT = Math.max(74, Math.floor(84 * scale));
// 除控制区外的可视跑酷高度。低于 260 时强制保底，避免横屏小设备画面被压扁。
const GAME_SCENE_HEIGHT = Math.max(260, height - CONTROL_PANEL_HEIGHT);
// 游戏中道路上沿的目标位置。数值越大，陆地/地下整体越靠下。
const BG_ROAD_TOP_Y = GAME_SCENE_HEIGHT * 0.54;
// 原图里玩家脚下道路表面的 Y 坐标，用来计算人物和障碍物的落脚线。
const ROAD_SURFACE_SOURCE_Y = 1070;
// 陆地/地下素材在默认 1 倍陆地缩放下的理论渲染高度，调试面板的陆地层大小会乘在它上面。
const BG_BASE_RENDER_HEIGHT = (BG_ROAD_TOP_Y * BG_SOURCE_HEIGHT) / BG_ROAD_TOP;
// 玩家固定的水平位置。障碍物向左滚动，玩家只做跳跃/下蹲的垂直运动。
const PLAYER_X = 80;
// 玩家碰撞盒和显示图的基础尺寸，调试面板的人物大小会以它们为基准缩放。
const BASE_PLAYER_WIDTH = Math.floor(48 * scale);
const BASE_PLAYER_HEIGHT = Math.floor(58 * scale);
// 下蹲时使用的碰撞高度，不改变落脚点，只降低受击盒高度。
const BASE_PLAYER_CROUCH_HEIGHT = Math.floor(34 * scale);
// 初始地图速度。此前已按需求减半，后续速度会逐渐增长到 MAX_SPEED。
const INITIAL_SPEED = 2.5;
// 最高地图速度，限制后期难度增长上限。
const MAX_SPEED = 6;
// 跳跃重力，数值越小滞空越久，横向越容易越过乌龟等障碍。
const GRAVITY = 0.4;
// 一段跳初速度，负值表示向上；绝对值越大跳得越高越远。
const JUMP_VEL = -10;
// 二段跳初速度，略低于一段跳，避免连续跳过强。
const DOUBLE_JUMP_VEL = -8;
// 乌龟左右爬行幅度。只影响乌龟的横向摆动，不影响其他障碍。
const TURTLE_CRAWL_DISTANCE = Math.max(10, Math.floor(50 * scale));
// 能量护盾道具的显示和碰撞尺寸。
const SHIELD_SIZE = Math.floor(46 * scale);
// 护盾持续时间，单位毫秒；期间可抵消一次障碍伤害。
const SHIELD_DURATION = 26000;
// 点击下蹲时的短下蹲持续时间，单位毫秒。
const CROUCH_DURATION = 820;
// 按住超过该时间认为是长按，下蹲会持续到松手；短按则套用 CROUCH_DURATION。
const CROUCH_HOLD_THRESHOLD = 220;
// CSS 陆地层从人物脚底线向上延伸的距离，人物和障碍会站在道路中段。
const CSS_LAND_ABOVE_GROUND = Math.max(28, Math.floor(32 * scale));
// CSS 陆地层总高度。底部保留透明空间，让地下图片自然露出。
const CSS_LAND_HEIGHT = Math.max(84, Math.floor(96 * scale));
// 顶部草带高度，用来承接人物脚边的花草和地表边缘。
const CSS_LAND_GRASS_HEIGHT = Math.max(18, Math.floor(22 * scale));
// 马路主体高度，人物和障碍脚底线位于这条道路中间偏上位置。
const CSS_LAND_ROAD_HEIGHT = Math.max(48, Math.floor(54 * scale));
// 高障碍只允许二段跳从上方越过；轮胎额外允许贴地蹲下通过。
const HIGH_OBSTACLE_TYPES = new Set(["cactus", "tire"]);
// 下蹲专属障碍只能从下面钻过去，跳跃和二段跳都会撞上。
const CROUCH_ONLY_OBSTACLE_TYPES = new Set(["spider"]);
// 二段跳时，人物脚底高于障碍高度的 58% 位置才算真正越过，避免擦边也判定成功。
const HIGH_OBSTACLE_DOUBLE_JUMP_CLEAR_RATIO = 0.58;

const DEFAULT_TUNING = {
  styleLayerScale: 1, // CSS 底色/太阳/色带的整体缩放，只影响样式层，不改变陆地和碰撞线。
  styleLayerOffsetY: -50, // CSS 样式层整体上下偏移，正数向下，负数向上。
  landScale: 0.76, // CSS 陆地层和地下图片层的统一缩放，二者必须同值才能平行同步。
  landOffsetY: 130, // CSS 陆地层和地下图片层的统一上下偏移，也会影响玩家/障碍默认落脚线。
  playerScale: 0.88, // 人物显示尺寸和人物碰撞盒尺寸倍率。
  obstacleScale: 0.88, // 所有障碍物显示尺寸和障碍碰撞盒尺寸倍率。
  playerOffsetY: -12, // 人物相对道路落脚线的上下偏移，用来微调脚底是否贴路面。
  obstacleOffsetY: -12, // 障碍物相对道路落脚线的上下偏移，用来统一微调障碍贴地位置。
};

const TUNING_FIELDS = [
  // 控制 CSS 底色层和它的装饰元素。它位于陆地/地下图片层之上，用半透明颜色覆盖图片。
  {
    key: "styleLayerScale",
    label: "样式层大小",
    step: 0.04,
    min: 0.82,
    max: 1.22,
    unit: "x",
  },
  // 控制 CSS 底色层上下移动。只移动样式层，不移动道路、地下和碰撞线。
  {
    key: "styleLayerOffsetY",
    label: "样式层上下",
    step: 8,
    min: -120,
    max: 120,
    unit: "px",
  },
  // 控制 CSS 陆地层和地下图片层的统一大小。它会改变路面位置，所以人物和障碍落脚线也跟随变化。
  {
    key: "landScale",
    label: "陆地层大小",
    step: 0.04,
    min: 0.52,
    max: 1.08,
    unit: "x",
  },
  // 控制 CSS 陆地层和地下图片层的统一上下位置。正数下移，负数上移。
  {
    key: "landOffsetY",
    label: "陆地层上下",
    step: 8,
    min: -120,
    max: 130,
    unit: "px",
  },
  // 控制人物图片和人物碰撞盒大小。过大容易撞障碍，过小会降低难度。
  {
    key: "playerScale",
    label: "人物大小",
    step: 0.04,
    min: 0.62,
    max: 1.4,
    unit: "x",
  },
  // 控制全部障碍物图片和碰撞盒大小，包括石头、蜗牛、乌龟、仙人掌、彩色轮胎和蜘蛛。
  {
    key: "obstacleScale",
    label: "障碍大小",
    step: 0.04,
    min: 0.62,
    max: 1.45,
    unit: "x",
  },
  // 只调整人物上下位置，不改变陆地层。用于让脚底更准确地踩在路面上。
  {
    key: "playerOffsetY",
    label: "人物上下",
    step: 4,
    min: -80,
    max: 80,
    unit: "px",
  },
  // 只调整障碍物上下位置，不改变陆地层。用于让障碍底部和路面统一贴合。
  {
    key: "obstacleOffsetY",
    label: "障碍上下",
    step: 4,
    min: -80,
    max: 80,
    unit: "px",
  },
];

const RUNNER_ASSETS = {
  bgUnderground: require("../../../assets/images/runner/bg_underground.png"),
  playerRun: require("../../../assets/images/runner/player_run.png"),
  playerDuck: require("../../../assets/images/runner/player_duck.png"),
  playerShielded: require("../../../assets/images/runner/player_shielded.png"),
  shield: require("../../../assets/images/runner/power_shield.png"),
  obstacles: {
    rock: require("../../../assets/images/runner/obstacle_rock.png"),
    snail: require("../../../assets/images/runner/obstacle_snail.png"),
    turtle: require("../../../assets/images/runner/obstacle_turtle.png"),
    cactus: require("../../../assets/images/runner/obstacle_cactus.png"),
    tire: require("../../../assets/images/runner/obstacle_tire.png"),
    spider: require("../../../assets/images/runner/obstacle_spider.png"),
  },
};

const BASE_OBSTACLE_META = {
  rock: {
    width: Math.floor(54 * scale),
    height: Math.floor(38 * scale),
    // weight 是生成相对权重，不是百分比；数值越大，该障碍被随机刷出的机会越高。
    weight: 0.21,
  },
  snail: {
    width: Math.floor(60 * scale),
    height: Math.floor(38 * scale),
    weight: 0.2,
  },
  turtle: {
    width: Math.floor(62 * scale),
    height: Math.floor(40 * scale),
    weight: 0.18,
  },
  cactus: {
    width: Math.floor(82 * scale),
    height: Math.floor(128 * scale),
    weight: 0.23,
  },
  tire: {
    width: Math.floor(84 * scale),
    height: Math.floor(104 * scale),
    weight: 0.18,
  },
  spider: {
    width: Math.floor(60 * scale),
    height: Math.floor(500 * scale),
    weight: 0.5,
  },
};

const OBSTACLE_TYPES = Object.keys(BASE_OBSTACLE_META);
// 所有障碍权重总和。新增障碍后只要配置 weight，这里会自动纳入随机池。
const TOTAL_OBSTACLE_WEIGHT = OBSTACLE_TYPES.reduce(
  (sum, type) => sum + BASE_OBSTACLE_META[type].weight,
  0,
);

function pickObstacleType() {
  // 在 0 到总权重之间掷点，再按累计权重命中对应障碍；权重不需要加起来等于 1。
  const roll = Math.random() * TOTAL_OBSTACLE_WEIGHT;
  let cursor = 0;
  for (const type of OBSTACLE_TYPES) {
    // 例如累计到 cactus 区间时 roll 落入该区间，就生成仙人掌。
    cursor += BASE_OBSTACLE_META[type].weight;
    if (roll <= cursor) return type;
  }
  // 理论上不会走到这里；保底返回石头，避免浮点边界导致空类型。
  return "rock";
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getObstacleSize(type, obstacleScale = 1) {
  const meta = BASE_OBSTACLE_META[type] || BASE_OBSTACLE_META.rock;
  return {
    width: Math.floor(meta.width * obstacleScale),
    height: Math.floor(meta.height * obstacleScale),
  };
}

function buildRunnerLayout(tuning) {
  // 陆地层缩放是跑酷坐标的核心参数：地下图尺寸、路面 Y、人物脚底线都会跟它联动。
  const landScale = clamp(tuning.landScale, 0.52, 1.08);
  const bgRenderHeight = Math.ceil(BG_BASE_RENDER_HEIGHT * landScale);
  // bgTopOffset 是地下图片在画布中的 top。landOffsetY 允许调试时整体上下挪动地图。
  const bgTopOffset =
    BG_ROAD_TOP_Y -
    (bgRenderHeight * BG_ROAD_TOP) / BG_SOURCE_HEIGHT +
    tuning.landOffsetY;
  // 无缝 PNG 是原图水平镜像后的 2 倍宽，所以瓦片宽度按 BG_SOURCE_WIDTH * 2 计算。
  const bgTileWidth = Math.ceil(
    bgRenderHeight * ((BG_SOURCE_WIDTH * 2) / BG_SOURCE_HEIGHT),
  );
  // groundY 是道路表面在游戏画布中的 Y 坐标，人物和障碍默认都贴在这条线上。
  const groundY =
    bgTopOffset + (ROAD_SURFACE_SOURCE_Y * bgRenderHeight) / BG_SOURCE_HEIGHT;
  // 人物与障碍的缩放单独控制，方便调试碰撞难度而不改变地图视觉比例。
  const playerScaleValue = clamp(tuning.playerScale, 0.62, 1.4);
  const obstacleScaleValue = clamp(tuning.obstacleScale, 0.62, 1.45);

  return {
    bgRenderHeight, // 地下图片层实际渲染高度。
    bgTileWidth, // 地下图片和 CSS 陆地层共用的无缝瓦片宽度，滚动循环使用。
    bgTopOffset, // 地下图片层实际 top。
    groundY, // 道路表面基准线。
    playerGroundY: groundY + tuning.playerOffsetY, // 人物脚底线，可单独微调。
    obstacleGroundY: groundY + tuning.obstacleOffsetY, // 障碍底线，可单独微调。
    playerWidth: Math.floor(BASE_PLAYER_WIDTH * playerScaleValue), // 人物碰撞盒宽。
    playerHeight: Math.floor(BASE_PLAYER_HEIGHT * playerScaleValue), // 人物碰撞盒高。
    playerCrouchHeight: Math.floor(
      BASE_PLAYER_CROUCH_HEIGHT * playerScaleValue,
    ), // 下蹲碰撞高度。
    obstacleScale: obstacleScaleValue, // 障碍尺寸倍率，渲染和碰撞共用。
    styleLayerScale: clamp(tuning.styleLayerScale, 0.82, 1.22), // CSS 样式层倍率。
    styleLayerOffsetY: tuning.styleLayerOffsetY, // CSS 样式层上下偏移。
  };
}

function getObstacleLeft(obs, offset = 0) {
  if (obs.type !== "turtle") return obs.x;
  return obs.x + Math.sin(offset * 0.055 + obs.phase) * TURTLE_CRAWL_DISTANCE;
}

function isOverlapping(a, b) {
  return (
    a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom
  );
}

function RunnerImage({ source, style, resizeMode = "contain" }) {
  if (Platform.OS !== "web") {
    return <Image source={source} style={style} resizeMode={resizeMode} />;
  }

  const asset = Asset.fromModule(source);
  const backgroundSize = resizeMode === "stretch" ? "100% 100%" : resizeMode;

  return (
    <View
      style={[
        style,
        {
          backgroundImage: `url("${asset.localUri || asset.uri}")`,
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          backgroundSize,
        },
      ]}
    />
  );
}

export default function RunnerGame() {
  const [obstacles, setObstacles] = useState([]);
  const [powerups, setPowerups] = useState([]);
  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [jumpCount, setJumpCount] = useState(0); // 0 = ground, 1 = first jump, 2 = double jump
  const [shieldCharges, setShieldCharges] = useState(0);
  const [shieldExpiresAt, setShieldExpiresAt] = useState(0);
  const [isCrouching, setIsCrouching] = useState(false);
  const [worldOffset, setWorldOffset] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tuning, setTuning] = useState(DEFAULT_TUNING);

  const layout = buildRunnerLayout(tuning);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const playerYRef = useRef(layout.playerGroundY - layout.playerHeight);
  const playerVyRef = useRef(0);
  const playerY = useSharedValue(layout.playerGroundY - layout.playerHeight);
  const playerScale = useSharedValue(1);
  const playerRotation = useSharedValue(0);

  const obstaclesRef = useRef(obstacles);
  obstaclesRef.current = obstacles;
  const powerupsRef = useRef(powerups);
  powerupsRef.current = powerups;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const pausedRef = useRef(isPaused);
  pausedRef.current = isPaused;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const jumpCountRef = useRef(jumpCount);
  jumpCountRef.current = jumpCount;
  const shieldChargesRef = useRef(shieldCharges);
  shieldChargesRef.current = shieldCharges;
  const shieldExpiresAtRef = useRef(shieldExpiresAt);
  shieldExpiresAtRef.current = shieldExpiresAt;
  const isCrouchingRef = useRef(isCrouching);
  isCrouchingRef.current = isCrouching;
  const worldOffsetRef = useRef(worldOffset);
  worldOffsetRef.current = worldOffset;

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const crouchTimerRef = useRef(null);
  const crouchStartedAtRef = useRef(0);
  const overlayOpacity = useSharedValue(0);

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
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  useEffect(() => {
    if (jumpCountRef.current === 0) {
      const groundedTop = layout.playerGroundY - layout.playerHeight;
      playerYRef.current = groundedTop;
      playerY.value = groundedTop;
    }
  }, [layout.playerGroundY, layout.playerHeight, playerY]);

  const clearShield = useCallback(() => {
    shieldChargesRef.current = 0;
    shieldExpiresAtRef.current = 0;
    setShieldCharges(0);
    setShieldExpiresAt(0);
  }, []);

  const spawnEntity = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current || pausedRef.current)
      return;
    const currentLayout = layoutRef.current;

    if (
      Math.random() < 0.16 &&
      shieldChargesRef.current === 0 &&
      powerupsRef.current.length === 0
    ) {
      setPowerups((p) => [
        ...p,
        {
          id: Date.now() + Math.random(),
          x: width + SHIELD_SIZE,
          width: SHIELD_SIZE,
          height: SHIELD_SIZE,
          phase: Math.random() * Math.PI * 2,
          type: "shield",
        },
      ]);
      return;
    }

    const type = pickObstacleType();
    const meta = getObstacleSize(type, currentLayout.obstacleScale);
    setObstacles((p) => [
      ...p,
      {
        id: Date.now() + Math.random(),
        x: width + meta.width,
        width: meta.width,
        height: meta.height,
        phase: Math.random() * Math.PI * 2,
        type,
      },
    ]);
  }, []);

  const clearCrouch = useCallback(() => {
    if (crouchTimerRef.current) {
      clearTimeout(crouchTimerRef.current);
      crouchTimerRef.current = null;
    }
    isCrouchingRef.current = false;
    setIsCrouching(false);
  }, []);

  const holdCrouch = useCallback(() => {
    if (
      !gameStartedRef.current ||
      gameOverRef.current ||
      jumpCountRef.current !== 0
    )
      return;
    if (crouchTimerRef.current) {
      clearTimeout(crouchTimerRef.current);
      crouchTimerRef.current = null;
    }
    crouchStartedAtRef.current = Date.now();
    isCrouchingRef.current = true;
    setIsCrouching(true);
  }, []);

  const releaseCrouch = useCallback(() => {
    if (!isCrouchingRef.current) return;
    const elapsed = Date.now() - crouchStartedAtRef.current;

    if (elapsed < CROUCH_HOLD_THRESHOLD) {
      if (crouchTimerRef.current) clearTimeout(crouchTimerRef.current);
      crouchTimerRef.current = setTimeout(() => {
        isCrouchingRef.current = false;
        setIsCrouching(false);
        crouchTimerRef.current = null;
      }, CROUCH_DURATION);
      return;
    }

    clearCrouch();
  }, [clearCrouch]);

  const jump = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    const jc = jumpCountRef.current;
    if (jc >= 2) return;
    if (isCrouchingRef.current) {
      clearCrouch();
    }

    if (jc === 0) {
      playerVyRef.current = JUMP_VEL;
      jumpCountRef.current = 1;
      setJumpCount(1);
      playerScale.value = withSpring(0.85, { damping: 10 });
      playerRotation.value = withSpring(-15, { damping: 15 });
    } else if (jc === 1) {
      playerVyRef.current = DOUBLE_JUMP_VEL;
      jumpCountRef.current = 2;
      setJumpCount(2);
      playerScale.value = withSpring(0.75, { damping: 10 });
      playerRotation.value = withSpring(-30, { damping: 15 });
    }
  }, [clearCrouch, playerRotation, playerScale]);

  const endGame = useCallback(() => {
    setGameOver(true);
    setIsPaused(false);
    gameOverRef.current = true;
    gameStartedRef.current = false;
    pausedRef.current = false;
    clearCrouch();
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, [clearCrouch]);

  const pauseGame = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current || pausedRef.current)
      return;
    pausedRef.current = true;
    setIsPaused(true);
    clearCrouch();
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
  }, [clearCrouch]);

  const gameLoopFn = useCallback(() => {
    if (gameOverRef.current || pausedRef.current) return;

    const curSpeed = speedRef.current;
    const currentLayout = layoutRef.current;
    const now = Date.now();
    if (
      shieldChargesRef.current > 0 &&
      shieldExpiresAtRef.current > 0 &&
      now >= shieldExpiresAtRef.current
    ) {
      clearShield();
    }
    const nextOffset = worldOffsetRef.current + curSpeed;
    worldOffsetRef.current = nextOffset;
    setWorldOffset(nextOffset);

    // Move obstacles
    setObstacles((p) => {
      const updated = [];
      for (const obs of p) {
        const size = getObstacleSize(obs.type, currentLayout.obstacleScale);
        const newX = obs.x - curSpeed;
        if (newX < -size.width - 40) continue;
        updated.push({ ...obs, x: newX });
      }
      return updated;
    });

    setPowerups((p) => {
      const updated = [];
      for (const item of p) {
        const newX = item.x - curSpeed;
        if (newX < -item.width - 40) continue;
        updated.push({ ...item, x: newX });
      }
      return updated;
    });

    // Player physics
    let py = playerYRef.current;
    let vy = playerVyRef.current;
    vy += GRAVITY;
    py += vy;

    const playerGroundTop =
      currentLayout.playerGroundY - currentLayout.playerHeight;
    if (py >= playerGroundTop) {
      py = playerGroundTop;
      vy = 0;
      if (jumpCountRef.current > 0) {
        jumpCountRef.current = 0;
        setJumpCount(0);
        playerScale.value = withSpring(1, { damping: 10 });
        playerRotation.value = withSpring(0, { damping: 10 });
      }
    }
    if (py < playerGroundTop && isCrouchingRef.current) {
      clearCrouch();
    }

    playerYRef.current = py;
    playerVyRef.current = vy;
    playerY.value = py;

    // Collision detection
    const playerBottom = py + currentLayout.playerHeight;
    const playerHitHeight = isCrouchingRef.current
      ? currentLayout.playerCrouchHeight
      : currentLayout.playerHeight * 0.88;
    const playerBox = {
      left: PLAYER_X + currentLayout.playerWidth * 0.12,
      right: PLAYER_X + currentLayout.playerWidth * 0.88,
      top: playerBottom - playerHitHeight,
      bottom: playerBottom,
    };

    for (const item of powerupsRef.current) {
      const bob = Math.sin(nextOffset * 0.08 + item.phase) * 5 * scale;
      const itemTop =
        currentLayout.playerGroundY -
        currentLayout.playerHeight -
        item.height * 0.45 +
        bob;
      const itemBox = {
        left: item.x + item.width * 0.16,
        right: item.x + item.width * 0.84,
        top: itemTop + item.height * 0.16,
        bottom: itemTop + item.height * 0.84,
      };

      if (isOverlapping(playerBox, itemBox)) {
        const expiresAt = Date.now() + SHIELD_DURATION;
        shieldChargesRef.current = 1;
        shieldExpiresAtRef.current = expiresAt;
        setShieldCharges(1);
        setShieldExpiresAt(expiresAt);
        setPowerups((p) => p.filter((powerup) => powerup.id !== item.id));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    }

    for (const obs of obstaclesRef.current) {
      const size = getObstacleSize(obs.type, currentLayout.obstacleScale);
      const obsLeft = getObstacleLeft(obs, nextOffset);
      const obstacleBox = {
        left: obsLeft + size.width * 0.12,
        right: obsLeft + size.width * 0.88,
        top:
          currentLayout.obstacleGroundY -
          size.height +
          (obs.type === "tire" ? size.height * 0.08 : size.height * 0.05),
        bottom:
          currentLayout.obstacleGroundY -
          (obs.type === "tire" ? size.height * 0.05 : 0),
      };

      const obstacleHeight = obstacleBox.bottom - obstacleBox.top;
      const horizontalOverlap =
        playerBox.right > obstacleBox.left &&
        playerBox.left < obstacleBox.right;
      const isHighObstacle = HIGH_OBSTACLE_TYPES.has(obs.type);
      const isCrouchOnlyObstacle = CROUCH_ONLY_OBSTACLE_TYPES.has(obs.type);
      const clearedByCrouch =
        (obs.type === "tire" || isCrouchOnlyObstacle) &&
        isCrouchingRef.current &&
        jumpCountRef.current === 0;
      const clearedByDoubleJump =
        isHighObstacle &&
        jumpCountRef.current === 2 &&
        playerBox.bottom <=
          obstacleBox.top +
            obstacleHeight * HIGH_OBSTACLE_DOUBLE_JUMP_CLEAR_RATIO;
      // 蜘蛛是下蹲专属障碍：只看水平通过窗口，跳跃和二段跳都不会放行。
      const didHit = isCrouchOnlyObstacle
        ? horizontalOverlap && !clearedByCrouch
        : isHighObstacle
          ? horizontalOverlap && !clearedByCrouch && !clearedByDoubleJump
          : isOverlapping(playerBox, obstacleBox);

      if (didHit) {
        if (shieldChargesRef.current > 0) {
          clearShield();
          setObstacles((p) => p.filter((obstacle) => obstacle.id !== obs.id));
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          continue;
        }

        endGame();
        return;
      }
    }

    // Score
    setScore((s) => s + curSpeed / 5);
    if (speedRef.current < MAX_SPEED) {
      setSpeed((s) => s + 0.001);
    }

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [clearCrouch, clearShield, endGame, playerRotation, playerScale, playerY]);

  const startGame = useCallback(() => {
    const currentLayout = layoutRef.current;
    const playerGroundTop =
      currentLayout.playerGroundY - currentLayout.playerHeight;
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    setGameStarted(true);
    gameStartedRef.current = true;
    setIsPaused(false);
    pausedRef.current = false;
    setObstacles([]);
    setPowerups([]);
    setScore(0);
    setSpeed(INITIAL_SPEED);
    setGameOver(false);
    gameOverRef.current = false;
    setJumpCount(0);
    jumpCountRef.current = 0;
    clearShield();
    clearCrouch();
    setWorldOffset(0);
    overlayOpacity.value = 0;
    playerY.value = playerGroundTop;
    playerScale.value = 1;
    playerRotation.value = 0;
    playerYRef.current = playerGroundTop;
    playerVyRef.current = 0;
    worldOffsetRef.current = 0;

    spawnTimerRef.current = setInterval(spawnEntity, 2100);
    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [
    clearCrouch,
    clearShield,
    gameLoopFn,
    overlayOpacity,
    playerRotation,
    playerScale,
    playerY,
    spawnEntity,
  ]);

  const restartGame = useCallback(() => {
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    startGame();
  }, [startGame]);

  const resumeGame = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current || !pausedRef.current)
      return;
    pausedRef.current = false;
    setIsPaused(false);
    if (!spawnTimerRef.current) {
      spawnTimerRef.current = setInterval(spawnEntity, 2100);
    }
    if (!gameLoopRef.current) {
      gameLoopRef.current = requestAnimationFrame(gameLoopFn);
    }
  }, [gameLoopFn, spawnEntity]);

  useEffect(() => {
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
      if (crouchTimerRef.current) clearTimeout(crouchTimerRef.current);
    };
  }, []);

  const playerAnimStyle = useAnimatedStyle(() => ({
    top: playerY.value,
    transform: [
      { scale: playerScale.value },
      { rotate: `${playerRotation.value}deg` },
    ],
  }));

  const handleJumpButton = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!gameStarted) {
      startGame();
    } else {
      jump();
    }
  }, [gameStarted, jump, startGame]);

  const handleCrouchPressIn = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!gameStartedRef.current) {
      startGame();
    }
    holdCrouch();
  }, [holdCrouch, startGame]);

  const handleCrouchPressOut = useCallback(() => {
    releaseCrouch();
  }, [releaseCrouch]);

  const openDebug = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pauseGame();
    setShowDebug(true);
  }, [pauseGame]);

  const closeDebug = useCallback(() => {
    setShowDebug(false);
    resumeGame();
  }, [resumeGame]);

  const openSettings = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pauseGame();
    setShowSettings(true);
  }, [pauseGame]);

  const closeSettings = useCallback(() => {
    setShowSettings(false);
    resumeGame();
  }, [resumeGame]);

  const closeHelp = useCallback(() => {
    setShowHelp(false);
    resumeGame();
  }, [resumeGame]);

  const updateTuning = useCallback((key, direction) => {
    const field = TUNING_FIELDS.find((item) => item.key === key);
    if (!field) return;
    setTuning((current) => ({
      ...current,
      [key]: Number(
        clamp(
          current[key] + field.step * direction,
          field.min,
          field.max,
        ).toFixed(2),
      ),
    }));
  }, []);

  const isRunningOnRoad = gameStarted && !gameOver && jumpCount === 0;
  const limbCycle = worldOffset * 0.42;
  const stride = Math.sin(limbCycle);
  const counterStride = Math.sin(limbCycle + Math.PI);
  const showRunLimbs = isRunningOnRoad && !isCrouching;
  const runShadowStyle = isRunningOnRoad
    ? {
        opacity: 0.24 + Math.abs(stride) * 0.12,
        transform: [{ scaleX: 0.92 + Math.abs(stride) * 0.18 }],
      }
    : null;

  const renderScrollingLayer = (source, factor, zIndex) => {
    const offset = (worldOffset * factor) % layout.bgTileWidth;
    return (
      <>
        <RunnerImage
          source={source}
          style={[
            styles.backgroundLayer,
            {
              left: -offset,
              top: layout.bgTopOffset,
              width: layout.bgTileWidth,
              height: layout.bgRenderHeight,
              zIndex,
            },
          ]}
          resizeMode="stretch"
        />
        <RunnerImage
          source={source}
          style={[
            styles.backgroundLayer,
            {
              left: -offset + layout.bgTileWidth,
              top: layout.bgTopOffset,
              width: layout.bgTileWidth,
              height: layout.bgRenderHeight,
              zIndex,
            },
          ]}
          resizeMode="stretch"
        />
      </>
    );
  };

  const renderCssLandLayer = () => {
    const landTileWidth = Math.max(layout.bgTileWidth, width);
    const offset = worldOffset % landTileWidth;
    const top = layout.groundY - CSS_LAND_ABOVE_GROUND - 30; //地面高低调节

    return (
      <>
        <View
          pointerEvents="none"
          style={[
            styles.cssLandLayer,
            {
              left: 0,
              right: 0,
              top,
              height: CSS_LAND_HEIGHT,
            },
          ]}
        >
          <View style={styles.cssLandGrass} />
          <View style={styles.cssLandRoad} />
          <View style={styles.cssLandLowerEdge} />
        </View>
        {[-1, 0, 1].map((tileIndex) => (
          <View
            key={`css-land-detail-${tileIndex}`}
            pointerEvents="none"
            style={[
              styles.cssLandDetailLayer,
              {
                top,
                width: landTileWidth,
                height: CSS_LAND_HEIGHT,
                transform: [
                  { translateX: -offset + landTileWidth * tileIndex },
                ],
              },
            ]}
          >
            <View style={styles.cssLandGrassMarks} />
            <View style={styles.cssLandRoadDashes} />
          </View>
        ))}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <TouchableOpacity
        activeOpacity={0.82}
        hitSlop={14}
        style={styles.debugBtn}
        onPress={openDebug}
      >
        <Text style={styles.debugBtnText}>调试</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.82}
        hitSlop={14}
        style={styles.settingsBtn}
        onPress={openSettings}
      >
        <Text style={styles.settingsBtnText}>⚙</Text>
      </TouchableOpacity>

      <View style={styles.gameArea}>
        <View pointerEvents="none" style={styles.cssSkyBase} />
        <View
          pointerEvents="none"
          style={[
            styles.cssBackdrop,
            {
              transform: [
                { translateY: layout.styleLayerOffsetY },
                { scale: layout.styleLayerScale },
              ],
            },
          ]}
        >
          <View style={styles.cssSun} />
          <View style={styles.cssCloudBand} />
          <View style={styles.cssHorizon} />
        </View>
        {renderScrollingLayer(RUNNER_ASSETS.bgUnderground, 1, 1)}
        {renderCssLandLayer()}

        {/* Obstacles */}
        {obstacles.map((obs) => {
          const size = getObstacleSize(obs.type, layout.obstacleScale);
          return (
            <RunnerImage
              key={obs.id}
              source={RUNNER_ASSETS.obstacles[obs.type]}
              style={[
                styles.obstacleAsset,
                {
                  left: getObstacleLeft(obs, worldOffset),
                  top:
                    layout.obstacleGroundY -
                    size.height +
                    (obs.type === "spider" ? -50 : 0),
                  width: size.width,
                  height: size.height,
                },
              ]}
              resizeMode="contain"
            />
          );
        })}

        {powerups.map((item) => (
          <RunnerImage
            key={item.id}
            source={RUNNER_ASSETS.shield}
            style={[
              styles.powerup,
              {
                left: item.x,
                top:
                  layout.playerGroundY -
                  layout.playerHeight -
                  item.height * 0.45 +
                  Math.sin(worldOffset * 0.08 + item.phase) * 5 * scale,
                width: item.width,
                height: item.height,
              },
            ]}
            resizeMode="contain"
          />
        ))}

        {/* Player */}
        <Animated.View
          style={[
            styles.player,
            {
              width: layout.playerWidth,
              height: layout.playerHeight,
            },
            playerAnimStyle,
          ]}
        >
          {isRunningOnRoad && (
            <View
              style={[
                styles.runShadow,
                {
                  width: layout.playerWidth * 1.6,
                },
                runShadowStyle,
              ]}
            />
          )}
          {shieldCharges > 0 && isCrouching && (
            <View
              style={[
                styles.shieldAura,
                {
                  width: layout.playerWidth * 1.85,
                  height: layout.playerHeight * 1.15,
                  borderRadius: layout.playerHeight,
                },
              ]}
            />
          )}
          <RunnerImage
            source={
              isCrouching
                ? RUNNER_ASSETS.playerDuck
                : shieldCharges > 0
                  ? RUNNER_ASSETS.playerShielded
                  : RUNNER_ASSETS.playerRun
            }
            style={[
              styles.playerImage,
              {
                width: layout.playerWidth * 1.62,
                height: layout.playerHeight * 1.34,
              },
              shieldCharges > 0 && !isCrouching && styles.playerShieldedImage,
              isCrouching && styles.playerDuckImage,
              shieldCharges > 0 &&
                !isCrouching && {
                  width: layout.playerWidth * 1.9,
                  height: layout.playerHeight * 1.58,
                },
              isCrouching && {
                width: layout.playerWidth * 1.46,
                height: layout.playerHeight * 1.18,
              },
            ]}
            resizeMode="contain"
          />
          {showRunLimbs && (
            <View pointerEvents="none" style={styles.playerLimbLayer}>
              <View
                style={[
                  styles.runLimb,
                  styles.runArmMotion,
                  {
                    width: layout.playerWidth * 0.48,
                    height: Math.max(4, Math.floor(5 * scale)),
                    left: -layout.playerWidth * 0.1,
                    top: layout.playerHeight * 0.24,
                    opacity: 0.34 + Math.abs(stride) * 0.28,
                    transform: [
                      { rotate: `${-18 + stride * 34}deg` },
                      { translateX: stride * 4 * scale },
                    ],
                  },
                ]}
              />
              <View
                style={[
                  styles.runLimb,
                  styles.runArmMotion,
                  {
                    width: layout.playerWidth * 0.4,
                    height: Math.max(4, Math.floor(5 * scale)),
                    right: -layout.playerWidth * 0.24,
                    top: layout.playerHeight * 0.23,
                    opacity: 0.3 + Math.abs(counterStride) * 0.25,
                    transform: [
                      { rotate: `${18 + counterStride * 30}deg` },
                      { translateX: counterStride * 4 * scale },
                    ],
                  },
                ]}
              />
              <View
                style={[
                  styles.runLimb,
                  styles.runLegMotion,
                  {
                    width: layout.playerWidth * 0.58,
                    height: Math.max(5, Math.floor(6 * scale)),
                    left: -layout.playerWidth * 0.08,
                    bottom: layout.playerHeight * 0.02,
                    opacity: 0.36 + Math.abs(counterStride) * 0.28,
                    transform: [
                      { rotate: `${12 + counterStride * 36}deg` },
                      { translateX: counterStride * 5 * scale },
                    ],
                  },
                ]}
              />
              <View
                style={[
                  styles.runLimb,
                  styles.runLegMotion,
                  {
                    width: layout.playerWidth * 0.56,
                    height: Math.max(5, Math.floor(6 * scale)),
                    right: -layout.playerWidth * 0.2,
                    bottom: layout.playerHeight * 0.04,
                    opacity: 0.34 + Math.abs(stride) * 0.28,
                    transform: [
                      { rotate: `${-10 + stride * 34}deg` },
                      { translateX: stride * 5 * scale },
                    ],
                  },
                ]}
              />
            </View>
          )}
        </Animated.View>

        {!gameStarted && (
          <View style={styles.startWrap}>
            <Text style={styles.startTitle}>酷跑闯关</Text>
            <Text style={styles.startDesc}>
              左侧下蹲，右侧跳跃；连续点击跳跃触发二段跳。
            </Text>
            <TouchableOpacity style={styles.startBtn} onPress={startGame}>
              <Text style={styles.startBtnText}>点击开始</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <View style={styles.controlsPanel} pointerEvents="box-none">
        <Pressable
          style={({ pressed }) => [
            styles.controlButton,
            styles.crouchButton,
            pressed && styles.controlButtonPressed,
          ]}
          onPressIn={handleCrouchPressIn}
          onPressOut={handleCrouchPressOut}
        >
          <Text style={styles.controlButtonLabel}>下蹲</Text>
          <Text style={styles.controlButtonHint}>点击 / 长按</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.controlButton,
            styles.jumpButton,
            pressed && styles.controlButtonPressed,
          ]}
          onPress={handleJumpButton}
        >
          <Text style={styles.controlButtonLabel}>
            {gameStarted ? "跳跃" : "开始"}
          </Text>
          <Text style={styles.controlButtonHint}>连点二段跳</Text>
        </Pressable>
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>
              距离：{Math.floor(score / 10)}m
            </Text>
            {bestScore > 0 && (
              <Text style={styles.bestText}>
                最高：{Math.floor(bestScore / 10)}m
              </Text>
            )}
            <TouchableOpacity
              style={styles.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                restartGame();
              }}
            >
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>
                左侧按钮控制下蹲，点击会短暂下蹲，长按会持续下蹲；右侧按钮控制跳跃，空中再次点击可触发二段跳。石头、蜗牛需要跳过；乌龟会左右慢慢爬行；仙人掌很高，需要二段跳；彩色轮胎可二段跳越过，也可下蹲通过；蜘蛛只能下蹲钻过去。拾取蓝色能量护盾后，可抵消一次障碍伤害。
              </Text>
            </ScrollView>
            <TouchableOpacity style={s.helpCloseBtn} onPress={closeHelp}>
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={showSettings} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={styles.settingsPanel}>
            <View style={styles.settingsHeader}>
              <Text style={styles.settingsTitle}>设置</Text>
              <TouchableOpacity
                style={styles.settingsCloseBtn}
                onPress={closeSettings}
              >
                <Text style={styles.settingsCloseText}>关闭</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.settingsAction}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowSettings(false);
                restartGame();
              }}
            >
              <Text style={styles.settingsActionText}>重新开始</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.settingsAction}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowSettings(false);
                setShowHelp(true);
              }}
            >
              <Text style={styles.settingsActionText}>玩法说明</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.settingsAction, styles.settingsExitAction]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowSettings(false);
                router.back();
              }}
            >
              <Text
                style={[styles.settingsActionText, styles.settingsExitText]}
              >
                退出游戏
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={showDebug} transparent animationType="fade">
        <View style={styles.debugOverlay}>
          <View style={styles.debugPanel}>
            <View style={styles.debugHeader}>
              <Text style={styles.debugTitle}>金手指</Text>
              <TouchableOpacity
                style={styles.debugCloseBtn}
                onPress={closeDebug}
              >
                <Text style={styles.debugCloseText}>关闭</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.debugFieldList}>
              {TUNING_FIELDS.map((field) => (
                <View key={field.key} style={styles.debugFieldRow}>
                  <Text style={styles.debugFieldLabel}>{field.label}</Text>
                  <Pressable
                    style={styles.debugStepBtn}
                    onPress={() => updateTuning(field.key, -1)}
                  >
                    <Text style={styles.debugStepText}>-</Text>
                  </Pressable>
                  <Text style={styles.debugValueText}>
                    {tuning[field.key].toFixed(field.unit === "x" ? 2 : 0)}
                    {field.unit}
                  </Text>
                  <Pressable
                    style={styles.debugStepBtn}
                    onPress={() => updateTuning(field.key, 1)}
                  >
                    <Text style={styles.debugStepText}>+</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.debugResetBtn}
              onPress={() => setTuning(DEFAULT_TUNING)}
            >
              <Text style={styles.debugResetText}>恢复默认</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  helpCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fdf6e3" },
  debugBtn: {
    position: "absolute",
    left: 12,
    top: 10,
    minWidth: 68,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#263a55",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    zIndex: 200,
    elevation: 20,
  },
  debugBtnText: { color: "#fff", fontSize: 14, fontWeight: "900" },
  settingsBtn: {
    position: "absolute",
    right: 12,
    top: 10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(38, 58, 85, 0.92)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 200,
    elevation: 20,
  },
  settingsBtnText: { color: "#fff", fontSize: 23, fontWeight: "900" },
  gameArea: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#bfeff2",
  },
  cssSkyBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(191, 239, 242, 0.72)",
    ...(Platform.OS === "web"
      ? {
          backgroundImage:
            "linear-gradient(180deg, rgba(185,237,242,0.72) 0%, rgba(223,246,229,0.64) 58%, rgba(247,239,197,0.52) 100%)",
        }
      : {}),
    // 这个底色层必须高于陆地/地下图片层，用半透明色统一压住图片色调。
    zIndex: 3,
  },
  cssBackdrop: {
    ...StyleSheet.absoluteFillObject,
    // 太阳、云带和地平线装饰在 cssSkyBase 之上，但仍低于人物和障碍物。
    zIndex: 4,
  },
  cssSun: {
    position: "absolute",
    right: "22%",
    top: "18%",
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#ffd766",
    borderWidth: 8,
    borderColor: "rgba(255, 238, 142, 0.5)",
  },
  cssCloudBand: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "38%",
    height: 46,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
  },
  cssHorizon: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "58%",
    height: 3,
    backgroundColor: "rgba(114, 185, 159, 0.28)",
  },
  backgroundLayer: {
    position: "absolute",
  },
  cssLandLayer: {
    position: "absolute",
    overflow: "hidden",
    zIndex: 2,
  },
  cssLandDetailLayer: {
    position: "absolute",
    overflow: "hidden",
    zIndex: 2,
  },
  cssLandGrass: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: CSS_LAND_GRASS_HEIGHT,
    backgroundColor: "rgba(119, 176, 76, 0.66)",
    borderTopWidth: 1,
    borderTopColor: "rgba(238, 246, 170, 0.9)",
  },
  cssLandRoad: {
    position: "absolute",
    left: 0,
    right: 0,
    top: CSS_LAND_GRASS_HEIGHT - 2,
    height: CSS_LAND_ROAD_HEIGHT,
    backgroundColor: "rgba(229, 203, 155, 0.92)",
    borderTopWidth: 2,
    borderTopColor: "rgba(255, 242, 183, 0.9)",
    borderBottomWidth: 2,
    borderBottomColor: "rgba(139, 102, 66, 0.44)",
  },
  cssLandGrassMarks: {
    position: "absolute",
    left: 0,
    right: 0,
    top: Math.max(2, Math.floor(3 * scale)),
    height: CSS_LAND_GRASS_HEIGHT,
    opacity: 0.78,
    ...(Platform.OS === "web"
      ? {
          backgroundImage:
            "repeating-linear-gradient(90deg, rgba(57,126,46,0.74) 0 3px, transparent 3px 30px)",
        }
      : {
          borderTopWidth: 2,
          borderTopColor: "rgba(57,126,46,0.36)",
        }),
  },
  cssLandRoadDashes: {
    position: "absolute",
    left: 0,
    right: 0,
    top: CSS_LAND_GRASS_HEIGHT + CSS_LAND_ROAD_HEIGHT * 0.48,
    height: Math.max(3, Math.floor(4 * scale)),
    backgroundColor: "transparent",
    borderTopWidth: Math.max(3, Math.floor(4 * scale)),
    borderTopColor: "rgba(129, 105, 81, 0.34)",
    borderStyle: "dashed",
    ...(Platform.OS === "web"
      ? {
          borderStyle: "dashed",
        }
      : {}),
  },
  cssLandLowerEdge: {
    position: "absolute",
    left: 0,
    right: 0,
    top: CSS_LAND_GRASS_HEIGHT + CSS_LAND_ROAD_HEIGHT - 3,
    height: Math.max(10, Math.floor(12 * scale)),
    backgroundColor: "rgba(126, 83, 48, 0.42)",
  },
  obstacleAsset: {
    position: "absolute",
    zIndex: 80,
  },
  powerup: {
    position: "absolute",
    zIndex: 85,
  },
  player: {
    position: "absolute",
    left: PLAYER_X,
    justifyContent: "flex-end",
    alignItems: "center",
    zIndex: 90,
  },
  playerImage: {},
  playerShieldedImage: {},
  playerDuckImage: {},
  playerLimbLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 4,
  },
  runLimb: {
    position: "absolute",
    borderRadius: 999,
  },
  runArmMotion: {
    backgroundColor: "rgba(205, 248, 31, 0.7)",
    borderWidth: 1,
    borderColor: "rgba(25, 31, 55, 0.34)",
  },
  runLegMotion: {
    backgroundColor: "rgba(17, 22, 48, 0.48)",
    borderWidth: 1,
    borderColor: "rgba(90, 206, 235, 0.3)",
  },
  runShadow: {
    position: "absolute",
    bottom: -2,
    height: 8,
    borderRadius: 8,
    backgroundColor: "rgba(27, 19, 14, 0.45)",
  },
  shieldAura: {
    position: "absolute",
    bottom: -5,
    borderWidth: 3,
    borderColor: "rgba(50, 185, 255, 0.78)",
    backgroundColor: "rgba(78, 210, 255, 0.16)",
    shadowColor: "#23b9ff",
    shadowOpacity: 0.65,
    shadowRadius: 10,
    elevation: 8,
  },
  startWrap: {
    position: "absolute",
    top: "25%",
    alignSelf: "center",
    alignItems: "center",
    gap: 8,
    zIndex: 22,
  },
  startTitle: { fontSize: 28, fontWeight: "bold", color: "#2c3e50" },
  startDesc: { fontSize: 14, color: "#34495e", textAlign: "center" },
  startBtn: {
    backgroundColor: "#e74c3c",
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
    overflow: "hidden",
    marginTop: 8,
  },
  startBtnText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#fff",
  },
  controlsPanel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: Math.max(106, CONTROL_PANEL_HEIGHT + 24),
    zIndex: 160,
    elevation: 18,
  },
  controlButton: {
    position: "absolute",
    bottom: 18,
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 12,
  },
  crouchButton: {
    left: 22,
    backgroundColor: "rgba(39, 54, 76, 0.66)",
    borderColor: "rgba(255,255,255,0.38)",
  },
  jumpButton: {
    right: 22,
    backgroundColor: "rgba(232, 92, 63, 0.68)",
    borderColor: "rgba(255,255,255,0.42)",
  },
  controlButtonPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.76,
  },
  controlButtonLabel: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
  },
  controlButtonHint: {
    color: "rgba(255,255,255,0.76)",
    fontSize: 9,
    fontWeight: "700",
    marginTop: 2,
  },
  settingsPanel: {
    width: "82%",
    maxWidth: 380,
    backgroundColor: "#fff",
    borderRadius: 8,
    padding: 18,
  },
  settingsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  settingsTitle: {
    color: "#263a55",
    fontSize: 20,
    fontWeight: "900",
  },
  settingsCloseBtn: {
    borderRadius: 8,
    backgroundColor: "#e9eef6",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  settingsCloseText: {
    color: "#263a55",
    fontSize: 12,
    fontWeight: "900",
  },
  settingsAction: {
    height: 48,
    borderRadius: 8,
    backgroundColor: "#eef5ff",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#d9e8fb",
  },
  settingsActionText: {
    color: "#263a55",
    fontSize: 16,
    fontWeight: "900",
  },
  settingsExitAction: {
    backgroundColor: "#fff0ed",
    borderColor: "#ffd2c8",
  },
  settingsExitText: {
    color: "#d64d35",
  },
  debugOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.06)",
    justifyContent: "center",
    alignItems: "center",
  },
  debugPanel: {
    width: "88%",
    maxWidth: 560,
    maxHeight: "84%",
    backgroundColor: "rgba(255,255,255,0.68)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.78)",
    borderRadius: 8,
    padding: 18,
  },
  debugHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  debugTitle: {
    color: "#263a55",
    fontSize: 20,
    fontWeight: "900",
  },
  debugCloseBtn: {
    borderRadius: 8,
    backgroundColor: "rgba(233,238,246,0.76)",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  debugCloseText: {
    color: "#263a55",
    fontSize: 12,
    fontWeight: "900",
  },
  debugFieldList: {
    maxHeight: 290,
  },
  debugFieldRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.34)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(238,241,245,0.5)",
  },
  debugFieldLabel: {
    flex: 1,
    color: "#34495e",
    fontSize: 14,
    fontWeight: "800",
  },
  debugStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: "rgba(38,58,85,0.82)",
    alignItems: "center",
    justifyContent: "center",
  },
  debugStepText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
  },
  debugValueText: {
    width: 74,
    color: "#263a55",
    fontSize: 13,
    fontWeight: "900",
    textAlign: "center",
  },
  debugResetBtn: {
    marginTop: 14,
    borderRadius: 8,
    backgroundColor: "rgba(66,165,245,0.78)",
    alignItems: "center",
    paddingVertical: 11,
  },
  debugResetText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 36,
    alignItems: "center",
    minWidth: 260,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  overlayScore: {
    fontSize: 18,
    color: "#ff4578",
    fontWeight: "600",
    marginBottom: 8,
  },
  bestText: {
    fontSize: 14,
    color: "#42a5f5",
    fontWeight: "600",
    marginBottom: 16,
  },
  overlayBtn: {
    backgroundColor: "#42a5f5",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: "#888", fontSize: 14 },
});
