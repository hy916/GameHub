export const GAME_MODES = {
  BASIC: "basic",
  CHANCE: "chance",
};

export const MODE_META = {
  [GAME_MODES.BASIC]: {
    title: "基础关卡",
    subtitle: "可解关卡，百分百存在通关解法",
  },
  [GAME_MODES.CHANCE]: {
    title: "概率关卡",
    subtitle: "30% 概率加入孤牌，可能无法通关",
  },
};

const palette = [
  ["#2F72FF", "#7DD3FC"],
  ["#7C3AED", "#C084FC"],
  ["#0F766E", "#5EEAD4"],
  ["#334155", "#CBD5E1"],
  ["#B45309", "#FDE68A"],
  ["#C2410C", "#FDBA74"],
  ["#0369A1", "#67E8F9"],
  ["#854D0E", "#FACC15"],
  ["#581C87", "#E879F9"],
  ["#1D4ED8", "#93C5FD"],
  ["#BE123C", "#FDA4AF"],
  ["#166534", "#86EFAC"],
];

export const SHEEP_ICONS = Array.from({ length: 36 }, (_, index) => {
  const [color, glow] = palette[index % palette.length];

  return {
    name: `icon-${String(index + 1).padStart(2, "0")}`,
    iconIndex: index,
    color,
    glow,
  };
});

export const GAME_CONFIG = {
  maxLevel: 50,
  slotCapacity: 7,
  matchCount: 3,
  tileSize: 42,
  sceneUnit: 42,
  boardColumns: 8,
  boardRows: 8,
  boardPadding: 10,
  levelGroupsBase: 4,
  levelGroupsStep: 2,
  chanceBrokenRate: 0.3,
};
