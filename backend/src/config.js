import "dotenv/config";
import { z } from "zod";

// 集中配置 + 启动时强校验（快速失败）。所有外部配置只来自环境变量。
const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL 必填")
    .refine((v) => v.startsWith("postgres://") || v.startsWith("postgresql://"), {
      message: "DATABASE_URL 必须是 postgres:// 或 postgresql:// 连接串",
    }),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DB_POOL_IDLE_TIMEOUT: z.coerce.number().int().min(1000).default(30000),
  DB_POOL_CONNECT_TIMEOUT: z.coerce.number().int().min(1000).default(10000),
  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET 至少 16 位"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET 至少 16 位"),
  JWT_ACCESS_TTL: z.coerce.number().int().min(60).default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().min(60).default(2592000),
  CORS_ORIGINS: z.string().default("*"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  RUN_MIGRATIONS_ON_BOOT: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

function buildConfig() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    // 配置错误属于启动期致命错误，直接抛出终止进程
    throw new Error(`配置校验失败，请检查环境变量 / .env：\n${issues}`);
  }
  return parsed.data;
}

export const config = buildConfig();

// 解析 CORS 来源：* 表示允许全部（仅限开发）；否则按逗号拆分
export function getCorsOrigins() {
  const raw = config.CORS_ORIGINS.trim();
  if (raw === "*") return true;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const isProd = config.NODE_ENV === "production";
