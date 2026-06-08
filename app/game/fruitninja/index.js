import { router, useLocalSearchParams } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Polygon, Rect } from "react-native-svg";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import PanGestureView from "../../../components/game/PanGestureView";
import { sharedStyles } from "../../../constants/gameStyles";
import {
  addGameReward,
  getGameBestScore,
  saveGameBestScore,
} from "../../../utils/storage";

const BASE_W = 640;
const BASE_H = 480;
const FRAME_MS = 1000 / 60;
const BLADE_POINT_LIFE = 200;
const MIN_BLADE_DISTANCE_SQ = 300;
const GRAVITY = 1000;
const HALF_GRAVITY = 2000;
const MAX_LOST = 3;
const HEADER_HEIGHT = 44;
const REWARD = { coins: 5, exp: 5 };
const GAME_MODE = {
  ENDLESS: "endless",
  NORMAL: "normal",
  HARD: "hard",
};
const MODE_META = {
  [GAME_MODE.ENDLESS]: "无尽爽切",
  [GAME_MODE.NORMAL]: "普通模式",
  [GAME_MODE.HARD]: "困难模式",
};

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

const ASSETS = {
  background: require("./assets/background.jpg"),
  best: require("./assets/best.png"),
  bitmapFont: require("./assets/bitmapFont.png"),
  bomb: require("./assets/bomb.png"),
  lose: require("./assets/lose.png"),
  score: require("./assets/score.png"),
  smoke: require("./assets/smoke.png"),
  x: require("./assets/x.png"),
  xf: require("./assets/xf.png"),
  xx: require("./assets/xx.png"),
  xxf: require("./assets/xxf.png"),
  xxx: require("./assets/xxx.png"),
  xxxf: require("./assets/xxxf.png"),
};

const FRUITS = {
  apple: {
    image: require("./assets/apple.png"),
    half1: require("./assets/apple-1.png"),
    half2: require("./assets/apple-2.png"),
    width: 66,
    height: 66,
    color: "#c3e925",
  },
  banana: {
    image: require("./assets/banana.png"),
    half1: require("./assets/banana-1.png"),
    half2: require("./assets/banana-2.png"),
    width: 126,
    height: 50,
    color: "#ffe337",
  },
  basaha: {
    image: require("./assets/basaha.png"),
    half1: require("./assets/basaha-1.png"),
    half2: require("./assets/basaha-2.png"),
    width: 68,
    height: 72,
    color: "#eb2d13",
  },
  peach: {
    image: require("./assets/peach.png"),
    half1: require("./assets/peach-1.png"),
    half2: require("./assets/peach-2.png"),
    width: 62,
    height: 59,
    color: "#f8c928",
  },
  sandia: {
    image: require("./assets/sandia.png"),
    half1: require("./assets/sandia-1.png"),
    half2: require("./assets/sandia-2.png"),
    width: 98,
    height: 85,
    color: "#739e0f",
  },
};

const FRUIT_KEYS = Object.keys(FRUITS);
const BITMAP_FONT_SIZE = 70;
const BITMAP_FONT_IMAGE_SIZE = 512;
const DIGIT_GLYPHS = {
  0: {
    x: 268,
    y: 308,
    width: 44,
    height: 42,
    xoffset: 6,
    yoffset: 28,
    xadvance: 45,
  },
  1: {
    x: 313,
    y: 308,
    width: 22,
    height: 42,
    xoffset: 7,
    yoffset: 24,
    xadvance: 25,
  },
  2: {
    x: 383,
    y: 308,
    width: 42,
    height: 40,
    xoffset: 5,
    yoffset: 27,
    xadvance: 41,
  },
  3: {
    x: 320,
    y: 141,
    width: 36,
    height: 56,
    xoffset: 3,
    yoffset: 26,
    xadvance: 35,
  },
  4: {
    x: 1,
    y: 256,
    width: 48,
    height: 51,
    xoffset: 3,
    yoffset: 26,
    xadvance: 44,
  },
  5: {
    x: 1,
    y: 76,
    width: 39,
    height: 64,
    xoffset: 3,
    yoffset: 25,
    xadvance: 36,
  },
  6: {
    x: 162,
    y: 200,
    width: 49,
    height: 54,
    xoffset: 5,
    yoffset: 18,
    xadvance: 50,
  },
  7: {
    x: 212,
    y: 200,
    width: 40,
    height: 54,
    xoffset: 2,
    yoffset: 27,
    xadvance: 35,
  },
  8: {
    x: 205,
    y: 256,
    width: 46,
    height: 48,
    xoffset: 5,
    yoffset: 25,
    xadvance: 47,
  },
  9: {
    x: 142,
    y: 141,
    width: 43,
    height: 57,
    xoffset: 3,
    yoffset: 25,
    xadvance: 43,
  },
};

