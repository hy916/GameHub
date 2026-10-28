import { normalizeError, AppError } from "../lib/errors.js";

// 全局错误处理：必须在「根」Fastify 实例上注册（不可放在子插件内，
// 否则不会覆盖同级路由插件）。所有异常归一成 { code, message } 结构，
// 绝不向客户端返回堆栈或内部实现细节。
export function setupErrorHandlers(fastify) {
  fastify.setErrorHandler((error, request, reply) => {
    const err = normalizeError(error);

    if (err.statusCode >= 500) {
      request.log.error(
        { err, reqId: request.id, path: request.routeOptions?.url },
        "未处理的服务器错误",
      );
    } else {
      request.log.info(
        { code: err.code, path: request.routeOptions?.url, reqId: request.id },
        `请求错误: ${err.message}`,
      );
    }

    const body = {
      code: err.code,
      message: err.message,
    };
    // 仅在校验错误时附带字段级细节
    if (err instanceof AppError && err.details) {
      body.details = err.details;
    }
    reply.code(err.statusCode).send(body);
  });

  // 未匹配的路由返回 404 规范结构
  fastify.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      code: "NOT_FOUND",
      message: `接口不存在: ${request.method} ${request.url}`,
    });
  });
}
