const neon = {
  bg: "#060913",
  card: "#0c1226",
  panel: "#10162d",
  panel2: "#161c34",
  stroke: "#26345d",
  text: "#f8fbff",
  muted: "#8d98b8",
  blue: "#2f72ff",
  cyan: "#25d9ff",
  purple: "#9338ff",
  green: "#20e889",
  amber: "#ffcd50",
  red: "#ff5a6d",
};

const art = {
  pageBackground: require("../../assets/images/nexplay/page-background.png"),
  libraryTitle: require("../../assets/images/nexplay/library-title-art.png"),
  portal: require("../../assets/images/spaceshooter/background.png"),
  ship: require("../../assets/images/spaceshooter/player.png"),
  shooter: require("../../assets/images/nexplay/optimized/spaceshooter.jpg"),
  login: require("../../assets/images/nexplay/login.png"),

  sudoku: require("../../assets/images/nexplay/optimized/sudoku.jpg"),
  hero2048: require("../../assets/images/nexplay/optimized/2048-hero.jpg"),
  gomoku: require("../../assets/images/nexplay/optimized/gomoku.jpg"),

  chess: require("../../assets/images/nexplay/optimized/chess.jpg"),
  animal: require("../../assets/images/nexplay/optimized/animalchess.jpg"),
  animalchess: require("../../assets/images/nexplay/optimized/animalchess.jpg"),
  idiom: require("../../assets/images/nexplay/optimized/idiom.jpg"),
  maze: require("../../assets/images/nexplay/optimized/maze.jpg"),
  temprun: require("../../assets/images/nexplay/optimized/temprun.jpg"),
  cards: require("../../assets/images/nexplay/optimized/solitaire.jpg"),
  solitaire: require("../../assets/images/nexplay/optimized/solitaire.jpg"),
  popstar: require("../../assets/images/nexplay/optimized/popstar.jpg"),
  puzzle: require("../../assets/images/nexplay/optimized/puzzle.jpg"),
  avatar: require("../../assets/images/icon.png"),
  chinesechess: require("../../assets/images/nexplay/optimized/chinesechess.jpg"),
  go: require("../../assets/images/nexplay/optimized/go.jpg"),
  tictactoe: require("../../assets/images/nexplay/optimized/tictactoe.jpg"),
  othello: require("../../assets/images/nexplay/optimized/othello.jpg"),
  blackjack: require("../../assets/images/nexplay/optimized/blackjack.jpg"),
  drawguess: require("../../assets/images/nexplay/optimized/drawguess.jpg"),
  minesweeper: require("../../assets/images/nexplay/optimized/minesweeper.jpg"),
  whacamole: require("../../assets/images/nexplay/optimized/whacamole.jpg"),
  snake: require("../../assets/images/nexplay/optimized/snake.jpg"),
  tetris: require("../../assets/images/nexplay/optimized/tetris.jpg"),
  breakout: require("../../assets/images/nexplay/optimized/breakout.jpg"),
  flappy: require("../../assets/images/nexplay/optimized/flappy.jpg"),
  runner: require("../../assets/images/nexplay/optimized/runner.jpg"),
  spaceshooter: require("../../assets/images/nexplay/optimized/spaceshooter.jpg"),
  stickmanarcher: require("../../assets/images/nexplay/optimized/stickmanarcher.jpg"),
  bubble: require("../../assets/images/nexplay/optimized/bubble.jpg"),
  klotski: require("../../assets/images/nexplay/optimized/klotski.jpg"),
  onestroke: require("../../assets/images/nexplay/optimized/onestroke.jpg"),
  pipes: require("../../assets/images/nexplay/optimized/pipes.jpg"),
  spider: require("../../assets/images/nexplay/optimized/spider.jpg"),
  memory: require("../../assets/images/nexplay/optimized/memory.jpg"),
  linklink: require("../../assets/images/nexplay/optimized/linklink.jpg"),
  fruitcrush: require("../../assets/images/nexplay/optimized/fruitcrush.jpg"),
  blockclear: require("../../assets/images/nexplay/optimized/blockclear.jpg"),
  rps: require("../../assets/images/nexplay/optimized/rps.jpg"),
  guessnum: require("../../assets/images/nexplay/optimized/guessnum.jpg"),
  spotdiff: require("../../assets/images/nexplay/optimized/spotdiff.jpg"),
  chengyu: require("../../assets/images/nexplay/optimized/chengyu.jpg"),
  codeandcode: require("../../assets/images/nexplay/optimized/codeandcode.jpg"),
  doggodog: require("../../assets/images/nexplay/optimized/doggodog.jpg"),
  wheel: require("../../assets/images/nexplay/optimized/wheel.jpg"),
};

