# GameHub 后端服务

GameHub「聚玩」小游戏合集的云端后端。为现有 Expo / React Native 客户端补齐此前未接入的云端能力：**账号登录、玩家资料云端同步、游戏目录、收藏 / 进度 / 成绩、全球榜与单游戏榜、好友系统、会员状态，以及在线实时对战（WebSocket 匹配 + 房间）**。

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 运行时 | Node.js (≥18.18) | 与前端 JS 生态一致 |
| Web 框架 | Fastify v4 | 内置校验、日志、高性能 |
| 数据库 | PostgreSQL 16 | 本地用 Docker，上线改 `DATABASE_URL` 即可 |
| ORM/SQL | 手写 SQL 迁移 + `pg` 连接池 | 透明、可直接部署，零方言漂移 |
| 鉴权 | JWT（短时效访问令牌 + 服务端刷新令牌） | 刷新令牌可吊销 |
| 实时 | `ws`（原生 WebSocket） | 对接客户端 `OnlineContext` 协议 |
| 校验 | Zod | 边界统一校验 |
| 日志 | Pino（Fastify 内置） | 结构化 JSON，带请求 ID |

## 目录结构

```
backend/
├── docker-compose.yml        # 本地整栈：PostgreSQL + 后端（一键构建运行）
├── .env.example              # 环境变量模板（复制为 .env，勿提交真实密钥）
├── db/
│   ├── migrate.js            # 迁移运行器（幂等、可回滚记录）
│   └── migrations/           # 0001 建表 / 0002 游戏种子
├── src/
│   ├── index.js              # 启动入口 + 优雅停机
│   ├── app.js                # 装配插件与路由
│   ├── config.js             # 环境变量集中校验
│   ├── db.js                 # pg 连接池 + 健康检查
│   ├── plugins/              # auth / errorHandler（根实例注册）
│   ├── lib/                  # errors / jwt / password / response
│   ├── repositories/         # 数据访问（SQL）
│   ├── services/             # 业务逻辑
│   ├── routes/               # 控制器（HTTP 接口）
│   └── realtime/             # WebSocket 网关 / 匹配器 / 房间
└── scripts/smoke.js          # 端到端冒烟测试
```

分层约定：**控制器（routes）不写业务逻辑 → 服务层（services）承载规则 → 仓储层（repositories）只做 SQL**，服务层不依赖 HTTP 对象。

## 本地启动

### 1. 准备数据库（二选一）

**方式 A：Docker（推荐）**
```bash
docker compose up -d          # 启动 PostgreSQL（gamehub/gamehub @ 5432）
```

**方式 B：本机已装 PostgreSQL**
```sql
CREATE ROLE gamehub WITH LOGIN PASSWORD 'gamehub';
CREATE DATABASE gamehub OWNER gamehub;
```

### 2. 安装依赖与配置
```bash
npm install
cp .env.example .env          # 按需修改；.env 已被 .gitignore 忽略
```

### 3. 执行迁移（建表 + 游戏种子）
```bash
npm run migrate               # 首次会建表并写入 59 款游戏
```

### 4. 启动服务
```bash
npm run dev                   # 开发模式（node --watch）
# 或
npm start                     # 生产模式
```
服务默认监听 `http://localhost:3001`，WebSocket 同端口路径 `/ws`。

### 5. 冒烟测试
```bash
npm run smoke                 # 需数据库已就绪
```

## 整栈 Docker 运行（推荐：零本机 Node / 数据库依赖）

除上面的「本地启动」（后端跑在本机 Node、数据库用 Docker）外，仓库提供**整栈 Docker 方案**：一条命令同时构建并启动 PostgreSQL 与后端镜像，数据库迁移在容器启动时自动执行，本机无需安装 Node 或 PostgreSQL。

### 前置

