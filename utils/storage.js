import AsyncStorage from "@react-native-async-storage/async-storage";

const FAVORITES_KEY = "@gamehub/favorites";
const PLAY_COUNTS_KEY = "@gamehub/play_counts";
const NICKNAME_KEY = "@gamehub/nickname";
const AVATAR_KEY = "@gamehub/avatar";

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