const uiIcons = {
  nav: {
    home: require("../../assets/images/nexplay/ui-icons/nav-home.png"),
    homeActive: require("../../assets/images/nexplay/ui-icons/nav-home-active.png"),
    library: require("../../assets/images/nexplay/ui-icons/nav-library.png"),
    libraryActive: require("../../assets/images/nexplay/ui-icons/nav-library-active.png"),
    profile: require("../../assets/images/nexplay/ui-icons/nav-profile.png"),
    profileActive: require("../../assets/images/nexplay/ui-icons/nav-profile-active.png"),
  },
  result: {
    victory: require("../../assets/images/nexplay/ui-icons/victory.png"),
    defeat: require("../../assets/images/nexplay/ui-icons/defeat.png"),
  },
  vs: require("../../assets/images/nexplay/ui-icons/vs-ring.png"),
  searchGlow: require("../../assets/images/nexplay/ui-icons/search-glow.png"),
  achievements: [
    require("../../assets/images/nexplay/ui-icons/ach-newbie.png"),
    require("../../assets/images/nexplay/ui-icons/ach-versus.png"),
    require("../../assets/images/nexplay/ui-icons/ach-strategy.png"),
    require("../../assets/images/nexplay/ui-icons/ach-champion.png"),
  ],
  profile: {
    rank: require("../../assets/images/nexplay/ui-icons/func-rank.png"),
    favorite: require("../../assets/images/nexplay/ui-icons/func-favorite.png"),
    recent: require("../../assets/images/nexplay/ui-icons/func-recent.png"),
    settings: require("../../assets/images/nexplay/ui-icons/func-settings.png"),
  },
  feature: {
    coin: require("../../assets/images/nexplay/ui-icons/func-coin.png"),
    points: require("../../assets/images/nexplay/ui-icons/func-points.png"),
    local: require("../../assets/images/nexplay/ui-icons/func-local.png"),
    robot: require("../../assets/images/nexplay/ui-icons/func-robot.png"),
    online: require("../../assets/images/nexplay/ui-icons/func-online.png"),
    friends: require("../../assets/images/nexplay/ui-icons/func-friends.png"),
    network: require("../../assets/images/nexplay/ui-icons/func-network.png"),
  },
};

const avatarFrames = [
  require("../../assets/images/nexplay/profile/avatar-frame-1.png"),
  require("../../assets/images/nexplay/profile/avatar-frame-2.png"),
  require("../../assets/images/nexplay/profile/avatar-frame-3.png"),
  require("../../assets/images/nexplay/profile/avatar-frame-4.png"),
  require("../../assets/images/nexplay/profile/avatar-frame-5.png"),
  require("../../assets/images/nexplay/profile/avatar-frame-6.png"),
];

const profileArt = {
  rank: require("../../assets/images/nexplay/profile/rank-podium.jpg"),
  favorite: require("../../assets/images/nexplay/profile/rank-star.jpg"),
  recent: require("../../assets/images/nexplay/profile/recent-clock.jpg"),
  settings: require("../../assets/images/nexplay/profile/settings-gear.jpg"),
  coin: require("../../assets/images/nexplay/profile/coin-star.png"),
  exp: require("../../assets/images/nexplay/profile/exp-crown.png"),
  total: require("../../assets/images/nexplay/profile/total-matches-trophy.png"),
  male: require("../../assets/images/nexplay/profile/gender-male.png"),
  female: require("../../assets/images/nexplay/profile/gender-female.png"),
};

