import { Audio } from "expo-av";
import { router, useLocalSearchParams } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ImageBackground,
  PanResponder,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { addGameReward } from "../../../utils/storage";

//前端素材
const tableBgImg = require("./img/table_bg_1.jpg");
const cardAtlasImg = require("./img/card.png");

const portrait1 = require("./img/avatar_1.jpg"); // 左农民头像
const portrait2 = require("./img/avatar_2.jpg"); // 右农民头像
const portrait3 = require("./img/avatar_3.jpg"); // 地主头像
const landlordImg = require("./img/img_Card_dizhu.png");

const roomAvatarFrameImg = require("./img/frame_vip.png");
const btnQuickStartImg = require("./img/login_btn_quickStart.png");

// button 目录按钮资源。抢地主、闹钟、出牌、提示等
const btnNoCallImg = require("./img/btn_bujiao.png");
const btnPlayImg = require("./img/btn_chupai.png");
const btnTipImg = require("./img/btn_tisji.png");
const btnNoRobImg = require("./img/buqiangzhuang.png");
const btnRobImg = require("./img/qiangzhuang.png");
const clockImg = require("./img/clock.png");

/**
 * card.plist 里的每张牌坐标。
 * card.png 尺寸：1550 x 809。
 * 每张牌 frame 尺寸：116 x 159。
 */
const CARD_ATLAS_SIZE = { w: 1550, h: 809 };
const CARD_FRAME = {
  "card_1.png": { x: 238, y: 646, w: 116, h: 159 },
  "card_2.png": { x: 474, y: 485, w: 116, h: 159 },
  "card_3.png": { x: 710, y: 324, w: 116, h: 159 },
  "card_4.png": { x: 946, y: 163, w: 116, h: 159 },
  "card_5.png": { x: 1182, y: 2, w: 116, h: 159 },
  "card_6.png": { x: 356, y: 2, w: 116, h: 159 },
  "card_7.png": { x: 238, y: 2, w: 116, h: 159 },
  "card_8.png": { x: 120, y: 2, w: 116, h: 159 },
  "card_9.png": { x: 2, y: 2, w: 116, h: 159 },
  "card_10.png": { x: 120, y: 646, w: 116, h: 159 },
  "card_11.png": { x: 2, y: 646, w: 116, h: 159 },
  "card_12.png": { x: 1418, y: 485, w: 116, h: 159 },
  "card_13.png": { x: 1300, y: 485, w: 116, h: 159 },
  "card_14.png": { x: 1182, y: 485, w: 116, h: 159 },
  "card_15.png": { x: 1064, y: 485, w: 116, h: 159 },
  "card_16.png": { x: 946, y: 485, w: 116, h: 159 },
  "card_17.png": { x: 828, y: 485, w: 116, h: 159 },
  "card_18.png": { x: 710, y: 485, w: 116, h: 159 },
  "card_19.png": { x: 592, y: 485, w: 116, h: 159 },
  "card_20.png": { x: 356, y: 485, w: 116, h: 159 },
  "card_21.png": { x: 238, y: 485, w: 116, h: 159 },
  "card_22.png": { x: 120, y: 485, w: 116, h: 159 },
  "card_23.png": { x: 2, y: 485, w: 116, h: 159 },
  "card_24.png": { x: 1418, y: 324, w: 116, h: 159 },
  "card_25.png": { x: 1300, y: 324, w: 116, h: 159 },
  "card_26.png": { x: 1182, y: 324, w: 116, h: 159 },
  "card_27.png": { x: 1064, y: 324, w: 116, h: 159 },
  "card_28.png": { x: 946, y: 324, w: 116, h: 159 },
  "card_29.png": { x: 828, y: 324, w: 116, h: 159 },
  "card_30.png": { x: 592, y: 324, w: 116, h: 159 },
  "card_31.png": { x: 474, y: 324, w: 116, h: 159 },
  "card_32.png": { x: 356, y: 324, w: 116, h: 159 },
  "card_33.png": { x: 238, y: 324, w: 116, h: 159 },
  "card_34.png": { x: 120, y: 324, w: 116, h: 159 },
  "card_35.png": { x: 2, y: 324, w: 116, h: 159 },
  "card_36.png": { x: 1418, y: 163, w: 116, h: 159 },
  "card_37.png": { x: 1300, y: 163, w: 116, h: 159 },
  "card_38.png": { x: 1182, y: 163, w: 116, h: 159 },
  "card_39.png": { x: 1064, y: 163, w: 116, h: 159 },
  "card_40.png": { x: 828, y: 163, w: 116, h: 159 },
  "card_41.png": { x: 710, y: 163, w: 116, h: 159 },
  "card_42.png": { x: 592, y: 163, w: 116, h: 159 },
  "card_43.png": { x: 474, y: 163, w: 116, h: 159 },
  "card_44.png": { x: 356, y: 163, w: 116, h: 159 },
  "card_45.png": { x: 238, y: 163, w: 116, h: 159 },
  "card_46.png": { x: 120, y: 163, w: 116, h: 159 },
  "card_47.png": { x: 2, y: 163, w: 116, h: 159 },
  "card_48.png": { x: 1418, y: 2, w: 116, h: 159 },
  "card_49.png": { x: 1300, y: 2, w: 116, h: 159 },
  "card_50.png": { x: 1064, y: 2, w: 116, h: 159 },
  "card_51.png": { x: 946, y: 2, w: 116, h: 159 },
  "card_52.png": { x: 828, y: 2, w: 116, h: 159 },
  "card_53.png": { x: 710, y: 2, w: 116, h: 159 },
  "card_54.png": { x: 592, y: 2, w: 116, h: 159 },
  "card_55.png": { x: 474, y: 2, w: 116, h: 159 },
};

const CARD_FRAME_BY_ID = {
  "3-0": "card_42.png",
  "3-1": "card_29.png",
  "3-2": "card_16.png",
  "3-3": "card_3.png",
  "4-0": "card_43.png",
  "4-1": "card_30.png",
  "4-2": "card_17.png",
  "4-3": "card_4.png",
  "5-0": "card_44.png",
  "5-1": "card_31.png",
  "5-2": "card_18.png",
  "5-3": "card_5.png",
  "6-0": "card_45.png",
  "6-1": "card_32.png",
  "6-2": "card_19.png",
  "6-3": "card_6.png",
  "7-0": "card_46.png",
  "7-1": "card_33.png",
  "7-2": "card_20.png",
  "7-3": "card_7.png",
  "8-0": "card_47.png",
  "8-1": "card_34.png",
  "8-2": "card_21.png",
  "8-3": "card_8.png",
  "9-0": "card_48.png",
  "9-1": "card_35.png",
  "9-2": "card_22.png",
  "9-3": "card_9.png",
  "10-0": "card_49.png",
  "10-1": "card_36.png",
  "10-2": "card_23.png",
  "10-3": "card_10.png",
  "J-0": "card_50.png",
  "J-1": "card_37.png",
  "J-2": "card_24.png",
  "J-3": "card_11.png",
  "Q-0": "card_51.png",
  "Q-1": "card_38.png",
  "Q-2": "card_25.png",
  "Q-3": "card_12.png",
  "K-0": "card_52.png",
  "K-1": "card_39.png",
  "K-2": "card_26.png",
  "K-3": "card_13.png",
  "A-0": "card_40.png",
  "A-1": "card_27.png",
  "A-2": "card_14.png",
  "A-3": "card_1.png",
  "2-0": "card_41.png",
  "2-1": "card_28.png",
  "2-2": "card_15.png",
  "2-3": "card_2.png",
  SJ: "card_54.png",
  BJ: "card_53.png",
};

const CARD_BACK_FRAME = "card_55.png";

const SOUND_SOURCES = {
  // 单张语音包: sole_1 ~ sole_15
  sole_1: require("./sounds/1.mp3"),
  sole_2: require("./sounds/2.mp3"),
  sole_3: require("./sounds/3.mp3"),
  sole_4: require("./sounds/4.mp3"),
  sole_5: require("./sounds/5.mp3"),
  sole_6: require("./sounds/6.mp3"),
  sole_7: require("./sounds/7.mp3"),
  sole_8: require("./sounds/8.mp3"),
  sole_9: require("./sounds/9.mp3"),
  sole_10: require("./sounds/10.mp3"),
  sole_11: require("./sounds/J.mp3"),
  sole_12: require("./sounds/Q.mp3"),
  sole_13: require("./sounds/K.mp3"),
  sole_14: require("./sounds/small_joker.mp3"),
  sole_15: require("./sounds/big_joker.mp3"),

  // 对子语音包: pair_1 ~ pair_13
  pair_1: require("./sounds/pair_1.mp3"),
  pair_2: require("./sounds/pair_2.mp3"),
  pair_3: require("./sounds/pair_3.mp3"),
  pair_4: require("./sounds/pair_4.mp3"),
  pair_5: require("./sounds/pair_5.mp3"),
  pair_6: require("./sounds/pair_6.mp3"),
  pair_7: require("./sounds/pair_7.mp3"),
  pair_8: require("./sounds/pair_8.mp3"),
  pair_9: require("./sounds/pair_9.mp3"),
  pair_10: require("./sounds/pair_10.mp3"),
  pair_11: require("./sounds/pair_J.mp3"),
  pair_12: require("./sounds/pair_Q.mp3"),
  pair_13: require("./sounds/pair_K.mp3"),

  // 三张语音包:  tuple_1 ~ tuple_13
  tuple_1: require("./sounds/tuple_1.mp3"),
  tuple_2: require("./sounds/tuple_2.mp3"),
  tuple_3: require("./sounds/tuple_3.mp3"),
  tuple_4: require("./sounds/tuple_4.mp3"),
  tuple_5: require("./sounds/tuple_5.mp3"),
  tuple_6: require("./sounds/tuple_6.mp3"),
  tuple_7: require("./sounds/tuple_7.mp3"),
  tuple_8: require("./sounds/tuple_8.mp3"),
  tuple_9: require("./sounds/tuple_9.mp3"),
  tuple_10: require("./sounds/tuple_10.mp3"),
  tuple_11: require("./sounds/tuple_J.mp3"),
  tuple_12: require("./sounds/tuple_Q.mp3"),
  tuple_13: require("./sounds/tuple_K.mp3"),

  // 组合牌型 / 叫分 / 系统音效
  bomb: require("./sounds/bomb.mp3"),
  nuke: require("./sounds/nuke.mp3"),
  chain: require("./sounds/chain.mp3"),
  pair_chain: require("./sounds/pair_chain.mp3"),
  four_with_two: require("./sounds/four_with_two.mp3"),
  four_with_pairs: require("./sounds/four_with_pairs.mp3"),
  plane: require("./sounds/plane.mp3"),
  plane_with_wing: require("./sounds/plane_with_wing.mp3"),
  tuple_with_sole: require("./sounds/tuple_with_sole.mp3"),
  tuple_with_pair: require("./sounds/tuple_with_pair.mp3"),
  discard: require("./sounds/discard.mp3"),
  alarm: require("./sounds/alarm.mp3"),

  // 当前是“抢地主 / 不抢”玩法，不使用 1/2/3 分叫分音效。
  rob_landlord: require("./sounds/woman_jiao_di_zhu.ogg"),
  no_rob_landlord: require("./sounds/woman_bu_jiao.ogg"),

  bg: require("./sounds/bg.mp3"),
  win: require("./sounds/win.mp3"),
  lose: require("./sounds/lose.mp3"),
  deal: require("./sounds/fapai.mp3"),
  tiny_start: require("./sounds/start.mp3"),
};

const OPTIONAL_SOUND_NAMES = new Set(["bg"]);
const CRITICAL_SOUND_NAMES = [
  "tiny_start",
  "deal",
  "discard",
  "alarm",
  "rob_landlord",
  "no_rob_landlord",
  "win",
  "lose",
];