function normalizeMode(mode) {
  const requested = Array.isArray(mode) ? mode[0] : mode;
  if (requested === GAME_MODE.NORMAL) return GAME_MODE.NORMAL;
  if (requested === GAME_MODE.HARD) return GAME_MODE.HARD;
  return GAME_MODE.ENDLESS;
}

function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

function nextId(game, prefix) {
  const id = `${prefix}-${game.nextId}`;
  game.nextId += 1;
  return id;
}

function isPointInRect(point, target) {
  return (
    point.x >= target.x - target.width / 2 &&
    point.x <= target.x + target.width / 2 &&
    point.y >= target.y - target.height / 2 &&
    point.y <= target.y + target.height / 2
  );
}

function isItemHit(item, points) {
  return points.some((point) => isPointInRect(point, item));
}

function calcParallel(p1, p2, length) {
  if (p1.x === p2.x) {
    return {
      x: p1.x,
      y: p1.y - p2.y > 0 ? p1.y + length : p1.y - length,
    };
  }

  const k = (p2.y - p1.y) / (p2.x - p1.x);
  const dx = length / Math.sqrt(1 + k * k);
  const dy = (length * k) / Math.sqrt(1 + k * k);
  return p2.x - p1.x < 0
    ? { x: p1.x + dx, y: p1.y + dy }
    : { x: p1.x - dx, y: p1.y - dy };
}

function calcVertical(p1, p2, length, isLeft) {
  if (p1.y === p2.y) {
    const goesRight = p2.x - p1.x > 0;
    return {
      x: p2.x,
      y: isLeft === goesRight ? p2.y - length : p2.y + length,
    };
  }

  const k = -(p2.x - p1.x) / (p2.y - p1.y);
  const dx = length / Math.sqrt(1 + k * k);
  const dy = (length * k) / Math.sqrt(1 + k * k);
  const goesDown = p2.y - p1.y > 0;
  const direction = isLeft === goesDown ? 1 : -1;

  return { x: p2.x + dx * direction, y: p2.y + dy * direction };
}

function generateBlade(points) {
  if (!points.length) return [];
  if (points.length === 1) {
    const size = 6;
    return [
      { x: points[0].x - size, y: points[0].y },
      { x: points[0].x, y: points[0].y - size },
      { x: points[0].x + size, y: points[0].y },
      { x: points[0].x, y: points[0].y + size },
    ];
  }

  const res = [];
  const tailLength = 10;
  const headLength = 20;
  const tailWidth = 1;
  const headWidth = 6;
  const last = points.length - 1;

  res.push(calcParallel(points[0], points[1], tailLength));
  for (let i = 0; i < last; i += 1) {
    const width = Math.round(((headWidth - tailWidth) * i) / last + tailWidth);
    res.push(calcVertical(points[i + 1], points[i], width, true));
  }
  res.push(calcVertical(points[last - 1], points[last], headWidth, false));
  res.push(calcParallel(points[last], points[last - 1], headLength));
  res.push(calcVertical(points[last - 1], points[last], headWidth, true));
  for (let i = last; i > 0; i -= 1) {
    const width = Math.round(
      ((headWidth - tailWidth) * (i - 1)) / last + tailWidth,
    );
    res.push(calcVertical(points[i], points[i - 1], width, false));
  }

  return res.map((point) => ({
    x: Math.round(point.x),
    y: Math.round(point.y),
  }));
}

