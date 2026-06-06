import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Svg, {
  Rect,
  Image as SvgImage,
  Text as SvgText,
} from "react-native-svg";
import {
  configureGameAudioAsync,
  createGameSoundAsync,
} from "../../../utils/gameAudio";

import GameHeader from "../../../components/game/GameHeader";
import { sharedStyles } from "../../../constants/gameStyles";

const BG = require("./images/bg.png");
const LAND = require("./images/land.png");
const FRAME_ASSETS = {
  platformNormal: require("./images/frames/platform-normal.png"),
  platformBroken: require("./images/frames/platform-broken.png"),
  platformMoving: require("./images/frames/platform-moving.png"),
  platformVanish: require("./images/frames/platform-vanish.png"),
  playerRight: require("./images/frames/player-right.png"),
  playerLeft: require("./images/frames/player-left.png"),
  playerRightLand: require("./images/frames/player-right-land.png"),
  playerLeftLand: require("./images/frames/player-left-land.png"),
  spring: require("./images/frames/spring.png"),
  springShoot: require("./images/frames/spring-shoot.png"),
  brokenPlatform: require("./images/frames/broken-platform.png"),
};
const SND_BGM = require("./audio/bgm.mp3");
const SND_OVER = require("./audio/gameover.mp3");
const SND_JUMP = require("./audio/jump.mp3");
const SND_JUMP_HIGH = require("./audio/jump-high.mp3");

// 角色显示尺寸；只影响视觉和碰撞盒大小，不改变图片原始裁剪帧。
const PLAYER_W = 55;
const PLAYER_H = 40;
// 平台显示尺寸；宽度越大越容易落脚，高度主要影响碰撞容差。
const PLATFORM_W = 70;
const PLATFORM_H = 17;
// 危险平台概率表：破碎平台和踩后消失平台各自使用同一个概率。
const DANGER_PLATFORM_CHANCES = [
  { minScore: 3000, chance: 0.3 },
  { minScore: 1000, chance: 0.2 },
  { minScore: 0, chance: 0.1 },
];
// 弹簧显示尺寸；也作为弹簧触发区域。
const SPRING_W = 26;
const SPRING_H = 30;
// 初始地面瓦片尺寸，地面消失后掉出屏幕会直接死亡。
const LAND_W = 100;
const LAND_H = 5;
// 背景原图尺寸，用于按屏幕宽度等比铺满。
const BG_W = 512;
const BG_H = 512;
// 固定物理帧率；数值越小更新越频繁，但更耗性能。
const FRAME_MS = 1000 / 90;
// 平台目标纵向间距；调大后上下砖块更稀疏。
const PLATFORM_VERTICAL_GAP = 88;
// 最少平台数量；保证小屏幕也有足够落脚点。
const MIN_PLATFORM_COUNT = 6;
// 初始平台纵向随机偏移；调大后砖块排列更自然，但也更不可预测。
const PLATFORM_VERTICAL_JITTER = 16;
// 弹簧生成概率；只会出现在普通平台和移动平台上。
const SPRING_SPAWN_CHANCE = 0.28;
// 同屏最多弹簧数量；防止弹簧过多破坏跳跃节奏。
const MAX_SPRINGS_ON_SCREEN = 4;
// 左右移动平台的最低速度；数值越大，平台横向移动越明显。
const MOVING_PLATFORM_SPEED_MIN = 2.2;
// 左右移动平台的最高速度；用于给移动平台制造速度差。
const MOVING_PLATFORM_SPEED_MAX = 3.4;
// 还没收到真实布局前的默认游戏画布尺寸。
const DEFAULT_GAME_W = 390;
const DEFAULT_GAME_H = 690;
// 顶部 GameHeader 高度，用于计算剩余游戏区域。
const HEADER_HEIGHT = 44;
// 重力；调大下落更快、节奏更紧，调小会更飘。
const GRAVITY = 1;
// 普通跳初速度，负数表示向上；绝对值越大跳得越高。
const JUMP_VELOCITY = -20;
// 踩到弹簧后的高跳速度；绝对值越大冲得越高。
const JUMP_HIGH_VELOCITY = -30;
// 左右移动加速度；调大后按住按钮横移响应更快。
const PLAYER_ACCEL = 1;
// 松开方向后的减速力度；调大停得更快，调小会滑行更久。
const PLAYER_FRICTION = 0.18;
// 左右最大速度；调大更灵活，但也更容易冲过平台。
const MAX_PLAYER_VX = 9.5;
// 游戏结束后“再玩一次”按钮的尺寸。
const RESTART_BUTTON_W = 184;
const RESTART_BUTTON_H = 52;
// 角色两侧透明留白较多，碰撞盒内收后更贴近脚底宽度。
const PLAYER_HITBOX_INSET = 15;
// 背景音乐音量；Web 端需要用户先点击或按键后浏览器才允许播放。
const BGM_VOLUME = 0.38;
// 普通跳跃音量。
const JUMP_VOLUME = 0.82;
// 弹簧高跳音量。
const JUMP_HIGH_VOLUME = 0.9;
// 死亡音效音量。
const GAME_OVER_VOLUME = 0.88;
const CONTROL_KEYS = new Set(["ArrowLeft", "ArrowRight", "a", "A", "d", "D"]);

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function getPlatformCount(h) {
  return Math.max(MIN_PLATFORM_COUNT, Math.ceil(h / PLATFORM_VERTICAL_GAP));
}

