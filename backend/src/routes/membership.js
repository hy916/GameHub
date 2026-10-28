import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as membershipService from "../services/membershipService.js";

const activateBody = z.object({
  plan: z.enum(["free", "pro", "monthly", "yearly"]).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export default async function membershipRoutes(fastify) {
  // 查询会员状态
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const data = await membershipService.getMembership(req.user.id);
    return ok(reply, data);
  });

  // 激活 / 续费（联调用；真实支付应由网关 webhook 调用）
  fastify.post(
    "/activate",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = activateBody.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await membershipService.activate(req.user.id, parsed.data);
      return ok(reply, data, "会员已激活");
    },
  );
}
