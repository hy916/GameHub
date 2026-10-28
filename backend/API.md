# GameHub 后端 API 文档

- Base URL：`http://localhost:3001/api`
- WebSocket：`ws://localhost:3001/ws`（鉴权见末尾）
- 统一响应：`{ "code": 0, "message": "ok", "data": ... }`；错误：`{ "code": "CODE", "message": "..." }`
- 需要登录的接口在 Header 带：`Authorization: Bearer <accessToken>`

---

## 1. 认证 `auth`

### 注册
`POST /auth/register`
```json
{ "username": "player1", "password": "secret123", "nickname": "小明", "email": "a@b.com" }
```
→ `200` `{ data: { accessToken, refreshToken, user:{id,username,...}, profile } }`

### 登录
`POST /auth/login`
```json
{ "username": "player1", "password": "secret123" }
```
→ `200` `{ data: { accessToken, refreshToken, user, profile } }`

### 刷新令牌
`POST /auth/refresh`
```json
{ "refreshToken": "<refreshToken>" }
```
→ `200` 返回新的 `accessToken` + `refreshToken`（旧刷新令牌被吊销，令牌轮换）

### 退出登录
`POST /auth/logout` `{ "refreshToken": "..." }` → `200`

### 当前账号
`GET /auth/me`（需登录）→ `200` `{ data: { user, profile } }`

---

## 2. 资料 `profile`（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/profile` | 读取资料 |
| PATCH | `/profile` | 修改 `{ nickname?, avatarUrl?, gender?, signature? }` |
| POST | `/profile/reward` | 结算奖励 `{ coins?, exp? }` |

---

## 3. 云端同步 `sync`（需登录）

替代客户端本地 SQLite（`utils/storage.js`）。登录后客户端拉取一次覆盖本地。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/sync` | 全量快照：`{ profile, favorites:[gameId], progress:[...], playStats:{}, recent:[...] }` |
| POST | `/sync/favorites` | 覆盖收藏 `{ ids:[gameId,...] }` |
| POST | `/sync/progress` | 同步单游戏成绩 `{ gameId, bestScore?, maxLevel?, extra? }`（仅更高才更新） |
| POST | `/sync/play` | 记录一次游玩 `{ gameId, title? }` |
| GET | `/sync/progress` | 全部进度 |
| GET | `/sync/recent` | 最近游玩 |

---

## 4. 游戏目录 `games`（公开）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/games?category=棋类&online=true` | 列表 + 分类统计 |
| GET | `/games/featured?limit=8` | 精选 |
| GET | `/games/:id` | 详情 |

`category` 取值：益智 / 消除 / 棋类 / 动作 / 卡牌 / 趣味。

---

## 5. 收藏 `favorites`（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/favorites` | 收藏列表（含游戏详情） |
| POST | `/favorites` | `{ "gameId": "gomoku" }` 添加 |
| DELETE | `/favorites/:gameId` | 移除 |

---

## 6. 进度 / 成绩 `progress`（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/progress` | 全部进度 |
| GET | `/progress/:gameId` | 单游戏进度 |
| PUT | `/progress/:gameId` | 同步成绩（同 `/sync/progress`） |

`data` 形如：`{ bestScore, maxLevel, extra:{...} }`，`extra` 为 JSONB，存各游戏差异化进度。

---

## 7. 榜单 `leaderboard`（公开）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/leaderboard?limit=50` | 全球榜（按经验 exp） |
| GET | `/leaderboard/:gameId?limit=50` | 单游戏榜（按 best_score） |
| GET | `/leaderboard/me/ranks` | 我的名次（需登录） |

`ranks` 每项：`{ rank, user_id, nickname, avatar_url, exp/best_score }`

---

## 8. 好友 `friends`（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/friends/search?q=小明` | 搜索用户 |
| GET | `/friends` | 好友列表 |
| GET | `/friends/requests` | 收到的 / 发出的请求 |
| POST | `/friends/requests` | `{ "userId": 123 }` 发起请求 |
| POST | `/friends/requests/:requestId/accept` | 接受 |
| POST | `/friends/requests/:requestId/decline` | 拒绝 |
| DELETE | `/friends/:userId` | 删除好友 |

逻辑：发起→对方收到 pending→接受后双方 `accepted`；若对方已向你发起，则自动接受。

---

## 9. 会员 `membership`（需登录）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/membership` | 查询状态 `{ plan, status, expiresAt, valid }` |
| POST | `/membership/activate` | 激活/续费 `{ plan?, expiresAt? }`（联调用；真实支付由网关 webhook 调用） |

---

## 10. 健康检查

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 存活探针（不查库） |
| GET | `/ready` | 就绪探针（查库连通性，未就绪返回 503） |

---

## 11. 实时对战 WebSocket（`/ws`）

对接客户端 `OnlineContext` 协议。连接即鉴权：

**鉴权**：连接时带 `?token=<accessToken>`；或连接后首条消息 `{ "type":"auth", "token":"..." }`。
连接成功后服务端推送 `{ "type":"authed", "user":{...} }`。

**客户端 → 服务端**

| type | 字段 | 说明 |
|---|---|---|
| `find_match` | `game` | 发起匹配（如 `gomoku`） |
| `cancel_match` | — | 取消匹配 |
| `move` | 任意落子字段 | 转发给对手（严格回合制自动校验轮次） |
| `phrase` | `key` | 发送表情/短语 |
| `restart_offer` | — | 提议再来一局 |
| `restart_accept` | — | 接受重开 |
| `game_over` | `winner` | 上报胜负，服务端记战绩 |
| `leave` | — | 离开 |

**服务端 → 客户端**

| type | 说明 |
|---|---|
| `waiting` | 等待匹配 |
| `match_cancelled` | 匹配已取消 |
| `game_start` | `{ color:"black"/"white", game, opponent:{id,nickname} }` |
| `move` | 转发对手的落子 |
| `phrase` | 转发表情 |
| `game_over` | `{ winner }` |
| `opponent_left` | 对手离开 |
| `restart_offer` | 对手提议重开 |
| `restart_accepted` | 双方确认重开 |
| `error` | 错误提示（如“已在对局中”） |

> 已支持在线对战的游戏（`is_online=true`）：五子棋、中国象棋、围棋、井字棋、黑白棋、斗兽棋、国际象棋、剪刀石头布、你画我猜、21 点、成语接龙。