const SOUND_POOL_CONFIG = {
  deal: 4,
  discard: 2,
  alarm: 2,
};

function getSoundPoolSize(name) {
  if (SOUND_POOL_CONFIG[name]) return SOUND_POOL_CONFIG[name];

  /**
   * 出牌语音不再全部预加载。
   * 一次加载 60+ 个语音实例会增加 native 音频资源压力，
   * 这是“小概率不响”的主要诱因之一。
   * 语音改为播放时创建临时实例，播放完立即释放。
   */
  if (isVoiceSoundName(name)) return 0;

  return 1;
}

function warnDev(...args) {
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.warn(...args);
  }
}

function isVoiceSoundName(name) {
  return (
    /^(sole|pair|tuple)_/.test(name) ||
    [
      "bomb",
      "nuke",
      "chain",
      "pair_chain",
      "four_with_two",
      "four_with_pairs",
      "plane",
      "plane_with_wing",
      "tuple_with_sole",
      "tuple_with_pair",
      "discard",
      "alarm",
      "rob_landlord",
      "no_rob_landlord",
      "win",
      "lose",
    ].includes(name)
  );
}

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

const GAME_CONFIG = {
  REWARD: { coins: 5, exp: 5 },
  AI_DELAY: 2000, // AI 人机出牌延迟 2 秒，避免语音挤在一起
  ENABLE_BG_MUSIC: true,
  TABLE_CARD_LIMIT: 20,
  PLAYER_CARD_WIDTH: 66, // 玩家手牌适当缩小，避免横屏底部拥挤
  PLAYER_CARD_WIDTH_SMALL: 58, // 小屏玩家手牌宽度同步缩小
  HAND_SWIPE_SELECT_THRESHOLD: 3, // 横向滑动超过该距离后开始连续选牌，数值越小越灵敏
  TURN_SECONDS: 30, // 抢地主 / 玩家出牌倒计时秒数
  ROOM_NO: "324983", // 牌桌左上角房间号
  BASE_SCORE: 1, // 牌桌左上角底分
  INITIAL_MULTIPLIER: 1, // 牌桌左上角初始倍数
  DEAL_INTERVAL_MS: 85, // 发牌动画间隔，逐张把牌发到三家手里
  DEAL_SOUND_EVERY_N_CARDS: 2, // 每 2 张牌播放一次发牌音效，避免音效堆积拖尾
  DEAL_SOUND_MIN_INTERVAL_MS: 150, // 发牌音效最小间隔
};

const REWARD = GAME_CONFIG.REWARD;
const PLAYERS = ["player", "left", "right"];
const PLAYER_NAME = { player: "你", left: "人机甲", right: "人机乙" };
const AI_RANDOM_NAMES = [
  "阿福",
  "小虎",
  "老王",
  "阿明",
  "小七",
  "二狗",
  "大牛",
  "铁柱",
  "小宝",
  "阿飞",
  "老赵",
  "小林",
  "阿强",
  "小陈",
  "老李",
  "阿杰",
  "小白",
  "阿龙",
  "小凯",
  "老周",
];

function randomAiName(used = new Set()) {
  const pool = AI_RANDOM_NAMES.filter(
    (name) => !used.has(name) && name.length <= 4,
  );
  const name = pool[Math.floor(Math.random() * pool.length)] || "人机";
  used.add(name);
  return name;
}

function makePlayerNames() {
  const used = new Set();
  return {
    player: "你",
    left: randomAiName(used),
    right: randomAiName(used),
  };
}

const RANKS = [
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "2",
  "小王",
  "大王",
];
const RANK_VALUE = {
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
  2: 16,
  小王: 18,
  大王: 20,
};
const SOUND_CATEGORY = {
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 1,
  2: 2,
  小王: 14,
  大王: 15,
};