const gameLibrary = [
  {
    id: "gomoku",
    title: "五子棋",
    tag: "棋类",
    mode: "双人",
    score: "4.8",
    users: "12.4万人在玩",
    cardImage: art.gomoku,
    heroImage: art.gomoku,
    route: "/game/gomoku",
  },
  {
    id: "sudoku",
    title: "数独",
    tag: "益智",
    mode: "单机",
    score: "4.7",
    users: "8.7万人在玩",
    cardImage: art.sudoku,
    heroImage: art.sudoku,
    route: "/game/sudoku",
  },
  {
    id: "2048",
    title: "2048",
    tag: "益智",
    mode: "单机",
    score: "4.6",
    users: "6.1万人在玩",
    cardImage: art.hero2048,
    heroImage: art.hero2048,
    route: "/game/2048",
  },
  {
    id: "temprun",
    title: "疯狂跑酷",
    tag: "动作",
    mode: "单机",
    score: "4.5",
    users: "5.2万人在玩",
    cardImage: art.temprun,
    heroImage: art.temprun,
    route: "/game/temprun",
  },
  {
    id: "maze",
    title: "迷宫探险",
    tag: "益智",
    mode: "单机",
    score: "4.6",
    users: "4.2万人在玩",
    cardImage: art.maze,
    heroImage: art.maze,
    route: "/game/maze",
  },
  {
    id: "solitaire",
    title: "纸牌接龙",
    tag: "卡牌",
    mode: "单机",
    score: "4.7",
    users: "7.8万人在玩",
    cardImage: art.solitaire,
    heroImage: art.solitaire,
    route: "/game/solitaire",
  },
  {
    id: "chinesechess",
    title: "中国象棋",
    tag: "棋类",
    mode: "双人",
    score: "4.8",
    users: "10.8万人在玩",
    cardImage: art.chinesechess,
    heroImage: art.chinesechess,
    route: "/game/chinesechess",
  },
  {
    id: "go",
    title: "围棋",
    tag: "棋类",
    mode: "双人",
    score: "4.7",
    users: "7.9万人在玩",
    cardImage: art.go,
    heroImage: art.go,
    route: "/game/go",
  },
  {
    id: "tictactoe",
    title: "井字棋",
    tag: "棋类",
    mode: "双人",
    score: "4.4",
    users: "5.4万人在玩",
    cardImage: art.tictactoe,
    heroImage: art.tictactoe,
    route: "/game/tictactoe",
  },
  {
    id: "othello",
    title: "黑白棋",
    tag: "棋类",
    mode: "双人",
    score: "4.6",
    users: "6.6万人在玩",
    cardImage: art.othello,
    heroImage: art.othello,
    route: "/game/othello",
  },
  {
    id: "animalchess",
    title: "斗兽棋",
    tag: "棋类",
    mode: "双人",
    score: "4.6",
    users: "5.8万人在玩",
    cardImage: art.animalchess,
    heroImage: art.animalchess,
    route: "/game/animalchess",
  },
  {
    id: "chess",
    title: "国际象棋",
    tag: "棋类",
    mode: "双人",
    score: "4.7",
    users: "7.2万人在玩",
    cardImage: art.chess,
    heroImage: art.chess,
    route: "/game/chess",
  },
  {
    id: "spider",
    title: "蜘蛛纸牌",
    tag: "卡牌",
    mode: "单机",
    score: "4.5",
    users: "4.9万人在玩",
    cardImage: art.spider,
    heroImage: art.spider,
    route: "/game/spider",
  },
  {
    id: "klotski",
    title: "华容道",
    tag: "益智",
    mode: "单机",
    score: "4.6",
    users: "6.3万人在玩",
    cardImage: art.klotski,
    heroImage: art.klotski,
    route: "/game/klotski",
  },
  {
    id: "onestroke",
    title: "一笔画",
    tag: "益智",
    mode: "单机",
    score: "4.4",
    users: "3.8万人在玩",
    cardImage: art.onestroke,
    heroImage: art.onestroke,
    route: "/game/onestroke",
  },
  {
    id: "pipes",
    title: "管道连接",
    tag: "益智",
    mode: "单机",
    score: "4.5",
    users: "4.1万人在玩",
    cardImage: art.pipes,
    heroImage: art.pipes,
    route: "/game/pipes",
  },
  {
    id: "memory",
    title: "记忆配对",
    tag: "益智",
    mode: "单机",
    score: "4.4",
    users: "4.6万人在玩",
    cardImage: art.memory,
    heroImage: art.memory,
    route: "/game/memory",
  },
  {
    id: "popstar",
    title: "消灭星星",
    tag: "消除",
    mode: "单机",
    score: "4.7",
    users: "9.2万人在玩",
    cardImage: art.popstar,
    heroImage: art.popstar,
    route: "/game/popstar",
  },
  {
    id: "bubble",
    title: "泡泡龙",
    tag: "消除",
    mode: "单机",
    score: "4.5",
    users: "6.7万人在玩",
    cardImage: art.bubble,
    heroImage: art.bubble,
    route: "/game/bubble",
  },
  {
    id: "linklink",
    title: "连连看",
    tag: "消除",
    mode: "单机",
    score: "4.5",
    users: "6.1万人在玩",
    cardImage: art.linklink,
    heroImage: art.linklink,
    route: "/game/linklink",
  },
  {
    id: "fruitcrush",
    title: "水果消除",
    tag: "消除",
    mode: "单机",
    score: "4.4",
    users: "5.7万人在玩",
    cardImage: art.fruitcrush,
    heroImage: art.fruitcrush,
    route: "/game/fruitcrush",
  },
  {
    id: "blockclear",
    title: "方块消除",
    tag: "消除",
    mode: "单机",
    score: "4.3",
    users: "3.6万人在玩",
    cardImage: art.blockclear,
    heroImage: art.blockclear,
    route: "/game/blockclear",
  },
  {
    id: "snake",
    title: "贪吃蛇",
    tag: "动作",
    mode: "单机",
    score: "4.6",
    users: "8.4万人在玩",
    cardImage: art.snake,
    heroImage: art.snake,
    route: "/game/snake",
  },
  {
    id: "tetris",
    title: "俄罗斯方块",
    tag: "动作",
    mode: "单机",
    score: "4.7",
    users: "9.1万人在玩",
    cardImage: art.tetris,
    heroImage: art.tetris,
    route: "/game/tetris",
  },
  {
    id: "breakout",
    title: "打砖块",
    tag: "动作",
    mode: "单机",
    score: "4.4",
    users: "4.5万人在玩",
    cardImage: art.breakout,
    heroImage: art.breakout,
    route: "/game/breakout",
  },
  {
    id: "flappy",
    title: "Flappy Bird",
    tag: "动作",
    mode: "单机",
    score: "4.2",
    users: "4.4万人在玩",
    cardImage: art.flappy,
    heroImage: art.flappy,
    route: "/game/flappy",
  },
  {
    id: "whacamole",
    title: "打地鼠",
    tag: "动作",
    mode: "单机",
    score: "4.3",
    users: "3.9万人在玩",
    cardImage: art.whacamole,
    heroImage: art.whacamole,
    route: "/game/whacamole",
  },
  {
    id: "runner",
    title: "酷跑闯关",
    tag: "动作",
    mode: "单机",
    score: "4.5",
    users: "5.9万人在玩",
    cardImage: art.runner,
    heroImage: art.runner,
    route: "/game/runner",
  },
  {
    id: "spaceshooter",
    title: "太空射击",
    tag: "动作",
    mode: "单机",
    score: "4.8",
    users: "8.8万人在玩",
    cardImage: art.spaceshooter,
    heroImage: art.spaceshooter,
    route: "/game/spaceshooter",
  },
  {
    id: "stickmanarcher",
    title: "火柴人神射手",
    tag: "动作",
    mode: "单机",
    score: "4.7",
    users: "7.4万人在玩",
    cardImage: art.stickmanarcher,
    heroImage: art.stickmanarcher,
    route: "/game/stickmanarcher",
  },
  {
    id: "minesweeper",
    title: "扫雷",
    tag: "益智",
    mode: "单机",
    score: "4.4",
    users: "4.8万人在玩",
    cardImage: art.minesweeper,
    heroImage: art.minesweeper,
    route: "/game/minesweeper",
  },
  {
    id: "drawguess",
    title: "你画我猜",
    tag: "趣味",
    mode: "多人",
    score: "4.5",
    users: "5.5万人在玩",
    cardImage: art.drawguess,
    heroImage: art.drawguess,
    route: "/game/drawguess",
  },
  {
    id: "idiom",
    title: "成语接龙",
    tag: "益智",
    mode: "单机",
    score: "4.6",
    users: "6.4万人在玩",
    cardImage: art.idiom,
    heroImage: art.idiom,
    route: "/game/idiom",
  },
  {
    id: "chengyu",
    title: "成语消消乐",
    tag: "消除",
    mode: "单机",
    score: "4.8",
    users: "8.9万人在玩",
    cardImage: art.chengyu,
    heroImage: art.chengyu,
    route: "/game/chengyu",
  },
  {
    id: "codeandcode",
    title: "喵了个喵",
    tag: "消除",
    mode: "单机",
    score: "4.7",
    users: "5.6万人在玩",
    cardImage: art.codeandcode,
    heroImage: art.codeandcode,
    route: "/game/codeandcode",
  },
  {
    id: "doggodog",
    title: "狗了个狗",
    tag: "消除",
    mode: "单机",
    score: "4.7",
    users: "4.8万人在玩",
    cardImage: art.doggodog,
    heroImage: art.doggodog,
    route: "/game/doggodog",
  },
  {
    id: "wheel",
    title: "幸运转盘",
    tag: "趣味",
    mode: "单机",
    score: "4.2",
    users: "3.1万人在玩",
    cardImage: art.wheel,
    heroImage: art.wheel,
    route: "/game/wheel",
  },
  {
    id: "rps",
    title: "剪刀石头布",
    tag: "趣味",
    mode: "单机",
    score: "4.1",
    users: "2.9万人在玩",
    cardImage: art.rps,
    heroImage: art.rps,
    route: "/game/rps",
  },
  {
    id: "guessnum",
    title: "猜数字",
    tag: "趣味",
    mode: "单机",
    score: "4.1",
    users: "2.6万人在玩",
    cardImage: art.guessnum,
    heroImage: art.guessnum,
    route: "/game/guessnum",
  },
  {
    id: "blackjack",
    title: "21点",
    tag: "卡牌",
    mode: "单机",
    score: "4.4",
    users: "4.2万人在玩",
    cardImage: art.blackjack,
    heroImage: art.blackjack,
    route: "/game/blackjack",
  },
  {
    id: "spotdiff",
    title: "找不同",
    tag: "趣味",
    mode: "单机",
    score: "4.3",
    users: "3.7万人在玩",
    cardImage: art.spotdiff,
    heroImage: art.spotdiff,
    route: "/game/spotdiff",
  },
  {
    id: "puzzle",
    title: "拼图",
    tag: "益智",
    mode: "单机",
    score: "4.3",
    users: "3.5万人在玩",
    cardImage: art.puzzle,
    heroImage: art.puzzle,
    route: "/game/puzzle",
  },
];

