import { Dimensions } from "react-native";

export const { width, height } = Dimensions.get("window");

export const BALL_SIZE = 36;
export const BALL_MARGIN = 1;
export const ROW_COUNT = 10;
export const COL_COUNT = 7;
export const INITIAL_FILLED_ROWS = 5;
export const GRID_ITEM = BALL_SIZE + BALL_MARGIN * 2;
export const GRID_HEX_WIDTH = COL_COUNT * GRID_ITEM + GRID_ITEM / 2;
export const GRID_LEFT = (width - GRID_HEX_WIDTH) / 2;
export const GAME_TOP = 60;
export const GRID_BOTTOM = GAME_TOP + ROW_COUNT * GRID_ITEM;
export const TOP_BOUNDARY_Y = GAME_TOP + BALL_MARGIN + BALL_SIZE / 2;
export const WARNING_LINE_Y = GRID_BOTTOM;
export const CANNON_Y = Math.min(
  height - 150,
  Math.max(GRID_BOTTOM + 60, height - 170),
);
export const CANNON_X = width / 2;
export const SHOTS_BEFORE_DESCENT = 10;
export const SHOT_SPEED = 9;
export const COLLISION_DISTANCE = BALL_SIZE * 0.95;
export const TRAIL_POINT_LIMIT = 6;
export const AIM_THROTTLE_MS = 25;

export const BUBBLE_TYPES = [
  {
    source: require("../../../assets/balls/ball_red.png"),
    emoji: "🔴",
    color: "#ff6b6b",
  },
  {
    source: require("../../../assets/balls/ball_blue.png"),
    emoji: "🔵",
    color: "#4d96ff",
  },
  {
    source: require("../../../assets/balls/ball_green.png"),
    emoji: "🟢",
    color: "#51cf66",
  },
  {
    source: require("../../../assets/balls/ball_yellow.png"),
    emoji: "🟡",
    color: "#ffd43b",
  },
  {
    source: require("../../../assets/balls/ball_purple.png"),
    emoji: "🟣",
    color: "#9b5de5",
  },
];

export const COLOR_COUNT = BUBBLE_TYPES.length;

export const SOUND_BGM = require("../../../assets/audio/bgm.mp3");
export const SOUND_POP = require("../../../assets/audio/pop.mp3");

export const GAME_STATE = {
  PLAYING: "playing",
  OVER: "over",
  WIN: "win",
};
