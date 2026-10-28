import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as progressService from "../services/progressService.js";

const syncBody = z.object({
  bestScore: z.number().int().min(0).optional(),
  maxLevel: z.number().int().min(0).optional(),
  extra: z.record(z.any()).optional(),
});

export default async function progressRoutes(fastify) {
  // 全部进度
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const data = await progressService.getAllProgress(req.user.id);
    return ok(reply, data);
  });

  // 单游戏进度
  fastify.get(
    "/:gameId",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const data = await progressService.getProgress(
        req.user.id,
        req.params.gameId,
      );
      return ok(reply, data);
    },
  );

  // 同步成绩（仅更高才更新）
  fastify.put(
    "/:gameId",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = syncBody.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("成绩参数不合法");
      const data = await progressService.syncProgress(
        req.user.id,
        req.params.gameId,
        parsed.data,
      );
      return ok(reply, data);
    },
  );
}
