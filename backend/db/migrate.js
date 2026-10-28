// 数据库迁移运行器（零依赖，仅用 pg）。
// 用法：
//   node db/migrate.js          执行未应用的迁移
//   node db/migrate.js status   查看迁移状态
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

// 复用后端配置以读取 DATABASE_URL
const { config } = await import("../src/config.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const client = new pg.Client({ connectionString: config.DATABASE_URL });

async function ensureMigrationsTable() {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name      VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function getApplied() {
  const res = await client.query("SELECT name FROM schema_migrations ORDER BY name");
  return new Set(res.rows.map((r) => r.name));
}

async function run() {
  await client.connect();
  try {
    await ensureMigrationsTable();
    const files = (await readdir(MIGRATIONS_DIR))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const applied = await getApplied();
    const pending = files.filter((f) => !applied.has(f));

    if (pending.length === 0) {
      console.log("✅ 没有需要执行的迁移，数据库已是最新。");
      return;
    }

    for (const file of pending) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), "utf8");
      console.log(`▶ 执行迁移: ${file}`);
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`  ✔ 完成: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`  ✘ 失败: ${file}`);
        throw err;
      }
    }
    console.log("✅ 所有迁移执行完毕。");
  } finally {
    await client.end();
  }
}

async function status() {
  await client.connect();
  try {
    await ensureMigrationsTable();
    const files = (await readdir(MIGRATIONS_DIR))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const applied = await getApplied();
    console.log("迁移状态：");
    for (const f of files) {
      const mark = applied.has(f) ? "已应用" : "待执行";
      console.log(`  [${mark}] ${f}`);
    }
  } finally {
    await client.end();
  }
}

// 仅在作为脚本直接运行时执行 CLI；作为模块被 import 时不自动跑
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const cmd = process.argv[2];
  if (cmd === "status") {
    await status();
  } else {
    await run();
  }
}

export { run as runMigrations, status as migrationStatus };
