import AsyncStorage from "@react-native-async-storage/async-storage";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";

// 物理更新帧率；调高会让碰撞更细腻，但会增加计算量。
const TARGET_FPS = 120;
// React 渲染帧率；低于物理帧率可以保持操作顺滑，同时减少重绘。
const RENDER_FPS = 90;
// 震动冷却时间；防止连续踩到危险板时震动过密。
const VIBRATION_COOLDOWN_MS = 250;
// 顶部统一 GameHeader 的基础高度；真实顶部安全区由 GameHeader 自己处理。
const HEADER_HEIGHT = 44;
// 游戏画布最大宽度；手机全宽，桌面保持竖版小游戏比例。
const MAX_STAGE_WIDTH = 480;
// 重力；调大角色下落更快，调小会更飘。
const GRAVITY = 1850;
// 玩家左右移动速度；调大左右躲避更灵敏。
const PLAYER_SPEED = 250;
// 开局楼层上滚速度；调大后节奏更紧。
const INITIAL_SCROLL_SPEED = 58;
// 最大上滚速度；限制后期难度上限。
const MAX_SCROLL_SPEED = 320;
// 玩家最大生命值；生命格数量也跟随这个值。
const MAX_HP = 12;
// 通关目标楼层。
const WIN_FLOOR = 100;
// 本地最高记录存储 key；改 key 会重置历史记录。
const BEST_KEY = "under_100_floors_best_v2";
// 默认音效音量；除特别标注外所有音效走这个基准。
const DEFAULT_SFX_VOLUME = 0.6;
// 钉子受伤音效音量；源文件偏小，所以单独拉到最大。
const HURT_SFX_VOLUME = 1;
// 死亡音效略高于普通音效，用来突出失败反馈。
const DEATH_SFX_VOLUME = 0.8;
// 各音效音量集中配置，方便统一调节。
const SOUND_VOLUMES = {
  break: DEFAULT_SFX_VOLUME,
  conveyor: DEFAULT_SFX_VOLUME,
  death: DEATH_SFX_VOLUME,
  hurt: HURT_SFX_VOLUME,
  normal: DEFAULT_SFX_VOLUME,
  spring: DEFAULT_SFX_VOLUME,
};

const FloorType = {
  NORMAL: "normal",
  SPRING: "spring",
  WEAK: "weak",
  SCROLL_LEFT: "scroll-left",
  SCROLL_RIGHT: "scroll-right",
  NAIL: "nail",
};

// 楼板生成权重；rate 越大出现概率越高，后期钉子会在 chooseFloorType 中继续加权。
const FLOOR_RATE = [
  { type: FloorType.NORMAL, rate: 10 },
  { type: FloorType.SPRING, rate: 15 },
  { type: FloorType.WEAK, rate: 20 },
  { type: FloorType.SCROLL_LEFT, rate: 15 },
  { type: FloorType.SCROLL_RIGHT, rate: 15 },
  { type: FloorType.NAIL, rate: 25 },
];

const FLOOR_IMAGES = {
  normal: require("./floors/normal.png"),
  spring: require("./floors/spring.png"),
  springActive: require("./floors/spring_active.png"),
  weak: require("./floors/weak.png"),
  weakCracked: require("./floors/weak_cracked.png"),
  weakBroken: require("./floors/weak_broken.png"),
  nail: require("./floors/nail.png"),
  conveyorLeft: [
    require("./floors/conveyor_left_1.png"),
    require("./floors/conveyor_left_2.png"),
    require("./floors/conveyor_left_3.png"),
    require("./floors/conveyor_left_4.png"),
  ],
  conveyorRight: [
    require("./floors/conveyor_right_1.png"),
    require("./floors/conveyor_right_2.png"),
    require("./floors/conveyor_right_3.png"),
    require("./floors/conveyor_right_4.png"),
  ],
};

const PLAYER_IMAGE = require("./floors/player_placeholder.png");

const SOUND_SOURCES = {
  death: require("./sounds/death.wav"),
  spring: require("./sounds/spring.wav"),
  hurt: require("./sounds/hurt.wav"),
  break: require("./sounds/break.wav"),
  normal: require("./sounds/diban.mp3"),
  conveyor: require("./sounds/lvdai.mp3"),
};