function bladeAngle(points) {
  if (points.length < 2) return 45;
  const first = points[0];
  const last = points[points.length - 1];
  if (first.x === last.x) return 90;

  let deg = Math.round(
    (Math.atan((first.y - last.y) / (first.x - last.x)) / Math.PI) * 180,
  );
  if (deg < 0) deg += 180;
  return deg;
}

function randomPosX() {
  return randomRange(-100, BASE_W + 100);
}

function randomPosY() {
  return randomRange(100, 200) + BASE_H;
}

function randomVelocityX(posX) {
  if (posX < 0) return randomRange(100, 500);
  if (posX < BASE_W / 2) return randomRange(0, 500);
  if (posX < BASE_W) return randomRange(-500, 0);
  return randomRange(-500, -100);
}

function randomVelocityY() {
  return randomRange(-1000, -950);
}

function degCos(deg) {
  return Math.cos((deg * Math.PI) / 180);
}

function degSin(deg) {
  return Math.sin((deg * Math.PI) / 180);
}

function shuffled(items) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function createMovingObject(game, isFruit) {
  const x = randomPosX();
  const fruitKey = FRUIT_KEYS[Math.floor(Math.random() * FRUIT_KEYS.length)];
  const fruit = FRUITS[fruitKey];

  return {
    id: nextId(game, isFruit ? "fruit" : "bomb"),
    kind: isFruit ? "fruit" : "bomb",
    fruitKey,
    x,
    y: randomPosY(),
    vx: randomVelocityX(x),
    vy: randomVelocityY(),
    gravity: GRAVITY,
    width: isFruit ? fruit.width : 66,
    height: isFruit ? fruit.height : 68,
    angle: 0,
    cutAngle: 0,
  };
}

function createGame(mode = GAME_MODE.ENDLESS, best = 0) {
  const game = {
    phase: "playing",
    mode,
    score: 0,
    best,
    lostCount: 0,
    nextId: 1,
    items: [],
    halves: [],
    particles: [],
    loseMarks: [],
    bladePoints: [],
    lastPoint: null,
    slashing: false,
    lastTick: Date.now(),
    explosion: null,
    bestDirty: false,
    rewardGiven: false,
  };

  spawnWave(game);
  return game;
}

function restartGame(game, mode = game.mode) {
  const best = Math.max(game.best, game.score);
  Object.assign(game, createGame(mode, best));
}

function recordBestScore(game) {
  if (game.score <= game.best) return;
  game.best = game.score;
  game.bestDirty = true;
}

function spawnWave(game) {
  const count = Math.ceil(randomRange(1, 5));
  const hasBomb =
    game.mode !== GAME_MODE.ENDLESS && Math.floor(Math.random() * 2) === 1;
  const bombIndex = hasBomb ? Math.floor(Math.random() * count) : -1;

  for (let i = 0; i < count; i += 1) {
    game.items.push(createMovingObject(game, i !== bombIndex));
  }
}

function isOutOfWorld(item) {
  return (
    item.y - item.height / 2 > BASE_H ||
    item.x + item.width / 2 < 0 ||
    item.x - item.width / 2 > BASE_W
  );
}

function addLoseMark(game, item) {
  const x = Math.max(30, Math.min(BASE_W - 30, item.x));
  const y =
    item.y > BASE_H ? BASE_H - 30 : Math.max(30, Math.min(BASE_H - 30, item.y));

  game.loseMarks.push({
    id: nextId(game, "lose"),
    x,
    y,
    born: Date.now(),
  });
  game.lostCount += 1;

  if (game.lostCount >= MAX_LOST) {
    endGame(game);
  }
}

