// 统一响应格式。成功：{ code: 0, data, message? }；失败由 errorHandler 统一输出。

export function ok(reply, data = null, message = "ok") {
  return reply.code(200).send({ code: 0, message, data });
}

export function created(reply, data = null, message = "created") {
  return reply.code(201).send({ code: 0, message, data });
}