function makeMetrics(width, height) {
  // 根据屏幕动态缩放楼板；gapY 越大，上下楼板间距越远。
  const floorW = Math.max(68, Math.min(112, width * 0.24));
  return {
    floorW,
    floorH: Math.max(10, floorW / 7.5),
    gapY: height / 10.5,
  };
}

function chooseFloorType(score) {
  // 楼层越深，钉子板权重越高，但通过上限避免后期满屏都是钉子。
  const nailBias = Math.min(10, Math.floor(score / 18) * 2);
  const totalRate = FLOOR_RATE.reduce(
    (sum, item) =>
      sum + item.rate + (item.type === FloorType.NAIL ? nailBias : 0),
    0,
  );
  const dice = Math.random() * totalRate;
  let sum = 0;
  for (const item of FLOOR_RATE) {
    sum += item.rate + (item.type === FloorType.NAIL ? nailBias : 0);
    if (dice < sum) return item.type;
  }
  return FloorType.NORMAL;
}

function makeInitialGame(width, height, metrics = makeMetrics(width, height)) {
  const { floorW, floorH, gapY } = metrics;
  const floors = [];
  let y = height * 0.23;
  for (let i = 0; i < 14; i += 1) {
    floors.push({
      id: i + 1,
      x:
        i === 0 ? width * 0.5 - floorW * 0.5 : Math.random() * (width - floorW),
      y,
      w: floorW,
      h: floorH,
      type: i === 0 ? FloorType.NORMAL : chooseFloorType(i),
    });
    y += gapY;
  }
  const playerW = Math.max(34, Math.min(48, width * 0.105));
  const playerH = playerW * 1.22;
  return {
    floors,
    player: {
      x: width * 0.5 - playerW * 0.5,
      y: height * 0.08,
      w: playerW,
      h: playerH,
      vy: 0,
      onFloor: false,
      dangerUntil: 0,
      floorScroll: null,
    },
    speed: INITIAL_SCROLL_SPEED,
    score: 1,
    hp: MAX_HP,
    status: "ready",
    message: "按住左右区域开始下楼",
    tick: 0,
    time: Date.now(),
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

let lastVibrateAt = 0;

function vibrate(kind) {
  if (Platform.OS === "web") return;
  const now = Date.now();
  if (now - lastVibrateAt < VIBRATION_COOLDOWN_MS) return;
  lastVibrateAt = now;
  const map = {
    light: Haptics.ImpactFeedbackStyle.Light,
    medium: Haptics.ImpactFeedbackStyle.Medium,
    heavy: Haptics.ImpactFeedbackStyle.Heavy,
  };
  Haptics.impactAsync(map[kind]).catch(() => undefined);
}

function getFloorImage(floor, now) {
  const conveyorFrame = Math.floor(now / 120) % 4;

  if (floor.type === FloorType.SPRING) {
    return floor.springActiveUntil && floor.springActiveUntil > now
      ? FLOOR_IMAGES.springActive
      : FLOOR_IMAGES.spring;
  }

  if (floor.type === FloorType.WEAK) {
    if (floor.crossed) return FLOOR_IMAGES.weakBroken;
    if (floor.touchedAt) return FLOOR_IMAGES.weakCracked;
    return FLOOR_IMAGES.weak;
  }

  if (floor.type === FloorType.SCROLL_LEFT) {
    return FLOOR_IMAGES.conveyorLeft[conveyorFrame];
  }

  if (floor.type === FloorType.SCROLL_RIGHT) {
    return FLOOR_IMAGES.conveyorRight[conveyorFrame];
  }

  return FLOOR_IMAGES[floor.type] || FLOOR_IMAGES[FloorType.NORMAL];
}

function PlatformSprite({ floor, now }) {
  const springActive = floor.springActiveUntil && floor.springActiveUntil > now;
  const weakBroken = floor.crossed && floor.type === FloorType.WEAK;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.floor,
        {
          left: floor.x,
          top: floor.y + (springActive ? -7 : 0),
          width: floor.w,
          height: floor.h,
          opacity: weakBroken ? 0.45 : 1,
        },
      ]}
    >
      <Image
        source={getFloorImage(floor, now)}
        style={styles.floorImage}
        resizeMode="stretch"
      />
    </View>
  );
}

