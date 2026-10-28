import { query, queryOne } from "../db.js";

// 收藏列表：联表返回游戏详情，按收藏时间倒序
export async function listFavorites(userId) {
  const res = await query(
    `SELECT g.id, g.title, g.category, g.mode, g.route, g.icon_url, g.is_online, f.created_at
     FROM favorites f
     JOIN games g ON g.id = f.game_id
     WHERE f.user_id = $1
     ORDER BY f.created_at DESC`,
    [userId],
  );
  return res.rows;
}

export async function addFavorite(userId, gameId) {
  // 校验游戏存在（外键会保证，但提前返回更友好）
  const game = await queryOne("SELECT id FROM games WHERE id = $1", [gameId]);
  if (!game) return { exists: false };
  await query(
    `INSERT INTO favorites (user_id, game_id) VALUES ($1, $2)
     ON CONFLICT (user_id, game_id) DO NOTHING`,
    [userId, gameId],
  );
  return { exists: true };
}

export async function removeFavorite(userId, gameId) {
  await query(
    `DELETE FROM favorites WHERE user_id = $1 AND game_id = $2`,
    [userId, gameId],
  );
}

// 云端同步：用客户端传来的完整收藏集合覆盖（幂等）
export async function setFavorites(userId, gameIds) {
  const client = await (await import("../db.js")).pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM favorites WHERE user_id = $1", [userId]);
    for (const id of gameIds) {
      await client.query(
        `INSERT INTO favorites (user_id, game_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, id],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function isFavorite(userId, gameId) {
  const row = await queryOne(
    "SELECT 1 FROM favorites WHERE user_id = $1 AND game_id = $2",
    [userId, gameId],
  );
  return Boolean(row);
}
