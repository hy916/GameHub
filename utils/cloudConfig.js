import AsyncStorage from "@react-native-async-storage/async-storage";

// 云端配置：后端基地址 + 令牌管理。
// 设计原则：本地永远是主；没有令牌 / 没联网时，云层静默空转，不影响本地玩法。

// 默认指向本机后端（Expo Web / 模拟器可用）。
// 真机调试或上线时，通过 setCloudBaseUrl() 或在 AsyncStorage 写入 "cloud_base_url" 覆盖。
export const DEFAULT_CLOUD_BASE_URL = "http://localhost:3001/api";

let baseUrlOverride = null;
let accessTokenCache = null;
let refreshTokenCache = null;

export async function getCloudBaseUrl() {
  if (baseUrlOverride) return baseUrlOverride;
  try {
    const v = await AsyncStorage.getItem("cloud_base_url");
    if (v) return v;
  } catch {
    /* 忽略 */
  }
  return DEFAULT_CLOUD_BASE_URL;
}

export function setCloudBaseUrl(url) {
  baseUrlOverride = url ? url.replace(/\/+$/, "") : null;
}

// ---- 令牌（内存缓存 + 持久化） ----
export async function loadTokens() {
  try {
    accessTokenCache = await AsyncStorage.getItem("cloud_token");
    refreshTokenCache = await AsyncStorage.getItem("cloud_refresh_token");
  } catch {
    /* 忽略 */
  }
}

export async function setTokens({ access, refresh } = {}) {
  accessTokenCache = access ?? null;
  refreshTokenCache = refresh ?? null;
  try {
    if (access) await AsyncStorage.setItem("cloud_token", access);
    else await AsyncStorage.removeItem("cloud_token");
    if (refresh) await AsyncStorage.setItem("cloud_refresh_token", refresh);
    else await AsyncStorage.removeItem("cloud_refresh_token");
  } catch {
    /* 忽略 */
  }
}

export async function getAccessToken() {
  if (accessTokenCache) return accessTokenCache;
  try {
    accessTokenCache = await AsyncStorage.getItem("cloud_token");
  } catch {
    /* 忽略 */
  }
  return accessTokenCache;
}

export async function getRefreshToken() {
  if (refreshTokenCache) return refreshTokenCache;
  try {
    refreshTokenCache = await AsyncStorage.getItem("cloud_refresh_token");
  } catch {
    /* 忽略 */
  }
  return refreshTokenCache;
}

export async function clearTokens() {
  accessTokenCache = null;
  refreshTokenCache = null;
  try {
    await AsyncStorage.removeItem("cloud_token");
    await AsyncStorage.removeItem("cloud_refresh_token");
  } catch {
    /* 忽略 */
  }
}

// 是否已登录（有访问令牌）
export async function isCloudLoggedIn() {
  return Boolean(await getAccessToken());
}