function nextActor(actor) {
  return actor === "player" ? "left" : actor === "left" ? "right" : "player";
}
function actorLabel(actor, g) {
  return g?.names?.[actor] || PLAYER_NAME[actor] || actor;
}
function createDeck() {
  const cards = [];
  RANKS.slice(0, 13).forEach((rank) => {
    for (let suit = 0; suit < 4; suit += 1)
      cards.push({
        id: `${rank}-${suit}`,
        rank,
        value: RANK_VALUE[rank],
        suit,
      });
  });
  cards.push({ id: "SJ", rank: "小王", value: RANK_VALUE["小王"], suit: 0 });
  cards.push({ id: "BJ", rank: "大王", value: RANK_VALUE["大王"], suit: 1 });
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
function sortCards(cards) {
  return [...cards].sort((a, b) => a.value - b.value || a.suit - b.suit);
}
function groupByValue(cards) {
  const map = new Map();
  cards.forEach((card) => {
    const arr = map.get(card.value) || [];
    arr.push(card);
    map.set(card.value, arr);
  });
  return [...map.entries()]
    .map(([value, list]) => ({
      value,
      rank: list[0].rank,
      cards: sortCards(list),
      count: list.length,
    }))
    .sort((a, b) => a.value - b.value);
}
function isConsecutive(values) {
  return values.every((v, i) => i === 0 || v === values[i - 1] + 1);
}
function noTwoOrJokers(values) {
  return values.every((v) => v < RANK_VALUE["2"]);
}

function classify(cards) {
  const sorted = sortCards(cards);
  const n = sorted.length;
  if (!n) return null;
  const groups = groupByValue(sorted);
  const values = groups.map((g) => g.value);
  if (n === 1)
    return { type: "single", count: 1, main: sorted[0].value, cards: sorted };
  if (n === 2) {
    if (
      values.includes(RANK_VALUE["小王"]) &&
      values.includes(RANK_VALUE["大王"])
    )
      return {
        type: "nuke",
        count: 2,
        main: RANK_VALUE["大王"],
        cards: sorted,
      };
    if (groups.length === 1)
      return { type: "pair", count: 2, main: groups[0].value, cards: sorted };
    return null;
  }
  if (n === 3 && groups.length === 1)
    return { type: "triple", count: 3, main: groups[0].value, cards: sorted };
  if (n === 4) {
    if (groups.length === 1)
      return { type: "bomb", count: 4, main: groups[0].value, cards: sorted };
    const triple = groups.find((g) => g.count === 3);
    if (triple)
      return {
        type: "triple_single",
        count: 4,
        main: triple.value,
        cards: sorted,
      };
  }
  if (n === 5) {
    const triple = groups.find((g) => g.count === 3);
    const pair = groups.find((g) => g.count === 2);
    if (triple && pair)
      return {
        type: "triple_pair",
        count: 5,
        main: triple.value,
        cards: sorted,
      };
  }
  if (
    n >= 5 &&
    groups.length === n &&
    noTwoOrJokers(values) &&
    isConsecutive(values)
  )
    return {
      type: "straight",
      count: n,
      main: values[values.length - 1],
      cards: sorted,
    };
  if (
    n >= 6 &&
    n % 2 === 0 &&
    groups.length === n / 2 &&
    groups.every((g) => g.count === 2) &&
    noTwoOrJokers(values) &&
    isConsecutive(values)
  )
    return {
      type: "pair_straight",
      count: n,
      main: values[values.length - 1],
      cards: sorted,
    };
  const triples = groups.filter(
    (g) => g.count === 3 && g.value < RANK_VALUE["2"],
  );
  const tripleValues = triples.map((g) => g.value);
  if (triples.length >= 2 && isConsecutive(tripleValues)) {
    const k = triples.length;
    if (n === k * 3 && groups.every((g) => g.count === 3))
      return {
        type: "plane",
        count: n,
        main: tripleValues[tripleValues.length - 1],
        cards: sorted,
      };
    if (n === k * 4 && groups.filter((g) => g.count === 1).length === k)
      return {
        type: "plane_single",
        count: n,
        main: tripleValues[tripleValues.length - 1],
        cards: sorted,
      };
    if (n === k * 5 && groups.filter((g) => g.count === 2).length === k)
      return {
        type: "plane_pair",
        count: n,
        main: tripleValues[tripleValues.length - 1],
        cards: sorted,
      };
  }
  const four = groups.find((g) => g.count === 4);
  if (four && n === 6)
    return { type: "four_two", count: 6, main: four.value, cards: sorted };
  if (
    four &&
    n === 8 &&
    groups.filter((g) => g.value !== four.value && g.count === 2).length === 2
  )
    return { type: "four_two_pair", count: 8, main: four.value, cards: sorted };
  return null;
}
function comboName(combo) {
  if (!combo) return "不合法";
  const names = {
    single: combo.cards[0]?.rank,
    pair: `对子${combo.cards[0]?.rank}`,
    triple: `三张${combo.cards[0]?.rank}`,
    triple_single: "三带一",
    triple_pair: "三带二",
    straight: "顺子",
    pair_straight: "连对",
    plane: "飞机",
    plane_single: "飞机带翅膀",
    plane_pair: "飞机带翅膀",
    bomb: "炸弹",
    nuke: "王炸",
    four_two: "四带二",
    four_two_pair: "四带两对",
  };
  return names[combo.type] || "牌型";
}
function canBeat(now, last) {
  if (!now) return false;
  if (!last) return true;
  if (now.type === "nuke") return last.type !== "nuke";
  if (last.type === "nuke") return false;
  if (now.type === "bomb" && last.type !== "bomb") return true;
  if (last.type === "bomb" && now.type !== "bomb") return false;
  return (
    now.type === last.type && now.count === last.count && now.main > last.main
  );
}
function countScore(cards) {
  return cards.reduce(
    (s, c) =>
      s +
      (c.rank === "小王" || c.rank === "大王"
        ? 5
        : c.rank === "2"
          ? 4
          : c.rank === "A"
            ? 3
            : c.rank === "K"
              ? 2
              : 0),
    0,
  );
}
function chooseLandlord(hands) {
  return PLAYERS.map((actor) => ({
    actor,
    score: countScore(hands[actor]),
  })).sort((a, b) => b.score - a.score)[0].actor;
}

function allComboCandidates(cards) {
  const groups = groupByValue(cards);
  const candidates = [];
  const push = (arr) => {
    const combo = classify(arr);
    if (combo) candidates.push({ cards: sortCards(arr), combo });
  };
  groups.forEach((g) => {
    push(g.cards.slice(0, 1));
    if (g.count >= 2) push(g.cards.slice(0, 2));
    if (g.count >= 3) push(g.cards.slice(0, 3));
    if (g.count === 4) push(g.cards.slice(0, 4));
  });
  const sj = groups.find((g) => g.value === RANK_VALUE["小王"]),
    bj = groups.find((g) => g.value === RANK_VALUE["大王"]);
  if (sj && bj) push([sj.cards[0], bj.cards[0]]);
  groups
    .filter((g) => g.count >= 3)
    .forEach((tri) =>
      groups
        .filter((g) => g.value !== tri.value)
        .forEach((w) => {
          push([...tri.cards.slice(0, 3), w.cards[0]]);
          if (w.count >= 2)
            push([...tri.cards.slice(0, 3), ...w.cards.slice(0, 2)]);
        }),
    );
  groups
    .filter((g) => g.count === 4)
    .forEach((four) => {
      const others = groups.filter((g) => g.value !== four.value);
      for (let i = 0; i < others.length; i++)
        for (let j = i + 1; j < others.length; j++) {
          push([...four.cards, others[i].cards[0], others[j].cards[0]]);
          if (others[i].count >= 2 && others[j].count >= 2)
            push([
              ...four.cards,
              ...others[i].cards.slice(0, 2),
              ...others[j].cards.slice(0, 2),
            ]);
        }
    });
  const seq = groups.filter((g) => g.value < RANK_VALUE["2"]);
  for (let i = 0; i < seq.length; i++)
    for (let j = i + 4; j < seq.length; j++) {
      const part = seq.slice(i, j + 1);
      if (!isConsecutive(part.map((g) => g.value))) break;
      push(part.map((g) => g.cards[0]));
    }
  const pairs = seq.filter((g) => g.count >= 2);
  for (let i = 0; i < pairs.length; i++)
    for (let j = i + 2; j < pairs.length; j++) {
      const part = pairs.slice(i, j + 1);
      if (!isConsecutive(part.map((g) => g.value))) break;
      push(part.flatMap((g) => g.cards.slice(0, 2)));
    }
  const triples = seq.filter((g) => g.count >= 3);
  for (let i = 0; i < triples.length; i++)
    for (let j = i + 1; j < triples.length; j++) {
      const part = triples.slice(i, j + 1),
        tv = part.map((g) => g.value);
      if (!isConsecutive(tv)) break;
      const core = part.flatMap((g) => g.cards.slice(0, 3));
      push(core);
      const rest = groups.filter((g) => !tv.includes(g.value));
      const singles = rest.flatMap((g) =>
        g.cards.slice(0, Math.min(g.count, 4)),
      );
      if (singles.length >= part.length)
        push([...core, ...singles.slice(0, part.length)]);
      const pairCards = rest
        .filter((g) => g.count >= 2)
        .flatMap((g) => g.cards.slice(0, 2));
      if (pairCards.length >= part.length * 2)
        push([...core, ...pairCards.slice(0, part.length * 2)]);
    }
  const seen = new Set();
  return candidates
    .filter((item) => {
      const key = item.cards.map((c) => c.id).join("|");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const ba = a.combo.type === "bomb" || a.combo.type === "nuke",
        bb = b.combo.type === "bomb" || b.combo.type === "nuke";
      if (ba !== bb) return ba ? 1 : -1;
      if (a.combo.count !== b.combo.count) return a.combo.count - b.combo.count;
      return a.combo.main - b.combo.main;
    });
}

const AI_DIFFICULTY_LEVEL = {
  easy: "rule",
  medium: "weight",
  normal: "weight",
  hard: "strategy",
  rule: "rule",
  weight: "weight",
  strategy: "strategy",
};

function makeAiLevelsFromDifficulty(difficulty) {
  const level = AI_DIFFICULTY_LEVEL[difficulty] || AI_DIFFICULTY_LEVEL.medium;
  return { left: level, right: level };
}

function sameCamp(a, b, landlord) {
  if (!a || !b) return false;
  if (a === landlord || b === landlord) return a === b;
  return true;
}

function minEnemyCards(g, actor) {
  const enemies = PLAYERS.filter((p) => !sameCamp(p, actor, g.landlord));
  return Math.min(...enemies.map((p) => g.hands[p].length));
}

function cardsKey(cards) {
  return cards
    .map((card) => card.id)
    .sort()
    .join("|");
}

function estimateRemainSingles(hand, playCards) {
  const removed = new Set(playCards.map((card) => card.id));
  const rest = hand.filter((card) => !removed.has(card.id));
  return groupByValue(rest).filter((group) => group.count === 1).length;
}

function isControlValue(value) {
  return value >= RANK_VALUE["2"];
}

function countControlCards(cards) {
  return cards.filter((card) => isControlValue(card.value)).length;
}

function hasJoker(cards) {
  return cards.some(
    (card) =>
      card.value === RANK_VALUE["小王"] || card.value === RANK_VALUE["大王"],
  );
}

function isHighTripleCombo(combo) {
  return (
    ["triple", "triple_single", "triple_pair"].includes(combo.type) &&
    combo.main >= RANK_VALUE["2"]
  );
}

function isHighRiskLead(candidate) {
  const { combo, cards } = candidate;

  if (combo.type === "bomb" || combo.type === "nuke") return true;
  if (combo.main >= RANK_VALUE["2"]) return true;
  if (hasJoker(cards)) return true;
  if (isHighTripleCombo(combo)) return true;

  return false;
}

function shouldProtectTeammatePlay(combo, teammateRemainCount = 99) {
  if (!combo) return false;

  /**
   * 不是“队友出了牌就一律不压”。
   * 只有队友已经出了明显偏大的牌，或者队友快跑完时，AI 才选择保护队友不继续压。
   */
  if (teammateRemainCount <= 2) return true;
  if (combo.type === "nuke" || combo.type === "bomb") return true;
  if (combo.main >= RANK_VALUE["2"]) return true;

  const simpleTypes = new Set([
    "single",
    "pair",
    "triple",
    "triple_single",
    "triple_pair",
  ]);

  if (simpleTypes.has(combo.type) && combo.main >= RANK_VALUE["A"]) {
    return true;
  }

  const chainTypes = new Set([
    "straight",
    "pair_straight",
    "plane",
    "plane_single",
    "plane_pair",
  ]);

  if (chainTypes.has(combo.type) && combo.main >= RANK_VALUE["K"]) {
    return true;
  }

  return false;
}

function leadComboBaseScore(combo) {
  /**
   * AI 主动出牌时的基础偏好：
   * 优先清结构牌，但不能因此乱丢 2 / 王 / 炸弹。
   */
  const map = {
    plane_pair: 70,
    plane_single: 64,
    plane: 58,
    pair_straight: 52,
    straight: 48,
    triple_pair: 36,
    triple_single: 32,
    triple: 26,
    pair: 14,
    single: 8,
    four_two_pair: 4,
    four_two: 2,
    bomb: -120,
    nuke: -180,
  };

  return map[combo.type] ?? 0;
}

function scoreCandidate(candidate, context) {
  const { g, actor, target, level } = context;
  const combo = candidate.combo;
  const hand = g.hands[actor];
  const remainCount = hand.length - candidate.cards.length;
  const enemyMin = minEnemyCards(g, actor);
  const candidateWins = remainCount === 0;
  const bombLike = combo.type === "bomb" || combo.type === "nuke";
  const controlCount = countControlCards(candidate.cards);
  const highRiskLead = isHighRiskLead(candidate);

  /**
   * 能一次跑完永远最高优先级。
   * 比如最后就剩“三个2带一张”，那当然应该直接出完。
   */
  if (candidateWins) return 100000;

  let score = 0;

  /**
   * 基础权重：
   * - 出牌数量越多越好；
   * - 主牌越小越好；
   * - 出完后散牌越少越好。
   */
  score += candidate.cards.length * 9;
  score -= combo.main * 1.6;
  score -= estimateRemainSingles(hand, candidate.cards) * 3.2;

  if (!target) {
    /**
     * 主动出牌时，AI 应该先处理低价值结构牌。
     * 之前“三个2带3”的问题，就是因为只看出牌数量，没有保护控制牌。
     */
    score += leadComboBaseScore(combo);

    /**
     * 主动消耗 2 / 王 / 炸弹是高风险行为。
     * 只有快赢、必须拦截、或没有其它低风险选择时才应该发生。
     */
    if (highRiskLead) score -= 260;
    if (combo.main >= RANK_VALUE["2"]) score -= 220;
    if (isHighTripleCombo(combo)) score -= 420;
    if (controlCount > 0) score -= controlCount * 80;
    if (hasJoker(candidate.cards)) score -= 160;

    /**
     * 剩余牌很少时可以稍微激进一点。
     * 例如出了这手后只剩 1~2 张，可以接受消耗较大的控制牌。
     */
    if (remainCount <= 2) score += 160;
    if (remainCount <= 1) score += 240;
  } else {
    /**
     * 压牌时仍然以“最小可压”为主。
     * 但非关键局面不要随便用炸弹 / 王炸 / 2。
     */
    if (controlCount > 0 && enemyMin > 2) score -= controlCount * 36;
    if (isHighTripleCombo(combo) && enemyMin > 2) score -= 180;
  }

  // 炸弹和王炸默认保留。
  if (combo.type === "bomb") score -= 120;
  if (combo.type === "nuke") score -= 180;

  if (level === "strategy") {
    const lastActorIsMate = target && sameCamp(actor, g.lastActor, g.landlord);
    const landlordIsEnemy = actor !== g.landlord;
    const landlordCards = g.hands[g.landlord]?.length ?? 17;
    const needBlockLandlord =
      landlordIsEnemy && g.lastActor === g.landlord && landlordCards <= 2;

    // 农民不轻易压队友，除非地主马上要跑。
    if (lastActorIsMate && !needBlockLandlord) score -= 260;

    // 地主剩牌少时，农民必须拦截。
    if (needBlockLandlord) {
      score += 180;
      if (bombLike) score += 170;
      if (controlCount > 0) score += 90;
    }

    // 对手剩 1~2 张，放宽炸弹/王炸限制。
    if (enemyMin <= 2) {
      if (combo.type === "bomb") score += 130;
      if (combo.type === "nuke") score += 190;
      if (candidate.cards.length >= enemyMin) score += 32;
    }

    // 地主先手可以更激进，但仍然不能无脑丢三个2。
    if (actor === g.landlord && !target) {
      score += candidate.cards.length * 4;
      if (remainCount <= 3) score += 90;
      if (isHighTripleCombo(combo) && remainCount > 2) score -= 240;
    }

    // 农民先手尽量出低风险组合，不拆炸弹。
    if (actor !== g.landlord && !target && bombLike) {
      score -= 180;
    }
  }

  return score;
}

function findBestPlayByLevel(hand, target, g, actor, level = "rule") {
  const candidates = allComboCandidates(hand).filter((item) =>
    canBeat(item.combo, target),
  );

  if (!candidates.length) return null;

  // 第 1 档：纯规则 AI。能压则最小可压牌；先手出最小低风险组合。
  if (level === "rule") {
    if (!target) {
      const safeCandidates = candidates.filter((item) => !isHighRiskLead(item));
      const pool = safeCandidates.length ? safeCandidates : candidates;

      return (
        pool.find((i) => i.combo.type !== "bomb" && i.combo.type !== "nuke") ||
        pool[0]
      );
    }

    return (
      candidates.find(
        (i) => i.combo.type === target.type && i.combo.count === target.count,
      ) || candidates[0]
    );
  }

  // 第 2/3 档：候选出牌打分。
  const seen = new Set();
  const uniqueCandidates = candidates.filter((candidate) => {
    const key = cardsKey(candidate.cards);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  /**
   * 主动出牌时，如果存在低风险候选，先完全排除高风险候选。
   * 这样可以避免 AI 开局/中局主动打“三个2带一张”。
   */
  const safeLeadCandidates =
    !target && uniqueCandidates.some((item) => !isHighRiskLead(item))
      ? uniqueCandidates.filter((item) => !isHighRiskLead(item))
      : uniqueCandidates;

  return safeLeadCandidates.sort((a, b) => {
    const scoreB = scoreCandidate(b, { g, actor, target, level });
    const scoreA = scoreCandidate(a, { g, actor, target, level });
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.combo.main - b.combo.main;
  })[0];
}

function prepareDealData() {
  const d = createDeck();
  return {
    hands: {
      player: sortCards(d.slice(0, 17)),
      left: sortCards(d.slice(17, 34)),
      right: sortCards(d.slice(34, 51)),
    },
    pot: sortCards(d.slice(51)),
  };
}

function makeGame() {
  const prepared = prepareDealData();

  return {
    // ready：进入牌桌但还没开始；dealing：逐张发牌；bid：抢地主；play：正式出牌。
    phase: "ready",
    names: makePlayerNames(),
    landlord: null,
    hands: { player: [], left: [], right: [] },
    pendingHands: prepared.hands,
    pot: [],
    pendingPot: prepared.pot,
    dealIndex: 0,
    dealingCard: null,
    turn: "player",
    selected: new Set(),
    table: [],
    playedBy: { player: [], left: [], right: [] },
    passTextBy: { player: "", left: "", right: "" },
    last: null,
    lastActor: null,
    passCount: 0,
    message: "点击开始按钮开始发牌",
    countdown: GAME_CONFIG.TURN_SECONDS,
    multiplier: GAME_CONFIG.INITIAL_MULTIPLIER,
    over: false,
    result: null,
    rewardGiven: false,
    history: [],
  };
}
function cloneGame(g) {
  return {
    ...g,
    names: { ...(g.names || PLAYER_NAME) },
    selected: new Set(g.selected),
    table: [...g.table],
    playedBy: {
      player: [...(g.playedBy?.player || [])],
      left: [...(g.playedBy?.left || [])],
      right: [...(g.playedBy?.right || [])],
    },
    passTextBy: { ...(g.passTextBy || { player: "", left: "", right: "" }) },
    pot: [...g.pot],
    pendingPot: [...(g.pendingPot || [])],
    dealIndex: g.dealIndex || 0,
    dealingCard: g.dealingCard ? { ...g.dealingCard } : null,
    hintSelectedOnce: !!g.hintSelectedOnce,
    history: [...g.history],
    hands: {
      player: [...g.hands.player],
      left: [...g.hands.left],
      right: [...g.hands.right],
    },
    pendingHands: {
      player: [...(g.pendingHands?.player || [])],
      left: [...(g.pendingHands?.left || [])],
      right: [...(g.pendingHands?.right || [])],
    },
  };
}
function removeCards(hand, cards) {
  const ids = new Set(cards.map((c) => c.id));
  return hand.filter((c) => !ids.has(c.id));
}
function portraitForActor(actor, landlord) {
  const farmerA = portrait1;
  const farmerB = portrait2;
  const landlordPortrait = portrait3;

  if (landlord && actor === landlord) return landlordPortrait;

  if (!landlord) {
    if (actor === "right") return farmerB;
    return farmerA;
  }

  const farmers = PLAYERS.filter((player) => player !== landlord);
  const farmerIndex = Math.max(0, farmers.indexOf(actor));

  return farmerIndex % 2 === 0 ? farmerA : farmerB;
}

const AI_BADGE_TOP = 58;
const AI_BADGE_HEIGHT = 104;
const AI_BADGE_CENTER_Y = AI_BADGE_TOP + AI_BADGE_HEIGHT / 2;
const AI_BACK_CARD_STEP = 10;
const AI_BACK_CARD_HEIGHT = 60;

function getAiBackStackHeight(count) {
  const shown = Math.max(1, Math.min(count, 17));
  return (shown - 1) * AI_BACK_CARD_STEP + AI_BACK_CARD_HEIGHT;
}

function getAiBackStackTop(count) {
  /**
   * 头像信息固定不动。
   * 牌堆根据剩余牌数调整 top，让“牌堆中心”始终对齐“头像信息中心”。
   */
  return Math.max(
    0,
    Math.round(AI_BADGE_CENTER_Y - getAiBackStackHeight(count) / 2),
  );
}

function soundForCombo(combo) {
  if (!combo) return "discard";
  const cat = SOUND_CATEGORY[combo.cards[0].rank];
  const map = {
    single: `sole_${cat}`,
    pair: `pair_${cat}`,
    triple: `tuple_${cat}`,
    straight: "chain",
    pair_straight: "pair_chain",
    plane: "plane",
    plane_single: "plane_with_wing",
    plane_pair: "plane_with_wing",
    triple_single: "tuple_with_sole",
    triple_pair: "tuple_with_pair",
    bomb: "bomb",
    nuke: "nuke",
    four_two: "four_with_two",
    four_two_pair: "four_with_pairs",
  };
  return map[combo.type] || "discard";
}

export default function DoudizhuGame() {
  const { width, height } = useWindowDimensions();
  const isCompactLandscape = width > height && Math.min(width, height) < 430;
  const isTabletLayout = Math.min(width || 390, height || 640) >= 600;
  const { difficulty: launchDifficulty } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(launchDifficulty)
    ? launchDifficulty[0]
    : launchDifficulty;
  const aiLevels = useMemo(
    () => makeAiLevelsFromDifficulty(requestedDifficulty),
    [requestedDifficulty],
  );
  const [game, setGame] = useState(makeGame);
  const ref = useRef(game);
  const sounds = useRef({});
  const soundPoolIndexRef = useRef({});
  const currentVoiceSoundRef = useRef(null);
  const lastDealSoundAtRef = useRef(0);
  const [soundReady, setSoundReady] = useState(false);
  const [soundLoadText, setSoundLoadText] = useState("音频加载中...");
  const handDragRef = useRef({ active: false, seen: new Set() });
  const handContainerRef = useRef(null);
  const handPageXRef = useRef(0);
  ref.current = game;
  const commit = useCallback(() => setGame(cloneGame(ref.current)), []);

  useEffect(() => {
    lockLandscapeAsync();

    return () => {
      unlockOrientationAsync();
    };
  }, []);

  const unloadVoiceSound = useCallback(async (sound) => {
    if (!sound) return;

    try {
      sound.setOnPlaybackStatusUpdate(null);
    } catch {}

    try {
      const status = await sound.getStatusAsync().catch(() => null);
      if (status?.isLoaded) {
        await sound.unloadAsync();
      }
    } catch (error) {
      warnDev("[ddz voice unload failed]", error?.message || error);
    }
  }, []);

  const stopCurrentVoiceSound = useCallback(async () => {
    const sound = currentVoiceSoundRef.current;

    if (!sound) return;

    currentVoiceSoundRef.current = null;

    try {
      sound.setOnPlaybackStatusUpdate(null);
    } catch {}

    try {
      const status = await sound.getStatusAsync().catch(() => null);
      if (status?.isLoaded) {
        await sound.stopAsync();
      }
    } catch {}

    await unloadVoiceSound(sound);
  }, [unloadVoiceSound]);

  const playVoiceSound = useCallback(
    async (name, options = {}) => {
      const source = SOUND_SOURCES[name];

      if (!source) {
        if (!options.silentMissing) warnDev(`[ddz voice missing] ${name}`);
        return false;
      }

      /**
       * 出牌语音采用“最新语音立即播放”策略：
       * - 不排队，避免牌出完后语音才来；
       * - 新语音来时停止旧语音，避免多个短语音抢 native 通道；
       * - 播放完成后立即释放实例，减少 native 音频资源压力。
       */
      await stopCurrentVoiceSound();

      let sound = null;
      let cleanupTimer = null;

      try {
        const created = await Audio.Sound.createAsync(source, {
          shouldPlay: false,
          isLooping: false,
          volume: options.volume ?? 1,
        });

        sound = created.sound;
        currentVoiceSoundRef.current = sound;

        const cleanup = async () => {
          if (cleanupTimer) {
            clearTimeout(cleanupTimer);
            cleanupTimer = null;
          }

          if (currentVoiceSoundRef.current === sound) {
            currentVoiceSoundRef.current = null;
          }

          await unloadVoiceSound(sound);
        };

        sound.setOnPlaybackStatusUpdate((status) => {
          if (
            status?.didJustFinish ||
            (status?.isLoaded === false && status?.error)
          ) {
            cleanup();
          }
        });

        await sound.setStatusAsync({
          positionMillis: 0,
          shouldPlay: true,
          volume: options.volume ?? 1,
        });

        cleanupTimer = setTimeout(cleanup, 15000);

        return true;
      } catch (error) {
        if (cleanupTimer) clearTimeout(cleanupTimer);

        if (sound) {
          await unloadVoiceSound(sound);
        }

        if (!options.silentMissing) {
          warnDev(`[ddz voice play failed] ${name}`, error?.message || error);
        }

        return false;
      }
    },
    [stopCurrentVoiceSound, unloadVoiceSound],
  );

  const playSound = useCallback(
    async (name, options = {}) => {
      if (isVoiceSoundName(name) && options.forcePool !== true) {
        return playVoiceSound(name, options);
      }

      const entry = sounds.current[name];

      if (!entry) {
        if (!options.silentMissing && !OPTIONAL_SOUND_NAMES.has(name)) {
          warnDev(`[ddz sound missing] ${name}`);
        }
        return false;
      }

      const pool = Array.isArray(entry) ? entry : [entry];
      if (!pool.length) return false;

      const index = soundPoolIndexRef.current[name] || 0;
      const sound = pool[index % pool.length];
      soundPoolIndexRef.current[name] = index + 1;

      try {
        const status = await sound.getStatusAsync().catch(() => null);
        if (!status?.isLoaded) return false;

        if (name === "bg") {
          if (!status.isPlaying) await sound.playAsync();
          return true;
        }

        await sound.setStatusAsync({
          positionMillis: 0,
          shouldPlay: true,
          volume: options.volume ?? 1,
        });

        return true;
      } catch (error) {
        if (!options.silentMissing) {
          warnDev(`[ddz sound play failed] ${name}`, error?.message || error);
        }
        return false;
      }
    },
    [playVoiceSound],
  );

  const stopSound = useCallback(async (name) => {
    const entry = sounds.current[name];
    const pool = Array.isArray(entry) ? entry : entry ? [entry] : [];

    await Promise.all(
      pool.map(async (sound) => {
        try {
          const status = await sound.getStatusAsync().catch(() => null);
          if (status?.isLoaded) await sound.stopAsync();
        } catch {}
      }),
    );
  }, []);

  const resumeBgMusic = useCallback(() => {
    if (GAME_CONFIG.ENABLE_BG_MUSIC) {
      playSound("bg", { silentMissing: true });
    }
  }, [playSound]);

  const restart = useCallback(() => {
    lockLandscapeAsync();

    ref.current = makeGame();
    setGame(cloneGame(ref.current));
    resumeBgMusic();
  }, [resumeBgMusic]);

  const startDeal = useCallback(() => {
    if (!soundReady) return;

    const g = ref.current;
    if (g.phase !== "ready") return;

    const prepared = prepareDealData();
    g.names = makePlayerNames();
    g.phase = "dealing";
    g.landlord = null;
    g.hands = { player: [], left: [], right: [] };
    g.pendingHands = prepared.hands;
    g.pot = [];
    g.pendingPot = prepared.pot;
    g.dealIndex = 0;
    g.dealingCard = null;
    g.turn = "player";
    g.selected = new Set();
    g.table = [];
    g.playedBy = { player: [], left: [], right: [] };
    g.passTextBy = { player: "", left: "", right: "" };
    g.last = null;
    g.lastActor = null;
    g.passCount = 0;
    g.countdown = GAME_CONFIG.TURN_SECONDS;
    g.multiplier = GAME_CONFIG.INITIAL_MULTIPLIER;
    g.over = false;
    g.result = null;
    g.rewardGiven = false;
    g.history = [];
    g.message = "发牌中...";
    lastDealSoundAtRef.current = 0;

    playSound("tiny_start");
    commit();
  }, [commit, playSound, soundReady]);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false,
          staysActiveInBackground: false,
        });
      } catch (error) {
        warnDev("[ddz audio mode failed]", error?.message || error);
      }

      const entries = Object.entries(SOUND_SOURCES);
      let loaded = 0;
      const failed = [];

      for (const [name, source] of entries) {
        const poolSize = getSoundPoolSize(name);
        const pool = [];

        if (poolSize <= 0) {
          // 语音类资源播放时即时创建，不占用启动期 native 音频实例。
          loaded += 1;
          setSoundLoadText(`音频加载中 ${loaded}/${entries.length}`);
          continue;
        }

        for (let i = 0; i < poolSize; i += 1) {
          try {
            const { sound } = await Audio.Sound.createAsync(source, {
              shouldPlay: false,
              isLooping: name === "bg",
              volume: name === "bg" ? 0.45 : 1,
            });

            pool.push(sound);
          } catch (error) {
            failed.push(name);
            warnDev(`[ddz sound load failed] ${name}`, error?.message || error);
            break;
          }
        }

        if (!mounted) {
          await Promise.all(
            pool.map((sound) => sound.unloadAsync().catch(() => {})),
          );
          return;
        }

        if (pool.length > 0) {
          sounds.current[name] = poolSize === 1 ? pool[0] : pool;
        }

        loaded += 1;
        setSoundLoadText(`音频加载中 ${loaded}/${entries.length}`);
      }

      CRITICAL_SOUND_NAMES.forEach((name) => {
        if (!SOUND_SOURCES[name]) {
          warnDev(`[ddz critical sound source missing] ${name}`);
        }
      });

      if (mounted) {
        setSoundReady(true);
        setSoundLoadText(
          failed.length ? `部分音频加载失败：${failed.length}` : "音频已就绪",
        );
        if (GAME_CONFIG.ENABLE_BG_MUSIC) {
          playSound("bg", { silentMissing: true });
        }
      }
    })();

    return () => {
      mounted = false;

      const voiceSound = currentVoiceSoundRef.current;
      currentVoiceSoundRef.current = null;
      voiceSound?.unloadAsync?.().catch(() => {});

      Object.values(sounds.current).forEach((entry) => {
        const pool = Array.isArray(entry) ? entry : [entry];
        pool.forEach((sound) => {
          sound?.unloadAsync?.().catch(() => {});
        });
      });

      sounds.current = {};
      soundPoolIndexRef.current = {};
    };
  }, [playSound]);

  const finishIfNeeded = useCallback(
    (actor) => {
      const g = ref.current;
      if (g.hands[actor].length > 0) return false;
      const playerIsLandlord = g.landlord === "player";
      const actorIsLandlord = actor === g.landlord;
      const win = actor === "player" || (!playerIsLandlord && !actorIsLandlord);
      g.over = true;
      g.result = win ? "win" : "lose";
      g.message = win ? "你赢了" : "你输了";

      // 结算不再切竖屏，保持当前横屏牌桌展示。
      lockLandscapeAsync();

      stopSound("bg");
      playSound(win ? "win" : "lose");
      if (!g.rewardGiven) {
        g.rewardGiven = true;
        addGameReward(REWARD).catch(() => {});
      }
      return true;
    },
    [playSound, stopSound],
  );

  const startWithLandlord = useCallback(
    (landlord) => {
      const g = ref.current;
      g.phase = "play";
      g.landlord = landlord;
      g.hands[landlord] = sortCards([...g.hands[landlord], ...g.pot]);
      g.turn = landlord;
      g.selected = new Set();
      g.last = null;
      g.lastActor = null;
      g.passCount = 0;
      g.table = [];
      g.playedBy = { player: [], left: [], right: [] };
      g.passTextBy = { player: "", left: "", right: "" };
      g.countdown = GAME_CONFIG.TURN_SECONDS;
      g.message = `${actorLabel(landlord, g)} 是地主，${actorLabel(landlord, g)} 先出牌`;
      commit();
    },
    [commit, playSound],
  );
  const bid = useCallback(
    (yes) => {
      const g = ref.current;
      if (g.phase !== "bid") return;

      if (yes) {
        playSound("rob_landlord");
        startWithLandlord("player");
      } else {
        playSound("no_rob_landlord");
        const l = chooseLandlord(g.hands);
        startWithLandlord(l === "player" ? "right" : l);
      }
    },
    [playSound, startWithLandlord],
  );
  const toggle = useCallback(
    (card) => {
      const g = ref.current;
      if (g.phase !== "play" || g.turn !== "player" || g.over) return;
      if (g.selected.has(card.id)) g.selected.delete(card.id);
      else g.selected.add(card.id);
      commit();
    },
    [commit],
  );

  const doPlay = useCallback(
    (actor, cards) => {
      const g = ref.current;
      const c = classify(cards);
      const target = g.lastActor === actor ? null : g.last;
      if (!canBeat(c, target)) {
        if (actor === "player") {
          g.message = "牌型不合法或压不过";
          playSound("alarm");
          commit();
        }
        return false;
      }
      g.hands[actor] = removeCards(g.hands[actor], cards);
      g.table = sortCards(cards);
      g.playedBy = { player: [], left: [], right: [], ...(g.playedBy || {}) };
      g.passTextBy = {
        player: "",
        left: "",
        right: "",
        ...(g.passTextBy || {}),
      };
      g.playedBy[actor] = sortCards(cards);
      g.passTextBy[actor] = "";
      g.last = c;
      g.lastActor = actor;
      g.passCount = 0;
      g.selected = new Set();
      g.history.unshift(`${actorLabel(actor, g)}：${comboName(c)}`);
      g.history = g.history.slice(0, 4);
      g.message = `${actorLabel(actor, g)} 出牌：${comboName(c)}`;
      playSound(soundForCombo(c));
      if (finishIfNeeded(actor)) {
        commit();
        return true;
      }
      g.turn = nextActor(actor);
      g.countdown = GAME_CONFIG.TURN_SECONDS;
      commit();
      return true;
    },
    [commit, finishIfNeeded, playSound],
  );
  const playSelected = useCallback(() => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== "player" || g.over) return;
    const cards = g.hands.player.filter((c) => g.selected.has(c.id));
    if (!cards.length) {
      g.message = "请先选择要出的牌";
      playSound("alarm");
      commit();
      return;
    }
    doPlay("player", cards);
  }, [commit, doPlay, playSound]);
  const pass = useCallback(() => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== "player" || g.over) return;
    if (!g.last || g.lastActor === "player") {
      g.message = "当前你最大，必须出牌";
      playSound("alarm");
      commit();
      return;
    }
    g.selected = new Set();
    g.playedBy = { player: [], left: [], right: [], ...(g.playedBy || {}) };
    g.passTextBy = { player: "", left: "", right: "", ...(g.passTextBy || {}) };
    g.playedBy.player = [];
    g.passTextBy.player = "不出";
    g.passCount += 1;
    g.history.unshift("你：不出");
    g.history = g.history.slice(0, 4);
    g.message = "你选择不出";
    playSound("discard");
    if (g.passCount >= 2) {
      g.last = null;
      g.lastActor = null;
      g.passCount = 0;
      g.table = [];
      g.playedBy = { player: [], left: [], right: [] };
      g.passTextBy = { player: "", left: "", right: "" };
      g.message = "新一轮，你先出牌";
    }
    g.turn = nextActor("player");
    g.countdown = GAME_CONFIG.TURN_SECONDS;
    commit();
  }, [commit, playSound]);

  const autoPlayerTimeoutAct = useCallback(() => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== "player" || g.over) return;

    // 有上家牌时，超时自动“不出”；自己最大/新一轮时，必须自动出一手。
    if (g.last && g.lastActor !== "player") {
      pass();
      return;
    }

    const best = findBestPlayByLevel(g.hands.player, null, g, "player", "rule");
    if (best) {
      doPlay("player", best.cards);
      return;
    }

    g.message = "没有可出的牌";
    commit();
  }, [commit, doPlay, pass]);
  const hint = useCallback(() => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== "player" || g.over) return;

    // 合并“重选”功能：已经选中任意牌时，再点一次“提示”即清空选择。
    if (g.selected.size > 0) {
      g.selected = new Set();
      g.hintSelectedOnce = false;
      g.message = "已重选";
      commit();
      return;
    }

    const target = g.lastActor === "player" ? null : g.last;
    const best = findBestPlayByLevel(
      g.hands.player,
      target,
      g,
      "player",
      "rule",
    );
    g.selected = new Set();
    if (!best) {
      g.message = "没有能压过的牌，可以不出";
      playSound("alarm");
    } else {
      best.cards.forEach((c) => g.selected.add(c.id));
      g.hintSelectedOnce = true;
      g.message = `已提示：${comboName(best.combo)}，再点提示可重选`;
    }
    commit();
  }, [commit, playSound]);

  const getHandIndexByHandX = useCallback((x) => {
    const g = ref.current;
    const hand = g.hands.player;

    if (!hand.length || !Number.isFinite(x)) return -1;

    const safeGap = Math.max(1, g._handGap || 1);
    const handWidthNow = Math.max(1, g._handWidth || safeGap * hand.length);
    const clampedX = Math.max(0, Math.min(handWidthNow - 1, x));

    /**
     * 用 floor 而不是 round。
     * round 会在两张牌中间提前跳到下一张，造成“划这里，旁边牌弹起来”。
     */
    return Math.max(
      0,
      Math.min(hand.length - 1, Math.floor(clampedX / safeGap)),
    );
  }, []);

  const applyHandIndexSelection = useCallback((index, mode = "add") => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== "player" || g.over) return null;

    const hand = g.hands.player;
    if (!hand.length || index < 0 || index >= hand.length) return null;

    const card = hand[index];
    if (!card) return null;

    if (mode === "toggle") {
      if (g.selected.has(card.id)) g.selected.delete(card.id);
      else g.selected.add(card.id);
    } else if (mode === "remove") {
      g.selected.delete(card.id);
    } else {
      g.selected.add(card.id);
    }

    return card;
  }, []);

  const selectCardByHandX = useCallback(
    (x, mode = "add") => {
      const index = getHandIndexByHandX(x);
      const card = applyHandIndexSelection(index, mode);
      if (card) commit();
    },
    [applyHandIndexSelection, commit, getHandIndexByHandX],
  );

  const updateHandMeasure = useCallback(() => {
    requestAnimationFrame(() => {
      handContainerRef.current?.measureInWindow?.((x, _y, w) => {
        handPageXRef.current = Number.isFinite(x) ? x : 0;
        ref.current._handWidth = w || ref.current._handWidth || 1;
      });
    });
  }, []);

  const getHandLocalXByPageX = useCallback(
    (pageX) => {
      const g = ref.current;
      const handWidthNow = Math.max(1, g._handWidth || handWidth || 1);
      const measuredX = handPageXRef.current || 0;
      const fallbackX = g._handPageXFallback || 0;

      let x = pageX - measuredX;

      /**
       * measureInWindow 是异步的。
       * 横屏刚进入 / 刚发完牌时，前几张牌经常因为 handPageXRef 还是旧值而算不到。
       * 如果 measuredX 算出来明显越界，就改用当前窗口宽度推导出的居中 fallback。
       */
      if (
        !Number.isFinite(x) ||
        x < -GAME_CONFIG.PLAYER_CARD_WIDTH ||
        x > handWidthNow + GAME_CONFIG.PLAYER_CARD_WIDTH
      ) {
        x = pageX - fallbackX;
      }

      return x;
    },
    [handWidth],
  );

  const getHandLocalXFromResponder = useCallback(
    (event, gesture, preferStart = false) => {
      const nativeEvent = event?.nativeEvent || {};

      /**
       * 这次修复的关键：
       * 手势从第一、第二张牌开始时，pageX 可能要等 responder grant 后才稳定；
       * locationX 是相对当前 hand 容器的本地坐标，最适合判断前几张牌。
       */
      if (
        Number.isFinite(nativeEvent.locationX) &&
        nativeEvent.locationX >= -GAME_CONFIG.PLAYER_CARD_WIDTH &&
        nativeEvent.locationX <=
          (ref.current._handWidth || handWidth || 1) +
            GAME_CONFIG.PLAYER_CARD_WIDTH
      ) {
        return nativeEvent.locationX;
      }

      const pageX =
        preferStart && Number.isFinite(gesture?.x0)
          ? gesture.x0
          : Number.isFinite(gesture?.moveX)
            ? gesture.moveX
            : Number.isFinite(nativeEvent.pageX)
              ? nativeEvent.pageX
              : Number.isFinite(gesture?.x0)
                ? gesture.x0
                : 0;

      return getHandLocalXByPageX(pageX);
    },
    [getHandLocalXByPageX, handWidth],
  );

  const getHandIndexByPageX = useCallback(
    (pageX) => getHandIndexByHandX(getHandLocalXByPageX(pageX)),
    [getHandIndexByHandX, getHandLocalXByPageX],
  );

  const aiAct = useCallback(
    (actor) => {
      const g = ref.current;
      if (
        g.phase !== "play" ||
        g.turn !== actor ||
        g.over ||
        actor === "player"
      )
        return;
      const target = g.lastActor === actor ? null : g.last;

      /**
       * AI 协作策略：
       * 两个人机同为农民时，不是一律“不出”。
       *
       * 只有队友上一手已经很大，例如 A/2/王/炸弹，或者队友快跑完时，
       * 当前 AI 才保护队友，不继续压牌。
       *
       * 如果队友只是普通小牌，当前 AI 仍然可以按权重策略继续出牌。
       */
      const teammatePlayed =
        target &&
        g.lastActor &&
        g.lastActor !== actor &&
        sameCamp(actor, g.lastActor, g.landlord);
      const teammateRemainCount = teammatePlayed
        ? (g.hands[g.lastActor]?.length ?? 99)
        : 99;

      if (
        teammatePlayed &&
        shouldProtectTeammatePlay(target, teammateRemainCount)
      ) {
        g.playedBy = { player: [], left: [], right: [], ...(g.playedBy || {}) };
        g.passTextBy = {
          player: "",
          left: "",
          right: "",
          ...(g.passTextBy || {}),
        };
        g.playedBy[actor] = [];
        g.passTextBy[actor] = "不出";
        g.passCount += 1;
        g.history.unshift(`${actorLabel(actor, g)}：不出`);
        g.history = g.history.slice(0, 4);
        g.message = `${actorLabel(actor, g)} 保护队友大牌，不出`;
        playSound("discard");

        if (g.passCount >= 2) {
          g.last = null;
          g.lastActor = null;
          g.passCount = 0;
          g.table = [];
          g.playedBy = { player: [], left: [], right: [] };
          g.passTextBy = { player: "", left: "", right: "" };
          g.message = `新一轮，${actorLabel(nextActor(actor), g)} 出牌`;
        }

        g.turn = nextActor(actor);
        g.countdown = GAME_CONFIG.TURN_SECONDS;
        commit();
        return;
      }

      const best = findBestPlayByLevel(
        g.hands[actor],
        target,
        g,
        actor,
        aiLevels[actor] || "rule",
      );
      if (!best) {
        g.playedBy = { player: [], left: [], right: [], ...(g.playedBy || {}) };
        g.passTextBy = {
          player: "",
          left: "",
          right: "",
          ...(g.passTextBy || {}),
        };
        g.playedBy[actor] = [];
        g.passTextBy[actor] = "不出";
        g.passCount += 1;
        g.history.unshift(`${actorLabel(actor, g)}：不出`);
        g.history = g.history.slice(0, 4);
        g.message = `${actorLabel(actor, g)} 不出`;
        playSound("discard");
        if (g.passCount >= 2) {
          g.last = null;
          g.lastActor = null;
          g.passCount = 0;
          g.table = [];
          g.playedBy = { player: [], left: [], right: [] };
          g.passTextBy = { player: "", left: "", right: "" };
          g.message = `新一轮，${actorLabel(nextActor(actor), g)} 出牌`;
        }
        g.turn = nextActor(actor);
        g.countdown = GAME_CONFIG.TURN_SECONDS;
        commit();
        return;
      }
      doPlay(actor, best.cards);
    },
    [aiLevels, commit, doPlay, playSound],
  );

  useEffect(() => {
    if (!game.over) return undefined;

    lockLandscapeAsync();

    return undefined;
  }, [game.over]);

  useEffect(() => {
    if (game.phase !== "dealing" || game.over) return undefined;

    const id = setInterval(() => {
      const g = ref.current;
      if (g.phase !== "dealing" || g.over) return;

      if (g.dealIndex >= 51) {
        g.hands.player = sortCards(g.hands.player);
        g.hands.left = sortCards(g.hands.left);
        g.hands.right = sortCards(g.hands.right);
        g.pot = [...(g.pendingPot || [])];
        g.dealingCard = null;
        g.phase = "bid";
        g.countdown = GAME_CONFIG.TURN_SECONDS;
        g.message = "请选择是否抢地主";
        stopSound("deal");
        commit();
        return;
      }

      const order = ["player", "left", "right"];
      const actor = order[g.dealIndex % 3];
      const cardIndex = Math.floor(g.dealIndex / 3);
      const card = g.pendingHands?.[actor]?.[cardIndex];

      if (card) {
        g.hands[actor] = [...g.hands[actor], card];
        g.dealingCard = { actor, card };

        const now = Date.now();
        const shouldPlayDealSound =
          g.dealIndex % GAME_CONFIG.DEAL_SOUND_EVERY_N_CARDS === 0 &&
          now - lastDealSoundAtRef.current >=
            GAME_CONFIG.DEAL_SOUND_MIN_INTERVAL_MS;

        if (shouldPlayDealSound) {
          lastDealSoundAtRef.current = now;
          playSound("deal", { silentMissing: true });
        }
      }

      g.dealIndex += 1;
      commit();
    }, GAME_CONFIG.DEAL_INTERVAL_MS);

    return () => clearInterval(id);
  }, [commit, game.over, game.phase, playSound, stopSound]);

  useEffect(() => {
    if (game.phase === "play" && game.turn !== "player" && !game.over) {
      const id = setTimeout(() => aiAct(game.turn), GAME_CONFIG.AI_DELAY);
      return () => clearTimeout(id);
    }
  }, [aiAct, game.over, game.phase, game.turn]);

  useEffect(() => {
    if (game.over) return undefined;

    const waitingForPlayerBid = game.phase === "bid";
    const waitingForPlayerPlay =
      game.phase === "play" && game.turn === "player";
    if (!waitingForPlayerBid && !waitingForPlayerPlay) return undefined;

    const id = setInterval(() => {
      const g = ref.current;
      const stillWaitingForBid = g.phase === "bid" && !g.over;
      const stillWaitingForPlayer =
        g.phase === "play" && g.turn === "player" && !g.over;
      if (!stillWaitingForBid && !stillWaitingForPlayer) return;

      g.countdown = Math.max(0, (g.countdown ?? GAME_CONFIG.TURN_SECONDS) - 1);

      if (g.countdown <= 0) {
        if (stillWaitingForBid) {
          bid(false);
        } else {
          autoPlayerTimeoutAct();
        }
        return;
      }

      commit();
    }, 1000);

    return () => clearInterval(id);
  }, [autoPlayerTimeoutAct, bid, commit, game.over, game.phase, game.turn]);

  const hand = game.hands.player;
  const cardWidth = isCompactLandscape
    ? GAME_CONFIG.PLAYER_CARD_WIDTH_SMALL
    : GAME_CONFIG.PLAYER_CARD_WIDTH;
  const handMaxWidth = Math.max(
    isCompactLandscape ? 300 : 330,
    width - (isTabletLayout ? 36 : 12),
  );
  const gap = Math.min(
    cardWidth * 0.46,
    handMaxWidth / Math.max(1, hand.length),
  );
  const handWidth = gap * (hand.length - 1) + cardWidth;
  const handPageXFallback = Math.max(0, (width - handWidth) / 2);

  ref.current._handGap = gap;
  ref.current._handWidth = handWidth;
  ref.current._handCardWidth = cardWidth;
  ref.current._handPageXFallback = handPageXFallback;

  const handPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => {
          const g = ref.current;
          return g.phase === "play" && g.turn === "player" && !g.over;
        },
        onStartShouldSetPanResponderCapture: () => {
          const g = ref.current;
          return g.phase === "play" && g.turn === "player" && !g.over;
        },
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,

        onPanResponderGrant: (event, gesture) => {
          updateHandMeasure();

          const x = getHandLocalXFromResponder(event, gesture, true);
          const index = getHandIndexByHandX(x);
          const startCard = ref.current.hands.player[index];

          const mode =
            startCard && ref.current.selected.has(startCard.id)
              ? "remove"
              : "add";

          handDragRef.current = {
            active: true,
            seen: new Set(),
            mode,
            lastIndex: index,
          };

          if (startCard) {
            handDragRef.current.seen.add(startCard.id);
            applyHandIndexSelection(index, mode);
            commit();
          }
        },

        onPanResponderMove: (event, gesture) => {
          const x = getHandLocalXFromResponder(event, gesture, false);
          const index = getHandIndexByHandX(x);
          const handCards = ref.current.hands.player;

          if (index < 0 || !handCards.length) return;

          const drag = handDragRef.current;
          const lastIndex = Number.isInteger(drag.lastIndex)
            ? drag.lastIndex
            : index;
          const from = Math.max(0, Math.min(lastIndex, index));
          const to = Math.min(handCards.length - 1, Math.max(lastIndex, index));

          let changed = false;

          /**
           * 从第一、第二张牌开始滑时，必须补齐 start -> current 的整段。
           * 这样手指一开始经过的前几张牌不会再漏选。
           */
          for (let i = from; i <= to; i += 1) {
            const card = handCards[i];
            if (!card || drag.seen.has(card.id)) continue;

            drag.seen.add(card.id);
            if (applyHandIndexSelection(i, drag.mode || "add")) {
              changed = true;
            }
          }

          drag.lastIndex = index;

          if (changed) commit();
        },

        onPanResponderRelease: () => {
          handDragRef.current = {
            active: false,
            seen: new Set(),
            lastIndex: -1,
          };
        },
        onPanResponderTerminate: () => {
          handDragRef.current = {
            active: false,
            seen: new Set(),
            lastIndex: -1,
          };
        },
      }),
    [
      applyHandIndexSelection,
      commit,
      getHandIndexByHandX,
      getHandLocalXFromResponder,
      updateHandMeasure,
    ],
  );

  const playerCanOperate =
    game.phase === "play" && game.turn === "player" && !game.over;
  const playerBestPlayable = useMemo(() => {
    if (!playerCanOperate) return null;

    const playTarget = game.lastActor === "player" ? null : game.last;
    return findBestPlayByLevel(
      game.hands.player,
      playTarget,
      game,
      "player",
      "rule",
    );
  }, [game, playerCanOperate]);

  const playerHasPlayable = !!playerBestPlayable;
  const selectedCards = useMemo(
    () => game.hands.player.filter((card) => game.selected.has(card.id)),
    [game.hands.player, game.selected],
  );
  const selectedCombo = useMemo(() => classify(selectedCards), [selectedCards]);
  const selectedCanPlay = useMemo(() => {
    if (!playerCanOperate || selectedCards.length === 0) return false;

    const playTarget = game.lastActor === "player" ? null : game.last;
    return canBeat(selectedCombo, playTarget);
  }, [
    game.last,
    game.lastActor,
    playerCanOperate,
    selectedCards.length,
    selectedCombo,
  ]);

  const canPass =
    game.phase === "play" &&
    game.turn === "player" &&
    game.last &&
    game.lastActor !== "player";

  useEffect(() => {
    if (!playerCanOperate || playerHasPlayable) return;

    const g = ref.current;
    if (g.selected.size > 0) {
      g.selected = new Set();
      commit();
    }
  }, [commit, playerCanOperate, playerHasPlayable]);

  return (
    <SafeAreaView style={styles.container} edges={game.over ? ["bottom"] : []}>
      <StatusBar hidden={!game.over} />

      <ImageBackground
        source={tableBgImg}
        style={styles.table}
        resizeMode="cover"
      >
        {game.phase !== "ready" ? (
          <>
            <View style={styles.topPotArea}>
              <View style={styles.topPotCards}>
                {game.phase === "play"
                  ? game.pot.map((c) => <Card key={c.id} card={c} small />)
                  : [0, 1, 2].map((i) => <CardBack key={i} small />)}
              </View>
            </View>

            <View
              style={[
                styles.leftSeat,
                isCompactLandscape && styles.leftSeatCompact,
              ]}
            >
              <PlayerBadge
                name={game.names?.left || PLAYER_NAME.left}
                actor="left"
                landlord={game.landlord}
                portrait={portraitForActor("left", game.landlord)}
                count={game.hands.left.length}
                turn={game.turn === "left"}
                style={styles.sidePlayerBadge}
              />
              {game.over ? (
                <SideResultCards cards={game.hands.left} side="left" />
              ) : (
                <VerticalBackCards count={game.hands.left.length} side="left" />
              )}
            </View>

            <View
              style={[
                styles.rightSeat,
                isCompactLandscape && styles.rightSeatCompact,
              ]}
            >
              <PlayerBadge
                name={game.names?.right || PLAYER_NAME.right}
                actor="right"
                landlord={game.landlord}
                portrait={portraitForActor("right", game.landlord)}
                count={game.hands.right.length}
                turn={game.turn === "right"}
                style={[styles.sidePlayerBadge, styles.sidePlayerBadgeRight]}
              />
              {game.over ? (
                <SideResultCards cards={game.hands.right} side="right" />
              ) : (
                <VerticalBackCards
                  count={game.hands.right.length}
                  side="right"
                />
              )}
            </View>

            <PlayedCards
              style={[
                styles.leftPlayedZone,
                isCompactLandscape && styles.leftPlayedZoneCompact,
              ]}
              cards={game.playedBy?.left || []}
              passText={game.passTextBy?.left}
              align="left"
            />
            <PlayedCards
              style={[
                styles.rightPlayedZone,
                isCompactLandscape && styles.rightPlayedZoneCompact,
              ]}
              cards={game.playedBy?.right || []}
              passText={game.passTextBy?.right}
              align="right"
            />
            <PlayedCards
              style={[
                styles.playerPlayedZone,
                isCompactLandscape && styles.playerPlayedZoneCompact,
              ]}
              cards={game.playedBy?.player || []}
              passText={game.passTextBy?.player}
              align="center"
            />
            <View
              style={[
                styles.selfArea,
                isCompactLandscape && styles.selfAreaCompact,
              ]}
            >
              <PlayerBadge
                name={game.names?.player || "你"}
                actor="player"
                landlord={game.landlord}
                portrait={portraitForActor("player", game.landlord)}
                count={game.hands.player.length}
                turn={game.turn === "player"}
                self
              />
            </View>

            <View
              ref={handContainerRef}
              onLayout={updateHandMeasure}
              style={[
                styles.hand,
                isCompactLandscape && styles.handCompact,
                { width: handWidth },
              ]}
              {...handPanResponder.panHandlers}
            >
              {hand.map((card, i) => {
                const selected = game.selected.has(card.id);
                return (
                  <View
                    key={card.id}
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: i * gap,
                      bottom: selected ? 10 : 0,
                      /**
                       * 选中的牌不再额外提高 zIndex。
                       * 原来的 +80 会让弹起的牌压住下面/旁边的牌。
                       */
                      zIndex: i,
                    }}
                  >
                    <Card card={card} width={cardWidth} />
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        {game.phase === "ready" ? (
          <CenterStartButton
            onPress={startDeal}
            disabled={!soundReady}
            loadingText={soundLoadText}
          />
        ) : game.phase === "dealing" ? (
          <DealingOverlay dealIndex={game.dealIndex || 0} />
        ) : game.phase === "bid" ? (
          <BidControls
            countdown={game.countdown ?? GAME_CONFIG.TURN_SECONDS}
            onNo={() => bid(false)}
            onYes={() => bid(true)}
            compact={isCompactLandscape}
          />
        ) : (
          <PlayControls
            countdown={game.countdown ?? GAME_CONFIG.TURN_SECONDS}
            onHint={hint}
            onPlay={playSelected}
            onPass={pass}
            hintDisabled={!playerCanOperate || !playerHasPlayable}
            playDisabled={!selectedCanPlay}
            passDisabled={!canPass || game.over}
            compact={isCompactLandscape}
          />
        )}

        <DdzResultOverlay
          visible={game.over}
          game={game}
          reward={game.rewardGiven ? REWARD : null}
          onRestart={restart}
          onBack={() => {
            unlockOrientationAsync();
            router.back();
          }}
        />
      </ImageBackground>
    </SafeAreaView>
  );
}
const ACTION_BUTTON_IMAGE_BY_TEXT = {
  提示: btnTipImg,
  出牌: btnPlayImg,
  不出: btnNoCallImg,
};

const ACTION_BUTTON_NEEDS_LABEL = {};

function CenterStartButton({ onPress, disabled, loadingText }) {
  return (
    <Pressable
      style={[styles.centerStartButton, disabled && { opacity: 0.65 }]}
      onPress={disabled ? undefined : onPress}
    >
      <Image
        source={btnQuickStartImg}
        style={styles.centerStartImage}
        resizeMode="contain"
      />
      {disabled ? (
        <Text style={styles.soundLoadingText}>{loadingText}</Text>
      ) : null}
    </Pressable>
  );
}

function DealingOverlay({ dealIndex }) {
  return (
    <View style={styles.dealingOverlay} pointerEvents="none">
      <View style={styles.dealingFlyingCard}>
        <CardBack small />
      </View>
      <Text style={styles.dealingText}>
        发牌中 {Math.min(51, dealIndex)}/51
      </Text>
    </View>
  );
}

function Clock({ count, small }) {
  return (
    <View style={[styles.clock, small && styles.clockSmall]}>
      <Image source={clockImg} style={styles.clockImage} resizeMode="contain" />
      <Text style={[styles.clockText, small && styles.clockTextSmall]}>
        {count}
      </Text>
    </View>
  );
}

function BidControls({ countdown, onNo, onYes, compact }) {
  return (
    <View style={[styles.bidControls, compact && styles.bidControlsCompact]}>
      <Pressable style={styles.bidAssetButton} onPress={onNo}>
        <Image
          source={btnNoRobImg}
          style={styles.bidAssetImage}
          resizeMode="contain"
        />
      </Pressable>

      <Clock count={countdown} />

      <Pressable style={styles.bidAssetButton} onPress={onYes}>
        <Image
          source={btnRobImg}
          style={styles.bidAssetImage}
          resizeMode="contain"
        />
      </Pressable>
    </View>
  );
}

function PlayControls({
  countdown,
  onHint,
  onPlay,
  onPass,
  hintDisabled,
  playDisabled,
  passDisabled,
  compact,
}) {
  return (
    <View style={[styles.playControls, compact && styles.playControlsCompact]}>
      <Action text="提示" onPress={onHint} disabled={hintDisabled} />
      <Action text="不出" onPress={onPass} disabled={passDisabled} />
      <Clock count={countdown} />
      <Action text="出牌" onPress={onPlay} disabled={playDisabled} />
    </View>
  );
}

function PlayedCards({ cards = [], passText, align = "center", style }) {
  if (passText) {
    return (
      <View style={[styles.playedZone, style]}>
        <Text style={styles.passText}>{passText}</Text>
      </View>
    );
  }

  if (!cards.length)
    return <View pointerEvents="none" style={[styles.playedZone, style]} />;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.playedZone,
        align === "left" && styles.playedLeft,
        align === "right" && styles.playedRight,
        align === "center" && styles.playedCenter,
        style,
      ]}
    >
      {cards.map((card) => (
        <Card key={card.id} card={card} small />
      ))}
    </View>
  );
}