function PlayerSprite({ player, now }) {
  const danger = player.dangerUntil > now;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.player,
        { left: player.x, top: player.y, width: player.w, height: player.h },
      ]}
    >
      {danger ? <View style={styles.playerDangerAura} /> : null}
      <Image
        source={PLAYER_IMAGE}
        style={[
          styles.playerImage,
          player.onFloor &&
            player.floorScroll === "left" &&
            styles.playerLeanLeft,
          player.onFloor &&
            player.floorScroll === "right" &&
            styles.playerLeanRight,
        ]}
        resizeMode="contain"
      />
    </View>
  );
}

export default function GameScreen() {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = Math.min(screenW, MAX_STAGE_WIDTH);
  const height = Math.max(
    1,
    Math.floor(screenH - insets.top - insets.bottom - HEADER_HEIGHT),
  );
  const metrics = useMemo(() => makeMetrics(width, height), [width, height]);
  const [best, setBest] = useState(1);
  const [game, setGame] = useState(() =>
    makeInitialGame(width, height, metrics),
  );
  const gameRef = useRef(game);
  const inputRef = useRef({ left: false, right: false });
  const rafRef = useRef(null);
  const lastRef = useRef(null);
  const lastRenderRef = useRef(null);
  const soundsRef = useRef({});

  useEffect(() => {
    let mounted = true;

    async function loadSounds() {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
        });
      } catch (_error) {
        // Audio mode may fail on web or unsupported runtimes; sound loading can still continue.
      }

      await Promise.all(
        Object.entries(SOUND_SOURCES).map(async ([name, source]) => {
          try {
            const { sound } = await Audio.Sound.createAsync(source, {
              shouldPlay: false,
              volume: SOUND_VOLUMES[name] ?? DEFAULT_SFX_VOLUME,
            });
            if (mounted) {
              soundsRef.current[name] = sound;
            } else {
              await sound.unloadAsync();
            }
          } catch (_error) {
            // Keep the game playable even when placeholder files are missing or unsupported.
          }
        }),
      );
    }

    loadSounds();

    return () => {
      mounted = false;
      const sounds = soundsRef.current;
      soundsRef.current = {};
      Object.values(sounds).forEach((sound) => {
        sound.unloadAsync().catch(() => undefined);
      });
    };
  }, []);

  const playSound = useCallback((name) => {
    const sound = soundsRef.current[name];
    if (!sound) return;
    sound.replayAsync().catch(() => undefined);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(BEST_KEY)
      .then((v) => v && setBest(Number(v)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    const next = makeInitialGame(width, height, metrics);
    gameRef.current = next;
    setGame(next);
  }, [width, height, metrics]);

  const saveBest = useCallback((score) => {
    setBest((prev) => {
      const next = Math.max(prev, score);
      if (next !== prev)
        AsyncStorage.setItem(BEST_KEY, String(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    const next = makeInitialGame(width, height, metrics);
    next.status = "playing";
    next.message = "";
    gameRef.current = next;
    setGame(next);
    lastRef.current = null;
    playSound("normal");
    vibrate("light");
  }, [height, metrics, playSound, width]);

  const handleBack = useCallback(() => {
    router.back();
  }, []);

  const start = useCallback(() => {
    const shouldUnlockSound = gameRef.current.status !== "playing";
    setGame((prev) => {
      if (prev.status === "ready" || prev.status === "paused") {
        const next = { ...prev, status: "playing", message: "" };
        gameRef.current = next;
        return next;
      }
      if (prev.status === "gameover" || prev.status === "win") {
        const next = makeInitialGame(width, height, metrics);
        next.status = "playing";
        gameRef.current = next;
        return next;
      }
      return prev;
    });
    if (shouldUnlockSound) playSound("normal");
  }, [height, metrics, playSound, width]);

  const step = useCallback(
    (dtRaw) => {
      const current = gameRef.current;
      if (current.status !== "playing") return current;
      const dt = Math.min(dtRaw, 1 / 25);
      const now = Date.now();
      const { floorW, floorH, gapY } = metrics;
      let floors = current.floors.map((floor) => {
        const weakExpired =
          floor.type === FloorType.WEAK &&
          floor.touchedAt &&
          now - floor.touchedAt > 220;
        return {
          ...floor,
          y: floor.y - current.speed * dt,
          crossed: floor.crossed || !!weakExpired,
        };
      });
      let score = current.score;
      let nextId = floors.reduce((max, f) => Math.max(max, f.id), 0) + 1;
      while (floors.length && floors[0].y + floors[0].h < -24) {
        floors.shift();
        score += 1;
        const bottom = floors[floors.length - 1]?.y ?? height;
        floors.push({
          id: nextId++,
          x: Math.random() * (width - floorW),
          y: bottom + gapY,
          w: floorW,
          h: floorH,
          type: chooseFloorType(score),
        });
      }

      let player = { ...current.player, onFloor: false, floorScroll: null };
      let hp = current.hp;
      player.vy += GRAVITY * dt;
      let nextY = player.y + player.vy * dt;
      const scrollDelta = current.speed * dt;
      let landedFloor;

      for (const floor of floors) {
        if (floor.crossed) continue;
        const wasAbove =
          player.y + player.h <=
          floor.y + Math.max(18, player.vy * dt + scrollDelta + 3);
        const horizontallyOverlaps =
          player.x + player.w > floor.x + 4 && player.x < floor.x + floor.w - 4;
        const willHit =
          nextY + player.h >= floor.y &&
          player.y + player.h <=
            floor.y + floor.h + Math.max(8, player.vy * dt + scrollDelta);
        if (player.vy >= -20 && wasAbove && willHit && horizontallyOverlaps) {
          landedFloor = floor;
          break;
        }
      }

      if (landedFloor) {
        player.y = landedFloor.y - player.h;
        player.vy = 0;
        player.onFloor = true;
        if (
          landedFloor.type === FloorType.NAIL &&
          current.player.dangerUntil < now
        ) {
          hp = Math.max(0, hp - 4);
          player.dangerUntil = now + 900;
          playSound("hurt");
          vibrate("heavy");
        }
        if (landedFloor.type === FloorType.SPRING) {
          hp = Math.min(MAX_HP, hp + 1);
          player.vy = -760;
          player.onFloor = false;
          floors = floors.map((f) =>
            f.id === landedFloor?.id
              ? { ...f, springActiveUntil: now + 180 }
              : f,
          );
          playSound("spring");
          vibrate("medium");
        } else if (landedFloor.type !== FloorType.NAIL && !landedFloor.healed) {
          hp = Math.min(MAX_HP, hp + 1);
          floors = floors.map((f) =>
            f.id === landedFloor?.id ? { ...f, healed: true } : f,
          );
        }
        if (landedFloor.type === FloorType.WEAK) {
          if (!landedFloor.touchedAt) playSound("break");
          floors = floors.map((f) =>
            f.id === landedFloor?.id && !f.touchedAt
              ? { ...f, touchedAt: now }
              : f,
          );
        }
        if (
          landedFloor.type === FloorType.NORMAL &&
          !landedFloor.stepSoundPlayed
        ) {
          playSound("normal");
          floors = floors.map((f) =>
            f.id === landedFloor?.id ? { ...f, stepSoundPlayed: true } : f,
          );
        }
        if (landedFloor.type === FloorType.SCROLL_LEFT) {
          player.floorScroll = "left";
          if (!landedFloor.stepSoundPlayed) {
            playSound("conveyor");
            floors = floors.map((f) =>
              f.id === landedFloor?.id ? { ...f, stepSoundPlayed: true } : f,
            );
          }
        }
        if (landedFloor.type === FloorType.SCROLL_RIGHT) {
          player.floorScroll = "right";
          if (!landedFloor.stepSoundPlayed) {
            playSound("conveyor");
            floors = floors.map((f) =>
              f.id === landedFloor?.id ? { ...f, stepSoundPlayed: true } : f,
            );
          }
        }
      } else {
        player.y = nextY;
      }

      let vx = 0;
      if (inputRef.current.left) vx -= PLAYER_SPEED;
      if (inputRef.current.right) vx += PLAYER_SPEED;
      if (player.floorScroll === "left")
        vx += inputRef.current.left || inputRef.current.right ? -90 : -120;
      if (player.floorScroll === "right")
        vx += inputRef.current.left || inputRef.current.right ? 90 : 120;
      player.x = clamp(player.x + vx * dt, 0, width - player.w);

      const outOfScreen = player.y + player.h < 0 || player.y > height;
      const isDead = outOfScreen || hp <= 0;

      let status = "playing";
      let message = "";
      if (isDead) {
        status = "gameover";
        message = outOfScreen ? "掉出屏幕了" : "血量耗尽";
        playSound("death");
        saveBest(score);
        vibrate("heavy");
      } else if (score >= WIN_FLOOR) {
        status = "win";
        message = "成功下到 100 层！";
        saveBest(score);
        vibrate("medium");
      }
      const next = {
        floors,
        player,
        speed: Math.min(MAX_SCROLL_SPEED, current.speed + 8.5 * dt),
        score,
        hp,
        status,
        message,
        tick: current.tick + 1,
        time: now,
      };
      gameRef.current = next;
      return next;
    },
    [height, metrics, playSound, saveBest, width],
  );

  useEffect(() => {
    const minRenderInterval = 1000 / RENDER_FPS;
    const loop = (time) => {
      if (lastRef.current == null) lastRef.current = time;
      if (lastRenderRef.current == null) lastRenderRef.current = time;
      const dt = (time - lastRef.current) / 1000;
      lastRef.current = time;
      const prevStatus = gameRef.current.status;
      const next = step(dt || 1 / TARGET_FPS);
      const shouldRender =
        time - lastRenderRef.current >= minRenderInterval ||
        prevStatus !== next.status ||
        next.status !== "playing";

      if (shouldRender) {
        lastRenderRef.current = time;
        setGame(next);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [step]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const down = (ev) => {
      if (ev.key === "ArrowLeft" || ev.key.toLowerCase() === "a")
        inputRef.current.left = true;
      if (ev.key === "ArrowRight" || ev.key.toLowerCase() === "d")
        inputRef.current.right = true;
      if (ev.key === " ") {
        ev.preventDefault();
        start();
      }
    };
    const up = (ev) => {
      if (ev.key === "ArrowLeft" || ev.key.toLowerCase() === "a")
        inputRef.current.left = false;
      if (ev.key === "ArrowRight" || ev.key.toLowerCase() === "d")
        inputRef.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [start]);

  const onControlStart = (dir) => (_ev) => {
    start();
    inputRef.current[dir] = true;
    inputRef.current[dir === "left" ? "right" : "left"] = false;
  };
  const onControlEnd = (dir) => () => {
    inputRef.current[dir] = false;
  };

  const hpCells = useMemo(() => Array.from({ length: MAX_HP }), []);
  const now = game.time;

  return (
    <SafeAreaView style={styles.root} edges={["bottom"]}>
      <GameHeader title="挑战100层" onBack={handleBack} onRestart={reset} />
      <View style={styles.stageWrap}>
        <LinearGradient
          colors={["#111827", "#0F172A", "#172554"]}
          style={[styles.stage, { width, height }]}
        >
          <View style={styles.skyDecorOne} />
          <View style={styles.skyDecorTwo} />
          <View style={styles.hud}>
            <View>
              <Text style={styles.hudLabel}>当前层数</Text>
              <Text style={styles.score}>{game.score}</Text>
            </View>
            <View style={styles.hpWrap}>
              {hpCells.map((_, i) => (
                <View
                  key={i}
                  style={[styles.hp, i >= game.hp && styles.hpLost]}
                />
              ))}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.hudLabel}>目标层数</Text>
              <Text style={styles.best}>{best}</Text>
            </View>
          </View>

          <View style={styles.gameArea}>
            {game.floors.map((floor) => (
              <PlatformSprite key={floor.id} floor={floor} now={now} />
            ))}
            <PlayerSprite player={game.player} now={now} />
          </View>

          <Pressable
            style={[styles.controlZone, styles.leftZone]}
            onPressIn={onControlStart("left")}
            onPressOut={onControlEnd("left")}
          >
            <Text style={styles.controlText}>‹</Text>
          </Pressable>
          <Pressable
            style={[styles.controlZone, styles.rightZone]}
            onPressIn={onControlStart("right")}
            onPressOut={onControlEnd("right")}
          >
            <Text style={styles.controlText}>›</Text>
          </Pressable>

          {game.status !== "playing" ? (
            <View style={[styles.overlay, { top: height * 0.23 }]}>
              <Text style={styles.title}>是男人就下100层</Text>
              <Text style={styles.subtitle}>
                {game.status === "ready"
                  ? "按住左右半屏控制方向，下到第100层"
                  : game.message}
              </Text>
              <View style={styles.legend}>
                <Text style={styles.legendText}>青色地砖 · 安全 · 普通</Text>
                <Text style={styles.legendText}>黄色地砖 · 弹簧 · 回血</Text>
                <Text style={styles.legendText}>棕色地砖 · 碎裂 · 脆弱 </Text>
                <Text style={styles.legendText}>蓝色地砖 · 履带 · 移动</Text>
                <Text style={styles.legendText}>红色地砖 · 钉子 · 扣血</Text>
                <Text style={styles.legendText}>超出屏幕 · 危险 · 死亡</Text>
                <Text style={styles.legendText}>掉落屏幕 · 危险 · 死亡</Text>
              </View>
              <Pressable style={styles.button} onPress={reset}>
                <Text style={styles.buttonText}>
                  {game.status === "ready" ? "开始游戏" : "再来一次"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </LinearGradient>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#020617",
  },
  stageWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: { overflow: "hidden" },
  gameArea: { ...StyleSheet.absoluteFillObject },
  skyDecorOne: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(56,189,248,0.10)",
    top: -80,
    right: -100,
  },
  skyDecorTwo: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "rgba(168,85,247,0.10)",
    bottom: 80,
    left: -90,
  },
  hud: {
    position: "absolute",
    top: 34,
    left: 18,
    right: 18,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hudLabel: {
    color: "rgba(255,255,255,0.62)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  score: { color: "#F8FAFC", fontSize: 38, fontWeight: "900", marginTop: -2 },
  best: { color: "#FBBF24", fontSize: 26, fontWeight: "900", marginTop: 1 },
  hpWrap: {
    width: 122,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    justifyContent: "center",
  },
  hp: {
    width: 15,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FB7185",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.5)",
  },
  hpLost: {
    backgroundColor: "rgba(15,23,42,0.75)",
    borderColor: "rgba(148,163,184,0.28)",
  },
  floor: {
    position: "absolute",
    shadowColor: "#000",
    shadowOpacity: 0.32,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  floorImage: {
    width: "100%",
    height: "100%",
  },
  player: { position: "absolute", zIndex: 8 },
  playerImage: {
    width: "100%",
    height: "100%",
  },
  playerDangerAura: {
    position: "absolute",
    left: "8%",
    right: "8%",
    top: "8%",
    bottom: "8%",
    borderRadius: 999,
    backgroundColor: "rgba(239,68,68,0.28)",
  },
  playerLeanLeft: { transform: [{ rotate: "-5deg" }] },
  playerLeanRight: { transform: [{ rotate: "5deg" }] },
  controlZone: {
    position: "absolute",
    bottom: 0,
    top: 0,
    width: "50%",
    zIndex: 6,
    justifyContent: "flex-end",
    paddingBottom: 24,
  },
  leftZone: { left: 0, alignItems: "flex-start", paddingLeft: 26 },
  rightZone: { right: 0, alignItems: "flex-end", paddingRight: 26 },
  controlText: {
    color: "rgba(255,255,255,0.18)",
    fontSize: 82,
    fontWeight: "200",
  },
  overlay: {
    position: "absolute",
    left: 24,
    right: 24,
    zIndex: 20,
    borderRadius: 28,
    padding: 24,
    backgroundColor: "rgba(2,6,23,0.86)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
  },
  title: {
    color: "#F8FAFC",
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
  },
  subtitle: {
    color: "#CBD5E1",
    fontSize: 18,
    textAlign: "center",
    marginTop: 12,
    lineHeight: 26,
  },
  legend: {
    marginTop: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: "rgba(15,23,42,0.9)",
  },
  legendText: {
    color: "#E2E8F0",
    textAlign: "center",
    fontSize: 16,
    lineHeight: 18,
    marginBottom: 15,
  },
  button: {
    marginTop: 22,
    backgroundColor: "#F97316",
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 999,
    shadowColor: "#F97316",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  buttonText: { color: "#fff", fontSize: 17, fontWeight: "900" },
});
