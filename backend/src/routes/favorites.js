import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as favoriteService from "../services/favoriteService.js";

const addBody = z.object({ gameId: z.string().min(1).max(48) });

export default async function favoriteRoutes(fastify) {
  // 收藏列表（含游戏详情）
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const data = await favoriteService.listFavorites(req.user.id);
    return ok(reply, data);
  });

  fastify.post(
    "/",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = addBody.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await favoriteService.addFavorite(
        req.user.id,
        parsed.data.gameId,
      );
      return ok(reply, data);
    },
  );

  fastify.delete(
    "/:gameId",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const data = await favoriteService.removeFavorite(
        req.user.id,
        req.params.gameId,
      );
      return ok(reply, data);
    },
  );
}