- 已安装并启动 **Docker Desktop**（macOS 在「应用程序」里）。
- 若 shell 里敲 `docker` 提示 `command not found`（Docker Desktop 未把 CLI 加入 PATH 时常见），做一次性修复：

  ```bash
  ln -s /Applications/Docker.app/Contents/Resources/bin/docker ~/.local/bin/docker
  ln -s /Applications/Docker.app/Contents/Resources/bin/docker-credential-desktop ~/.local/bin/docker-credential-desktop
  ```

  `~/.local/bin` 已在本机 zsh 的 `PATH` 中（见 `~/.zshrc`）；若仍不在，把 `export PATH="$HOME/.local/bin:$PATH"` 加进 `~/.zshrc` 并重新打开终端即可。修复后 `docker` 直接可用，无需每次 export。

### 启动整栈

```bash
cd backend
docker compose up -d --build    # 构建后端镜像并后台启动 PostgreSQL + 后端
docker compose ps               # 查看状态（postgres / backend 均应 healthy）
docker compose logs -f backend  # 看后端日志（含迁移执行记录）
```

首次会拉取 `postgres:16-alpine` 与 `node:20-alpine` 基础镜像（网络不佳可重试，已下载的层会缓存）。后端容器启动即执行迁移（`RUN_MIGRATIONS_ON_BOOT=true`），无需手动 `npm run migrate`。

### 验证

```bash
curl http://localhost:3001/health   # {"code":0,...,"status":"ok"}
curl http://localhost:3001/ready     # {"code":0,...,"status":"ready","db":"up"}
```

后端监听容器内的 `0.0.0.0:3001` 并映射到宿主机 `3001`。**Expo 模拟器与后端在同一台机器上**时，客户端默认基址 `http://localhost:3001/api` 可直接连通；真机调试请把 `utils/cloudConfig.js` 里的 `localhost` 换成 Mac 的局域网 IP。

### 端到端快速验证（可选）

```bash
# 注册
curl -X POST http://localhost:3001/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"secret123","nickname":"阿狸"}'
# 用返回里的 accessToken 拉一次云端快照
curl http://localhost:3001/api/sync -H 'Authorization: Bearer <accessToken>'
```

### 日常运维

```bash
docker compose down          # 停止（保留数据库数据卷）
docker compose down -v       # 停止并清空数据库（危险，会丢数据）
docker compose restart       # 重启
```

### 备注

- 若构建时报 `failed to update builder last activity time: rename ... operation not permitted`，是 BuildKit/buildx 在特定受限环境下的已知问题，临时用 `DOCKER_BUILDKIT=0 docker compose up -d --build` 走经典 builder 即可。
- 本整栈方案仅用于**本地 / 测试**。生产部署见下方「上线部署」。

## 常用脚本

| 命令 | 作用 |
|---|---|
| `npm start` | 启动服务 |
| `npm run dev` | 开发模式热重载 |
| `npm run migrate` | 执行未应用的数据库迁移 |
| `npm run migrate:status` | 查看迁移状态 |
| `npm run smoke` | 端到端冒烟测试 |

## 上线部署

1. 准备托管的 PostgreSQL（Supabase / Neon / RDS / 阿里云 等），拿到连接串。
2. 把环境变量替换为生产值：
   - `DATABASE_URL` 指向云数据库
   - `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` 换成强随机值（`openssl rand -base64 48`）
   - `CORS_ORIGINS` 填前端真实域名（不要用 `*`）
   - `NODE_ENV=production`
   - `RUN_MIGRATIONS_ON_BOOT=false`，改由 CI/CD 执行 `npm run migrate`
3. 构建并启动：`npm install --omit=dev && npm start`。
4. 建议前置反向代理（Nginx / Caddy）终止 HTTPS，并配置健康检查到 `/ready`。

## 接口总览

完整字段与示例见 [`API.md`](./API.md)。所有接口统一返回：

```json
{ "code": 0, "message": "ok", "data": {} }   // 成功
{ "code": "UNAUTHORIZED", "message": "..." }  // 失败（绝不包含堆栈/内部细节）
```

实时对战 WebSocket 协议见 API.md 末尾。
