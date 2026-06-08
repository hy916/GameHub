import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ScreenOrientation from "expo-screen-orientation";
import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import {
  loadGameSoundAsync,
  replayGameSoundAsync,
  unloadGameSoundsAsync,
} from "../../../utils/gameAudio";
import { addGameReward } from "../../../utils/storage";

const WIDTH = 1216;
const HEIGHT = 800;
const HERO_SPEED = 400;
const LAND_Y = HEIGHT - 204;
const LAND_BODY_TOP = LAND_Y + 20;
const HERO_Y = LAND_Y + 20;
const STORAGE_BEST = "attackOnBallBestScore";
const REWARD = { coins: 5, exp: 5 };

const IMAGES = {
  bg: require("./assets/Bg.png"),
  blood: require("./assets/Blood.png"),
  colon: require("./assets/Colon.png"),
  dot: require("./assets/Dot.png"),
  effectHit: require("./assets/EffectHit.png"),
  gauge: require("./assets/Gauge.png"),
  gaugeHead: require("./assets/GaugeHead.png"),
  landWhite: require("./assets/LandWhite.png"),
  shadow: require("./assets/Shadow.png"),
  stickman: require("./assets/Stickman.png"),
  title: require("./assets/Title.png"),
  touchToPlay: require("./assets/TouchToPlay.png"),
  white4: require("./assets/White4.png"),
  wordBest: require("./assets/WordBest.png"),
  wordYour: require("./assets/WordYour.png"),
  numberTime: require("./assets/NumberTime.png"),
  numberScoreMain: require("./assets/NumberScoreMain.png"),
  numberScoreEnd: require("./assets/NumberScoreEnd.png"),
  balls: [
    require("./assets/Ball0.png"),
    require("./assets/Ball1.png"),
    require("./assets/Ball2.png"),
    require("./assets/Ball3.png"),
    require("./assets/Ball4.png"),
  ],
  lands: [
    require("./assets/Land0.png"),
    require("./assets/Land1.png"),
    require("./assets/Land2.png"),
    require("./assets/Land3.png"),
    require("./assets/Land4.png"),
    require("./assets/Land5.png"),
  ],
  numberItems: [
    null,
    require("./assets/NumberItem1.png"),
    require("./assets/NumberItem2.png"),
    require("./assets/NumberItem3.png"),
    require("./assets/NumberItem4.png"),
  ],
  deadParts: [
    require("./assets/DeadParts0.png"),
    require("./assets/DeadParts1.png"),
    require("./assets/DeadParts2.png"),
    require("./assets/DeadParts3.png"),
    require("./assets/DeadParts4.png"),
    require("./assets/DeadParts5.png"),
    require("./assets/DeadParts6.png"),
    require("./assets/DeadParts7.png"),
  ],
  effectBlood: [
    require("./assets/EffectBlood0.png"),
    require("./assets/EffectBlood1.png"),
    require("./assets/EffectBlood2.png"),
    require("./assets/EffectBlood3.png"),
    require("./assets/EffectBlood4.png"),
    require("./assets/EffectBlood5.png"),
    require("./assets/EffectBlood6.png"),
    require("./assets/EffectBlood7.png"),
    require("./assets/EffectBlood8.png"),
    require("./assets/EffectBlood9.png"),
    require("./assets/EffectBlood10.png"),
  ],
  buttonGamecenter: [
    require("./assets/ButtonGamecenter0.png"),
    require("./assets/ButtonGamecenter1.png"),
  ],
  buttonPlay: [
    require("./assets/ButtonPlay0.png"),
    require("./assets/ButtonPlay1.png"),
  ],
  buttonShare: [
    require("./assets/ButtonShare0.png"),
    require("./assets/ButtonShare1.png"),
  ],
};

const STICKMAN_DATA = require("./assets/Stickman.json");

const SOUNDS = {
  ui: require("./assets/sound/ui_button.ogg"),
  foot: require("./assets/sound/foot.ogg"),
  number: require("./assets/sound/numberGet_00.ogg"),
  gauge: require("./assets/sound/numberGet_gauge00.ogg"),
  toss: require("./assets/sound/toss_03.ogg"),
  die: require("./assets/sound/die00.ogg"),
  dead2: require("./assets/sound/dead02.ogg"),
  dead3: require("./assets/sound/dead03.ogg"),
};

const ATLAS = {
  sheetW: 256,
  sheetH: 64,
  Body: {
    x: 2,
    y: 9,
    w: 54,
    h: 51,
    origW: 56,
    origH: 54,
    offsetX: 1,
    offsetY: 1,
  },
  Hand: {
    x: 182,
    y: 42,
    w: 20,
    h: 18,
    origW: 22,
    origH: 20,
    offsetX: 0,
    offsetY: 1,
  },
  Lag: {
    x: 160,
    y: 38,
    w: 20,
    h: 22,
    origW: 22,
    origH: 24,
    offsetX: 1,
    offsetY: 1,
  },
  Mouth1: {
    x: 130,
    y: 35,
    w: 28,
    h: 25,
    origW: 28,
    origH: 25,
    offsetX: 0,
    offsetY: 0,
  },
  Mouth2: {
    x: 58,
    y: 16,
    w: 29,
    h: 15,
    origW: 29,
    origH: 15,
    offsetX: 0,
    offsetY: 0,
  },
  Mouth3: {
    x: 2,
    y: 2,
    w: 23,
    h: 5,
    origW: 23,
    origH: 5,
    offsetX: 0,
    offsetY: 0,
  },
  Mouth4: {
    x: 95,
    y: 33,
    w: 33,
    h: 27,
    origW: 33,
    origH: 27,
    offsetX: 0,
    offsetY: 0,
  },
  Mouth5: {
    x: 58,
    y: 33,
    w: 35,
    h: 27,
    origW: 35,
    origH: 27,
    offsetX: 0,
    offsetY: 0,
  },
};

const STICKMAN_SCALE = 1.5;
const STICKMAN_VIEW = {
  // 原 Spine 人物 scale = 1.5。RN 组合图层需要留足上下左右空间，避免跑步时手脚被裁掉。
  w: 210,
  h: 150,
  originX: 105,
  originY: 118,
};

const STICKMAN_PART_TUNING = {
  /**
   * 只做最终视觉微调，不改 Stickman.json 原始骨骼数据。
   * 单位都是 Spine 坐标系里的像素，后续还会乘 STICKMAN_SCALE。
   */
  IDLE_HAND_INWARD_X: 4.5, // 站立时手向身体内侧收一点，解决“不动时手偏外”
  RUN_HAND_INWARD_X: 1.2, // 跑步时手只轻微内收，避免破坏跑步摆臂
  LEG_OUTWARD_X: 2.4, // 腿左右略微分开
  LEG_DOWN_Y: 1.8, // 腿向下移一点，让腿和身体连接处更自然
  BODY_UP_Y: -0.8, // 身体略微上提，进一步拉开身体和腿
};
const RUN_ANIMATIONS = ["Run0", "Run1", "Run2", "Run3", "RunSmile"];
const IDLE_ANIMATIONS = ["Idle", "IdleSmile"];
const STICKMAN_BONES = STICKMAN_DATA.bones;
const STICKMAN_SLOTS = STICKMAN_DATA.slots;
const STICKMAN_SKIN = STICKMAN_DATA.skins.default;
const STICKMAN_DURATIONS = Object.fromEntries(
  Object.entries(STICKMAN_DATA.animations).map(([name, animation]) => [
    name,
    Math.max(
      0,
      ...Object.values(animation.bones || {}).flatMap((bone) =>
        Object.values(bone).flatMap((timeline) =>
          timeline.map((frame) => frame.time || 0),
        ),
      ),
      ...Object.values(animation.slots || {}).flatMap((slot) =>
        Object.values(slot).flatMap((timeline) =>
          timeline.map((frame) => frame.time || 0),
        ),
      ),
    ),
  ]),
);

