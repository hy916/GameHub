import { query } from "../db.js";

// 全局榜：按经验值(exp)排名，取前 N。附带昵称与头像。
export async function globalRanking(limit = 50) {
  const res = await query(
    `SELECT p.user_id, p.nickname, p.avatar_url, p.exp, p.coins,
            ROW_NUMBER() OVER (ORDER BY p.exp DESC, p.user_id ASC) AS rank
     FROM profiles p
     JOIN users u ON u.id = p.user_id AND u.status = 'active'
     ORDER BY p.exp DESC, p.user_id ASC
     LIMIT $1`,
    [limit],
  );
  return res.rows;
}

// 单游戏榜：按 best_score 排名，取前 N。
export async function gameRanking(gameId, limit = 50) {
  const res = await query(
    `SELECT gp.user_id, p.nickname, p.avatar_url, gp.best_score, gp.updated_at,
            ROW_NUMBER() OVER (ORDER BY gp.best_score DESC, gp.updated_at ASC) AS rank
     FROM game_progress gp
     JOIN profiles p ON p.user_id = gp.user_id
     JOIN users u ON u.id = gp.user_id AND u.status = 'active'
     WHERE gp.game_id = $1 AND gp.best_score > 0
     ORDER BY gp.best_score DESC, gp.updated_at ASC
     LIMIT $2`,
    [gameId, limit],
  );
  return res.rows;
}

// 查询某用户在两个榜单中的名次（无记录返回 null）
export async function userGlobalRank(userId) {
  const res = await query(
    `SELECT rank FROM (
       SELECT p.user_id,
              ROW_NUMBER() OVER (ORDER BY p.exp DESC, p.user_id ASC) AS rank
       FROM profiles p
       JOIN users u ON u.id = p.user_id AND u.status = 'active'
     ) t WHERE user_id = $1`,
    [userId],
  );
  return res.rows[0]?.rank ?? null;
}

export async function userGameRank(userId, gameId) {
  const res = await query(
    `SELECT rank FROM (
       SELECT gp.user_id,
              ROW_NUMBER() OVER (ORDER BY gp.best_score DESC, gp.updated_at ASC) AS rank
       FROM game_progress gp
       JOIN users u ON u.id = gp.user_id AND u.status = 'active'
       WHERE gp.game_id = $2 AND gp.best_score > 0
     ) t WHERE user_id = $1`,
    [userId, gameId],
  );
  return res.rows[0]?.rank ?? null;
}
