import * as gameRepo from "../repositories/gameRepository.js";

export async function listGames({ category, online } = {}) {
  const games = await gameRepo.listGames({ category, online, enabled: true });
  const categories = await gameRepo.listCategories();
  return { games, categories };
}

export async function getGame(id) {
  const game = await gameRepo.getById(id);
  if (!game || !game.enabled) {
    const { NotFoundError } = await import("../lib/errors.js");
    throw new NotFoundError("游戏不存在");
  }
  return game;
}

export async function featured(limit = 8) {
  return gameRepo.listFeatured(limit);
}