function getRestartButton(w, h) {
  return {
    x: w / 2 - RESTART_BUTTON_W / 2,
    y: h / 2 + 48,
    width: RESTART_BUTTON_W,
    height: RESTART_BUTTON_H,
  };
}

class SoundPool {
  async loadOne(key, source, status) {
    try {
      const { sound } = await createGameSoundAsync(source, status);
      this[key] = sound;
    } catch {}
  }

  async load() {
    try {
      await configureGameAudioAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
      });
    } catch {}

    await Promise.all([
      this.loadOne("bgm", SND_BGM, {
        isLooping: true,
        shouldPlay: false,
        volume: BGM_VOLUME,
      }),
      this.loadOne("over", SND_OVER, { volume: GAME_OVER_VOLUME }),
      this.loadOne("jump", SND_JUMP, { volume: JUMP_VOLUME }),
      this.loadOne("jumpHigh", SND_JUMP_HIGH, { volume: JUMP_HIGH_VOLUME }),
    ]);
  }

  async playBgm() {
    try {
      await this.bgm?.playAsync();
    } catch {}
  }

  async resetBgm() {
    try {
      await this.bgm?.setPositionAsync(0);
      await this.bgm?.playAsync();
    } catch {}
  }

  async stopBgm() {
    try {
      await this.bgm?.stopAsync();
    } catch {}
  }

  async playOver() {
    try {
      await this.over?.replayAsync();
    } catch {}
  }

  async playJump() {
    try {
      await this.jumpHigh?.stopAsync();
      await this.jump?.replayAsync();
    } catch {}
  }

  async playJumpHigh() {
    try {
      await this.jump?.stopAsync();
      await this.jumpHigh?.replayAsync();
    } catch {}
  }

  async unload() {
    await Promise.all(
      [this.bgm, this.over, this.jump, this.jumpHigh].map((sound) =>
        sound?.unloadAsync().catch(() => undefined),
      ),
    );
  }
}

function createPlayer(w, h) {
  return {
    x: w / 2 - PLAYER_W / 2,
    y: h - PLAYER_H - 30,
    width: PLAYER_W,
    height: PLAYER_H,
    vx: 0,
    vy: 11,
    sy: 201,
    dir: "left",
    visible: true,
    isMovingLeft: false,
    isMovingRight: false,
  };
}

function setPlayerDir(player, dir) {
  player.dir = dir;
  if (dir === "right") player.sy = 121;
  else if (dir === "left") player.sy = 201;
  else if (dir === "right_land") player.sy = 289;
  else if (dir === "left_land") player.sy = 371;
}

function choosePlatformType(score) {
  // 平台类型：1 普通，2 左右移动，3 破碎，4 踩后消失。
  const dangerChance =
    DANGER_PLATFORM_CHANCES.find((level) => score >= level.minScore)?.chance ??
    0.1;
  const safeChance = Math.max(0, 1 - dangerChance * 2) / 2;
  const roll = Math.random();

  if (roll < safeChance) return 1;
  if (roll < safeChance * 2) return 2;
  if (roll < safeChance * 2 + dangerChance) return 3;
  return 4;
}