function createParticles(game, item) {
  const color = FRUITS[item.fruitKey].color;
  for (let i = 0; i < 12; i += 1) {
    const angle = randomRange(0, Math.PI * 2);
    const speed = randomRange(80, 280);
    game.particles.push({
      id: nextId(game, "particle"),
      x: item.x,
      y: item.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: randomRange(0.45, 0.9),
      age: 0,
      size: randomRange(4, 12),
      color,
    });
  }
}

function sliceFruit(game, itemIndex) {
  const item = game.items[itemIndex];
  const fruit = FRUITS[item.fruitKey];
  const deg = bladeAngle(game.bladePoints) + 45;

  game.halves.push(
    {
      ...item,
      id: nextId(game, "half"),
      kind: "half",
      half: 1,
      vx: item.vx + 100,
      vy: item.vy,
      gravity: HALF_GRAVITY,
      angle: deg,
      width: fruit.width,
      height: fruit.height,
    },
    {
      ...item,
      id: nextId(game, "half"),
      kind: "half",
      half: 2,
      vx: item.vx - 100,
      vy: item.vy,
      gravity: HALF_GRAVITY,
      angle: deg,
      width: fruit.width,
      height: fruit.height,
    },
  );
  createParticles(game, item);
  game.items.splice(itemIndex, 1);
  game.score += 1;
  recordBestScore(game);
}

function createExplosion(x, y) {
  const startDeg = Math.floor(Math.random() * 360);
  const rays = shuffled(
    Array.from({ length: 8 }, (_, index) => {
      const deg = startDeg + index * 45;
      return [
        `${x},${y}`,
        `${x + 800 * degCos(deg)},${y + 800 * degSin(deg)}`,
        `${x + 800 * degCos(deg + 10)},${y + 800 * degSin(deg + 10)}`,
      ].join(" ");
    }),
  );

  return { x, y, rays, born: Date.now() };
}

function triggerBomb(game, item) {
  game.phase = "exploding";
  game.explosion = createExplosion(item.x, item.y);
  game.items.forEach((target) => {
    target.vx = 0;
    target.vy = 0;
    target.gravity = 0;
  });
  game.halves.forEach((target) => {
    target.vx = 0;
    target.vy = 0;
    target.gravity = 0;
  });
}

function endGame(game) {
  game.phase = "gameover";
  recordBestScore(game);
  game.slashing = false;
  game.bladePoints = [];
  if (!game.rewardGiven) {
    game.rewardGiven = true;
    addGameReward(REWARD).catch(() => {});
  }
}

function trimBlade(game, now) {
  game.bladePoints = game.bladePoints.filter(
    (point) => now - point.time <= BLADE_POINT_LIFE,
  );
}

function moveBody(item, dt) {
  item.x += item.vx * dt;
  item.y += item.vy * dt;
  item.vy += item.gravity * dt;
}

function updateMovingObjects(game, dt) {
  for (let i = game.items.length - 1; i >= 0; i -= 1) {
    const item = game.items[i];
    moveBody(item, dt);

    if (item.vy > 0 && isOutOfWorld(item)) {
      if (item.kind === "fruit" && game.mode === GAME_MODE.HARD) {
        addLoseMark(game, item);
      }
      game.items.splice(i, 1);
    }
  }

  for (let i = game.halves.length - 1; i >= 0; i -= 1) {
    moveBody(game.halves[i], dt);
    if (isOutOfWorld(game.halves[i])) game.halves.splice(i, 1);
  }
}

function updateParticles(game, dt) {
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const particle = game.particles[i];
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 320 * dt;
    if (particle.age >= particle.life) game.particles.splice(i, 1);
  }
}

function updateLoseMarks(game, now) {
  game.loseMarks = game.loseMarks.filter((mark) => now - mark.born < 1600);
}