const featuredGameIds = [
  "animalchess",
  "spaceshooter",
  "stickmanarcher",
  "idiom",
];
const featuredGames = featuredGameIds
  .map((id) => gameLibrary.find((game) => game.id === id))
  .filter(Boolean);

const gameById = Object.fromEntries(gameLibrary.map((game) => [game.id, game]));

const getGameImage = (game) => game?.cardImage ?? game?.heroImage ?? game?.icon;

const getGamesByIds = (ids) => ids.map((id) => gameById[id]).filter(Boolean);

const getRecentGameList = (items) =>
  items.map((item) => gameById[item.game_id]).filter(Boolean);

const internalBackTargets = {
  detail: "library",
  match: "home",
  room: "home",
  battle: "home",
  victory: "battle",
  defeat: "battle",
  rank: "profile",
  profileEdit: "profile",
  pro: "profile",
  recentList: "home",
  favoriteList: "home",
};

const ranking = [
  ["GameKing", 2560],
  ["ChessMaster", 2410],
  ["BrainStorm", 2310],
  ["玩家", 1850],
  ["SmartCat", 1730],
  ["LogicBoy", 1620],
  ["LuckyStar", 1510],
];

const playOptionConfig = {
  gomoku: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "执黑先手挑战 AI"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  codeandcode: {
    title: "选择关卡",
    options: [
      ["basic", uiIcons.feature.local, "基础关卡", "可解关卡，百分百存在通关解法"],
      ["chance", uiIcons.feature.points, "概率关卡", "30% 概率加入孤牌，可能无法通关"],
    ],
  },
  stickmanarcher: {
    title: "选择章节",
    paramKey: "chapter",
    options: [
      ["1", uiIcons.feature.local, "第一章 · 紫沙荒原", "基础技能池 · 从第 1 关开始"],
      ["2", uiIcons.feature.points, "第二章 · 赤暮岩谷", "追加追踪、箭速与齐发技能"],
      ["3", uiIcons.feature.coin, "第三章 · 幽蓝冰原", "开放完整技能池"],
    ],
  },
  tictactoe: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "与 AI 对弈"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  chinesechess: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "挑战象棋 AI"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  go: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "与围棋 AI 对局"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  othello: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "执黑先手挑战 AI"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  animalchess: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "挑战斗兽棋 AI"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  chess: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "挑战国际象棋 AI"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  rps: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "与 AI 快速出拳"],
      ["online", uiIcons.feature.online, "局域网对战", "同一WiFi下对战"],
    ],
  },
  drawguess: {
    title: "选择玩法",
    options: [
      ["online", uiIcons.feature.online, "局域网对战", "同WiFi画图猜词"],
    ],
  },
  blackjack: {
    title: "选择玩法",
    options: [
      ["solo", uiIcons.feature.robot, "单人闯关", "和庄家比拼点数"],
      ["online", uiIcons.feature.online, "局域网对战", "同WiFi同桌对战"],
    ],
  },
  popstar: {
    title: "选择玩法",
    options: [
      ["level", uiIcons.feature.local, "闯关模式", "目标积分 · 道具助力"],
      ["endless", uiIcons.feature.points, "无限模式", "点击即消 · 顶部补满"],
    ],
  },
  whacamole: {
    title: "选择玩法",
    options: [
      ["countdown", uiIcons.feature.local, "倒计时模式", "60 秒内尽量获得高分"],
      ["endless", uiIcons.feature.points, "无尽模式", "不限时间持续挑战纪录"],
      ["lives", uiIcons.profile.favorite, "三条命模式", "失误三次后结束游戏"],
    ],
  },
  chengyu: {
    title: "选择玩法",
    options: [
      ["level", uiIcons.feature.local, "关卡闯关", "四重关卡 · 逐步进阶"],
      ["daily", uiIcons.feature.coin, "每日挑战", "今日挑战 · 极难模式"],
      ["story", uiIcons.feature.points, "典故图鉴", "查看已解锁成语典故"],
    ],
  },
  idiom: {
    title: "选择玩法",
    options: [
      ["solo", uiIcons.feature.local, "练习模式", "自由接龙积累词库"],
      ["ai", uiIcons.feature.robot, "人机挑战", "助手会根据难度应答"],
      ["online", uiIcons.feature.online, "局域网对战", "同WiFi成语接龙"],
    ],
  },
};

