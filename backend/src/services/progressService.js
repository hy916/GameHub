import { NotFoundError, ValidationError } from "../lib/errors.js";
import * as progressRepo from "../repositories/progressRepository.js";
import * as gameRepo from "../repositories/gameRepository.js";

export async function getProgress(userId, gameId) {
  const exists = await gameRepo.getById(gameId);
  if (!exists) throw new NotFoundError("游戏不存在");
  return progressRepo.getProgress(userId, gameId);
}

export async function getAllProgress(userId) {
  return progressRepo.getAllProgress(userId);
}

// 同步单游戏成绩（仅更高才更新）
export async function syncProgress(userId, gameId, payload) {
  const exists = await gameRepo.getById(gameId);
  if (!exists) throw new NotFoundError("游戏不存在");
  const bestScore = payload.bestScore !== undefined ? Number(payload.bestScore) : 0;
  const maxLevel = payload.maxLevel !== undefined ? Number(payload.maxLevel) : 0;
  if (Number.isNaN(bestScore) || Number.isNaN(maxLevel)) {
    throw new ValidationError("成绩参数不合法");
  }
  const extra =
    payload.extra && typeof payload.extra === "object" ? payload.extra : {};
  return progressRepo.upsertProgress(userId, gameId, {
    bestScore,
    maxLevel,
    extra,
  });
}

export async function recordPlay(userId, gameId) {
  const exists = await gameRepo.getById(gameId);
  if (!exists) throw new NotFoundError("游戏不存在");
  await progressRepo.recordPlay(userId, gameId);
  return { success: true };
}

export async function listRecent(userId, limit = 20) {
  return progressRepo.listRecent(userId, limit);
}

export async function listPlayStats(userId) {
  const rows = await progressRepo.listPlayStats(userId);
  return Object.fromEntries(rows.map((r) => [r.game_id, Number(r.play_count)]));
}
