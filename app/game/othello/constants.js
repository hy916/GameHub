import { Dimensions } from 'react-native';

export const { width, height } = Dimensions.get('window');

export const BOARD_SIZE = 8;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;
export const DRAW = 'draw';

export const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

const MAX_BOARD_WIDTH = 560;
const BOARD_MARGIN = 32;

export const BOARD_PX = Math.min(width - BOARD_MARGIN, MAX_BOARD_WIDTH);
export const CELL = Math.floor(BOARD_PX / BOARD_SIZE);
export const BOARD_RENDER_SIZE = CELL * BOARD_SIZE;
export const DISC_SIZE = Math.floor(CELL * 0.78);

export const PLAYER_LABEL = {
  [BLACK]: '黑棋',
  [WHITE]: '白棋',
};

export const PLAYER_DISC = {
  [BLACK]: '⚫',
  [WHITE]: '⚪',
};

export const MODE = {
  SELECT: 'select',
  LOCAL: 'local',
  AI: 'ai',
  ONLINE: 'online',
};
