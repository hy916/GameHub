import { query, queryOne } from "../db.js";

const PROGRESS_COLS = "user_id, game_id, best_score, max_level, extra, updated_at";

export async function getProgress(userId, gameId) {
  return queryOne(
    `SELECT ${PROGRESS_COLS} FROM game_progress WHERE user_id = $1 AND game_id = $2`,
    [userId, gameId],
  );
}

export async function getAllProgress(userId) {
  const res = await query(
    `SELECT ${PROGRESS_COLS} FROM game_progress WHERE user_id = $1 ORDER BY updated_at DESC`,
    [userId],
  );
  return res.rows;
}

// 同步成绩：仅当新成绩更高时更新 best_score / max_level；extra 做浅合并。
export async function upsertProgress(userId, gameId, { bestScore, maxLevel, extra }) {
  const res = await query(
    `INSERT INTO game_progress (user_id, game_id, best_score, max_level, extra)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, game_id) DO UPDATE SET
       best_score = GREATEST(game_progress.best_score, EXCLUDED.best_score),
       max_level = GREATEST(game_progress.max_level, EXCLUDED.max_level),
       extra = game_progress.extra || EXCLUDED.extra,
       updated_at = NOW()
     RETURNING ${PROGRESS_COLS}`,
    [
      userId,
      gameId,
      Number(bestScore) || 0,
      Number(maxLevel) || 0,
      extra && typeof extra === "object" ? JSON.stringify(extra) : "{}",
    ],
  );
  return res.rows[0];
}

// 记录一次游玩：次数 +1，刷新最近游玩时间
export async function recordPlay(userId, gameId) {
  await query(
    `INSERT INTO play_stats (user_id, game_id, play_count, last_played_at)
     VALUES ($1, $2, 1, NOW())
     ON CONFLICT (user_id, game_id) DO UPDATE SET
       play_count = play_stats.play_count + 1,
       last_played_at = NOW()`,
    [userId, gameId],
  );
}

// 最近游玩：从 play_stats 取最近 N 个，并关联游戏信息
export async function listRecent(userId, limit = 20) {
  const res = await query(
    `SELECT g.id, g.title, g.category, g.icon_url, g.is_online, ps.play_count, ps.last_played_at
     FROM play_stats ps
     JOIN games g ON g.id = ps.game_id
     WHERE ps.user_id = $1
     ORDER BY ps.last_played_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return res.rows;
}

export async function listPlayStats(userId) {
  const res = await query(
    `SELECT game_id, play_count FROM play_stats WHERE user_id = $1`,
    [userId],
  );
  return res.rows;
}