const FONT = {
  time: {
    source: IMAGES.numberTime,
    sheetW: 220,
    sheetH: 25,
    glyphW: 22,
    glyphH: 25,
  },
  scoreMain: {
    source: IMAGES.numberScoreMain,
    sheetW: 300,
    sheetH: 34,
    glyphW: 30,
    glyphH: 34,
  },
  scoreEnd: {
    source: IMAGES.numberScoreEnd,
    sheetW: 550,
    sheetH: 63,
    glyphW: 55,
    glyphH: 63,
  },
};

const NUMBER_ITEM_SIZE = {
  1: { w: 22, h: 44 },
  2: { w: 41, h: 43 },
  3: { w: 37, h: 44 },
  4: { w: 33, h: 43 },
};

const DEAD_PART_SIZE = [
  { w: 31, h: 33 },
  { w: 30, h: 31 },
  { w: 39, h: 31 },
  { w: 34, h: 34 },
  { w: 19, h: 21 },
  { w: 19, h: 21 },
  { w: 27, h: 17 },
  { w: 19, h: 20 },
];

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function intRand(min, max) {
  return Math.floor(rand(min, max + 1));
}

function randomRunAnimation() {
  return RUN_ANIMATIONS[intRand(0, RUN_ANIMATIONS.length - 1)];
}

function randomIdleAnimation() {
  return IDLE_ANIMATIONS[intRand(0, IDLE_ANIMATIONS.length - 1)];
}

function setHeroAnimation(hero, animationName) {
  hero.animationName = animationName;
  hero.animTime = 0;
  hero.smile = animationName.endsWith("Smile");
}

