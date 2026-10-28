import { z } from "zod";
import { ok } from "../lib/response.js";
import { ValidationError } from "../lib/errors.js";
import * as profileService from "../services/profileService.js";
import * as favoriteService from "../services/favoriteService.js";
import * as progressService from "../services/progressService.js";

const favSchema = z.object({ ids: z.array(z.string().min(1).max(48)).max(500) });
const progressSchema = z.object({
  gameId: z.string().min(1).max(48),
  bestScore: z.number().int().min(0).optional(),
  maxLevel: z.number().int().min(0).optional(),
  extra: z.record(z.any()).optional(),
});
const playSchema = z.object({
  gameId: z.string().min(1).max(48),
  title: z.string().max(64).optional(),
});

// 云端同步：替代客户端本地 SQLite。登录后客户端拉取一次即可覆盖本地数据。
export default async function syncRoutes(fastify) {
  // 全量拉取：资料 + 收藏(id列表) + 进度 + 游玩统计 + 最近游玩
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const userId = req.user.id;
    const [profile, favorites, progress, playStats, recent] = await Promise.all([
      profileService.getProfile(userId),
      favoriteService.listFavorites(userId),
      progressService.getAllProgress(userId),
      progressService.listPlayStats(userId),
      progressService.listRecent(userId, 20),
    ]);
    return ok(reply, {
      profile,
      favorites: favorites.map((f) => f.id),
      progress,
      playStats,
      recent,
    });
  });

  // 覆盖收藏
  fastify.post(
    "/favorites",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = favSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("收藏参数不合法");
      const result = await favoriteService.syncFavorites(
        req.user.id,
        parsed.data.ids,
      );
      return ok(reply, result);
    },
  );

  // 同步单游戏成绩（仅更高才更新）
  fastify.post(
    "/progress",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = progressSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("进度参数不合法");
      const result = await progressService.syncProgress(
        req.user.id,
        parsed.data.gameId,
        parsed.data,
      );
      return ok(reply, result);
    },
  );

  // 记录一次游玩
  fastify.post(
    "/play",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const parsed = playSchema.safeParse(req.body);
      if (!parsed.success) throw new ValidationError("参数不合法");
      const result = await progressService.recordPlay(
        req.user.id,
        parsed.data.gameId,
      );
      return ok(reply, result);
    },
  );

  fastify.get(
    "/progress",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const progress = await progressService.getAllProgress(req.user.id);
      return ok(reply, progress);
    },
  );

  fastify.get(
    "/recent",
    { preHandler: [fastify.authenticate] },
    async (req, reply) => {
      const recent = await progressService.listRecent(req.user.id, 20);
      return ok(reply, recent);
    },
  );
}