function updateExplosion(game, now) {
  if (!game.explosion) return;
  if (now - game.explosion.born >= 1000) {
    game.items = [];
    game.halves = [];
    game.particles = [];
    endGame(game);
  }
}

function tickGame(game) {
  const now = Date.now();
  const dt = Math.min(0.033, (now - game.lastTick) / 1000 || 0);
  game.lastTick = now;
  trimBlade(game, now);

  if (game.phase === "playing") {
    updateMovingObjects(game, dt);
    updateParticles(game, dt);
    updateLoseMarks(game, now);
    if (game.phase === "playing" && game.items.length === 0) spawnWave(game);
    return;
  }

  if (game.phase === "exploding") {
    updateExplosion(game, now);
  }
}

function collideWithBlade(game) {
  if (!game.slashing || game.bladePoints.length <= 2) return;

  if (game.phase !== "playing") return;

  for (let i = game.items.length - 1; i >= 0; i -= 1) {
    const item = game.items[i];
    if (!isItemHit(item, game.bladePoints)) continue;

    if (item.kind === "bomb") {
      triggerBomb(game, item);
      return;
    }

    sliceFruit(game, i);
  }
}

function addBladePoint(game, point) {
  const now = Date.now();
  const last = game.lastPoint;
  if (!last) {
    game.lastPoint = { ...point, time: now };
    game.bladePoints.push(game.lastPoint);
    return;
  }

  const dx = last.x - point.x;
  const dy = last.y - point.y;
  if (dx * dx + dy * dy > MIN_BLADE_DISTANCE_SQ) {
    game.lastPoint = { ...point, time: now };
    game.bladePoints.push(game.lastPoint);
  }
}

function createSnapshot(game) {
  return {
    phase: game.phase,
    mode: game.mode,
    score: game.score,
    best: game.best,
    lostCount: game.lostCount,
    items: game.items.map((item) => ({ ...item })),
    halves: game.halves.map((item) => ({ ...item })),
    particles: game.particles.map((particle) => ({ ...particle })),
    loseMarks: game.loseMarks.map((mark) => ({ ...mark })),
    bladePoints: game.bladePoints.map((point) => ({ ...point })),
    bladePolygon: generateBlade(game.bladePoints),
    rewardGiven: game.rewardGiven,
    explosion: game.explosion
      ? {
          ...game.explosion,
          age: Date.now() - game.explosion.born,
        }
      : null,
  };
}

function worldRect(x, y, width, height, scale) {
  return {
    left: (x - width / 2) * scale,
    top: (y - height / 2) * scale,
    width: width * scale,
    height: height * scale,
  };
}

function worldTopLeft(x, y, width, height, scale) {
  return {
    left: x * scale,
    top: y * scale,
    width: width * scale,
    height: height * scale,
  };
}

function renderLostAssets(lostCount) {
  return [
    {
      key: "x",
      asset: lostCount >= 1 ? ASSETS.xf : ASSETS.x,
      x: 0,
      y: 0,
      w: 22,
      h: 19,
    },
    {
      key: "xx",
      asset: lostCount >= 2 ? ASSETS.xxf : ASSETS.xx,
      x: 22,
      y: 0,
      w: 27,
      h: 26,
    },
    {
      key: "xxx",
      asset: lostCount >= 3 ? ASSETS.xxxf : ASSETS.xxx,
      x: 49,
      y: 0,
      w: 32,
      h: 32,
    },
  ];
}

function WorldImage({
  source,
  x,
  y,
  width,
  height,
  scale,
  angle = 0,
  topLeft = false,
  opacity = 1,
  resizeMode = "contain",
}) {
  const rect = topLeft
    ? worldTopLeft(x, y, width, height, scale)
    : worldRect(x, y, width, height, scale);

  return (
    <Image
      source={source}
      resizeMode={resizeMode}
      style={[
        styles.worldImage,
        rect,
        { opacity, transform: [{ rotate: `${angle}deg` }] },
      ]}
    />
  );
}