function ResultHandRow({ title, cards }) {
  const shownCards = cards || [];

  return (
    <View style={styles.resultHandRow}>
      <Text style={styles.resultHandTitle}>
        {title}：{shownCards.length} 张
      </Text>
      <View style={styles.resultHandCards}>
        {shownCards.length ? (
          shownCards.map((card) => <Card key={card.id} card={card} small />)
        ) : (
          <Text style={styles.resultNoCards}>已出完</Text>
        )}
      </View>
    </View>
  );
}

function RewardItem({ type, value }) {
  const isCoin = type === "coin";

  return (
    <View style={styles.resultRewardItem}>
      <View
        style={[
          styles.resultRewardIcon,
          isCoin ? styles.resultCoinIcon : styles.resultExpIcon,
        ]}
      >
        <Text style={styles.resultRewardIconText}>{isCoin ? "金" : "经"}</Text>
      </View>
      <Text style={styles.resultRewardText}>+{value ?? 0}</Text>
    </View>
  );
}

function SideResultCards({ cards = [], side }) {
  const sortedCards = sortCards(cards || []);

  return (
    <View
      style={[
        styles.sideResultCards,
        side === "right" && styles.sideResultCardsRight,
      ]}
      pointerEvents="none"
    >
      {sortedCards.length ? (
        sortedCards.map((card) => <Card key={card.id} card={card} small />)
      ) : (
        <Text style={styles.sideResultNoCards}>已出完</Text>
      )}
    </View>
  );
}

