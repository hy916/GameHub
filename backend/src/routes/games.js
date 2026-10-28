import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as gameService from "../services/gameService.js";

const listQuery = z.object({
  category: z.string().max(16).optional(),
  online: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === "true" ? true : v === "false" ? false : undefined)),
});

export default async function gameRoutes(fastify) {
  // 游戏目录（可按分类/是否在线过滤），同时返回分类统计
  fastify.get("/", async (req, reply) => {
    const parsed = listQuery.safeParse(req.query);
    if (!parsed.success) throw new ValidationError("查询参数不合法");
    const data = await gameService.listGames(parsed.data);
    return ok(reply, data);
  });

  // 精选
  fastify.get("/featured", async (req, reply) => {
    const limit = Math.min(Number(req.query.limit) || 8, 30);
    const data = await gameService.featured(limit);
    return ok(reply, data);
  });

  // 游戏详情
  fastify.get("/:id", async (req, reply) => {
    const data = await gameService.getGame(req.params.id);
    return ok(reply, data);
  });
}
