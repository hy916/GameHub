import { query, queryOne } from "../db.js";

const GAME_COLS =
  "id, title, category, mode, route, description, icon_url, score, players, is_online, enabled, sort_order";

// 列表：可按分类 / 是否在线 / 是否上架过滤；默认只返回上架游戏
export async function listGames({ category, online, enabled = true } = {}) {
  const where = [];
  const params = [];
  let idx = 1;
  if (enabled !== null && enabled !== undefined) {
    where.push(`enabled = $${idx++}`);
    params.push(enabled);
  }
  if (category) {
    where.push(`category = $${idx++}`);
    params.push(category);
  }
  if (online) {
    where.push(`is_online = $${idx++}`);
    params.push(true);
  }
  const sql = `
    SELECT ${GAME_COLS} FROM games
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY sort_order ASC, id ASC`;
  const res = await query(sql, params);
  return res.rows;
}

export async function getById(id) {
  return queryOne(`SELECT ${GAME_COLS} FROM games WHERE id = $1`, [id]);
}

export async function listByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const res = await query(
    `SELECT ${GAME_COLS} FROM games WHERE id = ANY($1) ORDER BY sort_order ASC`,
    [ids],
  );
  return res.rows;
}

// 精选（首页推荐）：这里取前 N 个上架游戏作为示例，可按业务调整
export async function listFeatured(limit = 8) {
  const res = await query(
    `SELECT ${GAME_COLS} FROM games WHERE enabled = true
     ORDER BY sort_order ASC LIMIT $1`,
    [limit],
  );
  return res.rows;
}

export async function listCategories() {
  const res = await query(
    `SELECT category, COUNT(*)::int AS count FROM games
     WHERE enabled = true GROUP BY category ORDER BY count DESC`,
  );
  return res.rows;
}
