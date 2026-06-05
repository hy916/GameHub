import { GAME_CONFIG, GAME_MODES, SHEEP_ICONS } from "./config";

const randomId = () => Math.random().toString(36).slice(2, 10);

export function shuffle(items) {
  const arr = [...items];
  for (let i = 0; i < arr.length; i += 1) {
    const idx = (Math.random() * arr.length) >> 0;
    [arr[i], arr[idx]] = [arr[idx], arr[i]];
  }
  return arr;
}

function overlap(a, b) {
  return !(
    b.y + GAME_CONFIG.tileSize <= a.y ||
    b.y >= a.y + GAME_CONFIG.tileSize ||
    b.x + GAME_CONFIG.tileSize <= a.x ||
    b.x >= a.x + GAME_CONFIG.tileSize
  );
}

function rangesForLevel(level) {
  return [
    [2, 6],
    [1, 6],
    [1, 7],
    [0, 7],
    [0, 8],
  ][Math.min(4, level - 1)];
}

function offsetsForLevel(level) {
  return [0, 11, -11, 22, -22].slice(0, Math.min(5, 1 + level));
}

function makePosition(level, usedInGroup) {
  const range = rangesForLevel(level);
  const offsets = offsetsForLevel(level);

  for (let tries = 0; tries < 80; tries += 1) {
    const offset = offsets[Math.floor(offsets.length * Math.random())];
    const row =
      range[0] + Math.floor((range[1] - range[0]) * Math.random());
    const column =
      range[0] + Math.floor((range[1] - range[0]) * Math.random());
    const candidate = {
      x: column * GAME_CONFIG.sceneUnit + offset,
      y: row * GAME_CONFIG.sceneUnit + offset,
    };

    if (!usedInGroup.some((pos) => overlap(candidate, pos))) {
      return candidate;
    }
  }

  return {
    x: (range[0] + usedInGroup.length) * GAME_CONFIG.sceneUnit,
    y: range[0] * GAME_CONFIG.sceneUnit,
  };
}

function groupCountForLevel(level) {
  return Math.min(
    22,
    GAME_CONFIG.levelGroupsBase + level * GAME_CONFIG.levelGroupsStep
  );
}

function makeTile(kind, level, solutionGroup, indexInGroup, forcedPosition) {
  const position = forcedPosition ?? makePosition(level, []);
  const icon = SHEEP_ICONS.find((item) => item.name === kind) ?? SHEEP_ICONS[0];

  return {
    id: `${kind}-${solutionGroup}-${indexInGroup}-${randomId()}`,
    kind,
    icon,
    status: 0,
    isCover: false,
    x: position.x,
    y: position.y,
    solutionGroup,
  };
}

export function markCover(scene) {
  const updateScene = scene.map((tile) => ({ ...tile, isCover: false }));

  for (let i = 0; i < updateScene.length; i += 1) {
    const cur = updateScene[i];
    if (cur.status !== 0) continue;

    for (let j = i + 1; j < updateScene.length; j += 1) {
      const compare = updateScene[j];
      if (compare.status !== 0) continue;

      if (overlap(cur, compare)) {
        cur.isCover = true;
        break;
      }
    }
  }

  return updateScene;
}

export function createLevel({ level = 1, mode = GAME_MODES.BASIC } = {}) {
  const groups = groupCountForLevel(level);
  const scene = [];

  for (let group = 0; group < groups; group += 1) {
    const icon = SHEEP_ICONS[group % Math.min(SHEEP_ICONS.length, 2 + level)];
    const positions = [];

    for (let i = 0; i < GAME_CONFIG.matchCount; i += 1) {
      const position = makePosition(level, positions);
      positions.push(position);
      scene.push(makeTile(icon.name, level, group, i, position));
    }
  }

  const shouldBreak =
    mode === GAME_MODES.CHANCE && Math.random() < GAME_CONFIG.chanceBrokenRate;

  if (shouldBreak) {
    const orphanCount = Math.random() < 0.5 ? 1 : 2;
    const orphanKind =
      SHEEP_ICONS[(groups + Math.floor(Math.random() * 5)) % SHEEP_ICONS.length]
        .name;

    for (let i = 0; i < orphanCount; i += 1) {
      scene.push(makeTile(orphanKind, level, groups, i));
    }
  }

  return {
    tiles: markCover(scene),
    impossible: shouldBreak,
  };
}

export function washScene(level, scene) {
  const active = shuffle(scene.filter((tile) => tile.status === 0));
  const inactive = scene.filter((tile) => tile.status !== 0);
  const repositioned = active.map((tile) => ({
    ...tile,
    ...makePosition(level, []),
    isCover: false,
  }));

  return markCover([...repositioned, ...inactive]);
}
