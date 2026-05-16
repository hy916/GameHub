import AsyncStorage from "@react-native-async-storage/async-storage";

const FAVORITES_KEY = "@gamehub/favorites";
const PLAY_COUNTS_KEY = "@gamehub/play_counts";
const NICKNAME_KEY = "@gamehub/nickname";
const AVATAR_KEY = "@gamehub/avatar";
const PIPES_MAX_LEVEL_KEY = "@gamehub/pipes_max_level";

export async function getFavorites() {
  try {
    const raw = await AsyncStorage.getItem(FAVORITES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function saveFavorites(ids) {
  await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify([...ids]));
}

export async function getPlayCounts() {
  try {
    const raw = await AsyncStorage.getItem(PLAY_COUNTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function incrementPlayCount(gameId) {
  const counts = await getPlayCounts();
  counts[gameId] = (counts[gameId] || 0) + 1;
  await AsyncStorage.setItem(PLAY_COUNTS_KEY, JSON.stringify(counts));
  return counts;
}

export async function getNickname() {
  try {
    return (await AsyncStorage.getItem(NICKNAME_KEY)) || "游戏玩家";
  } catch {
    return "游戏玩家";
  }
}

export async function saveNickname(name) {
  await AsyncStorage.setItem(NICKNAME_KEY, name);
}

export async function getAvatar() {
  try {
    return await AsyncStorage.getItem(AVATAR_KEY);
  } catch {
    return null;
  }
}

export async function saveAvatar(uri) {
  if (uri) {
    await AsyncStorage.setItem(AVATAR_KEY, uri);
  } else {
    await AsyncStorage.removeItem(AVATAR_KEY);
  }
}

export async function getPipesMaxLevel() {
  try {
    const raw = await AsyncStorage.getItem(PIPES_MAX_LEVEL_KEY);
    return raw !== null ? parseInt(raw, 10) : -1;
  } catch {
    return -1;
  }
}

export async function savePipesMaxLevel(level) {
  await AsyncStorage.setItem(PIPES_MAX_LEVEL_KEY, String(level));
}

const EASTER_EGG_KEY = "@gamehub/easter_egg_unlocked";

export async function getEasterEggUnlocked() {
  try {
    const raw = await AsyncStorage.getItem(EASTER_EGG_KEY);
    return raw === "true";
  } catch {
    return false;
  }
}

export async function setEasterEggUnlocked() {
  await AsyncStorage.setItem(EASTER_EGG_KEY, "true");
}

const BRICKCLEAR_FLOOR_KEY = "@gamehub/brickclear_floor";
const BRICKCLEAR_DAILY_KEY = "@gamehub/brickclear_daily";

export async function getBrickclearFloor() {
  try {
    const raw = await AsyncStorage.getItem(BRICKCLEAR_FLOOR_KEY);
    return raw !== null ? parseInt(raw, 10) : 1;
  } catch {
    return 1;
  }
}

export async function saveBrickclearFloor(floor) {
  await AsyncStorage.setItem(BRICKCLEAR_FLOOR_KEY, String(floor));
}

export async function getBrickclearDaily() {
  try {
    const raw = await AsyncStorage.getItem(BRICKCLEAR_DAILY_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveBrickclearDaily(data) {
  await AsyncStorage.setItem(BRICKCLEAR_DAILY_KEY, JSON.stringify(data));
}

const POPSTAR_MAX_LEVEL_KEY = "@gamehub/popstar_max_level";

export async function getPopstarMaxLevel() {
  try {
    const raw = await AsyncStorage.getItem(POPSTAR_MAX_LEVEL_KEY);
    return raw !== null ? parseInt(raw, 10) : -1;
  } catch {
    return -1;
  }
}

export async function savePopstarMaxLevel(level) {
  await AsyncStorage.setItem(POPSTAR_MAX_LEVEL_KEY, String(level));
}

const SPOTDIFF_MAX_LEVEL_KEY = "@gamehub/spotdiff_max_level";

export async function getSpotdiffMaxLevel() {
  try {
    const raw = await AsyncStorage.getItem(SPOTDIFF_MAX_LEVEL_KEY);
    return raw !== null ? parseInt(raw, 10) : -1;
  } catch {
    return -1;
  }
}

export async function saveSpotdiffMaxLevel(level) {
  await AsyncStorage.setItem(SPOTDIFF_MAX_LEVEL_KEY, String(level));
}
