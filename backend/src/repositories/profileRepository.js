import { queryOne } from "../db.js";

const PROFILE_COLS = "user_id, nickname, avatar_url, gender, signature, coins, exp, created_at, updated_at";

export async function getByUserId(userId) {
  return queryOne(`SELECT ${PROFILE_COLS} FROM profiles WHERE user_id = $1`, [
    userId,
  ]);
}

const GENDERS = ["男", "女", "未知"];

export async function updateProfile(userId, patch) {
  const fields = [];
  const params = [];
  let idx = 1;
  if (patch.nickname !== undefined) {
    fields.push(`nickname = $${idx++}`);
    params.push(patch.nickname);
  }
  if (patch.avatarUrl !== undefined) {
    fields.push(`avatar_url = $${idx++}`);
    params.push(patch.avatarUrl ?? null);
  }
  if (patch.gender !== undefined && GENDERS.includes(patch.gender)) {
    fields.push(`gender = $${idx++}`);
    params.push(patch.gender);
  }
  if (patch.signature !== undefined) {
    fields.push(`signature = $${idx++}`);
    params.push(patch.signature);
  }
  if (fields.length === 0) {
    return getByUserId(userId);
  }
  fields.push(`updated_at = NOW()`);
  params.push(userId);
  return queryOne(
    `UPDATE profiles SET ${fields.join(", ")} WHERE user_id = $${idx}
     RETURNING ${PROFILE_COLS}`,
    params,
  );
}

// 游戏结算后发放金币/经验
export async function addReward(userId, { coins = 0, exp = 0 } = {}) {
  return queryOne(
    `UPDATE profiles
     SET coins = coins + $1, exp = exp + $2, updated_at = NOW()
     WHERE user_id = $3
     RETURNING ${PROFILE_COLS}`,
    [Number(coins) || 0, Number(exp) || 0, userId],
  );
}
