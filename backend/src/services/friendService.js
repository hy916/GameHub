import { ConflictError, NotFoundError, ValidationError } from "../lib/errors.js";
import * as friendRepo from "../repositories/friendRepository.js";

export async function search(q, limit = 20) {
  if (!q || String(q).trim().length < 1) {
    throw new ValidationError("搜索关键字不能为空");
  }
  return friendRepo.searchUsers(String(q).trim(), limit);
}

export async function sendRequest(userId, targetUserId) {
  if (!targetUserId) throw new ValidationError("目标用户必填");
  try {
    return await friendRepo.sendRequest(userId, Number(targetUserId));
  } catch (err) {
    if (err.code === "SELF") throw new ValidationError(err.message);
    if (err.code === "NO_TARGET") throw new NotFoundError("用户不存在");
    throw err;
  }
}

export async function listRequests(userId) {
  const [incoming, outgoing] = await Promise.all([
    friendRepo.listIncomingRequests(userId),
    friendRepo.listOutgoingRequests(userId),
  ]);
  return { incoming, outgoing };
}

export async function accept(userId, requestId) {
  try {
    return await friendRepo.acceptRequest(userId, Number(requestId));
  } catch (err) {
    if (err.code === "NO_REQUEST") throw new NotFoundError("请求不存在或已处理");
    throw err;
  }
}

export async function decline(userId, requestId) {
  await friendRepo.declineRequest(userId, Number(requestId));
  return { success: true };
}

export async function listFriends(userId) {
  return friendRepo.listFriends(userId);
}

export async function remove(userId, friendId) {
  await friendRepo.removeFriend(userId, Number(friendId));
  return { success: true };
}
