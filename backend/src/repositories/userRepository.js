import { query, queryOne, withTransaction } from "../db.js";

// 用户账号相关 SQL。密码哈希、刷新令牌均在此处理。密码字段绝不返回到业务层之外。
const USER_SAFE_COLS = "id, username, email, status, created_at, updated_at";

export async function createUser({ username, email, passwordHash }) {
  return withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO users (username, email, password_hash, status)
       VALUES ($1, $2, $3, 'active') RETURNING ${USER_SAFE_COLS}`,
      [username, email ?? null, passwordHash],
    );
    const user = userRes.rows[0];
    // 创建账号时同步初始化资料行（默认昵称=用户名，便于首登体验）
    await client.query(
      `INSERT INTO profiles (user_id, nickname) VALUES ($1, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [user.id, username],
    );
    // 默认会员（free）
    await client.query(
      `INSERT INTO memberships (user_id, plan, status) VALUES ($1, 'free', 'active')
       ON CONFLICT (user_id) DO NOTHING`,
      [user.id],
    );
    return user;
  });
}

export async function findByUsername(username) {
  return queryOne("SELECT * FROM users WHERE username = $1", [username]);
}

export async function findByEmail(email) {
  return queryOne("SELECT * FROM users WHERE email = $1", [email]);
}

export async function findById(id) {
  return queryOne(`SELECT ${USER_SAFE_COLS} FROM users WHERE id = $1`, [id]);
}

export async function insertRefreshToken({
  userId,
  tokenHash,
  expiresAt,
  ip,
  userAgent,
}) {
  const res = await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, tokenHash, expiresAt, ip ?? null, userAgent ?? null],
  );
  return res.rows[0].id;
}

export async function findValidRefreshToken(tokenHash) {
  return queryOne(
    `SELECT * FROM refresh_tokens
     WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
    [tokenHash],
  );
}

export async function revokeRefreshToken(tokenHash) {
  await query(
    `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1`,
    [tokenHash],
  );
}

export async function revokeAllRefreshTokens(userId) {
  await query(
    `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
}