const standardDifficultyOptions = [
  ["easy", "简单", "轻松上手"],
  ["medium", "适中", "标准挑战"],
  ["hard", "困难", "高手挑战"],
];

const difficultyOptionConfig = {
  sudoku: {
    title: "选择难度",
    options: [...standardDifficultyOptions, ["expert", "专家", "极限脑力考验"]],
  },
  minesweeper: {
    title: "选择难度",
    options: [
      ["9x9", "9x9", "10 雷 · 经典棋盘"],
      ["12x12", "12x12", "20 雷 · 进阶棋盘"],
    ],
  },
  maze: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  memory: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  spider: {
    title: "选择难度",
    options: [
      ["1", "简单", "1 花色入门"],
      ["2", "适中", "2 花色进阶"],
      ["4", "困难", "4 花色挑战"],
    ],
  },
  breakout: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  snake: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  tetris: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  linklink: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  whacamole: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  puzzle: {
    title: "选择难度",
    options: standardDifficultyOptions,
  },
  idiom: {
    title: "人机难度",
    modeKey: "ai",
    options: [
      ["easy", "简单", "助手随机接龙"],
      ["normal", "适中", "助手略微卡位"],
      ["hard", "困难", "助手优先选择难接词"],
    ],
  },
  chengyu: {
    title: "选择难度",
    modeKey: "level",
    options: [
      ["0", "初入门径", "简单 · 10 个成语"],
      ["1", "渐入佳境", "中等 · 节奏更快"],
      ["2", "登峰造极", "困难 · 组合更多"],
      ["3", "地狱挑战", "极难 · 谨慎落子"],
    ],
  },
  pipes: {
    title: "选择难度",
    options: [
      ["1", "入门", "4x4 暖身"],
      ["2", "简单", "5x5 初显身手"],
      ["3", "普通", "6x6 稳扎稳打"],
      ["4", "困难", "7x7 高手过招"],
      ["5", "专家", "8x8 纵横交错"],
      ["6", "大师", "9x9 步步为营"],
      ["7", "极限", "10x10 终极考验"],
    ],
  },
};