function makePlatform(game, y) {
  const type = choosePlatformType(game.score);

  const platform = {
    id: game.nextId++,
    x: Math.random() * Math.max(0, game.w - PLATFORM_W),
    y,
    width: PLATFORM_W,
    height: PLATFORM_H,
    type,
    vx: 0,
    sy: 0,
    score: 10,
    visible: true,
    spring: undefined,
    broken: undefined,
  };

  if (type === 2) {
    const speed =
      MOVING_PLATFORM_SPEED_MIN +
      Math.random() * (MOVING_PLATFORM_SPEED_MAX - MOVING_PLATFORM_SPEED_MIN);
    platform.sy = 61;
    platform.score = 20;
    platform.vx = Math.random() > 0.5 ? speed : -speed;
  } else if (type === 3) {
    platform.sy = 31;
    platform.score = 30;
  } else if (type === 4) {
    platform.sy = 90;
    platform.score = 30;
  }

  if (
    (type === 1 || type === 2) &&
    game.springSeq < MAX_SPRINGS_ON_SCREEN &&
    Math.random() < SPRING_SPAWN_CHANCE
  ) {
    game.springSeq += 1;
    platform.spring = {
      x: platform.x + (platform.width - SPRING_W) / 2,
      y: platform.y - SPRING_H,
      width: SPRING_W,
      height: SPRING_H,
      sy: 445,
      shoot: false,
      visible: true,
    };
  }

  return platform;
}

function createGame(w, h) {
  const length = getPlatformCount(h);
  const game = {
    w,
    h,
    length,
    gravity: GRAVITY,
    score: 0,
    isOver: 0,
    bgY: 0,
    landY: h - LAND_H,
    landVisible: true,
    player: createPlayer(w, h),
    platforms: [],
    nextId: 1,
    springSeq: 0,
    playedOverSound: false,
  };

  for (let i = 0; i < length; i += 1) {
    game.platforms.push(
      makePlatform(
        game,
        (h / length) * i + 10 + Math.random() * PLATFORM_VERTICAL_JITTER,
      ),
    );
  }

  return game;
}

function resizeGame(game, w, h) {
  if (game.w === w && game.h === h) return;

  const scaleX = w / Math.max(1, game.w);
  const scaleY = h / Math.max(1, game.h);
  game.w = w;
  game.h = h;
  game.length = getPlatformCount(h);
  game.player.x = clamp(game.player.x * scaleX, -PLAYER_W, w);
  game.player.y = clamp(game.player.y * scaleY, 0, h + PLAYER_H);
  game.landY = game.landVisible
    ? clamp(game.landY * scaleY, 0, h - LAND_H)
    : h + LAND_H;

  game.platforms.forEach((platform) => {
    platform.x = clamp(platform.x * scaleX, 0, Math.max(0, w - platform.width));
    platform.y *= scaleY;
    if (platform.spring) {
      platform.spring.x = clamp(
        platform.spring.x * scaleX,
        0,
        Math.max(0, w - platform.spring.width),
      );
      platform.spring.y *= scaleY;
    }
    if (platform.broken) {
      platform.broken.x = clamp(
        platform.broken.x * scaleX,
        0,
        Math.max(0, w - platform.broken.width),
      );
      platform.broken.y *= scaleY;
    }
  });

  while (game.platforms.length < game.length) {
    game.platforms.push(makePlatform(game, Math.random() * h));
  }
  if (game.platforms.length > game.length) {
    game.platforms.splice(game.length);
  }
}

function jump(player, sounds) {
  player.vy = JUMP_VELOCITY;
  sounds.playJump();
}

function jumpHigh(player, sounds) {
  player.vy = JUMP_HIGH_VELOCITY;
  sounds.playJumpHigh();
}

function updatePlayer(game) {
  const player = game.player;

  if (player.dir === "left" && player.vy < -7 && player.vy > -15) {
    setPlayerDir(player, "left_land");
  } else if (player.dir === "right" && player.vy < -7 && player.vy > -15) {
    setPlayerDir(player, "right_land");
  }

  if (player.isMovingLeft && !player.isMovingRight) {
    player.vx -= PLAYER_ACCEL;
  } else if (player.isMovingRight && !player.isMovingLeft) {
    player.vx += PLAYER_ACCEL;
  } else if (player.vx < 0) {
    player.vx = Math.min(0, player.vx + PLAYER_FRICTION);
  } else if (player.vx > 0) {
    player.vx = Math.max(0, player.vx - PLAYER_FRICTION);
  }

  player.vx = clamp(player.vx, -MAX_PLAYER_VX, MAX_PLAYER_VX);
  player.x += player.vx;

  if (player.x > game.w) player.x = -player.width;
  else if (player.x < -player.width) player.x = game.w;
}

