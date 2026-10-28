import { ValidationError } from "../lib/errors.js";
import * as membershipRepo from "../repositories/membershipRepository.js";

const PLANS = ["free", "pro", "monthly", "yearly"];

export async function getMembership(userId) {
  const m = await membershipRepo.getMembership(userId);
  if (!m) {
    // 兜底：没有则视为免费会员
    return { plan: "free", status: "active", expiresAt: null };
  }
  // 计算是否有效（status=active 且未过期）
  const valid =
    m.status === "active" && (!m.expires_at || new Date(m.expires_at) > new Date());
  return { ...m, valid };
}

// 激活会员（真实支付需由支付网关 webhook 调用；此处提供手动接口以便联调）
export async function activate(userId, { plan = "pro", expiresAt = null } = {}) {
  if (!PLANS.includes(plan)) {
    throw new ValidationError("会员套餐不合法");
  }
  if (expiresAt && isNaN(Date.parse(expiresAt))) {
    throw new ValidationError("过期时间格式不合法");
  }
  const result = await membershipRepo.activate(userId, {
    plan,
    expiresAt: expiresAt ? new Date(expiresAt) : null,
  });
  return result;
}
