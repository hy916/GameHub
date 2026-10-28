import { ok } from "../lib/response.js";
import * as leaderboardService from "../services/leaderboardService.js";

export default async function leaderboardRoutes(fastify) {
  // 全局榜（按经验）
  fastify.get("/", async (req, reply) => {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const data = await leaderboardService.globalRanking(limit);
    return ok(reply, data);
  });

  // 单游戏榜（按最高分）
  fastify.get("/:gameId", async (req, reply) => {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const data = await leaderboardService.gameRanking(req.params.gameId, limit);
    return ok(reply, data);
  });

  // 我的名次（需登录）
  fastify.get(
    "/me/ranks",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const data = await leaderboardService.myRanks(req.user.id);
      return ok(reply, data);
    },
  );
}
