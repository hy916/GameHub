// 端到端冒烟测试（需数据库已就绪、迁移已执行）。
// 用法：npm run smoke
// 它会自起应用并通过内部 inject 走完整链路，不依赖外部端口。
import { buildApp } from "../src/app.js";

const results = [];
function assert(name, cond, detail = "") {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "✔" : "✘"} ${name}${detail ? "  " + detail : ""}`);
}

async function main() {
  const app = await buildApp();
  await app.ready();

  const uname = "smoke_" + Date.now().toString(36);
  const password = "secret123";

  // 注册
  const reg = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { username: uname, password, nickname: "冒烟侠" },
  });
  assert("注册返回 200", reg.statusCode === 200, `(${reg.statusCode})`);
  const regBody = JSON.parse(reg.body);
  const access = regBody.data?.accessToken;
  assert("注册返回 accessToken", !!access);
  assert("注册返回 profile", !!regBody.data?.profile);

  // 登录
  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { username: uname, password },
  });
  assert("登录返回 200", login.statusCode === 200);

  // 无令牌访问受保护接口 -> 401
  const noAuth = await app.inject({ method: "GET", url: "/api/profile" });
  assert("未登录访问 -> 401", noAuth.statusCode === 401);

  // 游戏目录（种子 59 款）
  const games = await app.inject({ method: "GET", url: "/api/games" });
  const gamesBody = JSON.parse(games.body);
  assert("游戏目录返回 200", games.statusCode === 200);
  assert(
    "种子游戏数量 = 59",
    Array.isArray(gamesBody.data?.games) && gamesBody.data.games.length === 59,
    `count=${gamesBody.data?.games?.length}`,
  );

  const gameDetail = await app.inject({
    method: "GET",
    url: "/api/games/gomoku",
  });
  assert("游戏详情 200", gameDetail.statusCode === 200);

  const auth = { headers: { authorization: `Bearer ${access}` } };

  // 资料读取与修改
  const profile = await app.inject({ method: "GET", url: "/api/profile", ...auth });
  assert("读取资料 200", profile.statusCode === 200);
  const patch = await app.inject({
    method: "PATCH",
    url: "/api/profile",
    payload: { nickname: "改名叫风" },
    ...auth,
  });
  assert("修改昵称 200", patch.statusCode === 200);
  assert(
    "昵称已更新",
    JSON.parse(patch.body).data?.nickname === "改名叫风",
  );

  // 同步成绩
  const prog = await app.inject({
    method: "POST",
    url: "/api/sync/progress",
    payload: { gameId: "gomoku", bestScore: 100, maxLevel: 3 },
    ...auth,
  });
  assert("同步成绩 200", prog.statusCode === 200);
  assert("bestScore 记录", JSON.parse(prog.body).data?.bestScore === 100);

  // 更低的成绩不应覆盖
  await app.inject({
    method: "POST",
    url: "/api/sync/progress",
    payload: { gameId: "gomoku", bestScore: 50 },
    ...auth,
  });
  const progAgain = await app.inject({
    method: "GET",
    url: "/api/progress/gomoku",
    ...auth,
  });
  assert(
    "更低的成绩不被覆盖",
    JSON.parse(progAgain.body).data?.best_score === 100,
  );

  // 收藏
  await app.inject({
    method: "POST",
    url: "/api/favorites",
    payload: { gameId: "gomoku" },
    ...auth,
  });
  const favs = await app.inject({ method: "GET", url: "/api/favorites", ...auth });
  const favIds = JSON.parse(favs.body).data?.map((f) => f.id) || [];
  assert("收藏包含 gomoku", favIds.includes("gomoku"));

  // 榜单
  const lb = await app.inject({ method: "GET", url: "/api/leaderboard" });
  assert("全球榜 200", lb.statusCode === 200);
  const lbGame = await app.inject({
    method: "GET",
    url: "/api/leaderboard/gomoku",
  });
  assert("单游戏榜 200", lbGame.statusCode === 200);

  // 我的名次（写入成绩后应能查到）
  const myRanks = await app.inject({
    method: "GET",
    url: "/api/leaderboard/me/ranks",
    ...auth,
  });
  assert("我的名次 200", myRanks.statusCode === 200);

  // 奖励发放
  const reward = await app.inject({
    method: "POST",
    url: "/api/profile/reward",
    payload: { coins: 10, exp: 10 },
    ...auth,
  });
  assert("发放奖励 200", reward.statusCode === 200);
  assert("经验累加", JSON.parse(reward.body).data?.exp >= 10);

  // 会员
  const mem = await app.inject({ method: "GET", url: "/api/membership", ...auth });
  assert("会员查询 200", mem.statusCode === 200);

  // 好友搜索（能搜到自己）
  const search = await app.inject({
    method: "GET",
    url: `/api/friends/search?q=${uname}`,
    ...auth,
  });
  const found = JSON.parse(search.body).data || [];
  assert("好友搜索能找到自己", found.some((u) => u.username === uname));

  // 全量同步快照
  const sync = await app.inject({ method: "GET", url: "/api/sync", ...auth });
  assert("全量同步 200", sync.statusCode === 200);

  // 注销账号（清理测试数据）
  await app.inject({
    method: "POST",
    url: "/api/auth/logout",
    payload: { refreshToken: regBody.data?.refreshToken },
  });

  await app.close();

  const failed = results.filter((r) => !r.ok);
  if (failed.length) {
    console.error(`\n❌ 冒烟失败 ${failed.length} 项`);
    process.exit(1);
  }
  console.log("\n✅ 冒烟全部通过");
  process.exit(0);
}

main().catch((err) => {
  console.error("冒烟异常：", err);
  process.exit(1);
});
