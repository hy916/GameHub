import { GAME_CONFIG, GAME_MODES, MODE_META } from "./config";
import { createLevel, markCover, washScene } from "./level";

function sortSlot(slot) {
  return [...slot].sort((a, b) => a.kind.localeCompare(b.kind));
}

function buildState(mode = GAME_MODES.BASIC, level = 1) {
  const { tiles, impossible } = createLevel({ level, mode });

  return {
    mode,
    level,
    modeTitle: MODE_META[mode].title,
    tiles,
    slot: [],
    score: 0,
    combo: 0,
    status: "playing",
    lastMatchedKind: null,
    moveCount: 0,
    impossible,
    message: "",
  };
}

export function createInitialState(mode = GAME_MODES.BASIC) {
  return buildState(mode, 1);
}

function finalizeTurn(nextTiles, nextSlot, state, lastMatchedKind = null) {
  const activeCount = nextTiles.filter((tile) => tile.status === 0).length;
  const removedCount = nextTiles.filter((tile) => tile.status === 2).length;
  const status =
    removedCount === nextTiles.length
      ? "won"
      : activeCount === 0 && nextSlot.length > 0
        ? "lost"
        : nextSlot.length >= GAME_CONFIG.slotCapacity
          ? "lost"
          : "playing";

  return {
    ...state,
    tiles: markCover(nextTiles),
    slot: sortSlot(nextSlot),
    status,
    lastMatchedKind,
    moveCount: state.moveCount + 1,
    message:
      status === "won"
        ? "所有卡牌已清空"
        : status === "lost"
          ? "槽位已满或剩余卡牌无法三消"
          : "",
  };
}

export function gameReducer(state, action) {
  if (action.type === "start") return buildState(action.mode, 1);
  if (action.type === "reset") return buildState(state.mode, state.level);
  if (action.type === "next") {
    const nextLevel = Math.min(GAME_CONFIG.maxLevel, state.level + 1);
    return buildState(state.mode, nextLevel);
  }

  if (action.type === "undo") {
    if (state.status !== "playing" || !state.slot.length) return state;

    const undoTile = state.slot[state.slot.length - 1];
    const nextSlot = state.slot.filter((tile) => tile.id !== undoTile.id);
    const nextTiles = state.tiles.map((tile) =>
      tile.id === undoTile.id ? { ...tile, status: 0 } : tile
    );

    return finalizeTurn(nextTiles, nextSlot, { ...state, score: state.score - 1 });
  }

  if (action.type === "pop") {
    if (state.status !== "playing" || !state.slot.length) return state;

    const [firstTile, ...restSlot] = state.slot;
    const popIndex = state.moveCount % GAME_CONFIG.slotCapacity;
    const nextTiles = state.tiles.map((tile) =>
      tile.id === firstTile.id
        ? {
            ...tile,
            status: 0,
            x: popIndex * GAME_CONFIG.sceneUnit,
            y: (GAME_CONFIG.boardRows - 1) * GAME_CONFIG.sceneUnit,
          }
        : tile
    );

    return finalizeTurn(nextTiles, restSlot, { ...state, score: state.score - 1 });
  }

  if (action.type === "wash") {
    if (state.status !== "playing") return state;

    return {
      ...state,
      tiles: washScene(state.level, state.tiles),
      score: state.score - 1,
      moveCount: state.moveCount + 1,
    };
  }

  if (action.type !== "pick" || state.status !== "playing") return state;

  const tile = action.tile;
  if (tile.isCover || tile.status !== 0) return state;

  let nextTiles = state.tiles.map((item) =>
    item.id === tile.id ? { ...item, status: 1 } : item
  );
  let nextSlot = sortSlot([...state.slot, { ...tile, status: 1 }]);
  let combo = 0;
  let score = state.score;
  let lastMatchedKind = null;

  const sameKind = nextSlot.filter((item) => item.kind === tile.kind);

  if (sameKind.length === GAME_CONFIG.matchCount) {
    const removeIds = new Set(sameKind.map((item) => item.id));
    nextSlot = nextSlot.filter((item) => !removeIds.has(item.id));
    nextTiles = nextTiles.map((item) =>
      removeIds.has(item.id) ? { ...item, status: 2 } : item
    );
    combo = state.combo + 1;
    score += 3 * combo;
    lastMatchedKind = tile.kind;
  }

  return {
    ...finalizeTurn(nextTiles, nextSlot, {
      ...state,
      score,
      combo,
    }, lastMatchedKind),
    combo,
  };
}
