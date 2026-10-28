-- ============================================================
-- 0001_init.sql  GameHub 核心表结构
-- 所有改动通过可回滚迁移进行；本文件幂等，可重复执行。
-- ============================================================

-- 账号表（云端登录身份）
CREATE TABLE IF NOT EXISTS users (
  id          BIGSERIAL PRIMARY KEY,
  username    VARCHAR(32)  NOT NULL UNIQUE,
  email       VARCHAR(255) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  status      VARCHAR(16)  NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'disabled', 'banned')),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL;

-- 玩家资料（与本地 profile 字段对齐，按 user 键控）
CREATE TABLE IF NOT EXISTS profiles (
  user_id    BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nickname   VARCHAR(32)  NOT NULL DEFAULT '玩家',
  avatar_url TEXT,
  gender     VARCHAR(8)   NOT NULL DEFAULT '男'
                CHECK (gender IN ('男', '女', '未知')),
  signature  VARCHAR(60)  NOT NULL DEFAULT '',
  coins      INTEGER      NOT NULL DEFAULT 0 CHECK (coins >= 0),
  exp        INTEGER      NOT NULL DEFAULT 0 CHECK (exp >= 0),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 游戏目录（种子数据见 0002）
CREATE TABLE IF NOT EXISTS games (
  id          VARCHAR(48) PRIMARY KEY,
  title       VARCHAR(64) NOT NULL,
  category    VARCHAR(16) NOT NULL,
  mode        VARCHAR(16) NOT NULL DEFAULT '单机',
  route       VARCHAR(128) NOT NULL,
  description TEXT,
  icon_url    TEXT,
  score       NUMERIC(3,2),
  players     VARCHAR(32),
  is_online   BOOLEAN NOT NULL DEFAULT FALSE,
  enabled     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_games_category ON games (category);
CREATE INDEX IF NOT EXISTS idx_games_enabled_sort ON games (enabled, sort_order);

-- 收藏
CREATE TABLE IF NOT EXISTS favorites (
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id    VARCHAR(48) NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);

-- 游戏进度/成绩（每用户每游戏一行）
CREATE TABLE IF NOT EXISTS game_progress (
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id    VARCHAR(48) NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  best_score INTEGER NOT NULL DEFAULT 0,
  max_level  INTEGER NOT NULL DEFAULT 0,
  extra      JSONB   NOT NULL DEFAULT '{}'::JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);
-- 榜单查询：单游戏按成绩降序
CREATE INDEX IF NOT EXISTS idx_game_progress_game_score
  ON game_progress (game_id, best_score DESC);

-- 游玩统计（次数 / 最近游玩）
CREATE TABLE IF NOT EXISTS play_stats (
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id        VARCHAR(48) NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  play_count     INTEGER NOT NULL DEFAULT 0,
  last_played_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, game_id)
);
CREATE INDEX IF NOT EXISTS idx_play_stats_user
  ON play_stats (user_id, last_played_at DESC);

-- 好友关系（双向各一行，accepted 表示互为好友）
CREATE TABLE IF NOT EXISTS friends (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     VARCHAR(16) NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, friend_id),
  CHECK (user_id <> friend_id)
);
CREATE INDEX IF NOT EXISTS idx_friends_user_status    ON friends (user_id, status);
CREATE INDEX IF NOT EXISTS idx_friends_friend_status  ON friends (friend_id, status);

-- 会员 / 订阅
CREATE TABLE IF NOT EXISTS memberships (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  plan        VARCHAR(24) NOT NULL DEFAULT 'free'
                CHECK (plan IN ('free', 'pro', 'monthly', 'yearly')),
  status      VARCHAR(16) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'inactive', 'canceled')),
  started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 刷新令牌（服务端存储，支持吊销）
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  VARCHAR(255) NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip          VARCHAR(64),
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_hash ON refresh_tokens (token_hash);

-- 在线对战战绩
CREATE TABLE IF NOT EXISTS match_history (
  id           BIGSERIAL PRIMARY KEY,
  game_id      VARCHAR(48) NOT NULL REFERENCES games(id),
  player1_id   BIGINT NOT NULL REFERENCES users(id),
  player2_id   BIGINT NOT NULL REFERENCES users(id),
  winner_id    BIGINT REFERENCES users(id),
  finished_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_sec INTEGER
);
CREATE INDEX IF NOT EXISTS idx_match_history_game
  ON match_history (game_id, finished_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_history_p1
  ON match_history (player1_id, finished_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_history_p2
  ON match_history (player2_id, finished_at DESC);
