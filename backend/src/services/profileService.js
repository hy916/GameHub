import { ValidationError } from "../lib/errors.js";
import * as profileRepo from "../repositories/profileRepository.js";

const GENDERS = ["男", "女", "未知"];

export async function getProfile(userId) {
  const profile = await profileRepo.getByUserId(userId);
  if (!profile) throw new ValidationError("资料不存在");
  return profile;
}

export async function updateProfile(userId, patch) {
  const next = {};
  if (patch.nickname !== undefined) {
    const nickname = String(patch.nickname).trim().slice(0, 32);
    if (!nickname) throw new ValidationError("昵称不能为空");
    next.nickname = nickname;
  }
  if (patch.avatarUrl !== undefined) {
    next.avatarUrl =
      patch.avatarUrl === null ? null : String(patch.avatarUrl).slice(0, 512);
  }
  if (patch.gender !== undefined) {
    if (!GENDERS.includes(patch.gender)) {
      throw new ValidationError("性别取值不合法");
    }
    next.gender = patch.gender;
  }
  if (patch.signature !== undefined) {
    next.signature = String(patch.signature).trim().slice(0, 60);
  }
  return profileRepo.updateProfile(userId, next);
}

// 游戏结算奖励（金币 / 经验）
export async function addReward(userId, { coins = 0, exp = 0 } = {}) {
  return profileRepo.addReward(userId, { coins, exp });
}
