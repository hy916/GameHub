import Fastify from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";

import { config, getCorsOrigins, isProd } from "./config.js";
import { attachRealtime } from "./realtime/gateway.js";

import { setupErrorHandlers } from "./plugins/errorHandler.js";
import { setupAuth } from "./plugins/auth.js";

import healthRoutes from "./routes/health.js";
import authRoutes from "./routes/auth.js";
import profileRoutes from "./routes/profile.js";
import syncRoutes from "./routes/sync.js";
import gameRoutes from "./routes/games.js";
import favoriteRoutes from "./routes/favorites.js";
import progressRoutes from "./routes/progress.js";
import leaderboardRoutes from "./routes/leaderboard.js";
import friendRoutes from "./routes/friends.js";
import membershipRoutes from "./routes/membership.js";

export async function buildApp() {
  const app = Fastify({
    logger: isProd
      ? { level: "info" }
      : { level: "info" },
    trustProxy: true,
    requestIdHeader: "x-request-id",
  });

  // 安全头
  await app.register(helmet, {
    contentSecurityPolicy: false, // 移动端混合内容，关闭 CSP 以避免误伤
  });

  // 跨域：开发放行全部，生产仅显式来源
  await app.register(cors, {
    origin: getCorsOrigins(),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  });

  // 全局限流（登录等敏感接口再单独收紧）
  await app.register(rateLimit, {
    max: 200,
    timeWindow: "10 seconds",
  });

  // 统一错误处理 + 认证装饰器（注册在根实例，所有路由可共享）
  setupErrorHandlers(app);
  setupAuth(app);

  // 健康检查（无需鉴权）
  await app.register(healthRoutes);

  // 业务路由
  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(profileRoutes, { prefix: "/api/profile" });
  await app.register(syncRoutes, { prefix: "/api/sync" });
  await app.register(gameRoutes, { prefix: "/api/games" });
  await app.register(favoriteRoutes, { prefix: "/api/favorites" });
  await app.register(progressRoutes, { prefix: "/api/progress" });
  await app.register(leaderboardRoutes, { prefix: "/api/leaderboard" });
  await app.register(friendRoutes, { prefix: "/api/friends" });
  await app.register(membershipRoutes, { prefix: "/api/membership" });

  // 实时对战网关（WebSocket）
  attachRealtime(app);

  return app;
}

export { config };
