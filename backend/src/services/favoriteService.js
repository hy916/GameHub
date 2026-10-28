import { NotFoundError } from "../lib/errors.js";
import * as favoriteRepo from "../repositories/favoriteRepository.js";

export async function listFavorites(userId) {
  return favoriteRepo.listFavorites(userId);
}

export async function addFavorite(userId, gameId) {
  const result = await favoriteRepo.addFavorite(userId, gameId);
  if (!result.exists) {
    throw new NotFoundError("游戏不存在");
  }
  return { success: true };
}

export async function removeFavorite(userId, gameId) {
  await favoriteRepo.removeFavorite(userId, gameId);
  return { success: true };
}

// 云端同步：用客户端完整收藏集合覆盖
export async function syncFavorites(userId, gameIds) {
  const ids = Array.isArray(gameIds) ? gameIds.map(String) : [];
  await favoriteRepo.setFavorites(userId, ids);
  return { count: ids.length };
}
