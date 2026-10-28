import * as leaderboardRepo from "../repositories/leaderboardRepository.js";

export async function globalRanking(limit = 50) {
  const ranks = await leaderboardRepo.globalRanking(limit);
  return { type: "global", ranks };
}

export async function gameRanking(gameId, limit = 50) {
  const ranks = await leaderboardRepo.gameRanking(gameId, limit);
  return { gameId, type: "game", ranks };
}

export async function myRanks(userId) {
  const [global, games] = await Promise.all([
    leaderboardRepo.userGlobalRank(userId),
    // 用户在哪些游戏有成绩
    (await import("../repositories/progressRepository.js")).getAllProgress(userId),
  ]);
  const gameRanks = [];
  for (const p of games) {
    const rank = await leaderboardRepo.userGameRank(userId, p.game_id);
    if (rank) gameRanks.push({ gameId: p.game_id, rank, bestScore: p.best_score });
  }
  return { global, games: gameRanks };
}
