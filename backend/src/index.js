import { buildApp, config } from "./app.js";
import { closePool } from "./db.js";
import { runMigrations } from "../db/migrate.js";

async function main() {
  // 启动期可自动执行迁移（生产建议由 CI 执行，设 RUN_MIGRATIONS_ON_BOOT=false）
  if (config.RUN_MIGRATIONS_ON_BOOT) {
    try {
      await runMigrations();
    } catch (err) {
      console.error("❌ 数据库迁移失败，服务无法启动：", err.message);
      process.exit(1);
    }
  }

  const app = await buildApp();
  try {
    await app.listen({ port: config.PORT, host: config.HOST });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  // 优雅停机：停止接收新请求，关闭连接池，再退出
  const shutdown = async (signal) => {
    app.log.info(`收到 ${signal}，开始优雅停机…`);
    try {
      await app.close();
      await closePool();
    } catch (err) {
      app.log.error(err);
    } finally {
      process.exit(0);
    }
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();
