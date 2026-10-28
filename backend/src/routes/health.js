import { ok } from "../lib/response.js";
import { healthCheck } from "../db.js";

export default async function healthRoutes(fastify) {
  // 存活探针（不查库）
  fastify.get("/health", async (req, reply) => {
    return ok(reply, {
      status: "ok",
      uptime: process.uptime(),
      ts: Date.now(),
    });
  });

  // 就绪探针（查库连通性）
  fastify.get("/ready", async (req, reply) => {
    try {
      const dbUp = await healthCheck();
      if (!dbUp) throw new Error("db check failed");
      return ok(reply, { status: "ready", db: "up" });
    } catch (err) {
      reply.code(503).send({
        code: "NOT_READY",
        message: "数据库未就绪",
      });
    }
  });
}