function BitmapNumber({ value, x, y, fontSize, scale, hideZero = false }) {
  const displayValue = Math.max(0, Math.floor(Number(value) || 0));
  if (hideZero && displayValue === 0) return null;

  const fontScale = fontSize / BITMAP_FONT_SIZE;
  const imageScale = fontScale * scale;
  let cursor = 0;

  return String(displayValue)
    .split("")
    .map((digit, index) => {
      const glyph = DIGIT_GLYPHS[digit];
      if (!glyph) return null;

      const left = (x + (cursor + glyph.xoffset) * fontScale) * scale;
      const top = (y + glyph.yoffset * fontScale) * scale;
      const clipWidth = glyph.width * imageScale;
      const clipHeight = glyph.height * imageScale;
      cursor += glyph.xadvance;

      return (
        <View
          key={`${digit}-${index}`}
          pointerEvents="none"
          style={[
            styles.bitmapGlyph,
            {
              left,
              top,
              width: clipWidth,
              height: clipHeight,
            },
          ]}
        >
          <Image
            source={ASSETS.bitmapFont}
            resizeMode="stretch"
            style={[
              styles.bitmapGlyphImage,
              {
                left: -glyph.x * imageScale,
                top: -glyph.y * imageScale,
                width: BITMAP_FONT_IMAGE_SIZE * imageScale,
                height: BITMAP_FONT_IMAGE_SIZE * imageScale,
              },
            ]}
          />
        </View>
      );
    });
}

function Hud({ snapshot, scale }) {
  return (
    <>
      <WorldImage
        source={ASSETS.score}
        x={8}
        y={8}
        width={29}
        height={31}
        scale={scale}
        topLeft
      />
      <BitmapNumber
        value={snapshot.score}
        x={75}
        y={8}
        fontSize={32}
        scale={scale}
      />
      <WorldImage
        source={ASSETS.best}
        x={8}
        y={52}
        width={69}
        height={23}
        scale={scale}
        topLeft
      />
      <BitmapNumber
        value={snapshot.best}
        x={82}
        y={43}
        fontSize={24}
        scale={scale}
      />
      {snapshot.mode === GAME_MODE.HARD &&
        renderLostAssets(snapshot.lostCount).map((item) => (
          <WorldImage
            key={item.key}
            source={item.asset}
            x={BASE_W - 86 + item.x}
            y={5 + item.y}
            width={item.w}
            height={item.h}
            scale={scale}
            topLeft
          />
        ))}
    </>
  );
}

function GameObjects({ snapshot, scale }) {
  return (
    <>
      {snapshot.items.map((item) => {
        if (item.kind === "bomb") {
          return (
            <View key={item.id}>
              <WorldImage
                source={ASSETS.smoke}
                x={item.x - 24}
                y={item.y - 26}
                width={43}
                height={43}
                scale={scale}
              />
              <WorldImage
                source={ASSETS.bomb}
                x={item.x}
                y={item.y}
                width={66}
                height={68}
                scale={scale}
                angle={item.angle}
              />
            </View>
          );
        }

        const fruit = FRUITS[item.fruitKey];
        return (
          <WorldImage
            key={item.id}
            source={fruit.image}
            x={item.x}
            y={item.y}
            width={fruit.width}
            height={fruit.height}
            scale={scale}
            angle={item.angle}
          />
        );
      })}
      {snapshot.halves.map((item) => {
        const fruit = FRUITS[item.fruitKey];
        return (
          <WorldImage
            key={item.id}
            source={item.half === 1 ? fruit.half1 : fruit.half2}
            x={item.x}
            y={item.y}
            width={fruit.width}
            height={fruit.height}
            scale={scale}
            angle={item.angle}
          />
        );
      })}
      {snapshot.loseMarks.map((mark) => {
        const age = Date.now() - mark.born;
        const scaleIn =
          age < 300 ? age / 300 : age > 1300 ? 1 - (age - 1300) / 300 : 1;
        return (
          <WorldImage
            key={mark.id}
            source={ASSETS.lose}
            x={mark.x}
            y={mark.y}
            width={54 * Math.max(0, scaleIn)}
            height={50 * Math.max(0, scaleIn)}
            scale={scale}
          />
        );
      })}
    </>
  );
}