const levelOptionConfig = {
  klotski: {
    title: "选择关卡",
    options: [
      [0, "第1关 · 横刀立马", "困难 · 经典布局"],
      [1, "第2关 · 层层设防", "困难 · 层层围堵"],
      [2, "第3关 · 插翅难飞", "中等 · 稳步进阶"],
      [3, "第4关 · 近在咫尺", "简单 · 轻松入门"],
    ],
  },
  spotdiff: {
    title: "选择关卡",
    options: [
      [0, "第1关 · 汤姆和杰瑞", "风格：卡通"],
      [1, "第2关 · 疯狂动物城", "风格：卡通"],
      [2, "第3关 · 海底总动员", "风格：海洋"],
      [3, "第4关 · 冰雪奇缘", "风格：奇幻"],
      [4, "第5关 · 漫威英雄", "风格：动作"],
      [5, "第6关 · 龙猫", "风格：治愈"],
      [6, "第7关 · 千与千寻", "风格：奇幻"],
      [7, "第8关 · 星球大战", "风格：科幻"],
      [8, "第9关 · 哈利波特", "风格：魔法"],
      [9, "第10关 · 名侦探柯南", "风格：推理"],
      [10, "第11关 · 宠物小精灵", "风格：冒险"],
      [11, "第12关 · 超级马里奥", "风格：经典"],
      [12, "第13关 · 狮子王", "风格：经典"],
      [13, "第14关 · 玩具总动员", "风格：动画"],
    ],
  },
};

