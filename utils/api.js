import {
  getCloudBaseUrl,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "./cloudConfig.js";

// 轻量 HTTP 客户端：自动附带 Bearer 令牌，遇 401 自动用刷新令牌续期一次。
// 任何网络/服务端错误都向上抛出（调用方负责兜底），不影响本地逻辑。

async function rawFetch(path, options = {}) {
  const baseUrl = await getCloudBaseUrl();
  const res = await fetch(baseUrl + path, options);
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    /* 非 JSON 响应 */
  }
  if (!res.ok) {
    const err = new Error(payload?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = payload?.code;
    err.payload = payload;
    throw err;
  }
  return payload; // { code, message, data }
}

// 带鉴权与自动续期的请求；返回 res.data
async function request(path, { method = "GET", body, auth = true, _retry = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  let res;
  try {
    res = await rawFetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // 访问令牌失效：尝试刷新并重试一次
    if (
      !_retry &&
      auth &&
      err?.status === 401 &&
      (await getRefreshToken())
    ) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request(path, { method, body, auth, _retry: true });
      }
    }
    throw err;
  }
  return res?.data ?? null;
}

async function tryRefresh() {
  try {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return false;
    const payload = await rawFetch("/auth/refresh", {
      method: "POST",
      body: { refreshToken },
    });
    const d = payload?.data;
    if (d?.accessToken) {
      await setTokens({
        access: d.accessToken,
        refresh: d.refreshToken || refreshToken,
      });
      return true;
    }
  } catch {
    /* 刷新失败：保持未登录 */
  }
  return false;
}

// 健康检查：用于「服务器地址」设置里的连通性测试。
// 后端 /health 在根路径（不在 /api 下），因此剥掉末尾的 /api 再请求。
async function healthCheck() {
  const base = await getCloudBaseUrl();
  const origin = base.replace(/\/api\/?$/i, "");
  const res = await fetch(origin + "/health", { method: "GET" });
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    /* 非 JSON 响应 */
  }
  return { ok: res.ok, status: res.status, payload };
}

// ---- 导出接口方法（覆盖后端主要端点） ----
export const api = {
  request,
  pingHealth: healthCheck,

  // 认证
  async register(body) {
    const res = await rawFetch("/auth/register", {
      method: "POST",
      body,
    });
    const d = res?.data;
    if (d?.accessToken) await setTokens({ access: d.accessToken, refresh: d.refreshToken });
    return d;
  },
  async login(body) {
    const res = await rawFetch("/auth/login", { method: "POST", body });
    const d = res?.data;
    if (d?.accessToken) await setTokens({ access: d.accessToken, refresh: d.refreshToken });
    return d;
  },
  async logout(body) {
    try {
      await rawFetch("/auth/logout", { method: "POST", body });
    } catch {
      /* 忽略 */
    }
  },
  me: () => request("/auth/me"),
  refresh: (refreshToken) => tryRefresh(),

  // 云端同步
  getSync: () => request("/sync"),
  postFavorites: (ids) => request("/sync/favorites", { method: "POST", body: { ids } }),
  postProgress: (p) => request("/sync/progress", { method: "POST", body: p }),
  postPlay: (p) => request("/sync/play", { method: "POST", body: p }),

  // 资料
  getProfile: () => request("/profile"),
  patchProfile: (patch) => request("/profile", { method: "PATCH", body: patch }),
  reward: (r) => request("/profile/reward", { method: "POST", body: r }),

  // 游戏目录
  listGames: (q) => request("/games" + (q ? "?" + new URLSearchParams(q) : "")),
  getGame: (id) => request("/games/" + encodeURIComponent(id)),

  // 榜单
  globalRanking: (limit) => request("/leaderboard" + (limit ? `?limit=${limit}` : "")),
  gameRanking: (id, limit) =>
    request("/leaderboard/" + encodeURIComponent(id) + (limit ? `?limit=${limit}` : "")),
  myRanks: () => request("/leaderboard/me/ranks"),

  // 好友
  searchFriends: (q) => request("/friends/search?q=" + encodeURIComponent(q)),
  listFriends: () => request("/friends"),
  listRequests: () => request("/friends/requests"),
  sendFriendRequest: (userId) =>
    request("/friends/requests", { method: "POST", body: { userId } }),
  acceptFriend: (requestId) =>
    request(`/friends/requests/${requestId}/accept`, { method: "POST" }),
  declineFriend: (requestId) =>
    request(`/friends/requests/${requestId}/decline`, { method: "POST" }),
  removeFriend: (userId) => request("/friends/" + userId, { method: "DELETE" }),

  // 会员
  getMembership: () => request("/membership"),
  activateMembership: (body) =>
    request("/membership/activate", { method: "POST", body }),
};
