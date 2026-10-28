// 类型化错误体系。所有业务错误都带 HTTP 状态码与稳定 code，
// 全局错误处理中间件据此返回规范化的错误结构（绝不向客户端泄露堆栈/内部细节）。

export class AppError extends Error {
  constructor(message, statusCode = 500, code = "INTERNAL_ERROR") {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.expose = true; // 是否可安全地返回给客户端
  }
}

// 400 输入校验失败
export class ValidationError extends AppError {
  constructor(message = "请求参数不合法", details) {
    super(message, 400, "VALIDATION_ERROR");
    this.details = details;
  }
}

// 401 未认证
export class UnauthorizedError extends AppError {
  constructor(message = "未登录或登录已过期") {
    super(message, 401, "UNAUTHORIZED");
  }
}

// 403 无权限
export class ForbiddenError extends AppError {
  constructor(message = "没有权限执行该操作") {
    super(message, 403, "FORBIDDEN");
  }
}

// 404 资源不存在
export class NotFoundError extends AppError {
  constructor(message = "资源不存在") {
    super(message, 404, "NOT_FOUND");
  }
}

// 409 冲突（如用户名已存在、重复好友请求）
export class ConflictError extends AppError {
  constructor(message = "资源冲突") {
    super(message, 409, "CONFLICT");
  }
}

// 429 限流
export class TooManyRequestsError extends AppError {
  constructor(message = "请求过于频繁，请稍后再试") {
    super(message, 429, "RATE_LIMITED");
  }
}

// 将未知错误归一化，避免泄露内部信息
export function normalizeError(err) {
  if (err instanceof AppError) return err;
  // 数据库唯一约束等常见错误映射到友好提示
  if (err?.code === "23505") {
    return new ConflictError("数据已存在，请勿重复提交");
  }
  if (err?.code === "23503") {
    return new NotFoundError("关联的资源不存在");
  }
  if (err?.code === "23502") {
    return new ValidationError("缺少必填字段");
  }
  // 其余一律按 500 处理，但 message 不对外暴露
  const internal = new AppError("服务器内部错误", 500, "INTERNAL_ERROR");
  internal.cause = err;
  return internal;
}