function Effects({ snapshot }) {
  const polygon = snapshot.bladePolygon
    .map((point) => `${point.x},${point.y}`)
    .join(" ");
  const explosionAge = snapshot.explosion?.age ?? 0;
  const activeRayCount = snapshot.explosion
    ? Math.min(8, Math.floor(explosionAge / 100) + 1)
    : 0;
  const flashOpacity =
    explosionAge > 800 ? Math.min(1, (explosionAge - 800) / 120) : 0;

  return (
    <Svg
      pointerEvents="none"
      style={styles.svgLayer}
      viewBox={`0 0 ${BASE_W} ${BASE_H}`}
    >
      {snapshot.particles.map((particle) => {
        const opacity = Math.max(0, 1 - particle.age / particle.life);
        return (
          <Circle
            key={particle.id}
            cx={particle.x}
            cy={particle.y}
            r={particle.size * opacity}
            fill={particle.color}
            opacity={opacity}
          />
        );
      })}
      {snapshot.explosion?.rays
        .slice(0, activeRayCount)
        .map((points, index) => (
          <Polygon
            key={`${points}-${index}`}
            points={points}
            fill="#fff"
            opacity={0.9}
          />
        ))}
      {polygon && <Polygon points={polygon} fill="#fff" opacity={0.96} />}
      {flashOpacity > 0 && (
        <Rect
          x={0}
          y={0}
          width={BASE_W}
          height={BASE_H}
          fill="#fff"
          opacity={flashOpacity}
        />
      )}
    </Svg>
  );
}

