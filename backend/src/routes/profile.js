import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as profileService from "../services/profileService.js";

const updateSchema = z.object({
  nickname: z.string().min(1).max(32).optional(),
  avatarUrl: z.string().max(512).nullable().optional(),
  gender: z.enum(["男", "女", "未知"]).optional(),
  signature: z.string().max(60).optional(),
});
const rewardSchema = z.object({
  coins: z.number().int().min(0).max(100000).optional(),
  exp: z.number().int().min(0).max(1000000).optional(),
});

export default async function profileRoutes(fastify) {
  // 读取资料
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const profile = await profileService.getProfile(req.user.id);
    return ok(reply, profile);
  });

  // 修改资料
  fastify.patch(
    "/",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("资料参数不合法");
      const profile = await profileService.updateProfile(req.user.id, parsed.data);
      return ok(reply, profile, "资料已更新");
    },
  );

  // 游戏结算发放奖励
  fastify.post(
    "/reward",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = rewardSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("奖励参数不合法");
      const profile = await profileService.addReward(req.user.id, parsed.data);
      return ok(reply, profile, "奖励已发放");
    },
  );
}
