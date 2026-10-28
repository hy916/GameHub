import { queryOne } from "../db.js";

const MEMBERSHIP_COLS =
  "user_id, plan, status, started_at, expires_at, created_at, updated_at";

export async function getMembership(userId) {
  return queryOne(
    `SELECT ${MEMBERSHIP_COLS} FROM memberships WHERE user_id = $1`,
    [userId],
  );
}

// 激活/续费会员（支付成功后调用）。expiresAt 为空表示永久。
export async function activate(userId, { plan = "pro", expiresAt = null } = {}) {
  const res = await queryOne(
    `INSERT INTO memberships (user_id, plan, status, started_at, expires_at)
     VALUES ($1, $2, 'active', NOW(), $3)
     ON CONFLICT (user_id) DO UPDATE SET
       plan = EXCLUDED.plan,
       status = 'active',
       expires_at = EXCLUDED.expires_at,
       updated_at = NOW()
     RETURNING ${MEMBERSHIP_COLS}`,
    [userId, plan, expiresAt],
  );
  return res;
}

// 是否处于有效会员期（status=active 且未过期）
export async function isActiveMember(userId) {
  const row = await queryOne(
    `SELECT 1 FROM memberships
     WHERE user_id = $1 AND status = 'active'
       AND (expires_at IS NULL OR expires_at > NOW())`,
    [userId],
  );
  return Boolean(row);
}