function randColor() {
  return `#${intRand(0, 0xffffff).toString(16).padStart(6, "0")}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function easeOutBounce(t) {
  const n1 = 7.5625;
  const d1 = 2.75;

  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const next = t - 1.5 / d1;
    return n1 * next * next + 0.75;
  }
  if (t < 2.5 / d1) {
    const next = t - 2.25 / d1;
    return n1 * next * next + 0.9375;
  }
  const next = t - 2.625 / d1;
  return n1 * next * next + 0.984375;
}

function easeInBounce(t) {
  return 1 - easeOutBounce(1 - t);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function inBox(point, cx, cy, w, h) {
  return (
    point.x >= cx - w / 2 &&
    point.x <= cx + w / 2 &&
    point.y >= cy - h / 2 &&
    point.y <= cy + h / 2
  );
}

function rectsOverlap(a, b) {
  return (
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
  );
}

function bitmapWidth(font, text, fontScale) {
  return String(text).length * font.glyphW * fontScale;
}

function shortestAngleDelta(from, to) {
  let delta = to - from;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

function timelineFrame(keys, time) {
  if (!keys?.length) return null;
  if (time <= keys[0].time) {
    return { prev: keys[0], next: keys[0], mix: 0 };
  }

  let prev = keys[0];
  for (let index = 1; index < keys.length; index += 1) {
    const next = keys[index];
    if (time <= next.time) {
      const span = next.time - prev.time;
      const mix =
        span > 0 && prev.curve !== "stepped" ? (time - prev.time) / span : 0;
      return { prev, next, mix };
    }
    prev = next;
  }

  return { prev, next: prev, mix: 0 };
}

function sampleVector(keys, time, fallback) {
  const frame = timelineFrame(keys, time);
  if (!frame) return fallback;

  const startX = frame.prev.x ?? fallback.x;
  const startY = frame.prev.y ?? fallback.y;
  if (frame.prev === frame.next || frame.mix === 0) {
    return { x: startX, y: startY };
  }

  const endX = frame.next.x ?? fallback.x;
  const endY = frame.next.y ?? fallback.y;
  return {
    x: startX + (endX - startX) * frame.mix,
    y: startY + (endY - startY) * frame.mix,
  };
}

function sampleRotate(keys, time) {
  const frame = timelineFrame(keys, time);
  if (!frame) return 0;

  const start = frame.prev.angle || 0;
  if (frame.prev === frame.next || frame.mix === 0) return start;

  const end = frame.next.angle || 0;
  return start + shortestAngleDelta(start, end) * frame.mix;
}

function sampleAttachment(animation, slotName, time, fallback) {
  const keys = animation.slots?.[slotName]?.attachment;
  if (!keys?.length) return fallback;

  let attachment = fallback;
  for (const frame of keys) {
    if (frame.time > time) break;
    attachment = frame.name;
  }
  return attachment;
}

function composeBone(parent, local) {
  const radians = (local.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const localA = cos * local.scaleX;
  const localB = -sin * local.scaleY;
  const localC = sin * local.scaleX;
  const localD = cos * local.scaleY;

  if (!parent) {
    return {
      a: localA,
      b: localB,
      c: -localC,
      d: -localD,
      worldX: local.x,
      worldY: -local.y,
      signX: local.scaleX < 0 ? -1 : 1,
      signY: local.scaleY < 0 ? -1 : 1,
    };
  }

  return {
    a: parent.a * localA + parent.b * localC,
    b: parent.a * localB + parent.b * localD,
    c: parent.c * localA + parent.d * localC,
    d: parent.c * localB + parent.d * localD,
    worldX: parent.a * local.x + parent.b * local.y + parent.worldX,
    worldY: parent.c * local.x + parent.d * local.y + parent.worldY,
    signX: parent.signX * (local.scaleX < 0 ? -1 : 1),
    signY: parent.signY * (local.scaleY < 0 ? -1 : 1),
  };
}

function boneWorldRotationX(bone) {
  return (Math.atan2(bone.c, bone.a) * 180) / Math.PI;
}

function boneWorldScaleX(bone) {
  return Math.sqrt(bone.a * bone.a + bone.c * bone.c) * bone.signX;
}

function boneWorldScaleY(bone) {
  return Math.sqrt(bone.b * bone.b + bone.d * bone.d) * bone.signY;
}

function sampleStickman(animationName, animTime) {
  const animation =
    STICKMAN_DATA.animations[animationName] || STICKMAN_DATA.animations.Idle;
  const duration =
    STICKMAN_DURATIONS[animationName] || STICKMAN_DURATIONS.Idle || 0;
  const time = duration > 0 ? animTime % duration : 0;
  const bones = {};

  STICKMAN_BONES.forEach((bone) => {
    const timelines = animation.bones?.[bone.name] || {};
    const translate = sampleVector(timelines.translate, time, { x: 0, y: 0 });
    const scale = sampleVector(timelines.scale, time, { x: 1, y: 1 });
    const local = {
      x: (bone.x || 0) + translate.x,
      y: (bone.y || 0) + translate.y,
      rotation: (bone.rotation || 0) + sampleRotate(timelines.rotate, time),
      scaleX: (bone.scaleX || 1) * scale.x,
      scaleY: (bone.scaleY || 1) * scale.y,
    };

    bones[bone.name] = composeBone(bones[bone.parent], local);
  });

  return STICKMAN_SLOTS.map((slot) => {
    const attachmentName = sampleAttachment(
      animation,
      slot.name,
      time,
      slot.attachment,
    );
    if (!attachmentName) return null;

    const attachment = STICKMAN_SKIN[slot.name]?.[attachmentName];
    const frame = ATLAS[attachmentName];
    const bone = bones[slot.bone];
    if (!attachment || !frame || !bone) return null;

    let slotScaleX = boneWorldScaleX(bone);
    let slotScaleY = boneWorldScaleY(bone);
    let slotRotation = boneWorldRotationX(bone) - (attachment.rotation || 0);

    /**
     * Spine 允许 bone scale 出现负值。
     * 旧版把 slotScaleX / slotScaleY 同时取反，并把 rotation 也取反，
     * 会导致跑步动画中手脚方向突然翻转。
     *
     * RN Image 自身已经通过外层人物 dir 做左右翻转；
     * 单个部件这里保持正 scale，只保留旋转角度，减少部件抖动和错位。
     */
    slotScaleX = Math.abs(slotScaleX);
    slotScaleY = Math.abs(slotScaleY);

    return {
      key: `${slot.name}-${attachmentName}`,
      attachmentName,
      frame,
      x:
        (attachment.x || 0) * bone.a +
        (attachment.y || 0) * bone.b +
        bone.worldX,
      y:
        (attachment.x || 0) * bone.c +
        (attachment.y || 0) * bone.d +
        bone.worldY,
      slotRotation,
      slotScaleX,
      slotScaleY,
      spriteScaleX: (frame.w / frame.origW) * (attachment.scaleX || 1),
      spriteScaleY: (frame.h / frame.origH) * (attachment.scaleY || 1),
      anchorX: (0.5 * frame.origW - frame.offsetX) / frame.w,
      anchorY: 1 - (0.5 * frame.origH - frame.offsetY) / frame.h,
    };
  }).filter(Boolean);
}

function tuneStickmanParts(parts, animationName) {
  const isIdle = animationName === "Idle" || animationName === "IdleSmile";
  const isRun = animationName?.startsWith("Run");

  return parts.map((part) => {
    let x = part.x;
    let y = part.y;

    /**
     * part.x 在人物局部坐标里可用于判断左/右侧。
     * x > 0 的部件向左移是“往身体内侧”，x < 0 的部件向右移是“往身体内侧”。
     */
    const side = part.x >= 0 ? 1 : -1;

    if (part.attachmentName === "Hand") {
      const inward = isIdle
        ? STICKMAN_PART_TUNING.IDLE_HAND_INWARD_X
        : isRun
          ? STICKMAN_PART_TUNING.RUN_HAND_INWARD_X
          : 0;

      x -= side * inward;
    }

    if (part.attachmentName === "Lag") {
      x += side * STICKMAN_PART_TUNING.LEG_OUTWARD_X;
      y += STICKMAN_PART_TUNING.LEG_DOWN_Y;
    }

    if (part.attachmentName === "Body") {
      y += STICKMAN_PART_TUNING.BODY_UP_Y;
    }

    return {
      ...part,
      x,
      y,
    };
  });
}

function makeMenu(bestScore = 0, landIndex = intRand(0, 5)) {
  return {
    mode: "menu",
    time: 0,
    bestScore,
    landIndex,
    colorAcc: 0,
    bestColor: "#000000",
    transition: null,
  };
}

function makePlay(landIndex, bestScore = 0) {
  return {
    mode: "play",
    time: 0,
    bestScore,
    landIndex,
    leftBall: true,
    ballAcc: 0,
    numberAcc: 0,
    scoreAcc: 0,
    floorAcc: 0,
    floorFlash: 0,
    floorFlashAcc: 0,
    floorColor: randColor(),
    scoreCount: 0,
    gaugeColor: randColor(),
    gaugeHeadColor: randColor(),
    gaugeColorAcc: 0,
    gaugeTintBurst: 0,
    nextFootAt: 0,
    deathTime: 0,
    quakeTime: 0,
    hitFlashTime: 0,
    overTime: 0,
    overHandled: false,
    hero: {
      x: WIDTH / 2,
      y: HERO_Y,
      vx: 0,
      dir: 0,
      alive: true,
      animTime: 0,
      smile: false,
      animationName: "Idle",
    },
    balls: [],
    numberItems: [],
    bloodParticles: [],
    deadParts: [],
    bloodEffect: null,
  };
}

function resetIntoPlay(gameState) {
  const next = makePlay(gameState.landIndex, gameState.bestScore);
  Object.keys(gameState).forEach((key) => {
    delete gameState[key];
  });
  Object.assign(gameState, next);
}

function generateBall(gameState, playSound) {
  const fromLeft = gameState.leftBall;
  gameState.leftBall = !gameState.leftBall;

  const rate = rand(1.2, 1.5);
  gameState.balls.push({
    id: `${Date.now()}-${Math.random()}`,
    x: fromLeft ? -70 : WIDTH + 70,
    y: intRand(-50, 150),
    vx: (fromLeft ? 1 : -1) * intRand(150, 200),
    vy: 0,
    scale: rate,
    kind: intRand(0, 4),
    entered: false,
  });
  playSound("toss");
}

function generateNumber(gameState) {
  const kind = intRand(1, 4);
  gameState.numberItems.push({
    id: `${Date.now()}-${Math.random()}`,
    kind,
    x: intRand(0, WIDTH),
    y: -20,
    vx: 0,
    vy: 0,
    angle: rand(-180, 180),
    gravity: 950,
    color: randColor(),
    colorAcc: 0,
    collecting: false,
  });
}

function ballRect(ball) {
  const w = 75 * ball.scale;
  const h = 98 * ball.scale;
  return {
    left: ball.x - w / 2 + 12.5 * ball.scale,
    top: ball.y - h / 2,
    right: ball.x - w / 2 + 12.5 * ball.scale + w,
    bottom: ball.y + h / 2,
  };
}

function heroRect(hero) {
  return {
    left: hero.x - 40,
    top: hero.y - 80,
    right: hero.x + 40,
    bottom: hero.y,
  };
}

function numberRect(item) {
  const size = NUMBER_ITEM_SIZE[item.kind];
  return {
    left: item.x - size.w / 2,
    top: item.y - size.h / 2,
    right: item.x + size.w / 2,
    bottom: item.y + size.h / 2,
  };
}

function addDeathEffects(gameState, playSound) {
  const { hero } = gameState;

  gameState.bloodEffect = {
    x: hero.x,
    y: hero.y - 45,
    frame: 0,
    acc: 0,
  };

  gameState.bloodParticles = Array.from({ length: 50 }, (_, index) => ({
    id: `blood-${index}-${Math.random()}`,
    x: hero.x,
    y: hero.y - 45,
    vx: rand(-300, 300),
    vy: rand(-1000, 0),
    scale: rand(0.2, 1.5),
  }));

  gameState.deadParts = DEAD_PART_SIZE.map((size, index) => ({
    id: `part-${index}-${Math.random()}`,
    index,
    size,
    x: hero.x,
    y: hero.y - 45,
    vx: rand(-800, 800),
    vy: rand(-1000, 0),
    angle: rand(-180, 180),
    spin: rand(-360, 360),
  }));

  gameState.mode = "dead";
  gameState.deathTime = 0;
  gameState.quakeTime = 1;
  gameState.hitFlashTime = 0.96;
  hero.alive = false;

  playSound("die");
  playSound(Math.random() > 0.5 ? "dead2" : "dead3");
}

function stepParticles(gameState, dt) {
  gameState.bloodParticles.forEach((particle) => {
    particle.vy += 1000 * dt;
    particle.vx -=
      Math.sign(particle.vx) * Math.min(Math.abs(particle.vx), 100 * dt);
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;

    const radius = 7.5 * particle.scale;
    if (particle.y + radius > LAND_BODY_TOP) {
      particle.y = LAND_BODY_TOP - radius;
      particle.vy = -Math.abs(particle.vy) * 0.2;
    }
  });

  gameState.deadParts.forEach((part) => {
    part.vy += 1000 * dt;
    part.vx -= Math.sign(part.vx) * Math.min(Math.abs(part.vx), 100 * dt);
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.angle += part.spin * dt;

    if (part.y + part.size.h / 2 > LAND_BODY_TOP) {
      part.y = LAND_BODY_TOP - part.size.h / 2;
      part.vy = -Math.abs(part.vy) * 0.2;
    }
  });
}

function updateBalls(gameState, dt) {
  gameState.balls.forEach((ball) => {
    ball.vy += 950 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    const bottom = ball.y + 49 * ball.scale;
    if (bottom > LAND_BODY_TOP) {
      ball.y = LAND_BODY_TOP - 49 * ball.scale;
      ball.vy = -Math.abs(ball.vy);
    }

    if (ball.x > -70 && ball.x < WIDTH + 70) {
      ball.entered = true;
    }
  });

  gameState.balls = gameState.balls.filter((ball) => {
    if (!ball.entered) return true;
    return ball.x > -160 && ball.x < WIDTH + 160 && ball.y < HEIGHT + 200;
  });
}

function updateNumbers(gameState, dt, playSound) {
  gameState.numberItems.forEach((item) => {
    item.colorAcc += dt;
    if (item.colorAcc >= 0.2) {
      item.colorAcc = 0;
      item.color = randColor();
    }

    if (item.collecting) {
      const headX = gaugeHeadX(gameState.scoreCount);
      const target = { x: headX, y: 10 };
      const dx = target.x - item.x;
      const dy = target.y - item.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      item.x += (dx / dist) * 1000 * dt;
      item.y += (dy / dist) * 1000 * dt;

      if (item.y < 10) {
        item.dead = true;
        gameState.scoreCount += item.kind * 10;
        gameState.gaugeTintBurst = 1;
        playSound("gauge");
      }
      return;
    }

    item.vy += item.gravity * dt;
    item.y += item.vy * dt;
    if (item.vy > 1) {
      item.angle += 60 * dt;
    }

    const size = NUMBER_ITEM_SIZE[item.kind];
    if (item.y + size.h / 2 > LAND_BODY_TOP) {
      item.y = LAND_BODY_TOP - size.h / 2;
      item.vy = -Math.abs(item.vy) * 0.2;
    }
  });

  gameState.numberItems = gameState.numberItems.filter(
    (item) => !item.dead && item.y < HEIGHT + 80,
  );
}

function gaugeHeadX(scoreCount) {
  return (((scoreCount % 100) + 1) / 100) * WIDTH - 10;
}

function stepGame(gameState, dt, finishGame, playSound) {
  gameState.time += dt;

  if (gameState.mode === "menu") {
    gameState.colorAcc += dt;
    if (gameState.colorAcc >= 0.1) {
      gameState.colorAcc = 0;
      gameState.bestColor = randColor();
    }

    if (gameState.transition !== null) {
      gameState.transition += dt;
      if (gameState.transition >= 0.5) {
        resetIntoPlay(gameState);
      }
    }
    return;
  }

  if (gameState.mode === "over") {
    gameState.overTime += dt;
    return;
  }

  gameState.ballAcc += dt;
  while (gameState.ballAcc >= 1) {
    gameState.ballAcc -= 1;
    generateBall(gameState, playSound);
  }

  updateBalls(gameState, dt);
  updateNumbers(gameState, dt, playSound);
  stepParticles(gameState, dt);

  if (gameState.bloodEffect) {
    gameState.bloodEffect.acc += dt;
    while (
      gameState.bloodEffect.acc >= 0.05 &&
      gameState.bloodEffect.frame < 10
    ) {
      gameState.bloodEffect.acc -= 0.05;
      gameState.bloodEffect.frame += 1;
    }
  }

  gameState.quakeTime = Math.max(0, gameState.quakeTime - dt);
  gameState.hitFlashTime = Math.max(0, gameState.hitFlashTime - dt);

  if (gameState.mode === "dead") {
    gameState.deathTime += dt;
    if (gameState.deathTime >= 2 && !gameState.overHandled) {
      gameState.overHandled = true;
      finishGame(gameState);
    }
    return;
  }

  const { hero } = gameState;
  hero.x = clamp(hero.x + hero.vx * dt, 0, WIDTH);
  hero.animTime += dt;

  if (hero.dir !== 0 && gameState.time >= gameState.nextFootAt) {
    gameState.nextFootAt = gameState.time + 0.22;
    playSound("foot");
  }

  gameState.scoreAcc += dt;
  while (gameState.scoreAcc >= 0.1) {
    gameState.scoreAcc -= 0.1;
    gameState.scoreCount += 1;
  }

  gameState.numberAcc += dt;
  while (gameState.numberAcc >= 5) {
    gameState.numberAcc -= 5;
    generateNumber(gameState);
  }

  gameState.gaugeColorAcc += dt;
  if (gameState.gaugeColorAcc >= 0.1) {
    gameState.gaugeColorAcc = 0;
    gameState.gaugeHeadColor = randColor();
    if (gameState.gaugeTintBurst > 0) {
      gameState.gaugeTintBurst = Math.max(0, gameState.gaugeTintBurst - 0.1);
      gameState.gaugeColor = randColor();
    }
  }

  gameState.floorAcc += dt;
  if (gameState.floorAcc >= 10) {
    gameState.floorAcc -= 10;
    gameState.floorFlash = 1;
    gameState.floorFlashAcc = 0;
    gameState.floorColor = randColor();
  }

  if (gameState.floorFlash > 0) {
    gameState.floorFlash -= dt;
    gameState.floorFlashAcc += dt;
    if (gameState.floorFlashAcc >= 0.1) {
      gameState.floorFlashAcc = 0;
      gameState.floorColor = randColor();
    }
    if (gameState.floorFlash <= 0) {
      gameState.landIndex = intRand(0, 5);
    }
  }

  const hRect = heroRect(hero);
  const hitBall = gameState.balls.find((ball) =>
    rectsOverlap(hRect, ballRect(ball)),
  );
  if (hitBall) {
    addDeathEffects(gameState, playSound);
    return;
  }

  gameState.numberItems.forEach((item) => {
    if (!item.collecting && rectsOverlap(hRect, numberRect(item))) {
      item.collecting = true;
      item.vx = 0;
      item.vy = 0;
      item.gravity = 0;
      playSound("number");
    }
  });
}

function StageImage({
  source,
  x,
  y,
  w,
  h,
  s,
  anchorX = 0,
  anchorY = 0,
  opacity = 1,
  tintColor,
  rotate = 0,
  scaleX = 1,
  scaleY = 1,
}) {
  return (
    <Image
      source={source}
      style={[
        styles.absolute,
        {
          left: (x - w * anchorX) * s,
          top: (y - h * anchorY) * s,
          width: w * s,
          height: h * s,
          opacity,
          tintColor,
          transform: [{ rotate: `${rotate}deg` }, { scaleX }, { scaleY }],
        },
      ]}
      resizeMode="stretch"
    />
  );
}

function AtlasPart({
  frame,
  x,
  y,
  w,
  h,
  s,
  rotate = 0,
  scaleX = 1,
  scaleY = 1,
  anchorX = 0.5,
  anchorY = 0.5,
  opacity = 1,
  tintColor,
}) {
  /**
   * Spine 原版渲染时，每个 attachment 是围绕 attachment 自己的 pivot/anchor 旋转。
   * React Native Image 默认围绕组件中心旋转。
   *
   * 之前代码只做 left = x - w/2、top = y - h/2，
   * 没有使用 anchorX / anchorY，所以手、脚、嘴巴在跑步动画里会漂移，
   * 看起来不像原项目的 Spine 动作。
   *
   * 这里把“pivot 点”固定到 Spine 采样出来的世界坐标 x/y，
   * 再反推 RN 组件中心位置，从而让旋转/缩放尽量贴近原版 Spine。
   */
  const baseW = w * s;
  const baseH = h * s;

  const pivotOffsetX = (anchorX - 0.5) * baseW * scaleX;
  const pivotOffsetY = (anchorY - 0.5) * baseH * scaleY;
  const radians = (rotate * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  const rotatedPivotOffsetX = pivotOffsetX * cos - pivotOffsetY * sin;
  const rotatedPivotOffsetY = pivotOffsetX * sin + pivotOffsetY * cos;

  const left = x * s - baseW / 2 - rotatedPivotOffsetX;
  const top = y * s - baseH / 2 - rotatedPivotOffsetY;

  /**
   * 裁剪图集时必须同步 attachment 的 spriteScale。
   * 之前父容器放大了，但内部 stickman 图集仍按 1 倍绘制，
   * 会导致部件比例和裁剪区域不一致。
   */
  const sheetScaleX = w / frame.w;
  const sheetScaleY = h / frame.h;
  const offsetX = frame.offsetX || 0;
  const topOffset = (frame.origH || h) - frame.h - (frame.offsetY || 0);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.absolute,
        {
          left,
          top,
          width: baseW,
          height: baseH,
          overflow: "hidden",
          opacity,
          transform: [{ rotate: `${rotate}deg` }, { scaleX }, { scaleY }],
        },
      ]}
    >
      <Image
        pointerEvents="none"
        source={IMAGES.stickman}
        style={[
          styles.absolute,
          {
            left: (offsetX - frame.x) * sheetScaleX * s,
            top: (topOffset - frame.y) * sheetScaleY * s,
            width: ATLAS.sheetW * sheetScaleX * s,
            height: ATLAS.sheetH * sheetScaleY * s,
            tintColor,
          },
        ]}
        resizeMode="stretch"
      />
    </View>
  );
}

function BitmapDigits({ font, text, x, y, s, fontScale, tintColor }) {
  const chars = String(text).split("");
  const localS = s * fontScale;

  return (
    <View
      style={[
        styles.absolute,
        {
          left: x * s,
          top: y * s,
          width: chars.length * font.glyphW * localS,
          height: font.glyphH * localS,
          flexDirection: "row",
        },
      ]}
    >
      {chars.map((char, index) => {
        const digit = char === " " ? 9 : clamp(Number(char) || 0, 0, 9);
        return (
          <View
            key={`${char}-${index}`}
            style={{
              width: font.glyphW * localS,
              height: font.glyphH * localS,
              overflow: "hidden",
            }}
          >
            <Image
              source={font.source}
              style={{
                position: "absolute",
                left: -digit * font.glyphW * localS,
                top: 0,
                width: font.sheetW * localS,
                height: font.sheetH * localS,
                tintColor,
              }}
              resizeMode="stretch"
            />
          </View>
        );
      })}
    </View>
  );
}

function StickmanCanvas({ hero, s, dir, parts }) {
  const canvasRef = useRef(null);
  const sheetRef = useRef(null);
  const [sheetReady, setSheetReady] = useState(false);

  useEffect(() => {
    const uri = Image.resolveAssetSource(IMAGES.stickman)?.uri;
    if (!uri || typeof document === "undefined") return undefined;

    const sheet = document.createElement("img");
    sheet.onload = () => setSheetReady(true);
    sheet.src = uri;
    sheetRef.current = sheet;

    return () => {
      sheetRef.current = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const sheet = sheetRef.current;
    if (!canvas || !sheet || !sheetReady) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    context.clearRect(0, 0, STICKMAN_VIEW.w, STICKMAN_VIEW.h);
    context.imageSmoothingEnabled = false;

    parts.forEach((part) => {
      const { frame } = part;
      context.save();
      context.translate(
        STICKMAN_VIEW.originX + part.x * STICKMAN_SCALE,
        STICKMAN_VIEW.originY + part.y * STICKMAN_SCALE,
      );
      context.rotate((part.slotRotation * Math.PI) / 180);
      context.scale(
        part.slotScaleX * STICKMAN_SCALE,
        part.slotScaleY * STICKMAN_SCALE,
      );
      context.scale(part.spriteScaleX, part.spriteScaleY);
      context.drawImage(
        sheet,
        frame.x,
        frame.y,
        frame.w,
        frame.h,
        -part.anchorX * frame.w,
        -part.anchorY * frame.h,
        frame.w,
        frame.h,
      );
      context.restore();
    });
  }, [parts, sheetReady]);

  return (
    <View
      style={[
        styles.absolute,
        {
          left: (hero.x - STICKMAN_VIEW.originX) * s,
          top: (hero.y - STICKMAN_VIEW.originY) * s,
          width: STICKMAN_VIEW.w * s,
          height: STICKMAN_VIEW.h * s,
          transform: [{ scaleX: dir }],
        },
      ]}
    >
      {createElement("canvas", {
        ref: canvasRef,
        width: STICKMAN_VIEW.w,
        height: STICKMAN_VIEW.h,
        style: {
          display: "block",
          width: "100%",
          height: "100%",
        },
      })}
    </View>
  );
}

function Stickman({ hero, s, visible = true }) {
  if (!visible) return null;

  const dir = hero.dir === 0 ? 1 : hero.dir;
  const fallback =
    hero.dir === 0 ? (hero.smile ? "IdleSmile" : "Idle") : "Run0";
  const animationName = hero.animationName || fallback;
  const parts = tuneStickmanParts(
    sampleStickman(animationName, hero.animTime),
    animationName,
  );

  return (
    <>
      <StageImage
        source={IMAGES.shadow}
        x={hero.x}
        y={hero.y + 4}
        w={100}
        h={7}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
        scaleX={0.9}
        opacity={0.9}
      />
      {Platform.OS === "web" ? (
        <StickmanCanvas hero={hero} s={s} dir={dir} parts={parts} />
      ) : (
        <View
          style={[
            styles.absolute,
            {
              left: (hero.x - STICKMAN_VIEW.originX) * s,
              top: (hero.y - STICKMAN_VIEW.originY) * s,
              width: STICKMAN_VIEW.w * s,
              height: STICKMAN_VIEW.h * s,
              transform: [{ scaleX: dir }],
            },
          ]}
        >
          {parts.map((part) => (
            <AtlasPart
              key={part.key}
              frame={part.frame}
              x={STICKMAN_VIEW.originX + part.x * STICKMAN_SCALE}
              y={STICKMAN_VIEW.originY + part.y * STICKMAN_SCALE}
              w={part.frame.w * part.spriteScaleX * STICKMAN_SCALE}
              h={part.frame.h * part.spriteScaleY * STICKMAN_SCALE}
              s={s}
              rotate={part.slotRotation}
              scaleX={part.slotScaleX}
              scaleY={part.slotScaleY}
              anchorX={part.anchorX}
              anchorY={part.anchorY}
            />
          ))}
        </View>
      )}
    </>
  );
}

function Gauge({ gameState, s }) {
  const visibleW = clamp(
    (((gameState.scoreCount % 100) + 1) / 100) * WIDTH,
    0,
    WIDTH,
  );
  const headX = gaugeHeadX(gameState.scoreCount);
  const integer = String(Math.floor(gameState.scoreCount / 10));
  const decimal = String(gameState.scoreCount % 10);
  const fontScale = 0.8;
  const intW = bitmapWidth(FONT.time, integer, fontScale);
  const decW = bitmapWidth(FONT.time, decimal, fontScale);
  const timeX = Math.max(0, headX - intW - 4 - decW);

  return (
    <>
      <View
        style={[
          styles.absolute,
          {
            left: 0,
            top: 0,
            width: visibleW * s,
            height: 27 * s,
            overflow: "hidden",
          },
        ]}
      >
        <Image
          source={IMAGES.gauge}
          style={{
            width: WIDTH * s,
            height: 27 * s,
            tintColor: gameState.gaugeColor,
          }}
          resizeMode="stretch"
        />
      </View>
      <StageImage
        source={IMAGES.gaugeHead}
        x={headX}
        y={0}
        w={24}
        h={29}
        s={s}
        tintColor={gameState.gaugeHeadColor}
      />
      <BitmapDigits
        font={FONT.time}
        text={integer}
        x={timeX}
        y={29}
        s={s}
        fontScale={fontScale}
        tintColor="#000000"
      />
      <StageImage
        source={IMAGES.white4}
        x={timeX + intW + 2}
        y={45}
        w={4}
        h={4}
        s={s}
        tintColor="#000000"
      />
      <BitmapDigits
        font={FONT.time}
        text={decimal}
        x={timeX + intW + 6}
        y={29}
        s={s}
        fontScale={fontScale}
        tintColor="#000000"
      />
    </>
  );
}

function ScoreValue({ count, x, y, s, color = "#000000", fontScale = 0.8 }) {
  const integer = String(Math.floor(count / 10));
  const decimal = String(count % 10);
  const intW = bitmapWidth(FONT.scoreEnd, integer, fontScale);

  return (
    <>
      <BitmapDigits
        font={FONT.scoreEnd}
        text={integer}
        x={x}
        y={y}
        s={s}
        fontScale={fontScale}
        tintColor={color}
      />
      <StageImage
        source={IMAGES.dot}
        x={x + intW + 2}
        y={y + 40}
        w={11}
        h={9}
        s={s}
        tintColor={color}
      />
      <BitmapDigits
        font={FONT.scoreEnd}
        text={decimal}
        x={x + intW + 15}
        y={y}
        s={s}
        fontScale={fontScale}
        tintColor={color}
      />
    </>
  );
}

function MenuScore({ gameState, s, alpha }) {
  const integer = String(Math.floor(gameState.bestScore / 10));
  const decimal = String(gameState.bestScore % 10);
  const fontScale = 1.2;
  const intW = bitmapWidth(FONT.scoreMain, integer, fontScale);

  return (
    <View style={[styles.absoluteFill, { opacity: alpha }]}>
      <StageImage
        source={IMAGES.wordBest}
        x={WIDTH / 2 - 100}
        y={HEIGHT / 2 - 100}
        w={123 * 1.3}
        h={47 * 1.3}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
        tintColor="#ff0a63"
      />
      <StageImage
        source={IMAGES.colon}
        x={WIDTH / 2}
        y={HEIGHT / 2 - 90}
        w={11}
        h={29}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
        tintColor="#ff0a63"
      />
      <BitmapDigits
        font={FONT.scoreMain}
        text={integer}
        x={WIDTH / 2 + 15}
        y={HEIGHT / 2 - 110}
        s={s}
        fontScale={fontScale}
        tintColor={gameState.bestColor}
      />
      <StageImage
        source={IMAGES.dot}
        x={WIDTH / 2 + 15 + intW + 2}
        y={HEIGHT / 2 - 78}
        w={11}
        h={9}
        s={s}
        tintColor={gameState.bestColor}
      />
      <BitmapDigits
        font={FONT.scoreMain}
        text={decimal}
        x={WIDTH / 2 + 15 + intW + 15}
        y={HEIGHT / 2 - 110}
        s={s}
        fontScale={fontScale}
        tintColor={gameState.bestColor}
      />
    </View>
  );
}

function MenuLayer({ gameState, s }) {
  const entering = Math.min(1, gameState.time / 0.5);
  const transition = gameState.transition ?? 0;
  const leaving =
    gameState.transition === null ? 0 : Math.min(1, transition / 0.5);
  const titleIn = -400 + (WIDTH / 2 + 400) * easeOutBounce(entering);
  const titleX =
    gameState.transition === null
      ? titleIn
      : WIDTH / 2 + (-400 - WIDTH / 2) * easeInBounce(leaving);
  const sideY =
    gameState.transition === null
      ? HEIGHT + 304 + (HEIGHT - 304 - (HEIGHT + 304)) * easeOutBounce(entering)
      : HEIGHT - 304 + (HEIGHT + 304 - (HEIGHT - 304)) * easeInBounce(leaving);
  const blink =
    Math.floor(gameState.time / 0.5) % 2 === 0
      ? 1 - (gameState.time % 0.5) / 0.5
      : (gameState.time % 0.5) / 0.5;
  const alpha = 1 - leaving;

  return (
    <>
      <StageImage
        source={IMAGES.touchToPlay}
        x={WIDTH / 2}
        y={HEIGHT - 404}
        w={56}
        h={77}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
        opacity={blink * alpha}
      />
      <StageImage
        source={IMAGES.title}
        x={titleX}
        y={104}
        w={674}
        h={88}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
        opacity={alpha}
      />
      <MenuScore gameState={gameState} s={s} alpha={alpha} />
      <StageImage
        source={IMAGES.buttonGamecenter[0]}
        x={120}
        y={sideY}
        w={102}
        h={101}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
      />
      <StageImage
        source={IMAGES.buttonShare[0]}
        x={WIDTH - 120}
        y={sideY}
        w={102}
        h={101}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
      />
      <Stickman
        hero={{
          x: WIDTH / 2,
          y: HERO_Y,
          dir: 0,
          animTime: gameState.time,
          smile: false,
          animationName: "Idle",
        }}
        s={s}
      />
    </>
  );
}

function BallLayer({ gameState, s }) {
  return (
    <>
      {gameState.balls.map((ball) => {
        const shadowFactor = 0.5 + ball.y / LAND_BODY_TOP / 2;
        return (
          <View key={ball.id} style={styles.absoluteFill}>
            <StageImage
              source={IMAGES.shadow}
              x={ball.x}
              y={LAND_BODY_TOP + 20}
              w={100}
              h={7}
              s={s}
              anchorX={0.5}
              anchorY={0.5}
              scaleX={shadowFactor}
              opacity={clamp(shadowFactor, 0, 1)}
            />
            <StageImage
              source={IMAGES.balls[ball.kind]}
              x={ball.x}
              y={ball.y}
              w={100 * ball.scale}
              h={98 * ball.scale}
              s={s}
              anchorX={0.5}
              anchorY={0.5}
            />
          </View>
        );
      })}
    </>
  );
}

function NumberLayer({ gameState, s }) {
  return (
    <>
      {gameState.numberItems.map((item) => {
        const size = NUMBER_ITEM_SIZE[item.kind];
        return (
          <StageImage
            key={item.id}
            source={IMAGES.numberItems[item.kind]}
            x={item.x}
            y={item.y}
            w={size.w}
            h={size.h}
            s={s}
            anchorX={0.5}
            anchorY={0.5}
            rotate={item.angle}
            tintColor={item.color}
          />
        );
      })}
    </>
  );
}

function DeathEffects({ gameState, s }) {
  const hitAlpha =
    gameState.hitFlashTime > 0
      ? Math.sin((gameState.hitFlashTime / 0.96) * Math.PI)
      : 0;

  return (
    <>
      {gameState.bloodEffect ? (
        <StageImage
          source={IMAGES.effectBlood[gameState.bloodEffect.frame]}
          x={gameState.bloodEffect.x}
          y={gameState.bloodEffect.y}
          w={220}
          h={220}
          s={s}
          anchorX={0.5}
          anchorY={0.5}
        />
      ) : null}
      {gameState.bloodParticles.map((particle) => (
        <StageImage
          key={particle.id}
          source={IMAGES.blood}
          x={particle.x}
          y={particle.y}
          w={15 * particle.scale}
          h={15 * particle.scale}
          s={s}
          anchorX={0.5}
          anchorY={0.5}
        />
      ))}
      {gameState.deadParts.map((part) => (
        <StageImage
          key={part.id}
          source={IMAGES.deadParts[part.index]}
          x={part.x}
          y={part.y}
          w={part.size.w}
          h={part.size.h}
          s={s}
          anchorX={0.5}
          anchorY={0.5}
          rotate={part.angle}
        />
      ))}
      {hitAlpha > 0 ? (
        <StageImage
          source={IMAGES.effectHit}
          x={0}
          y={0}
          w={WIDTH}
          h={HEIGHT}
          s={s}
          opacity={hitAlpha}
        />
      ) : null}
    </>
  );
}

function endPlayButtonY(overTime) {
  const delayedP = clamp((overTime - 0.2) / 0.5, 0, 1);
  return (
    HEIGHT + 284 + (HEIGHT - 304 - (HEIGHT + 284)) * easeOutBounce(delayedP)
  );
}

function EndLayer({ gameState, s }) {
  if (gameState.mode !== "over") return null;

  const p = clamp(gameState.overTime / 0.5, 0, 1);
  const sideY =
    HEIGHT + 304 + (HEIGHT - 304 - (HEIGHT + 304)) * easeOutBounce(p);
  const playY = endPlayButtonY(gameState.overTime);
  const scoreP = easeOutCubic(clamp((gameState.overTime - 0.2) / 0.5, 0, 1));
  const bestX = -250 + (WIDTH / 2 - 330 + 250) * scoreP;
  const yourX = -250 + (WIDTH / 2 + 150 + 250) * scoreP;
  const scoreColor = gameState.bestColor || "#000000";

  return (
    <>
      <View
        style={[
          styles.absolute,
          {
            left: 0,
            top: 0,
            width: WIDTH * s,
            height: HEIGHT * s,
            backgroundColor: "rgba(255,255,255,0.8)",
          },
        ]}
      />
      <StageImage
        source={IMAGES.buttonGamecenter[0]}
        x={120}
        y={sideY}
        w={102}
        h={101}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
      />
      <StageImage
        source={IMAGES.buttonShare[0]}
        x={WIDTH - 120}
        y={sideY}
        w={102}
        h={101}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
      />
      <StageImage
        source={IMAGES.buttonPlay[0]}
        x={WIDTH / 2}
        y={playY}
        w={214}
        h={212}
        s={s}
        anchorX={0.5}
        anchorY={0.5}
      />
      <StageImage
        source={IMAGES.wordBest}
        x={bestX}
        y={HEIGHT / 2 - 200}
        w={123}
        h={47}
        s={s}
        tintColor="#000000"
      />
      <ScoreValue
        count={gameState.bestScore}
        x={bestX}
        y={HEIGHT / 2 - 123}
        s={s}
        color="#000000"
      />
      <StageImage
        source={IMAGES.wordYour}
        x={yourX}
        y={HEIGHT / 2 - 200}
        w={117}
        h={42}
        s={s}
        tintColor="#2ad8d8"
      />
      <ScoreValue
        count={gameState.scoreCount}
        x={yourX}
        y={HEIGHT / 2 - 123}
        s={s}
        color={scoreColor}
      />
    </>
  );
}

export default function AttackOnBallGame() {
  const windowDimensions = useWindowDimensions();
  const [webViewport, setWebViewport] = useState(null);
  const width = webViewport?.width || windowDimensions.width || WIDTH;
  const height = webViewport?.height || windowDimensions.height || HEIGHT;
  const scale = useMemo(
    () => Math.min(width / WIDTH, height / HEIGHT),
    [height, width],
  );
  const stageWidth = WIDTH * scale;
  const stageHeight = HEIGHT * scale;
  const gameRef = useRef(makeMenu(0));
  const bestScoreRef = useRef(0);
  const rafRef = useRef(null);
  const soundsRef = useRef({});
  const webPointerActiveRef = useRef(false);
  const stageRef = useRef(null);
  const stageOriginRef = useRef({ x: 0, y: 0 });
  const [, force] = useState(0);

  const playSound = useCallback((key) => {
    replayGameSoundAsync(soundsRef.current[key]);
  }, []);

  const finishGame = useCallback(
    (gameState) => {
      const nextBest = Math.max(bestScoreRef.current, gameState.scoreCount);
      bestScoreRef.current = nextBest;
      gameState.bestScore = nextBest;
      gameState.bestColor = randColor();
      gameState.mode = "over";
      gameState.overTime = 0;
      AsyncStorage.setItem(STORAGE_BEST, String(nextBest)).catch(() => {});
      addGameReward(REWARD).catch(() => {});
      playSound("ui");
    },
    [playSound],
  );

  const restartPlayFromOver = useCallback(() => {
    const previous = gameRef.current;
    const nextLandIndex =
      typeof previous?.landIndex === "number"
        ? previous.landIndex
        : intRand(0, 5);

    /**
     * 游戏结束页中间的 ButtonPlay 是“再来一局”。
     * 旧逻辑先回菜单 makeMenu()，再等玩家二次点击开始；
     * 在 RN 触摸事件里很容易表现成“点了开始没反应”。
     *
     * 这里改成直接进入 play 状态，并重置触摸状态。
     */
    webPointerActiveRef.current = false;
    gameRef.current = makePlay(nextLandIndex, bestScoreRef.current);
    playSound("ui");
    force((current) => current + 1);
  }, [playSound]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_BEST)
      .then((value) => {
        const score = Number(value || 0) || 0;
        bestScoreRef.current = score;
        gameRef.current.bestScore = score;
        force((current) => current + 1);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return undefined;

    const updateViewport = () => {
      setWebViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    updateViewport();
    window.addEventListener("resize", updateViewport);

    return () => {
      window.removeEventListener("resize", updateViewport);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadSounds() {
      const loaded = {};
      await Promise.all(
        Object.entries(SOUNDS).map(async ([key, source]) => {
          loaded[key] = await loadGameSoundAsync(source);
        }),
      );

      if (mounted) {
        soundsRef.current = loaded;
      } else {
        await unloadGameSoundsAsync(Object.values(loaded));
      }
    }

    loadSounds();

    return () => {
      mounted = false;
      unloadGameSoundsAsync(Object.values(soundsRef.current));
      soundsRef.current = {};
    };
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

  useEffect(() => {
    gameRef.current = makeMenu(bestScoreRef.current);
    force((current) => current + 1);
  }, [width, height]);

  useEffect(() => {
    let last = Date.now();

    const tick = () => {
      const now = Date.now();
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;

      stepGame(gameRef.current, dt, finishGame, playSound);
      force((current) => current + 1);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [finishGame, playSound]);

  const updateStageMeasure = useCallback(() => {
    requestAnimationFrame(() => {
      stageRef.current?.measureInWindow?.((x, y) => {
        stageOriginRef.current = { x: x || 0, y: y || 0 };
      });
    });
  }, []);

  const toGamePoint = useCallback(
    (event) => {
      const nativeEvent = event.nativeEvent || event;
      const touch =
        nativeEvent.touches?.[nativeEvent.touches.length - 1] ||
        nativeEvent.changedTouches?.[nativeEvent.changedTouches.length - 1] ||
        nativeEvent;

      /**
       * 关键修复：
       * RN 的 locationX/locationY 是相对“当前触发事件的子元素”的坐标。
       * 结算页点到 ButtonPlay 图片时，locationX 会变成相对按钮图片，
       * 导致命中检测算错，看起来就是“按钮没反应”。
       *
       * 这里优先用 pageX/pageY 减去舞台在屏幕中的位置，得到稳定的舞台坐标。
       */
      let pageX = touch.pageX;
      let pageY = touch.pageY;

      if (pageX == null && touch.clientX != null) pageX = touch.clientX;
      if (pageY == null && touch.clientY != null) pageY = touch.clientY;

      if (pageX != null && pageY != null) {
        return {
          x: (pageX - stageOriginRef.current.x) / scale,
          y: (pageY - stageOriginRef.current.y) / scale,
        };
      }

      let localX = nativeEvent.locationX;
      let localY = nativeEvent.locationY;

      if (localX == null) localX = nativeEvent.offsetX;
      if (localY == null) localY = nativeEvent.offsetY;
      if (localX == null && nativeEvent.clientX != null) {
        localX = nativeEvent.clientX - (width - stageWidth) / 2;
      }
      if (localY == null && nativeEvent.clientY != null) {
        localY = nativeEvent.clientY - (height - stageHeight) / 2;
      }

      return {
        x: (localX || 0) / scale,
        y: (localY || 0) / scale,
      };
    },
    [height, scale, stageHeight, stageWidth, width],
  );

  const stopHero = useCallback(() => {
    const gameState = gameRef.current;
    if (gameState.mode !== "play" || !gameState.hero.alive) return;

    gameState.hero.dir = 0;
    gameState.hero.vx = 0;
    setHeroAnimation(gameState.hero, randomIdleAnimation());
  }, []);

  const setHeroDirectionFromX = useCallback(
    (touchX, restartAnimation = false) => {
      const gameState = gameRef.current;
      if (gameState.mode !== "play" || !gameState.hero.alive) return;

      const dir = touchX > WIDTH / 2 ? 1 : -1;
      const shouldRestart =
        restartAnimation ||
        gameState.hero.dir === 0 ||
        !gameState.hero.animationName?.startsWith("Run");
      gameState.hero.dir = dir;
      gameState.hero.vx = dir * HERO_SPEED;
      if (shouldRestart) {
        setHeroAnimation(gameState.hero, randomRunAnimation());
      }
    },
    [],
  );

  const updateHeroFromTouches = useCallback(
    (nativeEvent, restartAnimation = false) => {
      const gameState = gameRef.current;
      if (gameState.mode !== "play" || !gameState.hero.alive) return;

      const touches = nativeEvent.touches || [];
      if (!touches.length) {
        stopHero();
        return;
      }

      const lastTouch = touches[touches.length - 1];
      const touchX =
        lastTouch.pageX != null
          ? (lastTouch.pageX - stageOriginRef.current.x) / scale
          : (lastTouch.locationX || 0) / scale;

      setHeroDirectionFromX(touchX, restartAnimation);
    },
    [scale, setHeroDirectionFromX, stopHero],
  );

  const handleTouchStart = useCallback(
    (event) => {
      updateStageMeasure();

      const gameState = gameRef.current;
      const point = toGamePoint(event);

      if (gameState.mode === "menu") {
        if (gameState.transition !== null) return;
        const leftButton = inBox(point, 120, HEIGHT - 304, 102, 101);
        const rightButton = inBox(point, WIDTH - 120, HEIGHT - 304, 102, 101);
        if (leftButton || rightButton) {
          playSound("ui");
          return;
        }

        gameState.transition = 0;
        playSound("ui");
        return;
      }

      if (gameState.mode === "over") {
        /**
         * EndLayer 的播放按钮是带弹跳动画的，实际 y 会从屏幕下方弹到 HEIGHT - 304。
         * 旧代码只检测最终位置，导致动画过程中点按钮经常无法命中。
         */
        const animatedPlayY = endPlayButtonY(gameState.overTime);
        const hitPlayButton =
          inBox(point, WIDTH / 2, animatedPlayY, 260, 250) ||
          inBox(point, WIDTH / 2, HEIGHT - 304, 260, 250);

        if (hitPlayButton) {
          restartPlayFromOver();
          return;
        }

        if (
          inBox(point, 120, HEIGHT - 304, 120, 120) ||
          inBox(point, WIDTH - 120, HEIGHT - 304, 120, 120)
        ) {
          playSound("ui");
        }
        return;
      }

      const touches = event.nativeEvent?.touches || [];
      if (touches.length) {
        updateHeroFromTouches(event.nativeEvent, true);
      } else {
        setHeroDirectionFromX(point.x, true);
      }
    },
    [
      playSound,
      restartPlayFromOver,
      setHeroDirectionFromX,
      toGamePoint,
      updateHeroFromTouches,
      updateStageMeasure,
    ],
  );

  const handleTouchChange = useCallback(
    (event) => {
      updateHeroFromTouches(event.nativeEvent);
    },
    [updateHeroFromTouches],
  );

  const handlePointerDown = useCallback(
    (event) => {
      if (Platform.OS !== "web") return;
      webPointerActiveRef.current = true;
      handleTouchStart(event);
    },
    [handleTouchStart],
  );

  const handlePointerMove = useCallback(
    (event) => {
      if (Platform.OS !== "web" || !webPointerActiveRef.current) return;
      setHeroDirectionFromX(toGamePoint(event).x);
    },
    [setHeroDirectionFromX, toGamePoint],
  );

  const handlePointerUp = useCallback(() => {
    if (Platform.OS !== "web") return;
    webPointerActiveRef.current = false;
    stopHero();
  }, [stopHero]);

  const gameState = gameRef.current;
  const landSource =
    gameState.floorFlash > 0
      ? IMAGES.landWhite
      : IMAGES.lands[gameState.landIndex];
  const quakeX =
    gameState.quakeTime > 0
      ? Math.sin(gameState.time * 70) * 10 * gameState.quakeTime
      : 0;
  const quakeY =
    gameState.quakeTime > 0
      ? Math.cos(gameState.time * 83) * 10 * gameState.quakeTime
      : 0;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <View
        ref={stageRef}
        onLayout={updateStageMeasure}
        style={[
          styles.stage,
          {
            width: stageWidth,
            height: stageHeight,
            transform: [
              { translateX: quakeX * scale },
              { translateY: quakeY * scale },
            ],
          },
        ]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={handleTouchStart}
        onResponderMove={handleTouchChange}
        onResponderRelease={handleTouchChange}
        onResponderTerminate={handleTouchChange}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <StageImage
          source={IMAGES.bg}
          x={0}
          y={0}
          w={WIDTH}
          h={HEIGHT}
          s={scale}
        />
        <StageImage
          source={landSource}
          x={0}
          y={LAND_Y}
          w={1216}
          h={gameState.floorFlash > 0 ? 205 : 204}
          s={scale}
          tintColor={
            gameState.floorFlash > 0 ? gameState.floorColor : undefined
          }
        />

        {gameState.mode === "menu" ? (
          <MenuLayer gameState={gameState} s={scale} />
        ) : (
          <>
            <Gauge gameState={gameState} s={scale} />
            <NumberLayer gameState={gameState} s={scale} />
            <BallLayer gameState={gameState} s={scale} />
            <Stickman
              hero={gameState.hero}
              s={scale}
              visible={gameState.hero?.alive}
            />
            <DeathEffects gameState={gameState} s={scale} />
            <EndLayer gameState={gameState} s={scale} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    position: "relative",
    backgroundColor: "#000",
    overflow: "hidden",
  },
  absolute: {
    position: "absolute",
  },
  absoluteFill: {
    ...StyleSheet.absoluteFillObject,
  },
});
