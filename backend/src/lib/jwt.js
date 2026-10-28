import jwt from "jsonwebtoken";
import { config } from "../config.js";

// 仅签发 / 校验「访问令牌」（短时效 JWT）。
// 刷新令牌为服务端存储的随机串（见 authService），可随时吊销。

export function signAccessToken(userId) {
  return jwt.sign(
    { sub: String(userId), type: "access" },
    config.JWT_ACCESS_SECRET,
    { expiresIn: config.JWT_ACCESS_TTL },
  );
}

export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, config.JWT_ACCESS_SECRET);
    if (payload.type !== "access") {
      throw new Error("令牌类型错误");
    }
    return payload;
  } catch (err) {
    // 统一抛出去，由调用方（auth 插件）转成 401
    throw err;
  }
}
