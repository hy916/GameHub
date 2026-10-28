import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as friendService from "../services/friendService.js";

const sendBody = z.object({ userId: z.number().int().positive() });
const acceptParams = z.object({ requestId: z.coerce.number().int().positive() });
const removeParams = z.object({ userId: z.coerce.number().int().positive() });

export default async function friendRoutes(fastify) {
  // 搜索用户
  fastify.get(
    "/search",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const q = req.query.q;
      const data = await friendService.search(q);
      return ok(reply, data);
    },
  );

  // 好友列表
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const data = await friendService.listFriends(req.user.id);
    return ok(reply, data);
  });

  // 请求列表（收到 / 发出）
  fastify.get(
    "/requests",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const data = await friendService.listRequests(req.user.id);
      return ok(reply, data);
    },
  );

  // 发送请求
  fastify.post(
    "/requests",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = sendBody.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await friendService.sendRequest(
        req.user.id,
        parsed.data.userId,
      );
      return ok(reply, data);
    },
  );

  // 接受请求
  fastify.post(
    "/requests/:requestId/accept",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = acceptParams.safeParse(req.params);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await friendService.accept(req.user.id, parsed.data.requestId);
      return ok(reply, data);
    },
  );

  // 拒绝请求
  fastify.post(
    "/requests/:requestId/decline",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = acceptParams.safeParse(req.params);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await friendService.decline(req.user.id, parsed.data.requestId);
      return ok(reply, data);
    },
  );

  // 删除好友
  fastify.delete(
    "/:userId",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = removeParams.safeParse(req.params);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const data = await friendService.remove(req.user.id, parsed.data.userId);
      return ok(reply, data);
    },
  );
}
