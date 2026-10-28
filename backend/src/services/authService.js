import crypto from "node:crypto";
import { config } from "../config.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { signAccessToken } from "../lib/jwt.js";
import { ConflictError, UnauthorizedError, ValidationError } from "../lib/errors.js";
import * as userRepo from "../repositories/userRepository.js";
import * as profileRepo from "../repositories/profileRepository.js";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;

function hashToken(raw) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// 签发一次会话：返回访问令牌 + 原始刷新令牌（刷新令牌仅此一次明文返回）
async function issueSession(userId, meta = {}) {
  const accessToken = signAccessToken(userId);
  const refreshRaw = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + config.JWT_REFRESH_TTL * 1000);
  await userRepo.insertRefreshToken({
    userId,
    tokenHash: hashToken(refreshRaw),
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });
  return { accessToken, refreshToken: refreshRaw };
}

export async function register({ username, password, nickname, email }) {
  if (!username || !USERNAME_RE.test(username)) {
    throw new ValidationError(
      "用户名需为 3-32 位字母、数字或下划线",
    );
  }
  if (!password || String(password).length < 6) {
    throw new ValidationError("密码至少 6 位");
  }
  const existing = await userRepo.findByUsername(username);
  if (existing) {
    throw new ConflictError("该用户名已被注册");
  }
  if (email) {
    const byEmail = await userRepo.findByEmail(email);
    if (byEmail) {
      throw new ConflictError("该邮箱已被注册");
    }
  }
  const passwordHash = await hashPassword(password);
  const user = await userRepo.createUser({
    username,
    email,
    passwordHash,
  });
  if (nickname) {
    await profileRepo.updateProfile(user.id, { nickname });
  }
  const profile = await profileRepo.getByUserId(user.id);
  const tokens = await issueSession(user.id);
  return { ...tokens, user: publicUser(user), profile };
}

export async function login({ username, password }) {
  if (!username || !password) {
    throw new ValidationError("用户名和密码必填");
  }
  const user = await userRepo.findByUsername(username);
  if (!user || user.status !== "active") {
    // 统一错误，避免泄露用户名是否存在
    throw new UnauthorizedError("用户名或密码错误");
  }
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    throw new UnauthorizedError("用户名或密码错误");
  }
  const profile = await profileRepo.getByUserId(user.id);
  const tokens = await issueSession(user.id);
  return { ...tokens, user: publicUser(user), profile };
}

export async function refresh(refreshToken) {
  if (!refreshToken) {
    throw new UnauthorizedError("缺少刷新令牌");
  }
  const record = await userRepo.findValidRefreshToken(hashToken(refreshToken));
  if (!record) {
    throw new UnauthorizedError("刷新令牌无效或已过期");
  }
  // 旋转：吊销旧令牌，签发新会话
  await userRepo.revokeRefreshToken(hashToken(refreshToken));
  const user = await userRepo.findById(record.user_id);
  if (!user || user.status !== "active") {
    throw new UnauthorizedError("账号不可用");
  }
  const profile = await profileRepo.getByUserId(user.id);
  const tokens = await issueSession(user.id);
  return { ...tokens, user: publicUser(user), profile };
}

export async function logout(refreshToken) {
  if (refreshToken) {
    await userRepo.revokeRefreshToken(hashToken(refreshToken));
  }
  return { success: true };
}

export async function logoutAll(userId) {
  await userRepo.revokeAllRefreshTokens(userId);
  return { success: true };
}

export async function me(userId) {
  const user = await userRepo.findById(userId);
  if (!user) throw new UnauthorizedError("账号不存在");
  const profile = await profileRepo.getByUserId(userId);
  return { user: publicUser(user), profile };
}

function publicUser(user) {
  const { password_hash, ...rest } = user;
  return rest;
}
