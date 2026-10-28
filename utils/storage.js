import * as SQLite from "expo-sqlite";
import AsyncStorage from "@react-native-async-storage/async-storage";
// 云端同步：本地写入后顺手把增量推到后端。未登录/断网时这些调用会静默空转。
import {
  syncProfile,
  syncReward,
  syncFavorites,
  syncProgress,
  syncPlay,
} from "./cloudSync.js";

const DEFAULT_PROFILE = {
  id: 1,
  nickname: "玩家",
  avatarUri: null,
  gender: "男",
  signature: "",
  coins: 0,
  exp: 0,
};

let dbPromise;
let initPromise;

function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync("gamehub.db");
  }
  return dbPromise;
}

async function initDb() {
  if (!initPromise) {
    initPromise = (async () => {
      const db = await getDb();
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS profile (
          id INTEGER PRIMARY KEY NOT NULL,
          nickname TEXT NOT NULL DEFAULT '玩家',
          avatar_uri TEXT,
          gender TEXT NOT NULL DEFAULT '男',
          signature TEXT NOT NULL DEFAULT '',
          coins INTEGER NOT NULL DEFAULT 0,
          exp INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS favorites (
          game_id TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS play_counts (
          game_id TEXT PRIMARY KEY NOT NULL,
          count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS recent_games (
          game_id TEXT PRIMARY KEY NOT NULL,
          title TEXT,
          played_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS progress (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
      await db.runAsync(
        `INSERT OR IGNORE INTO profile (id, nickname, gender, signature, coins, exp)
         VALUES (1, ?, ?, '', 0, 0)`,
        DEFAULT_PROFILE.nickname,
        DEFAULT_PROFILE.gender,
      );
    })();
  }
  return initPromise;
}

function normalizeProfile(row) {
  return {
    ...DEFAULT_PROFILE,
    nickname: row?.nickname || DEFAULT_PROFILE.nickname,
    avatarUri: row?.avatar_uri || null,
    gender: ["男", "女"].includes(row?.gender)
      ? row.gender
      : DEFAULT_PROFILE.gender,
    signature: row?.signature || "",
    coins: Number(row?.coins || 0),
    exp: Number(row?.exp || 0),
  };
}

function clampText(value, maxLength, fallback = "") {
  const text = String(value ?? "").trim();
  return (text || fallback).slice(0, maxLength);
}

export function getAvatarFrameLevel(exp = 0) {
  return Math.max(1, Math.min(6, Math.floor(Number(exp || 0) / 100) + 1));
}

export function getPlayerLevel(exp = 0) {
  return Math.floor(Number(exp || 0) / 100) + 1;
}

export async function getPlayerProfile() {
  await initDb();
  try {
    const db = await getDb();
    const row = await db.getFirstAsync("SELECT * FROM profile WHERE id = 1");
    return normalizeProfile(row);
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function savePlayerProfile(profile) {
  await initDb();
  const current = await getPlayerProfile();
  const next = {
    ...current,
    ...profile,
    nickname: clampText(profile?.nickname ?? current.nickname, 6, "玩家"),
    gender: ["男", "女"].includes(profile?.gender)
      ? profile.gender
      : current.gender || DEFAULT_PROFILE.gender,
    signature: clampText(profile?.signature ?? current.signature, 30),
  };
  const db = await getDb();
  await db.runAsync(
    `UPDATE profile
     SET nickname = ?, avatar_uri = ?, gender = ?, signature = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`,
    next.nickname,
    next.avatarUri || null,
    next.gender,
    next.signature,
  );
  // 云端兜底：本地写完顺手推送资料（未登录/断网静默空转）
  syncProfile().catch(() => {});
  return next;
}

// 设置金币/经验的绝对数值（不触发云端推送，供云端合并时本地落地使用）
export async function setPlayerCoinsExp(coins, exp) {
  await initDb();
  const db = await getDb();
  await db.runAsync(
    `UPDATE profile
     SET coins = ?, exp = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`,
    Number(coins || 0),
    Number(exp || 0),
  );
  return getPlayerProfile();
}

export async function addGameReward({ coins = 10, exp = 10 } = {}) {
  await initDb();
  const db = await getDb();
  await db.runAsync(
    `UPDATE profile
     SET coins = coins + ?, exp = exp + ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`,
    Number(coins || 0),
    Number(exp || 0),
  );
  // 云端兜底：金币/经验增量同步（与本地同额，避免冲突）
  syncReward(coins, exp).catch(() => {});
  return getPlayerProfile();
}

export async function getFavorites() {
  await initDb();
  try {
    const db = await getDb();
    const rows = await db.getAllAsync(
      "SELECT game_id FROM favorites ORDER BY created_at DESC",
    );
    return rows.map((row) => row.game_id);
  } catch {
    return [];
  }
}

export async function saveFavorites(ids) {
  await initDb();
  const db = await getDb();
  await db.execAsync("DELETE FROM favorites");
  for (const id of [...new Set(ids)]) {
    await db.runAsync(
      "INSERT OR IGNORE INTO favorites (game_id) VALUES (?)",
      String(id),
    );
  }
  // 云端兜底：收藏集合同步
  syncFavorites().catch(() => {});
}

export async function getPlayCounts() {
  await initDb();
  try {
    const db = await getDb();
    const rows = await db.getAllAsync("SELECT game_id, count FROM play_counts");
    return Object.fromEntries(
      rows.map((row) => [row.game_id, Number(row.count || 0)]),
    );
  } catch {
    return {};
  }
}

export async function incrementPlayCount(gameId, title = "") {
  await initDb();
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO play_counts (game_id, count, updated_at)
     VALUES (?, 1, CURRENT_TIMESTAMP)
     ON CONFLICT(game_id) DO UPDATE SET
       count = count + 1,
       updated_at = CURRENT_TIMESTAMP`,
    gameId,
  );
  await db.runAsync(
    `INSERT INTO recent_games (game_id, title, played_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(game_id) DO UPDATE SET
       title = excluded.title,
       played_at = CURRENT_TIMESTAMP`,
    gameId,
    title,
  );
  // 云端兜底：游玩记录同步（榜单/统计用）
  syncPlay(gameId, title).catch(() => {});
  return getPlayCounts();
}

export async function getRecentGames(limit = 8) {
  await initDb();
  try {
    const db = await getDb();
    return db.getAllAsync(
      "SELECT game_id, title, played_at FROM recent_games ORDER BY played_at DESC LIMIT ?",
      Number(limit),
    );
  } catch {
    return [];
  }
}

export async function getNickname() {
  return (await getPlayerProfile()).nickname;
}

export async function saveNickname(name) {
  return savePlayerProfile({ nickname: name });
}

export async function getAvatar() {
  return (await getPlayerProfile()).avatarUri;
}

export async function saveAvatar(uri) {
  return savePlayerProfile({ avatarUri: uri || null });
}

export async function getLocalConsent() {
  return getProgressValue("local_consent", "false").then(
    (value) => value === "true",
  );
}

export async function setLocalConsent(accepted) {
  return saveProgressValue("local_consent", accepted ? "true" : "false");
}

/**
 * 本地版没有账号或云端数据。这个操作会删除当前设备中由应用保存的大厅
 * 资料、收藏、进度和各小游戏的 AsyncStorage 存档，且无法恢复。
 */
export async function clearLocalData() {
  await initDb();
  const db = await getDb();
  await db.execAsync(`
    BEGIN TRANSACTION;
    DELETE FROM favorites;
    DELETE FROM play_counts;
    DELETE FROM recent_games;
    DELETE FROM progress;
    UPDATE profile
    SET nickname = '玩家',
        avatar_uri = NULL,
        gender = '男',
        signature = '',
        coins = 0,
        exp = 0,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = 1;
    COMMIT;
  `);
  await AsyncStorage.clear();
  return { ...DEFAULT_PROFILE };
}

export async function getPipesMaxLevel() {
  return getGameMaxLevel("pipes");
}

export async function savePipesMaxLevel(level) {
  return saveGameMaxLevel("pipes", level);
}

export async function getEasterEggUnlocked() {
  return getProgressValue("easter_egg_unlocked", "false").then(
    (value) => value === "true",
  );
}

export async function setEasterEggUnlocked() {
  return saveProgressValue("easter_egg_unlocked", "true");
}

export async function getPopstarMaxLevel() {
  return getGameMaxLevel("popstar");
}

export async function savePopstarMaxLevel(level) {
  return saveGameMaxLevel("popstar", level);
}

export async function getSpotdiffMaxLevel() {
  return getGameMaxLevel("spotdiff");
}

export async function saveSpotdiffMaxLevel(level) {
  return saveGameMaxLevel("spotdiff", level);
}

// 通用游戏最高关卡（云端以 gameId 维度合并进度）
export async function getGameMaxLevel(gameId) {
  return getProgressNumber(`${gameId}_max_level`, -1);
}

export async function saveGameMaxLevel(gameId, level) {
  const value = Math.max(0, Math.floor(Number(level) || 0));
  await saveProgressValue(`${gameId}_max_level`, value);
  // 云端兜底：成绩同步
  syncProgress(gameId).catch(() => {});
  return value;
}

export async function getGameBestScore(gameId) {
  return getProgressNumber(`${gameId}_best_score`, 0);
}

export async function saveGameBestScore(gameId, score) {
  const value = Math.max(0, Math.floor(Number(score) || 0));
  await saveProgressValue(`${gameId}_best_score`, value);
  // 云端兜底：成绩同步
  syncProgress(gameId).catch(() => {});
  return value;
}

async function getProgressValue(key, fallback = null) {
  await initDb();
  try {
    const db = await getDb();
    const row = await db.getFirstAsync(
      "SELECT value FROM progress WHERE key = ?",
      key,
    );
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

async function getProgressNumber(key, fallback) {
  const value = await getProgressValue(key, null);
  return value !== null ? parseInt(value, 10) : fallback;
}

async function saveProgressValue(key, value) {
  await initDb();
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO progress (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    String(value),
  );
}
