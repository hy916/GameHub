import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as authService from "../services/authService.js";

const registerSchema = z.object({
  username: z.string().min(3).max(32),
  password: z.string().min(6).max(128),
  nickname: z.string().max(32).optional(),
  email: z.string().email().optional(),
});
const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
const refreshSchema = z.object({ refreshToken: z.string().min(1) });

export default async function authRoutes(fastify) {
  fastify.post("/register", async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success)
      throw new ValidationError("注册参数不合法", parsed.error.issues);
    const result = await authService.register(parsed.data);
    return ok(reply, result, "注册成功");
  });

  fastify.post("/login", async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) throw new ValidationError("登录参数不合法");
    const result = await authService.login(parsed.data);
    return ok(reply, result, "登录成功");
  });

  fastify.post("/refresh", async (request, reply) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) throw new ValidationError("缺少刷新令牌");
    const result = await authService.refresh(parsed.data.refreshToken);
    return ok(reply, result, "令牌已刷新");
  });

  fastify.post("/logout", async (request, reply) => {
    const refreshToken = request.body?.refreshToken;
    await authService.logout(refreshToken);
    return ok(reply, { success: true }, "已退出登录");
  });

  // 需要登录：返回当前账号 + 资料
  fastify.get(
    "/me",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const result = await authService.me(request.user.id);
      return ok(reply, result);
    },
  );
}
