import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

// 云端配置：后端基地址 + 令牌管理。
// 设计原则：本地永远是主；没有令牌 / 没联网时，云层静默空转，不影响本地玩法。

// 默认指向本机后端（Expo Web / 模拟器可用）。
// 真机联调：优先自动探测开发机 IP；也可在「云端账号」页手动设置，或用构建期环境变量覆盖。
export const DEFAULT_CLOUD_BASE_URL = "http://localhost:3001/api";

const CLOUD_BASE_URL_KEY = "cloud_base_url";
const BACKEND_PORT = 3001;
const API_SUFFIX = "/api";

// 构建期环境变量（生产部署用）：EXPO_PUBLIC_CLOUD_BASE_URL=http://api.example.com/api
const ENV_BASE_URL = normalizeUrl(process.env.EXPO_PUBLIC_CLOUD_BASE_URL);

let baseUrlOverride = null;

function normalizeUrl(url) {
  if (!url) return "";
  return String(url).trim().replace(/\/+$/, "");
}

// 开发期自动探测：从 Expo 的 hostUri（形如 192.168.1.10:8081）取开发机 IP，
// 拼上后端端口与 /api 前缀，让真机/模拟器在开发时免手填即可连上电脑上的 Docker 后端。
export function detectDevBaseUrl() {
  try {
    const hostUri =
      Constants?.expoConfig?.hostUri ||
      Constants?.expoGoConfig?.debuggerHost ||
      "";
    const host = String(hostUri).split(":")[0];
    if (!host) return "";
    // 本机回环用 localhost 更稳（Web / 部分模拟器）
    return `http://${host}:${BACKEND_PORT}${API_SUFFIX}`;
  } catch {
    return "";
  }
}
let accessTokenCache = null;
let refreshTokenCache = null;

// 解析顺序：内存覆盖 > 构建期环境变量 > 持久化设置 > 开发期自动探测 > 默认值
export async function getCloudBaseUrl() {
  if (baseUrlOverride) return baseUrlOverride;
  if (ENV_BASE_URL) return ENV_BASE_URL;
  try {
    const v = normalizeUrl(await AsyncStorage.getItem(CLOUD_BASE_URL_KEY));
    if (v) return v;
  } catch {
    /* 忽略 */
  }
  const detected = detectDevBaseUrl();
  if (detected) return detected;
  return DEFAULT_CLOUD_BASE_URL;
}

// 仅设置内存覆盖（本次会话立即生效，不落盘）
export function setCloudBaseUrl(url) {
  baseUrlOverride = normalizeUrl(url) || null;
}

// 持久化 + 立即生效；传空则清除覆盖，回落到自动探测/默认值
export async function saveCloudBaseUrl(url) {
  const v = normalizeUrl(url);
  baseUrlOverride = v || null;
  try {
    if (v) await AsyncStorage.setItem(CLOUD_BASE_URL_KEY, v);
    else await AsyncStorage.removeItem(CLOUD_BASE_URL_KEY);
  } catch {
    /* 忽略 */
  }
  return v;
}

// 恢复自动探测：清除持久化与内存覆盖
export async function clearCloudBaseUrl() {
  return saveCloudBaseUrl("");
}

// 当前是否处于"手动/环境变量"覆盖状态（UI 提示用）
export async function isBaseUrlOverridden() {
  if (baseUrlOverride || ENV_BASE_URL) return true;
  try {
    return Boolean(normalizeUrl(await AsyncStorage.getItem(CLOUD_BASE_URL_KEY)));
  } catch {
    return false;
  }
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