function updatePlatform(platform, game) {
  if (platform.type === 2) {
    const maxX = Math.max(0, game.w - platform.width);
    platform.x = clamp(platform.x + platform.vx, 0, maxX);
    if (maxX === 0) platform.vx = 0;
    else if (platform.x <= 0) platform.vx = Math.abs(platform.vx);
    else if (platform.x >= maxX) platform.vx = -Math.abs(platform.vx);
  }

  if (!platform.visible && platform.type === 3) {
    if (!platform.broken) {
      platform.broken = {
        x: platform.x,
        y: platform.y,
        width: 70,
        height: 30,
        visible: true,
      };
    } else if (platform.broken.y <= game.h) {
      platform.broken.y += 8;
    } else {
      platform.broken.visible = false;
    }
  }

  if (platform.spring) {
    platform.spring.x =
      platform.x + (platform.width - platform.spring.width) / 2;
    platform.spring.y = platform.y - platform.spring.height + 5;
    if (platform.spring.y > game.h) platform.spring.visible = false;
  }
}

function hitPlatform(player, platform, previousBottom) {
  const currentBottom = player.y + player.height;
  const platformTop = platform.y;
  const platformBottom = platform.y + platform.height;
  const isWithinPlatform =
    currentBottom >= platformTop && currentBottom <= platformBottom;
  const crossedPlatformTop =
    previousBottom <= platformTop && currentBottom >= platformTop;

  return (
    player.x + PLAYER_HITBOX_INSET < platform.x + platform.width &&
    player.x + player.width - PLAYER_HITBOX_INSET > platform.x &&
    (isWithinPlatform || crossedPlatformTop)
  );
}

function hitSpring(player, spring, previousBottom) {
  const currentBottom = player.y + player.height;
  const springTop = spring.y;
  const springBottom = spring.y + spring.height;
  const isWithinSpring =
    currentBottom >= springTop && currentBottom <= springBottom;
  const crossedSpringTop =
    previousBottom <= springTop && currentBottom >= springTop;

  return (
    spring.visible &&
    !spring.shoot &&
    player.x + PLAYER_HITBOX_INSET < spring.x + spring.width &&
    player.x + player.width - PLAYER_HITBOX_INSET > spring.x &&
    (isWithinSpring || crossedSpringTop)
  );
}

function recyclePlatform(game, platform) {
  game.score += platform.score;
  if (platform.spring) game.springSeq = Math.max(0, game.springSeq - 1);
  return makePlatform(game, platform.y - game.h);
}

function updatePlatforms(game, sounds, scrollY, previousBottom) {
  const player = game.player;

  game.platforms = game.platforms.map((platform) => {
    if (scrollY > 0) platform.y += scrollY;
    if (platform.y > game.h) return recyclePlatform(game, platform);

    updatePlatform(platform, game);

    if (!platform.visible || player.vy < 0) return platform;

    if (platform.spring && hitSpring(player, platform.spring, previousBottom)) {
      platform.spring.shoot = true;
      platform.spring.sy = 501;
      player.y = platform.spring.y - player.height;
      jumpHigh(player, sounds);
      return platform;
    }

    if (hitPlatform(player, platform, previousBottom)) {
      if (platform.type === 1 || platform.type === 2) {
        player.y = platform.y - player.height;
        jump(player, sounds);
      } else if (platform.type === 3) {
        platform.visible = false;
      } else if (platform.type === 4) {
        platform.visible = false;
        player.y = platform.y - player.height;
        jump(player, sounds);
      }
    }

    return platform;
  });
}

function endGame(game, sounds) {
  game.isOver = 3;
  game.player.visible = false;
  game.player.isMovingLeft = false;
  game.player.isMovingRight = false;
  if (!game.playedOverSound) {
    game.playedOverSound = true;
    sounds.stopBgm();
    sounds.playOver();
  }
}