export default function FruitNinjaGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const gameMode = normalizeMode(launchMode);
  const windowSize = useWindowDimensions();
  const isTabletLayout =
    Math.min(windowSize.width || 390, windowSize.height || 640) >= 600;
  const showGameHeader = isTabletLayout;

  const gameRef = useRef(createGame(gameMode));
  const [snapshot, setSnapshot] = useState(() =>
    createSnapshot(gameRef.current),
  );

  const scale = useMemo(() => {
    const maxW = Math.max(1, windowSize.width);
    const maxH = Math.max(
      1,
      windowSize.height - (showGameHeader ? HEADER_HEIGHT : 0),
    );
    return Math.min(maxW / BASE_W, maxH / BASE_H);
  }, [showGameHeader, windowSize.height, windowSize.width]);
  const canvasW = BASE_W * scale;
  const canvasH = BASE_H * scale;

  const publish = useCallback(() => {
    const game = gameRef.current;
    if (game.bestDirty) {
      game.bestDirty = false;
      saveGameBestScore("fruitninja", game.best).catch(() => {
        game.bestDirty = true;
      });
    }
    setSnapshot(createSnapshot(game));
  }, []);

  const toWorldPoint = useCallback(
    (event) => ({
      x: event.nativeEvent.locationX / Math.max(0.001, scale),
      y: event.nativeEvent.locationY / Math.max(0.001, scale),
    }),
    [scale],
  );

  const beginSlash = useCallback(
    (event) => {
      const game = gameRef.current;
      if (game.phase === "gameover") return;
      game.slashing = true;
      game.bladePoints = [];
      game.lastPoint = null;
      addBladePoint(game, toWorldPoint(event));
      publish();
    },
    [publish, toWorldPoint],
  );

  const moveSlash = useCallback(
    (event) => {
      const game = gameRef.current;
      if (!game.slashing || game.phase === "gameover") return;
      addBladePoint(game, toWorldPoint(event));
      trimBlade(game, Date.now());
      collideWithBlade(game);
      publish();
    },
    [publish, toWorldPoint],
  );

  const endSlash = useCallback(() => {
    const game = gameRef.current;
    game.slashing = false;
    game.lastPoint = null;
    game.bladePoints = [];
    publish();
  }, [publish]);

  const restart = useCallback(() => {
    if (!isTabletLayout) {
      lockLandscapeAsync();
    }

    restartGame(gameRef.current, gameMode);
    publish();
  }, [gameMode, isTabletLayout, publish]);

  const handlers = useMemo(
    () => ({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: beginSlash,
      onPanResponderMove: moveSlash,
      onPanResponderRelease: endSlash,
      onPanResponderTerminate: endSlash,
    }),
    [beginSlash, endSlash, moveSlash],
  );

  useEffect(() => {
    if (!isTabletLayout) {
      lockLandscapeAsync();

      return () => {
        unlockOrientationAsync();
      };
    }

    return () => {};
  }, [isTabletLayout]);

  useEffect(() => {
    if (!isTabletLayout && snapshot.phase === "gameover") {
      lockPortraitAsync();
    }
  }, [isTabletLayout, snapshot.phase]);

  useEffect(() => {
    const interval = setInterval(() => {
      tickGame(gameRef.current);
      publish();
    }, FRAME_MS);

    return () => clearInterval(interval);
  }, [publish]);

  useEffect(() => {
    let mounted = true;
    getGameBestScore("fruitninja")
      .then((best) => {
        if (!mounted) return;
        const game = gameRef.current;
        if (best > game.best) {
          game.best = best;
          game.bestDirty = false;
          publish();
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [publish]);

  useEffect(() => {
    if (gameRef.current.mode === gameMode) return;
    restartGame(gameRef.current, gameMode);
    publish();
  }, [gameMode, publish]);

  return (
    <SafeAreaView style={styles.root} edges={showGameHeader ? ["bottom"] : []}>
      {!showGameHeader ? <StatusBar hidden /> : null}

      {showGameHeader ? (
        <GameHeader
          title={`切水果 · ${MODE_META[gameMode]}`}
          onBack={() => {
            unlockOrientationAsync();
            router.back();
          }}
          onRestart={restart}
        />
      ) : null}

      <View style={styles.gameArea}>
        <PanGestureView
          handlers={handlers}
          minDistance={0}
          style={[
            styles.canvas,
            {
              width: canvasW,
              height: canvasH,
            },
          ]}
        >
          <View style={styles.background}>
            <WorldImage
              source={ASSETS.background}
              x={0}
              y={0}
              width={BASE_W}
              height={BASE_H}
              scale={scale}
              topLeft
              resizeMode="stretch"
            />
            <GameObjects snapshot={snapshot} scale={scale} />
            <Hud snapshot={snapshot} scale={scale} />
            <Effects snapshot={snapshot} />
          </View>
        </PanGestureView>
        <GameResultOverlay
          visible={snapshot.phase === "gameover"}
          result="lose"
          title="游戏结束"
          subtitle={MODE_META[snapshot.mode]}
          stats={[
            { label: "得分", value: snapshot.score },
            { label: "最高分", value: snapshot.best },
          ]}
          reward={snapshot.rewardGiven ? REWARD : null}
          primaryLabel="再来一局"
          onPrimaryPress={restart}
          secondaryLabel="返回详情"
          onSecondaryPress={() => {
            unlockOrientationAsync();
            router.back();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: sharedStyles.container,
  gameArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#050506",
  },
  canvas: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#080808",
  },
  background: {
    flex: 1,
  },
  worldImage: {
    position: "absolute",
  },
  bitmapGlyph: {
    position: "absolute",
    overflow: "hidden",
  },
  bitmapGlyphImage: {
    position: "absolute",
  },
  svgLayer: {
    ...StyleSheet.absoluteFillObject,
  },
});