const gameDescriptions = {
  gomoku:
    "在未来科技风格的棋盘中展开激烈对决，通过精准布局与战术博弈率先连成五子即可获胜。每一步都考验你的预判能力与大局意识，体验智慧与竞技碰撞的乐趣。",
  chinesechess:
    "还原经典中国象棋玩法，车马炮兵各显神通。你需要合理排兵布阵、掌控攻防节奏，在对局中一步步击溃对手，感受传统棋艺文化与策略竞技结合的独特魅力。",
  go: "在浩瀚星域棋盘中与对手展开地盘争夺战。通过黑白落子不断扩张势力范围，围困敌方棋子，体验围棋深邃复杂的战略魅力与思维艺术。",
  tictactoe:
    "简单易上手却充满策略性的井字棋玩法，支持双人对战与 AI 模式。通过快速思考与精准预判，在最短时间内完成三子连线，体验轻松有趣的头脑竞技。",
  othello:
    "经典黑白棋玩法全面进化，通过翻转棋子不断扩大自己的势力范围。合理布局、巧妙反转，在有限空间中完成局势逆袭，感受策略翻盘的快感。",
  animalchess:
    "融合动物克制机制与棋盘策略玩法，不同动物拥有独特能力与等级。通过合理移动与捕猎击败敌方阵营，在森林战场中争夺最终兽王荣耀。",
  chess:
    "沉浸式国际象棋竞技体验，支持残局挑战、在线匹配与大师 AI 对战。通过精密布局与长线思考，在王与王之间展开真正的智慧较量。",
  solitaire:
    "经典纸牌接龙玩法焕新升级，轻松拖动即可完成排序与消除，享受休闲放松的牌局时光。",
  spider:
    "通过合理排列纸牌完成整套消除，挑战更高难度与更复杂布局，在耐心与策略中体验成就感。",
  sudoku:
    "9x9 系统随机生成隐藏数字，你需要通过不断猜测与分析数字规律找出正确答案。玩法简单却极具挑战，非常适合锻炼逻辑与推理能力。",
  2048: "滑动数字方块完成合并，不断挑战更高数字纪录。简单操作搭配极强策略性，让人轻松上头停不下来。",
  klotski:
    "经典华容道玩法升级，玩家需要移动不同方块帮助目标角色成功脱困。海量关卡层层递进，考验空间规划能力与逻辑推理能力。",
  onestroke:
    "通过一笔连接所有节点完成挑战，看似简单却暗藏玄机。丰富关卡搭配复杂路线设计，极度考验玩家的空间规划与思维能力。",
  pipes:
    "旋转不同方向的管道，将能源线路完整连接并成功点亮终端装置。随着关卡推进，机关与难度也会不断升级。",
  maze: "进入未知迷宫世界，在复杂地图中寻找出口与隐藏秘密。机关、陷阱与谜题层出不穷，每一步都充满未知挑战。",
  memory:
    "翻开卡牌寻找对应图案，通过最少步数完成所有配对。游戏不仅轻松有趣，还能有效锻炼玩家的记忆力与专注能力。",
  popstar:
    "点击相同颜色的星星进行消除，触发震撼连锁爆炸效果。既可挑战目标积分逐关进阶，也可进入无限模式畅快连消。",
  bubble:
    "发射彩色泡泡完成匹配消除，在限定步数内清空所有障碍。丰富道具与炫酷特效让每一次消除都充满成就感。",
  linklink:
    "连接相同图案完成消除，触发华丽连击与炫酷特效。多样主题与丰富关卡让你在轻松操作中体验极致解压乐趣。",
  fruitcrush:
    "连接相同水果完成消除挑战，收获丰厚奖励与连击特效。轻松治愈的画风搭配爽快玩法，适合随时随地畅玩。",
  blockclear:
    "通过移动方块完成排列与消除，挑战更高连击与分数纪录。玩法简单易上手，却极具策略性与挑战性。",
  snake:
    "控制小蛇不断吞噬资源成长进化，灵活躲避敌人并争夺排行榜第一，体验经典贪吃蛇玩法的全新升级。",
  tetris:
    "经典俄罗斯方块全面升级，搭配炫酷光效与高速模式。不断堆叠与消除方块，在极限节奏中刷新你的最高纪录。",
  breakout:
    "操控能量球击碎所有砖块，通过反弹与技能释放完成清场。经典街机玩法搭配未来科技风格，爽感十足。",
  flappy:
    "点击控制飞行节奏，穿越重重障碍与狭窄通道。简单操作却极具挑战，一不小心就会失败重来。",
  whacamole:
    "地鼠会从不同位置快速冒出，你需要用最快速度精准敲击。支持倒计时、无尽和三条命三种玩法，随着节奏加快，手速与反应能力将受到极限考验。",
  temprun:
    "融合动作闯关与跑酷玩法，在高速移动中完成各种高难度挑战。丰富地图与机关设计让冒险更加刺激。",
  runner:
    "穿越未来都市与霓虹赛道，不断奔跑、跳跃与滑行，避开各种危险障碍，挑战自己的极限速度。",
  spaceshooter:
    "驾驶未来战机深入宇宙战场，击败大量敌军与终极 Boss。炫酷弹幕与爆炸特效带来沉浸式太空射击体验。",
  stickmanarcher:
    "操控火柴人神射手精准击败目标，通过灵活操作与强力武器完成各种高难度战斗任务。",
  minesweeper:
    "在未知雷区中逐步探索，通过数字提示判断隐藏炸弹的位置。每一次点击都充满紧张感，既考验逻辑推理，也挑战你的心理素质。",
  drawguess:
    "发挥你的想象力进行绘画创作，让队友猜出正确答案。无论是灵魂画风还是搞笑互动，都能带来无限欢乐。",
  idiom:
    "通过成语接龙不断挑战自己的词汇储备与反应能力，在游戏中学习中华传统文化知识，寓教于乐。",
  chengyu:
    "将成语与消除玩法结合，通过连接文字完成消除挑战。在轻松娱乐中积累成语知识，体验趣味与学习并存的快乐。",
  codeandcode:
    "采用三层堆叠卡牌玩法，点击收集相同图案的卡牌，成功集齐三张即可自动消除。合理规划卡槽空间，避免卡牌堆积，当卡槽被全部填满时挑战失败。轻松上手却极具策略性，越玩越上头，带来停不下来的解压消除体验。",
  doggodog:
    "通过滑动操作寻找未被遮挡的相同砖块，成功匹配两个相同颜色即可完成消除。灵活控制砖块上下左右移动，合理规划消除顺序，逐步清空整个棋盘。玩法简单易上手，却十分考验观察力与策略思维，带来轻松又爽快的解压体验。",
  wheel:
    "转动幸运轮盘赢取随机奖励，多种惊喜道具与神秘大奖等你解锁，每一次旋转都充满未知与期待。",
  rps: "石头剪刀布全新升级，多种竞技模式与趣味玩法等你挑战。通过心理博弈与运气较量不断连胜，享受轻松欢乐的对战体验。",
  guessnum: "根据大小提示逼近答案，越少次数越厉害。",
  blackjack:
    "经典 21 点玩法结合炫酷赌场风格呈现。通过合理要牌与停牌策略挑战庄家，在风险与收益之间做出最佳决策，体验刺激紧张的牌局氛围。",
  spotdiff:
    "在两张几乎相同的图片中快速找出隐藏差异。随着难度提升，细节更加隐蔽，十分考验观察力与反应速度。",
  puzzle:
    "将零散碎片逐步拼接成完整图像，体验沉浸式拼图玩法。海量高清主题图片与不同难度自由选择，适合休闲放松。",
};

const opponentStones = [
  [5, 5, "black"],
  [6, 5, "white"],
  [5, 6, "black"],
  [6, 6, "white"],
  [4, 6, "white"],
  [7, 5, "black"],
  [7, 6, "black"],
  [5, 7, "white"],
  [6, 7, "black"],
  [4, 7, "white"],
  [8, 6, "white"],
  [6, 4, "black"],
  [7, 4, "white"],
  [8, 5, "black"],
  [5, 4, "white"],
  [4, 5, "black"],
  [6, 8, "white"],
];

export {
  art,
  avatarFrames,
  difficultyOptionConfig,
  featuredGames,
  gameById,
  gameDescriptions,
  gameLibrary,
  getGameImage,
  getGamesByIds,
  getRecentGameList,
  internalBackTargets,
  levelOptionConfig,
  neon,
  opponentStones,
  playOptionConfig,
  profileArt,
  ranking,
  uiIcons,
};