function tick(game, sounds) {
  const player = game.player;

  if (game.isOver) {
    return;
  }

  updatePlayer(game);
  const previousBottom = player.y + player.height;

  if (game.bgY > game.w) game.bgY %= Math.max(1, game.w);

  if (
    player.vy >= 0 &&
    game.landVisible &&
    player.y + player.height > game.landY
  ) {
    jump(player, sounds);
  }

  if (player.y + player.height >= game.h && !game.landVisible) {
    endGame(game, sounds);
    return;
  }

  const middleY = game.h / 2 - player.height / 2;
  const scrollY = player.y < middleY && player.vy < 0 ? -player.vy : 0;

  if (scrollY > 0) {
    game.bgY += scrollY;
    if (game.landVisible) {
      game.landY += scrollY;
      if (game.landY > game.h) game.landVisible = false;
    }
  } else {
    player.y += player.vy;
  }

  player.vy += game.gravity;

  if (player.y + player.height >= game.h && !game.landVisible) {
    endGame(game, sounds);
    return;
  }

  updatePlatforms(game, sounds, scrollY, previousBottom);
}

function pushFrame(frames, frame) {
  frames.push({
    id: frame.id,
    sheet: frame.sheet,
    assetKey: frame.assetKey,
    sx: frame.sx ?? 0,
    sy: frame.sy ?? 0,
    sw: frame.sw,
    sh: frame.sh,
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
  });
}

function platformAssetKey(type) {
  if (type === 2) return "platformMoving";
  if (type === 3) return "platformBroken";
  if (type === 4) return "platformVanish";
  return "platformNormal";
}

function playerAssetKey(sy) {
  if (sy === 121) return "playerRight";
  if (sy === 289) return "playerRightLand";
  if (sy === 371) return "playerLeftLand";
  return "playerLeft";
}

function spriteFrames(game) {
  const frames = [];
  const bgHeight = Math.ceil((game.w / BG_W) * BG_H);
  const normalizedBgY = ((game.bgY % bgHeight) + bgHeight) % bgHeight;
  const rows = Math.ceil(game.h / bgHeight) + 2;

  for (let i = -rows; i < rows; i += 1) {
    const y = Math.floor(normalizedBgY + i * bgHeight) - 1;
    pushFrame(frames, {
      id: `bg-${i}`,
      sheet: "bg",
      sw: BG_W,
      sh: BG_H,
      x: 0,
      y,
      width: game.w,
      height: bgHeight + 2,
    });
  }

  if (game.landVisible) {
    for (let x = 0, index = 0; x < game.w; x += LAND_W, index += 1) {
      pushFrame(frames, {
        id: `land-${index}`,
        sheet: "land",
        sw: LAND_W,
        sh: LAND_H,
        x,
        y: game.landY,
        width: LAND_W,
        height: LAND_H,
      });
    }
  }

  game.platforms.forEach((platform) => {
    if (platform.visible) {
      pushFrame(frames, {
        id: `platform-${platform.id}`,
        assetKey: platformAssetKey(platform.type),
        sy: platform.sy,
        sw: 105,
        sh: 31,
        x: platform.x,
        y: platform.y,
        width: platform.width,
        height: platform.height,
      });
    }

    if (platform.broken?.visible) {
      pushFrame(frames, {
        id: `broken-${platform.id}`,
        assetKey: "brokenPlatform",
        sy: 554,
        sw: 105,
        sh: 60,
        x: platform.broken.x,
        y: platform.broken.y,
        width: platform.broken.width,
        height: platform.broken.height,
      });
    }

    if (platform.spring?.visible) {
      pushFrame(frames, {
        id: `spring-${platform.id}`,
        assetKey: platform.spring.shoot ? "springShoot" : "spring",
        sy: platform.spring.sy,
        sw: 45,
        sh: 53,
        x: platform.spring.x,
        y: platform.spring.y,
        width: platform.spring.width,
        height: platform.spring.height,
      });
    }
  });

  if (game.player.visible) {
    pushFrame(frames, {
      id: "player",
      assetKey: playerAssetKey(game.player.sy),
      sy: game.player.sy,
      sw: 110,
      sh: 80,
      x: game.player.x,
      y: game.player.y,
      width: game.player.width,
      height: game.player.height,
    });
  }

  return frames;
}