function DdzResultOverlay({ visible, game, reward, onRestart, onBack }) {
  if (!visible) return null;

  const isWin = game.result === "win";

  return (
    <View style={styles.resultBackdrop} pointerEvents="auto">
      <View style={styles.resultPanel}>
        <Text
          style={[
            styles.resultTitle,
            isWin ? styles.resultWin : styles.resultLose,
          ]}
        >
          {isWin ? "你赢了" : "你输了"}
        </Text>

        <View style={styles.resultActions}>
          <Pressable
            style={[styles.resultButton, styles.resultPrimaryButton]}
            onPress={onRestart}
          >
            <Text style={styles.resultPrimaryText}>再来一局</Text>
          </Pressable>

          <Pressable
            style={[styles.resultButton, styles.resultSecondaryButton]}
            onPress={onBack}
          >
            <Text style={styles.resultSecondaryText}>退出游戏</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function VerticalBackCards({ count, side }) {
  const shown = Math.min(count, 17);
  return (
    <View
      style={[
        styles.verticalBackCards,
        side === "right" && styles.verticalBackCardsRight,
        { top: getAiBackStackTop(count) },
      ]}
    >
      {Array.from({ length: shown }).map((_, index) => (
        <View
          key={index}
          style={[styles.verticalBackCard, { top: index * AI_BACK_CARD_STEP }]}
        >
          <CardBack small />
        </View>
      ))}
    </View>
  );
}

function PlayerBadge({
  name,
  actor,
  landlord,
  portrait,
  count,
  turn,
  self,
  aiLevel,
  style,
}) {
  const isLandlord = landlord === actor;

  return (
    <View
      style={[
        styles.playerBadge,
        turn && styles.playerBadgeTurn,
        self && styles.playerBadgeSelf,
        style,
      ]}
    >
      <View style={styles.avatarWrap}>
        <Image
          source={roomAvatarFrameImg}
          style={styles.avatarFrame}
          resizeMode="contain"
        />
        <Image source={portrait} style={styles.avatar} resizeMode="cover" />
        {isLandlord ? (
          <Image
            source={landlordImg}
            style={styles.landlordIcon}
            resizeMode="contain"
          />
        ) : null}
      </View>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.count}>剩 {count}</Text>
    </View>
  );
}

function CardSprite({ frameName, width, small }) {
  const frame = CARD_FRAME[frameName] || CARD_FRAME[CARD_BACK_FRAME];
  const w = width || (small ? 38 : GAME_CONFIG.PLAYER_CARD_WIDTH);
  const scale = w / frame.w;
  const h = frame.h * scale;

  return (
    <View
      style={[
        styles.cardAtlasFrame,
        { width: w, height: h, borderRadius: small ? 4 : 7 },
      ]}
    >
      <Image
        source={cardAtlasImg}
        style={{
          position: "absolute",
          left: -frame.x * scale,
          top: -frame.y * scale,
          width: CARD_ATLAS_SIZE.w * scale,
          height: CARD_ATLAS_SIZE.h * scale,
        }}
        resizeMode="stretch"
      />
    </View>
  );
}

function Card({ card, small, width }) {
  const frameName = CARD_FRAME_BY_ID[card.id] || CARD_BACK_FRAME;
  const w = small ? 38 : width || GAME_CONFIG.PLAYER_CARD_WIDTH;

  return <CardSprite frameName={frameName} width={w} small={small} />;
}

function CardBack({ small }) {
  return (
    <CardSprite
      frameName={CARD_BACK_FRAME}
      width={small ? 38 : 52}
      small={small}
    />
  );
}

function Action({ text, onPress, disabled }) {
  const source = ACTION_BUTTON_IMAGE_BY_TEXT[text] || btnPlayImg;
  const showLabel = ACTION_BUTTON_NEEDS_LABEL[text];

  return (
    <Pressable
      style={({ pressed }) => [
        styles.action,
        pressed && !disabled && styles.actionPressed,
        disabled && styles.actionDisabled,
      ]}
      onPress={disabled ? undefined : onPress}
    >
      <Image source={source} style={styles.actionBg} resizeMode="contain" />
      {showLabel ? (
        <Text
          style={[styles.actionText, disabled && styles.actionTextDisabled]}
        >
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#143923" },
  opponents: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  aiBacks: { height: 28, marginTop: 4, position: "relative" },
  aiBackCard: {
    position: "absolute",
    top: 0,
    width: 20,
    height: 28,
    borderRadius: 3,
    backgroundColor: "#8b1f16",
    borderWidth: 1,
    borderColor: "#ffe09b",
    alignItems: "center",
    justifyContent: "center",
  },
  aiBackText: { color: "#ffe09b", fontSize: 10, fontWeight: "900" },
  potArea: { alignItems: "center", paddingTop: 2 },
  potTitle: { color: "#ffe09b", fontWeight: "900", marginBottom: 3 },
  potCards: { flexDirection: "row", gap: 3 },
  centerPile: {
    position: "absolute",
    left: 14,
    right: 14,
    top: 142,
    height: 210,
    alignItems: "center",
  },
  tableCards: {
    minHeight: 62,
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  history: { marginTop: 10, minHeight: 62, alignItems: "center" },
  historyText: {
    color: "rgba(255,255,255,0.84)",
    fontSize: 12,
    fontWeight: "700",
    marginVertical: 1,
  },
  actionPressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
  cardSvgFrame: {
    overflow: "hidden",
    borderRadius: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  cardSvgFrameSmall: { borderRadius: 4 },
  card: {
    borderRadius: 7,
    backgroundColor: "#fff8ea",
    borderWidth: 1,
    borderColor: "#6d3e1f",
    padding: 4,
  },
  cardSmall: { width: 36, height: 54 },
  cardText: { fontSize: 18, color: "#111", fontWeight: "900" },
  cardTextSmall: { fontSize: 12 },
  suit: { position: "absolute", right: 4, bottom: 2, color: "#111" },
  red: { color: "#c92828" },
  cardBack: {
    width: 36,
    height: 54,
    borderRadius: 5,
    backgroundColor: "#8b1f16",
    borderWidth: 1,
    borderColor: "#ffe09b",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBackText: { color: "#ffe09b", fontSize: 22, fontWeight: "900" },
  cardAtlasFrame: {
    overflow: "hidden",
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  // 牌桌布局：按 tinyshu 参考图重新排位
  table: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  roomInfo: {
    position: "absolute",
    left: 20,
    top: 16,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
  },
  roomInfoText: {
    color: "#d7c51d",
    fontSize: 16,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowRadius: 2,
  },
  topPotArea: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 4,
    alignItems: "center",
    zIndex: 18,
  },
  topPotCards: {
    flexDirection: "row",
    gap: 2,
  },
  leftSeat: {
    position: "absolute",
    left: 22,
    top: 60,
    width: 150,
    height: 410,
    zIndex: 12,
  },
  rightSeat: {
    position: "absolute",
    right: 22,
    top: 60,
    width: 150,
    height: 410,
    zIndex: 12,
    alignItems: "flex-end",
  },
  playerBadge: {
    width: 86,
    alignItems: "center",
    paddingVertical: 2,
    backgroundColor: "transparent",
    borderWidth: 0,
  },
  playerBadgeTurn: {
    backgroundColor: "rgba(120,64,16,0.18)",
    borderRadius: 8,
  },
  playerBadgeSelf: {
    position: "absolute",
    left: 0,
    bottom: 0,
  },
  sidePlayerBadge: {
    position: "absolute",
    left: 0,
    top: AI_BADGE_TOP,
    zIndex: 18,
  },
  sidePlayerBadgeRight: {
    left: undefined,
    right: 0,
  },
  avatarWrap: {
    width: 68,
    height: 68,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFrame: {
    position: "absolute",
    width: 72,
    height: 72,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 3,
  },
  landlordIcon: {
    position: "absolute",
    right: -5,
    bottom: -2.5,
    width: 40,
    height: 34,
  },
  name: {
    color: "#ffe17a",
    fontWeight: "900",
    marginTop: 2,
    fontSize: 16,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 2,
  },
  count: {
    color: "#7ff7ff",
    fontSize: 13,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 2,
  },
  farmerTag: {
    display: "none",
  },
  landlordTag: {
    marginTop: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 7,
    overflow: "hidden",
    backgroundColor: "#d13620",
    color: "#fff",
    fontSize: 10,
    fontWeight: "900",
  },
  aiLevelTag: {
    marginTop: 1,
    color: "#ffe09b",
    fontSize: 10,
    fontWeight: "900",
  },
  turnTag: {
    marginTop: 1,
    color: "#fff38a",
    fontSize: 10,
    fontWeight: "900",
  },
  verticalBackCards: {
    position: "absolute",
    left: 92,
    top: 0,
    width: 52,
    height: 250,
    zIndex: 10,
  },
  verticalBackCardsRight: {
    left: undefined,
    right: 78,
  },
  verticalBackCard: {
    position: "absolute",
    left: 0,
    width: 44,
    height: 60,
  },
  centerInfo: {
    position: "absolute",
    left: 170,
    right: 170,
    top: 105,
    minHeight: 54,
    alignItems: "center",
    zIndex: 7,
  },
  message: {
    color: "#ffe09b",
    fontSize: 16,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowRadius: 2,
  },
  targetText: {
    color: "rgba(255,255,255,0.86)",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },
  playedZone: {
    position: "absolute",
    minHeight: 62,
    zIndex: 14,
  },
  playedLeft: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  playedRight: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  playedCenter: {
    flexDirection: "row",
    justifyContent: "center",
  },
  leftPlayedZone: {
    left: 285,
    top: 215,
    width: 240,
  },
  rightPlayedZone: {
    right: 285,
    top: 215,
    width: 240,
  },
  playerPlayedZone: {
    left: 0,
    right: 0,
    bottom: 225,
    alignItems: "center",
  },
  passText: {
    color: "#fff38a",
    fontSize: 18,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowRadius: 2,
  },
  selfArea: {
    position: "absolute",
    left: 20,
    bottom: 6,
    width: 90,
    height: 100,
    zIndex: 18,
  },
  hand: {
    position: "absolute",
    alignSelf: "center",
    bottom: 22,
    height: 156,
    zIndex: 25,
  },
  buttons: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 10,
    flexDirection: "row",
    gap: 8,
    zIndex: 40,
  },
  bidControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 132,
    height: 66,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 34,
    zIndex: 45,
  },
  bidControlsCompact: {
    bottom: 100,
    height: 58,
    gap: 18,
  },
  playControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 132,
    height: 66,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 14,
    zIndex: 45,
  },
  playControlsCompact: {
    bottom: 100,
    height: 58,
    gap: 8,
  },
  bidAssetButton: {
    width: 96,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  bidAssetImage: {
    width: "100%",
    height: "100%",
  },
  clock: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 46,
  },
  clockSmall: {
    width: 54,
    height: 54,
  },
  clockImage: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  clockText: {
    color: "#3a2a19",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 5,
  },
  clockTextSmall: {
    fontSize: 18,
    marginTop: 4,
  },
  bottomClock: {
    position: "absolute",
    left: 64,
    bottom: 16,
    zIndex: 42,
  },
  leftSeatCompact: {
    top: 28,
    left: 10,
  },
  rightSeatCompact: {
    top: 28,
    right: 10,
  },
  centerInfoCompact: {
    top: 66,
    left: 128,
    right: 128,
  },
  leftPlayedZoneCompact: {
    left: 205,
    top: 88,
    width: 210,
  },
  rightPlayedZoneCompact: {
    right: 205,
    top: 88,
    width: 210,
  },
  playerPlayedZoneCompact: {
    bottom: 165,
  },
  selfAreaCompact: {
    left: 10,
    bottom: 0,
  },
  handCompact: {
    bottom: 6,
    height: 124,
  },
  buttonsCompact: {
    bottom: 4,
    left: 10,
    right: 10,
  },
  bottomClockCompact: {
    left: 50,
    bottom: 7,
  },
  action: {
    width: 92,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBg: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  actionText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 18,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 2,
  },
  actionDisabled: {
    opacity: 0.45,
  },
  actionTextDisabled: {
    color: "rgba(255,255,255,0.75)",
  },

  centerStartButton: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 220,
    height: 92,
    marginLeft: -110,
    marginTop: -46,
    zIndex: 55,
    alignItems: "center",
    justifyContent: "center",
  },
  centerStartImage: {
    width: "100%",
    height: "100%",
  },
  dealingOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 132,
    alignItems: "center",
    zIndex: 54,
  },
  dealingFlyingCard: {
    width: 42,
    height: 60,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.95,
  },
  dealingText: {
    marginTop: 8,
    color: "#ffe09b",
    fontSize: 16,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 2,
  },
  soundLoadingText: {
    position: "absolute",
    top: 86,
    alignSelf: "center",
    color: "#fff",
    fontSize: 13,
    fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowRadius: 3,
  },

  resultBackdrop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 200,
    backgroundColor: "rgba(0,0,0,0.08)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  resultPanel: {
    width: 260,
    height: 260,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 20,
    backgroundColor: "rgba(48, 24, 10, 0.72)",
    borderWidth: 2,
    borderColor: "rgba(246,199,109,0.82)",
    alignItems: "center",
    justifyContent: "center",
  },
  resultTitle: {
    fontSize: 34,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 4,
  },
  resultWin: {
    color: "#ffe66d",
  },
  resultLose: {
    color: "#d7f0ff",
  },
  resultRewardBox: {
    marginTop: 12,
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: "rgba(255, 224, 145, 0.12)",
  },
  resultRewardItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  resultRewardIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  resultCoinIcon: {
    backgroundColor: "#ffd24a",
    borderColor: "#fff2a8",
  },
  resultExpIcon: {
    backgroundColor: "#62d7ff",
    borderColor: "#c8f6ff",
  },
  resultRewardIconText: {
    color: "#4a2b00",
    fontSize: 13,
    fontWeight: "900",
  },
  resultRewardText: {
    color: "#ffe66d",
    fontSize: 17,
    fontWeight: "900",
  },
  resultActions: {
    width: "100%",
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  resultButton: {
    minWidth: 96,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  resultPrimaryButton: {
    backgroundColor: "#f3b03d",
  },
  resultSecondaryButton: {
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  resultPrimaryText: {
    color: "#3a2108",
    fontSize: 15,
    fontWeight: "900",
  },
  resultSecondaryText: {
    color: "#fff6d0",
    fontSize: 15,
    fontWeight: "900",
  },
  sideResultCards: {
    position: "absolute",
    left: 92,
    top: 46,
    width: 260,
    minHeight: 120,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 3,
    alignItems: "center",
    zIndex: 30,
  },
  sideResultCardsRight: {
    left: undefined,
    right: 92,
    justifyContent: "flex-end",
  },
  sideResultNoCards: {
    color: "#fff6d0",
    fontSize: 14,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 3,
  },
});
