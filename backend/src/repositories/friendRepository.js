import { query, queryOne, withTransaction } from "../db.js";

// 公开资料投影（不含密码等敏感字段）
const PROFILE_PROJECTION = `
  u.id, u.username, p.nickname, p.avatar_url, p.gender, p.exp
`;

// 搜索用户：按用户名/昵称模糊匹配（用于加好友前查找）
export async function searchUsers(q, limit = 20) {
  const like = `%${q}%`;
  const res = await query(
    `SELECT ${PROFILE_PROJECTION}
     FROM users u JOIN profiles p ON p.user_id = u.id
     WHERE u.status = 'active'
       AND (u.username ILIKE $1 OR p.nickname ILIKE $1)
     ORDER BY p.exp DESC
     LIMIT $2`,
    [like, limit],
  );
  return res.rows;
}

export async function getUserPublic(userId) {
  return queryOne(
    `SELECT ${PROFILE_PROJECTION}
     FROM users u JOIN profiles p ON p.user_id = u.id
     WHERE u.id = $1 AND u.status = 'active'`,
    [userId],
  );
}

// 是否存在任意方向的关系行
async function findRelation(userId, friendId) {
  return queryOne(
    `SELECT * FROM friends
     WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)
     LIMIT 1`,
    [userId, friendId],
  );
}

// 发送好友请求。返回 { status, requestId }。
export async function sendRequest(userId, friendId) {
  return withTransaction(async (client) => {
    if (userId === friendId) {
      const e = new Error("不能添加自己为好友");
      e.code = "SELF";
      throw e;
    }
    const target = await client.query(
      "SELECT id FROM users WHERE id = $1 AND status = 'active'",
      [friendId],
    );
    if (target.rowCount === 0) {
      const e = new Error("用户不存在");
      e.code = "NO_TARGET";
      throw e;
    }
    const existing = await client.query(
      `SELECT * FROM friends
       WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)
       LIMIT 1`,
      [userId, friendId],
    );
    const rel = existing.rows[0];
    if (rel) {
      if (rel.status === "accepted") {
        return { status: "already_friends" };
      }
      if (rel.user_id === userId && rel.status === "pending") {
        return { status: "pending_sent" };
      }
      // 对方已向我们发起请求 -> 直接接受
      if (rel.user_id === friendId && rel.status === "pending") {
        await acceptRelation(client, userId, friendId);
        return { status: "accepted" };
      }
    }
    const ins = await client.query(
      `INSERT INTO friends (user_id, friend_id, status) VALUES ($1, $2, 'pending')
       RETURNING id`,
      [userId, friendId],
    );
    return { status: "pending_sent", requestId: ins.rows[0].id };
  });
}

// 内部：将两方向都置为 accepted（事务内）
async function acceptRelation(client, userId, friendId) {
  await client.query(
    `INSERT INTO friends (user_id, friend_id, status) VALUES ($1, $2, 'accepted')
     ON CONFLICT (user_id, friend_id) DO UPDATE SET status = 'accepted', updated_at = NOW()`,
    [userId, friendId],
  );
  await client.query(
    `INSERT INTO friends (user_id, friend_id, status) VALUES ($2, $1, 'accepted')
     ON CONFLICT (user_id, friend_id) DO UPDATE SET status = 'accepted', updated_at = NOW()`,
    [userId, friendId],
  );
}

// 待处理请求（我收到的）
export async function listIncomingRequests(userId) {
  const res = await query(
    `SELECT f.id AS request_id, f.created_at,
            u.id AS user_id, u.username, p.nickname, p.avatar_url, p.gender, p.exp
     FROM friends f
     JOIN users u ON u.id = f.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE f.friend_id = $1 AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId],
  );
  return res.rows;
}

// 我发出的待处理请求
export async function listOutgoingRequests(userId) {
  const res = await query(
    `SELECT f.id AS request_id, f.created_at,
            u.id AS user_id, u.username, p.nickname, p.avatar_url
     FROM friends f
     JOIN users u ON u.id = f.friend_id
     JOIN profiles p ON p.user_id = u.id
     WHERE f.user_id = $1 AND f.status = 'pending'
     ORDER BY f.created_at DESC`,
    [userId],
  );
  return res.rows;
}

export async function acceptRequest(userId, requestId) {
  return withTransaction(async (client) => {
    const req = await client.query(
      `SELECT * FROM friends WHERE id = $1 AND friend_id = $2 AND status = 'pending'`,
      [requestId, userId],
    );
    if (req.rowCount === 0) {
      const e = new Error("请求不存在或已处理");
      e.code = "NO_REQUEST";
      throw e;
    }
    const requesterId = req.rows[0].user_id;
    await acceptRelation(client, userId, requesterId);
    return { status: "accepted" };
  });
}

export async function declineRequest(userId, requestId) {
  await query(
    `DELETE FROM friends WHERE id = $1 AND friend_id = $2 AND status = 'pending'`,
    [requestId, userId],
  );
}

// 好友列表（双向 accepted）
export async function listFriends(userId) {
  const res = await query(
    `SELECT u.id, u.username, p.nickname, p.avatar_url, p.gender, p.exp,
            f.updated_at AS friend_since
     FROM friends f
     JOIN users u ON u.id = f.friend_id
     JOIN profiles p ON p.user_id = u.id
     WHERE f.user_id = $1 AND f.status = 'accepted'
     UNION
     SELECT u.id, u.username, p.nickname, p.avatar_url, p.gender, p.exp,
            f.updated_at AS friend_since
     FROM friends f
     JOIN users u ON u.id = f.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE f.friend_id = $1 AND f.status = 'accepted'
     ORDER BY nickname ASC`,
    [userId],
  );
  return res.rows;
}

export async function removeFriend(userId, friendId) {
  await query(
    `DELETE FROM friends
     WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`,
    [userId, friendId],
  );
}

export async function areFriends(userId, friendId) {
  const row = await queryOne(
    `SELECT 1 FROM friends
     WHERE ((user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1))
       AND status = 'accepted'`,
    [userId, friendId],
  );
  return Boolean(row);
}
