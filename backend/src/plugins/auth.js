import { verifyAccessToken } from "../lib/jwt.js";
import { UnauthorizedError } from "../lib/errors.js";

// 认证装饰器：在根 Fastify 实例上注册 `authenticate` 预处理器，
// 以便所有路由插件共享。用法：preHandler: [fastify.authenticate]
export function setupAuth(fastify) {
  fastify.decorate("authenticate", async (request, reply) => {
    const header = request.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new UnauthorizedError("缺少访问令牌");
    }
    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      throw new UnauthorizedError("缺少访问令牌");
    }
    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new UnauthorizedError("访问令牌无效或已过期");
    }
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId)) {
      throw new UnauthorizedError("访问令牌无效");
    }
    request.user = { id: userId };
  });
}