function createSnapshot(game) {
  return {
    w: game.w,
    h: game.h,
    score: game.score,
    isOver: game.isOver,
    frames: spriteFrames(game),
    restartButton: getRestartButton(game.w, game.h),
  };
}

const SpriteView = memo(function SpriteView({ frame }) {
  const href = frame.assetKey
    ? FRAME_ASSETS[frame.assetKey]
    : frame.sheet === "land"
      ? LAND
      : BG;

  return (
    <SvgImage
      href={href}
      x={frame.x}
      y={frame.y}
      width={frame.width}
      height={frame.height}
      preserveAspectRatio="none"
    />
  );
});

export default function SpaceJumpGame() {
  const windowSize = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sounds = useRef(new SoundPool()).current;
  const gameRef = useRef(createGame(DEFAULT_GAME_W, DEFAULT_GAME_H));
  const keysDownRef = useRef(new Set());
  const [snapshot, setSnapshot] = useState(() =>
    createSnapshot(gameRef.current),
  );

  const publishSnapshot = useCallback(() => {
    setSnapshot(createSnapshot(gameRef.current));
  }, []);

  const restart = useCallback(() => {
    const { w, h } = gameRef.current;
    keysDownRef.current.clear();
    gameRef.current = createGame(w, h);
    publishSnapshot();
    sounds.resetBgm();
  }, [publishSnapshot, sounds]);

  const applyKeyboardMovement = useCallback(() => {
    const keys = keysDownRef.current;
    const left = keys.has("ArrowLeft") || keys.has("a") || keys.has("A");
    const right = keys.has("ArrowRight") || keys.has("d") || keys.has("D");
    const player = gameRef.current.player;

    if (left === right || gameRef.current.isOver) {
      player.isMovingLeft = false;
      player.isMovingRight = false;
      return;
    }

    player.isMovingLeft = left;
    player.isMovingRight = right;
    setPlayerDir(player, left ? "left" : "right");
  }, []);

  const moveByX = useCallback(
    (x) => {
      sounds.playBgm();
      const game = gameRef.current;
      if (game.isOver) return;
      const player = game.player;
      const moveLeft = x < game.w / 2;
      player.isMovingLeft = moveLeft;
      player.isMovingRight = !moveLeft;
      setPlayerDir(player, moveLeft ? "left" : "right");
    },
    [sounds],
  );

  const moveLeft = useCallback(() => moveByX(0), [moveByX]);
  const moveRight = useCallback(() => moveByX(gameRef.current.w), [moveByX]);

  const releaseTouch = useCallback(() => {
    applyKeyboardMovement();
  }, [applyKeyboardMovement]);

  const onLayout = useCallback(
    (event) => {
      const { width, height } = event.nativeEvent.layout;
      const nextW = Math.max(1, Math.floor(width));
      const nextH = Math.max(1, Math.floor(height));
      resizeGame(gameRef.current, nextW, nextH);
      publishSnapshot();
    },
    [publishSnapshot],
  );

  const handleBack = useCallback(() => {
    sounds.stopBgm();
    router.back();
  }, [sounds]);

  useEffect(() => {
    const nextW = Math.max(1, Math.floor(windowSize.width));
    const nextH = Math.max(
      1,
      Math.floor(
        windowSize.height - insets.top - insets.bottom - HEADER_HEIGHT,
      ),
    );
    resizeGame(gameRef.current, nextW, nextH);
    publishSnapshot();
  }, [
    insets.bottom,
    insets.top,
    publishSnapshot,
    windowSize.height,
    windowSize.width,
  ]);

  useEffect(() => {
    let mounted = true;

    sounds.load().then(() => {
      if (!mounted) {
        sounds.unload();
        return;
      }
      if (Platform.OS !== "web") sounds.playBgm();
    });

    const intervalId = setInterval(() => {
      if (!mounted) return;
      tick(gameRef.current, sounds);
      publishSnapshot();
    }, FRAME_MS);

    return () => {
      mounted = false;
      clearInterval(intervalId);
      sounds.unload();
    };
  }, [publishSnapshot, sounds]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        if (gameRef.current.isOver === 3) {
          event.preventDefault();
          restart();
        }
        return;
      }
      if (!CONTROL_KEYS.has(event.key)) return;
      event.preventDefault();
      sounds.playBgm();
      keysDownRef.current.add(event.key);
      applyKeyboardMovement();
    };

    const onKeyUp = (event) => {
      if (!CONTROL_KEYS.has(event.key)) return;
      event.preventDefault();
      keysDownRef.current.delete(event.key);
      applyKeyboardMovement();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [applyKeyboardMovement, restart, sounds]);

  return (
    <SafeAreaView style={styles.root} edges={["bottom"]}>
      <GameHeader title="涂鸦跳跃" onBack={handleBack} onRestart={restart} />
      <View style={styles.gameArea} onLayout={onLayout}>
        <View style={styles.touch}>
          <Svg width={snapshot.w} height={snapshot.h}>
            {snapshot.frames.map((frame) => (
              <SpriteView key={frame.id} frame={frame} />
            ))}
            {snapshot.isOver < 3 && (
              <SvgText
                x={12}
                y={34}
                fill="#fff"
                fontSize={22}
                fontFamily="Arial"
                fontWeight="700"
              >
                {String(snapshot.score)}
              </SvgText>
            )}
            {snapshot.isOver === 3 && (
              <>
                <Rect
                  x={0}
                  y={0}
                  width={snapshot.w}
                  height={snapshot.h}
                  fill="rgba(2,8,18,0.62)"
                />
                <SvgText
                  x={snapshot.w / 2}
                  y={snapshot.h / 2 - 100}
                  fill="#fff"
                  fontSize={40}
                  fontFamily="Arial"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  游戏结束
                </SvgText>
                <SvgText
                  x={snapshot.w / 2}
                  y={snapshot.h / 2 - 24}
                  fill="#fff"
                  fontSize={30}
                  fontFamily="Arial"
                  textAnchor="middle"
                >
                  得分: {snapshot.score}
                </SvgText>
                <Rect
                  x={snapshot.restartButton.x}
                  y={snapshot.restartButton.y}
                  width={snapshot.restartButton.width}
                  height={snapshot.restartButton.height}
                  rx={12}
                  fill="#39e7ff"
                />
                <Rect
                  x={snapshot.restartButton.x + 1}
                  y={snapshot.restartButton.y + 1}
                  width={snapshot.restartButton.width - 2}
                  height={snapshot.restartButton.height - 2}
                  rx={11}
                  fill="none"
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth={1}
                />
                <SvgText
                  x={snapshot.w / 2}
                  y={snapshot.restartButton.y + 33}
                  fill="#050611"
                  fontSize={20}
                  fontFamily="Arial"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  再玩一次
                </SvgText>
              </>
            )}
          </Svg>
          {snapshot.isOver < 3 ? (
            <View style={styles.controlLayer}>
              <Pressable
                style={[styles.controlZone, styles.controlZoneLeft]}
                onPressIn={moveLeft}
                onPressOut={releaseTouch}
                accessibilityRole="button"
                accessibilityLabel="向左移动"
              >
                <View style={styles.controlButton}>
                  <Ionicons name="chevron-back" size={34} color="#fff" />
                </View>
              </Pressable>
              <Pressable
                style={[styles.controlZone, styles.controlZoneRight]}
                onPressIn={moveRight}
                onPressOut={releaseTouch}
                accessibilityRole="button"
                accessibilityLabel="向右移动"
              >
                <View style={styles.controlButton}>
                  <Ionicons name="chevron-forward" size={34} color="#fff" />
                </View>
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={[
                styles.restartHitBox,
                {
                  left: snapshot.restartButton.x,
                  top: snapshot.restartButton.y,
                  width: snapshot.restartButton.width,
                  height: snapshot.restartButton.height,
                },
              ]}
              onPress={restart}
              accessibilityRole="button"
              accessibilityLabel="再玩一次"
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: sharedStyles.container,
  gameArea: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#06172b",
  },
  touch: {
    flex: 1,
  },
  controlLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
  },
  controlZone: {
    flex: 1,
    justifyContent: "flex-end",
    paddingBottom: 26,
    paddingHorizontal: 22,
  },
  controlZoneLeft: {
    alignItems: "flex-start",
  },
  controlZoneRight: {
    alignItems: "flex-end",
  },
  controlButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(5, 6, 17, 0.56)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.42)",
  },
  restartHitBox: {
    position: "absolute",
  },
});
