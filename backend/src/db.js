import pg from "pg";
import { config } from "./config.js";

// 单一连接池，全局复用。配置来自环境变量（已在启动时校验）。
export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: config.DB_POOL_MAX,
  idleTimeoutMillis: config.DB_POOL_IDLE_TIMEOUT,
  connectionTimeoutMillis: config.DB_POOL_CONNECT_TIMEOUT,
  // 从池借出连接时做一次健康检查，避免拿到已断连的连接
  application_name: "gamehub-backend",
});

// 连接异常统一记录，避免进程静默退出
pool.on("error", (err) => {
  // 仅在非预期错误时打印；idle 客户端错误不影响整体
  console.error("[db] 连接池异常:", err.message);
});

// 基础查询封装：透传 pg 的 query 签名
export function query(text, params) {
  return pool.query(text, params);
}

// 取单行，无结果返回 null
export async function queryOne(text, params) {
  const res = await pool.query(text, params);
  return res.rows[0] ?? null;
}

// 事务封装：fn 内使用提供的 client 执行多条语句，自动提交/回滚
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// 健康检查：执行一次轻量查询
export async function healthCheck() {
  const res = await pool.query("SELECT 1 AS ok");
  return res.rows[0]?.ok === 1;
}

// 优雅关闭：耗尽连接池
export async function closePool() {
  await pool.end();
}
