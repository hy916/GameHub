import { api } from "./api.js";
import {
  getAccessToken,
  getRefreshToken,
  clearTokens,
  isCloudLoggedIn,
} from "./cloudConfig.js";
import {
  getPlayerProfile,
  getFavorites,
  getGameBestScore,
  getGameMaxLevel,
  savePlayerProfile,
  saveFavorites,
  saveGameBestScore,
  saveGameMaxLevel,
  setPlayerCoinsExp,
} from "./storage.js";

// 云端同步管理器。
// 原则：本地优先、断网/未登录静默空转。
// - 推（push）：写本地后顺手上传增量，失败不计较（fire-and-forget）。
// - 拉（pull）：登录后把云端数据"安全合并"回本地，绝不盲目覆盖本地（避免丢数据）。

// ---- 账号 ----
export async function login(username, password) {
  return api.login({ username, password });
}

export async function register(username, password, nickname) {
  return api.register({ username, password, nickname });
}

export async function logout() {
  const rt = await getRefreshToken();
  await api.logout({ refreshToken: rt }).catch(() => {});
  await clearTokens();
}

// ---- 推：资料（只同步可编辑字段，金币/经验走 syncReward 增量，避免覆盖） ----
export async function syncProfile() {
  if (!(await getAccessToken())) return;
  try {
    const p = await getPlayerProfile();
    await api.patchProfile({
      nickname: p?.nickname,
      gender: p?.gender,
      signature: p?.signature,
      avatarUrl: p?.avatarUri || null,
    });
  } catch {
    /* 离线/失败忽略 */
  }
}

// 推：金币/经验增量（游戏结算时调用，与本地 addGameReward 同额，避免冲突）
export async function syncReward(coins, exp) {
  if (!(await getAccessToken())) return;
  try {
    await api.reward({ coins: Number(coins) || 0, exp: Number(exp) || 0 });
  } catch {
    /* 离线/失败忽略 */
  }
}

// 推：收藏集合
export async function syncFavorites() {
  if (!(await getAccessToken())) return;
  try {
    const ids = await getFavorites();
    await api.postFavorites(ids);
  } catch {
    /* 离线/失败忽略 */
  }
}

// 推：单游戏成绩（读本地 best/max 上传）
export async function syncProgress(gameId) {
  if (!(await getAccessToken())) return;
  try {
    const best = await getGameBestScore(gameId);
    const max = await getGameMaxLevel(gameId);
    await api.postProgress({ gameId, bestScore: best, maxLevel: max });
  } catch {
    /* 离线/失败忽略 */
  }
}

// 推：记录一次游玩（榜单/统计用）
export async function syncPlay(gameId, title) {
  if (!(await getAccessToken())) return;
  try {
    await api.postPlay({ gameId, title: title || "" });
  } catch {
    /* 离线/失败忽略 */
  }
}

// ---- 拉：登录后把云端安全合并回本地 ----
export async function pullAndMerge() {
  if (!(await isCloudLoggedIn())) return false;
  let snap;
  try {
    snap = await api.getSync();
  } catch {
    return false; // 离线或失败：保持本地不变
  }
  const d = snap?.data;
  if (!d) return false;

  // 资料：可编辑字段取云端（有则用云端）；金币/经验取两侧较大值，
  // 离线多赚的部分回传云端（避免重复累加：本地用绝对值落地，云端只补增量）
  if (d.profile) {
    const local = await getPlayerProfile();
    await savePlayerProfile({
      nickname: d.profile.nickname || local?.nickname,
      gender: d.profile.gender || local?.gender,
      signature:
        d.profile.signature != null ? d.profile.signature : local?.signature,
      avatarUri: d.profile.avatar_url || local?.avatarUri || null,
    });
    const localCoins = Number(local?.coins || 0);
    const localExp = Number(local?.exp || 0);
    const cloudCoins = Number(d.profile.coins || 0);
    const cloudExp = Number(d.profile.exp || 0);
    await setPlayerCoinsExp(
      Math.max(localCoins, cloudCoins),
      Math.max(localExp, cloudExp),
    );
    const pushCoins = Math.max(0, localCoins - cloudCoins);
    const pushExp = Math.max(0, localExp - cloudExp);
    if (pushCoins || pushExp) {
      await syncReward(pushCoins, pushExp); // 上传离线收益
    }
  }

  // 收藏：并集（保留离线新增）
  if (Array.isArray(d.favorites)) {
    const localIds = await getFavorites();
    const merged = Array.from(new Set([...localIds, ...d.favorites]));
    await saveFavorites(merged);
  }

  // 进度：逐游戏取较大值合并
  if (Array.isArray(d.progress)) {
    for (const p of d.progress) {
      const g = p.game_id || p.id;
      if (!g) continue;
      const best = Number(p.best_score || 0);
      const max = Number(p.max_level || 0);
      const localBest = await getGameBestScore(g);
      if (best > localBest) await saveGameBestScore(g, best);
      const localMax = await getGameMaxLevel(g);
      if (max > localMax) await saveGameMaxLevel(g, max);
    }
  }

  return true;
}
