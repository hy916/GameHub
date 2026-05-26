import { FontAwesome, Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  BackHandler,
  FlatList,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import {
  addGameReward,
  getAvatarFrameLevel,
  getFavorites,
  getPlayCounts,
  getPlayerLevel,
  getPlayerProfile,
  getRecentGames,
  incrementPlayCount,
  savePlayerProfile,
} from "../../utils/storage";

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
    battle: require("../../assets/images/nexplay/ui-icons/func-local.png"),
    battleActive: require("../../assets/images/nexplay/ui-icons/vs-blue.png"),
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
  coin: require("../../assets/images/nexplay/profile/coin-star.jpg"),
  exp: require("../../assets/images/nexplay/profile/crown.jpg"),
  total: require("../../assets/images/nexplay/ui-icons/ach-champion.png"),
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
    title: "赛车",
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
    tag: "闯关",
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
    tag: "益智",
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
    tag: "益智",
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
    tag: "益智",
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
    tag: "益智",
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

const getGameImage = (game) => game?.cardImage ?? game?.heroImage ?? game?.icon;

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
      ["local", uiIcons.feature.local, "本地双人", "同屏轮流落子"],
      ["ai", uiIcons.feature.robot, "人机对战", "执黑先手挑战 AI"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  chinesechess: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏轮流对弈"],
      ["ai", uiIcons.feature.robot, "人机对战", "挑战象棋 AI"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  go: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏轮流围地"],
      ["ai", uiIcons.feature.robot, "人机对战", "与围棋 AI 对局"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  othello: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏翻转棋子"],
      ["ai", uiIcons.feature.robot, "人机对战", "执黑先手挑战 AI"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  animalchess: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏轮流对弈"],
      ["ai", uiIcons.feature.robot, "人机对战", "挑战斗兽棋 AI"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  chess: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏轮流对弈"],
      ["ai", uiIcons.feature.robot, "人机对战", "挑战国际象棋 AI"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  rps: {
    title: "选择玩法",
    options: [
      ["ai", uiIcons.feature.robot, "人机对战", "与 AI 快速出拳"],
      ["online", uiIcons.feature.online, "联机对战", "实时匹配在线玩家"],
    ],
  },
  drawguess: {
    title: "选择玩法",
    options: [
      ["local", uiIcons.feature.local, "本地双人", "同屏画图猜词"],
      ["online", uiIcons.feature.online, "联机对战", "远程同步画板"],
    ],
  },
  blackjack: {
    title: "选择玩法",
    options: [
      ["solo", uiIcons.feature.robot, "单人闯关", "和庄家比拼点数"],
      ["online", uiIcons.feature.online, "联机对战", "两位玩家同桌挑战"],
    ],
  },
  idiom: {
    title: "选择玩法",
    options: [
      ["solo", uiIcons.feature.local, "练习模式", "自由接龙积累词库"],
      ["ai", uiIcons.feature.robot, "人机挑战", "助手会根据难度应答"],
      ["online", uiIcons.feature.online, "联机对战", "实时成语接龙"],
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
    "点击相同颜色的星星进行消除，触发震撼连锁爆炸效果。随着关卡推进，挑战节奏不断升级，带来超爽解压体验。",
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
    "地鼠会从不同位置快速冒出，你需要用最快速度精准敲击。随着节奏加快，手速与反应能力将受到极限考验。",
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

function GradientLayer({ colors, radius }) {
  const gradientId = useMemo(
    () => `g-${Math.random().toString(36).slice(2)}`,
    [],
  );
  const [size, setSize] = useState({ width: 0, height: 0 });

  const handleLayout = ({ nativeEvent }) => {
    const width = Math.round(nativeEvent.layout.width);
    const height = Math.round(nativeEvent.layout.height);
    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
    }
  };

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, overflow: "hidden" },
      ]}
    >
      {size.width > 0 && size.height > 0 && (
        <Svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors[0]} />
              <Stop offset="1" stopColor={colors[1]} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={size.width}
            height={size.height}
            rx={radius}
            ry={radius}
            fill={`url(#${gradientId})`}
          />
        </Svg>
      )}
    </View>
  );
}

function Gradient({
  children,
  colors = ["#2d6bff", "#9829f7"],
  style,
  radius = 18,
}) {
  return (
    <View
      style={[
        {
          borderRadius: radius,
          overflow: "hidden",
          backgroundColor: colors[0],
        },
        style,
      ]}
    >
      <GradientLayer colors={colors} radius={radius} />
      {children}
    </View>
  );
}

function ButtonGradient({ radius = 15, colors = ["#2d6bff", "#9829f7"] }) {
  return <GradientLayer colors={colors} radius={radius} />;
}

function PrimaryButton({ children, onPress, style }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.primaryButtonTouch, style]}
    >
      <ButtonGradient radius={15} />
      <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit>
        {children}
      </Text>
    </TouchableOpacity>
  );
}

function AssetIcon({ source, size = 28, style }) {
  return (
    <Image
      source={source}
      style={[{ width: size, height: size, resizeMode: "contain" }, style]}
    />
  );
}

function getAvatarSource(profile) {
  return profile?.avatarUri ? { uri: profile.avatarUri } : art.avatar;
}

function getGenderIcon(gender) {
  return gender === "女" ? profileArt.female : profileArt.male;
}

function AvatarWithFrame({ profile, size = 76, editable = false, onEdit }) {
  const frameIndex = getAvatarFrameLevel(profile?.exp) - 1;
  const badgeSize = Math.round(size * 0.34);
  return (
    <View style={[styles.avatarFrameWrap, { width: size, height: size }]}>
      <Image
        source={getAvatarSource(profile)}
        style={[
          styles.profileAvatarImage,
          {
            width: Math.round(size * 0.66),
            height: Math.round(size * 0.66),
            borderRadius: Math.round(size * 0.33),
          },
        ]}
      />
      <Image
        source={avatarFrames[frameIndex]}
        style={styles.avatarFrameImage}
      />
      {editable && (
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onEdit}
          accessibilityLabel="编辑资料"
          style={[
            styles.avatarEditButton,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
            },
          ]}
        >
          <Ionicons
            name="create-outline"
            size={Math.max(14, size * 0.17)}
            color="#fff"
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

function Background({ children, tight = false, edges = ["top", "bottom"] }) {
  return (
    <ImageBackground
      source={art.portal}
      style={styles.background}
      imageStyle={styles.backgroundImage}
    >
      <View style={styles.starWash} />
      <SafeAreaView
        style={[styles.safe, tight && styles.safeTight]}
        edges={edges}
      >
        {children}
      </SafeAreaView>
    </ImageBackground>
  );
}

function AuthScreen({ onEnter }) {
  return (
    <ImageBackground
      source={art.login}
      style={styles.authBackground}
      imageStyle={styles.authBackgroundImage}
    >
      <View style={styles.authShade} />
      <SafeAreaView style={styles.authSafe} edges={["top", "bottom"]}>
        <View style={styles.authSpacer} />
        <View style={styles.authControls}>
          <PrimaryButton onPress={onEnter} style={styles.authPrimary}>
            立即登录
          </PrimaryButton>
          <TouchableOpacity style={styles.guestButton} onPress={onEnter}>
            <Text style={styles.guestText}>游客模式</Text>
          </TouchableOpacity>
          <View style={styles.otherLoginRow}>
            <View style={styles.otherLine} />
            <Text style={styles.otherLoginText}>其他登录方式</Text>
            <View style={styles.otherLine} />
          </View>
          <View style={styles.socialRow}>
            {[
              ["apple", "苹果账号登录"],
              ["weixin", "微信登录"],
              ["qq", "QQ 登录"],
            ].map(([icon, label]) => (
              <TouchableOpacity
                key={icon}
                style={styles.social}
                accessibilityLabel={label}
              >
                <FontAwesome name={icon} size={22} color="#fff" />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.policy}>我已阅读并同意 用户协议 和 隐私政策</Text>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

function Header({ profile, onNotify }) {
  const level = getPlayerLevel(profile?.exp);
  return (
    <View style={styles.header}>
      <AvatarWithFrame profile={profile} size={58} />
      <View style={styles.headerCopy}>
        <Text style={styles.hello}>Hi, {profile?.nickname || "玩家"}</Text>
        <Text style={styles.question}>今天想玩什么游戏?</Text>
      </View>
      <View style={styles.wallet}>
        <View style={styles.walletLine}>
          <AssetIcon
            source={profileArt.coin}
            size={18}
            style={styles.walletAsset}
          />
          <Text style={styles.walletText}>{profile?.coins ?? 0}</Text>
        </View>
        <View style={styles.walletLine}>
          <AssetIcon
            source={profileArt.exp}
            size={18}
            style={styles.walletAsset}
          />
          <Text style={styles.walletText}>Lv.{level}</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.iconButton} onPress={onNotify}>
        <Ionicons name="notifications-outline" size={20} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

function HeroCarousel({ games, openGameDetail }) {
  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);

  useEffect(() => {
    if (!pageWidth || games.length < 2) return undefined;

    const timer = setInterval(() => {
      setActiveIndex((current) => {
        const next = (current + 1) % games.length;
        scrollRef.current?.scrollTo({
          x: next * pageWidth,
          animated: true,
        });
        return next;
      });
    }, 4200);

    return () => clearInterval(timer);
  }, [games.length, pageWidth]);

  const handleLayout = ({ nativeEvent }) => {
    const width = Math.round(nativeEvent.layout.width);
    if (width > 0 && width !== pageWidth) {
      setPageWidth(width);
    }
  };

  const handleMomentumEnd = ({ nativeEvent }) => {
    if (!pageWidth) return;
    const next = Math.round(nativeEvent.contentOffset.x / pageWidth);
    setActiveIndex(Math.max(0, Math.min(next, games.length - 1)));
  };

  return (
    <View style={styles.hero} onLayout={handleLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        scrollEventThrottle={16}
        style={styles.heroScroller}
      >
        {games.map((game) => (
          <TouchableOpacity
            key={game.id}
            activeOpacity={0.9}
            onPress={() => openGameDetail(game)}
            style={[styles.heroSlide, { width: pageWidth || "100%" }]}
          >
            <ImageBackground
              source={game.heroImage ?? game.cardImage}
              style={styles.heroBg}
              imageStyle={styles.heroImage}
            >
              <View style={styles.heroShade} />
              <View style={styles.heroText}>
                <Text style={styles.heroTitle}>{game.title}</Text>
                <View style={styles.heroTypeRow}>
                  <Text style={styles.heroType}>{game.tag}</Text>
                  <Text style={styles.heroType}>{game.mode}</Text>
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={styles.heroDots}>
        {games.map((game, index) => (
          <View
            key={game.id}
            style={[styles.heroDot, activeIndex === index && styles.heroDotOn]}
          />
        ))}
      </View>
    </View>
  );
}

function QuickActions({ onMode }) {
  const actions = [
    [uiIcons.vs, "随机开局", "match"],
    [uiIcons.feature.friends, "好友房间", "room"],
    [uiIcons.feature.points, "段位匹配", "match"],
    [uiIcons.feature.local, "本地双人", "room"],
  ];
  return (
    <View style={styles.quickRow}>
      {actions.map(([iconSource, label, target]) => (
        <TouchableOpacity
          key={label}
          style={styles.quickCard}
          onPress={() => onMode(target)}
        >
          <Gradient style={styles.quickIcon} radius={18}>
            <AssetIcon source={iconSource} size={34} />
          </Gradient>
          <Text style={styles.quickLabel}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function ContinueCard({ game, progress, onPress }) {
  return (
    <TouchableOpacity style={styles.continueCard} onPress={onPress}>
      <Image source={getGameImage(game)} style={styles.continueImg} />
      <View style={styles.continueInfo}>
        <Text style={styles.continueTitle}>{game.title}</Text>
        <Text style={styles.continueMeta}>上次游玩 20分钟</Text>
        <View style={styles.progressTrack}>
          <Gradient
            style={[styles.progressFill, { width: `${progress}%` }]}
            radius={8}
          />
        </View>
      </View>
      <Text style={styles.progressText}>{progress}%</Text>
    </TouchableOpacity>
  );
}

function HomeScreen({ profile, setScreen, openNotify, openGameDetail }) {
  return (
    <Background tight>
      <Header profile={profile} onNotify={openNotify} />
      <ScrollView
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        <HeroCarousel games={featuredGames} openGameDetail={openGameDetail} />
        <QuickActions onMode={setScreen} />
        <SectionTitle title="继续游戏" action="多" />
        <View style={styles.continueGrid}>
          <ContinueCard
            game={gameLibrary[1]}
            progress={68}
            onPress={() => openGameDetail(gameLibrary[1])}
          />
          <ContinueCard
            game={gameLibrary[0]}
            progress={45}
            onPress={() => openGameDetail(gameLibrary[0])}
          />
        </View>
        <SectionTitle title="热门游戏" action="更多" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.hotStrip}
        >
          {featuredGames.map((game) => (
            <SmallGameCard
              key={game.id}
              game={game}
              onPress={() => openGameDetail(game)}
            />
          ))}
        </ScrollView>
      </ScrollView>
    </Background>
  );
}

function SectionTitle({ title, action }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionAction}>{action} &gt;</Text>
    </View>
  );
}

function SmallGameCard({ game, onPress }) {
  return (
    <TouchableOpacity style={styles.smallGame} onPress={onPress}>
      <Image source={getGameImage(game)} style={styles.smallGameImg} />
      <Text style={styles.smallGameTitle} numberOfLines={1}>
        {game.title}
      </Text>
    </TouchableOpacity>
  );
}

function LibraryScreen({ openGameDetail }) {
  const tabs = ["全部", "益智", "棋类", "卡牌", "动作", "消除", "趣味"];
  const [activeTab, setActiveTab] = useState("全部");
  const [query, setQuery] = useState("");
  const visibleGames = useMemo(
    () =>
      activeTab === "全部"
        ? gameLibrary
        : gameLibrary.filter((game) => game.tag === activeTab),
    [activeTab],
  );
  const filteredGames = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return visibleGames;

    return visibleGames.filter(
      (game) =>
        game.title.toLowerCase().includes(text) ||
        game.tag.toLowerCase().includes(text) ||
        game.mode.toLowerCase().includes(text) ||
        game.id.toLowerCase().includes(text),
    );
  }, [query, visibleGames]);

  return (
    <Background tight>
      <View style={styles.librarySearchBox}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          style={styles.librarySearchInput}
          placeholder="搜索游戏名称或类型"
          placeholderTextColor={neon.muted}
          returnKeyType="search"
        />
        <Image source={uiIcons.searchGlow} style={styles.librarySearchArt} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryTabs}
      >
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[
              styles.categoryPill,
              activeTab === tab && styles.categoryActive,
            ]}
            onPress={() => setActiveTab(tab)}
          >
            <Text
              style={[
                styles.categoryText,
                activeTab === tab && styles.categoryTextActive,
              ]}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <FlatList
        data={filteredGames}
        keyExtractor={(game) => game.id}
        numColumns={2}
        style={styles.libraryScroll}
        contentContainerStyle={styles.libraryGrid}
        columnWrapperStyle={styles.libraryRow}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews
        ListEmptyComponent={
          <Text style={styles.libraryEmpty}>没有找到相关游戏</Text>
        }
        renderItem={({ item: game }) => (
          <TouchableOpacity
            style={styles.libraryCard}
            onPress={() => openGameDetail(game)}
            activeOpacity={0.82}
          >
            <Image
              source={getGameImage(game)}
              style={styles.libraryImg}
              resizeMethod="resize"
              progressiveRenderingEnabled
              fadeDuration={120}
            />
            <View style={styles.libraryCardBody}>
              <View style={styles.tagRow}>
                <Text style={styles.microTag}>{game.tag}</Text>
                <Text style={styles.microTag}>{game.mode}</Text>
              </View>
              <Text style={styles.libraryName}>{game.title}</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={12} color={neon.amber} />
                <Text style={styles.ratingText}>{game.score}</Text>
                <Text style={styles.users}>{game.users}</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </Background>
  );
}

function DetailScreen({ game, setScreen, onPlayGame }) {
  const currentGame = game ?? gameLibrary[0];
  const playConfig = playOptionConfig[currentGame.id];
  const difficultyConfig = difficultyOptionConfig[currentGame.id];
  const [selectedMode, setSelectedMode] = useState(
    playConfig?.options[0]?.[0] ?? "solo",
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState(
    difficultyConfig?.options[0]?.[0] ?? "normal",
  );

  useEffect(() => {
    setSelectedMode(playConfig?.options[0]?.[0] ?? "solo");
    setSelectedDifficulty(difficultyConfig?.options[0]?.[0] ?? "normal");
  }, [currentGame.id, difficultyConfig, playConfig]);

  const visibleDifficulty =
    difficultyConfig &&
    (!difficultyConfig.modeKey || difficultyConfig.modeKey === selectedMode);

  const startGame = () => {
    onPlayGame(currentGame, {
      mode: selectedMode,
      difficulty: visibleDifficulty ? selectedDifficulty : undefined,
    });
  };

  return (
    <Background tight edges={["bottom"]}>
      <ImageBackground
        source={currentGame.heroImage ?? art.portal}
        style={styles.detailHero}
        imageStyle={[
          styles.detailHeroImage,
          currentGame.heroImage && styles.detailHeroImageLoaded,
        ]}
      >
        <View style={styles.detailHeroShade} />
        <View style={styles.detailHeroFloor} />
        {currentGame.heroImage ? null : currentGame.id === "gomoku" ? (
          <GomokuBoard mini />
        ) : (
          <View style={styles.detailIconStage}>
            <Image
              source={getGameImage(currentGame)}
              style={styles.detailGameIcon}
            />
          </View>
        )}
        <View style={styles.detailHeroCopy}>
          <Text style={styles.detailTitle}>{currentGame.title}</Text>
          <View style={styles.detailTagRow}>
            <Text style={styles.microTag}>{currentGame.tag}</Text>
            <Text style={styles.microTag}>{currentGame.mode}</Text>
          </View>
        </View>
      </ImageBackground>
      <ScrollView contentContainerStyle={styles.detailContent}>
        <View style={styles.detailStats}>
          <Ionicons name="star" size={14} color={neon.amber} />
          <Text style={styles.detailScore}>{currentGame.score}</Text>
          <Text style={styles.detailUsers}>{currentGame.users}</Text>
        </View>
        <Text style={styles.detailDesc}>
          {gameDescriptions[currentGame.id] ?? "随时进入游戏，轻松来一局。"}
        </Text>
        {playConfig ? (
          <>
            <Text style={styles.chooseTitle}>{playConfig.title}</Text>
            {playConfig.options.map(([key, iconSource, title, sub]) => {
              const selected = selectedMode === key;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.modeRow, selected && styles.optionSelected]}
                  onPress={() => setSelectedMode(key)}
                >
                  <AssetIcon
                    source={iconSource}
                    size={34}
                    style={styles.modeAssetIcon}
                  />
                  <View style={styles.modeCopy}>
                    <Text
                      style={[
                        styles.modeTitle,
                        selected && styles.optionTitleSelected,
                      ]}
                    >
                      {title}
                    </Text>
                    <Text style={styles.modeSub}>{sub}</Text>
                  </View>
                  {selected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={19}
                      color={neon.cyan}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </>
        ) : (
          <View style={styles.singlePlayCard}>
            <Image
              source={getGameImage(currentGame)}
              style={styles.singlePlayIcon}
            />
            <View style={styles.singlePlayCopy}>
              <Text style={styles.singlePlayTitle}>单人模式</Text>
              <Text style={styles.singlePlaySub}>点击上方按钮立即进入游戏</Text>
            </View>
          </View>
        )}
        {visibleDifficulty && (
          <>
            <Text style={styles.chooseTitle}>{difficultyConfig.title}</Text>
            <View style={styles.difficultyGrid}>
              {difficultyConfig.options.map(([key, title, sub]) => {
                const selected = selectedDifficulty === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.difficultyCard,
                      selected && styles.optionSelected,
                    ]}
                    onPress={() => setSelectedDifficulty(key)}
                  >
                    <Text
                      style={[
                        styles.difficultyTitle,
                        selected && styles.optionTitleSelected,
                      ]}
                    >
                      {title}
                    </Text>
                    <Text style={styles.difficultySub}>{sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
        <PrimaryButton onPress={startGame} style={styles.detailPlay}>
          开始游戏
        </PrimaryButton>
      </ScrollView>
      <View pointerEvents="box-none" style={[styles.detailTop]}>
        <TouchableOpacity
          onPress={() => setScreen("library")}
          style={styles.detailIconButton}
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.detailIconButton}>
          <Ionicons name="share-outline" size={23} color="#fff" />
        </TouchableOpacity>
      </View>
    </Background>
  );
}

function MatchScreen({ setScreen }) {
  const [seconds, setSeconds] = useState(7);
  useEffect(() => {
    const timer = setInterval(
      () => setSeconds((s) => (s >= 58 ? 7 : s + 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <Background>
      <View style={styles.centerScreen}>
        <Text style={styles.matchTitle}>正在匹配对手</Text>
        <Text style={styles.matchSub}>预计等待时间 05s</Text>
        <View style={styles.radar}>
          <Svg width="100%" height="100%" viewBox="0 0 250 250">
            <Circle
              cx="125"
              cy="125"
              r="104"
              stroke="#124aff"
              strokeWidth="2"
              fill="none"
              opacity="0.7"
            />
            <Circle
              cx="125"
              cy="125"
              r="76"
              stroke="#24d8ff"
              strokeWidth="2"
              fill="none"
              opacity="0.45"
            />
            <Circle
              cx="125"
              cy="125"
              r="47"
              stroke="#843cff"
              strokeWidth="2"
              fill="none"
              opacity="0.45"
            />
            <Path
              d="M125 125 L226 100 A104 104 0 0 1 200 196 Z"
              fill="#663dff"
              opacity="0.65"
            />
            <Circle cx="125" cy="125" r="22" fill="#081124" stroke="#21dfff" />
          </Svg>
          <Text style={styles.matchTimer}>
            00:{String(seconds).padStart(2, "0")}
          </Text>
        </View>
        <Text style={styles.waitingText}>正在寻找实力相近的对手...</Text>
        <TouchableOpacity
          style={styles.cancelMatch}
          onPress={() => setScreen("home")}
        >
          <Text style={styles.cancelText}>取消匹配</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

function RoomScreen({ profile, setScreen }) {
  const playerName = profile?.nickname || "玩家";
  const slots = [
    [playerName, "房主", getAvatarSource(profile), true],
    ["等待中...", "", null, false],
    ["等待中...", "", null, false],
    ["对手", "已加入", art.avatar, true],
    ["队友", "已加入", art.avatar, true],
    ["等待中...", "", null, false],
  ];
  return (
    <Background>
      <View style={styles.roomHeader}>
        <TouchableOpacity
          onPress={() => setScreen("home")}
          style={styles.iconButton}
        >
          <Ionicons name="chevron-back" size={23} color="#fff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.roomTitle}>房间号 888888</Text>
          <Text style={styles.roomSub}>经典五子棋</Text>
        </View>
        <View style={styles.iconButton} />
      </View>
      <View style={styles.roomGrid}>
        {slots.map(([name, role, image, joined], i) => (
          <View key={`${name}-${i}`} style={styles.playerSlot}>
            <View style={[styles.playerAvatar, joined && styles.playerJoined]}>
              {image ? (
                <Image source={image} style={styles.playerImg} />
              ) : (
                <Ionicons
                  name={i % 2 ? "add" : "close"}
                  size={18}
                  color="#fff"
                />
              )}
            </View>
            <Text style={styles.playerName}>{name}</Text>
            <Text style={[styles.playerRole, joined && styles.playerReady]}>
              {role || "等待中..."}
            </Text>
          </View>
        ))}
      </View>
      <PrimaryButton
        onPress={() => setScreen("battle")}
        style={styles.roomStart}
      >
        开始游戏
      </PrimaryButton>
      <View style={styles.chatBar}>
        <Text style={styles.chatText}>{playerName}：大家准备好了吗?</Text>
        <Ionicons name="chatbubble-ellipses-outline" size={18} color="#fff" />
      </View>
    </Background>
  );
}

function BattleScreen({ profile, setScreen }) {
  const playerName = profile?.nickname || "玩家";
  return (
    <Background tight>
      <View style={styles.battleHeader}>
        <PlayerBadge
          name={playerName}
          score={`${profile?.exp ?? 0}`}
          color={neon.cyan}
          profile={profile}
        />
        <View style={styles.vsBlock}>
          <AssetIcon source={uiIcons.vs} size={78} style={styles.vsAsset} />
          <Text style={styles.battleTime}>09:45</Text>
        </View>
        <PlayerBadge name="Tom" score="980" color={neon.red} />
      </View>
      <View style={styles.boardPanel}>
        <GomokuBoard />
      </View>
      <View style={styles.actionRow}>
        {["悔棋", "提示", "表情", "投降"].map((label, i) => (
          <TouchableOpacity
            key={label}
            style={[styles.battleAction, i === 3 && styles.dangerAction]}
            onPress={() => i === 3 && setScreen("defeat")}
          >
            <Text
              style={[styles.battleActionText, i === 3 && styles.dangerText]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.turnBar}>
        <Text style={styles.turnText}>Tom 落于：H6</Text>
        <Ionicons name="leaf-outline" size={15} color={neon.green} />
      </View>
      <TouchableOpacity
        style={styles.winShortcut}
        onPress={() => setScreen("victory")}
      >
        <Text style={styles.winShortcutText}>模拟胜利</Text>
      </TouchableOpacity>
    </Background>
  );
}

function PlayerBadge({ name, score, color, profile }) {
  return (
    <View style={[styles.playerBadge, { borderColor: color }]}>
      {profile ? (
        <Image
          source={getAvatarSource(profile)}
          style={styles.playerBadgeImg}
        />
      ) : (
        <Image source={art.avatar} style={styles.playerBadgeImg} />
      )}
      <View>
        <Text style={styles.playerBadgeName}>{name}</Text>
        <Text style={[styles.playerBadgeScore, { color }]}>{score}</Text>
      </View>
    </View>
  );
}

function GomokuBoard({ mini = false }) {
  const size = mini ? 170 : 302;
  const cell = size / 10;
  return (
    <View style={[styles.gomoku, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {Array.from({ length: 11 }).map((_, i) => (
          <Line
            key={`h${i}`}
            x1={0}
            y1={i * cell}
            x2={size}
            y2={i * cell}
            stroke="#31405e"
            strokeWidth="1"
          />
        ))}
        {Array.from({ length: 11 }).map((_, i) => (
          <Line
            key={`v${i}`}
            x1={i * cell}
            y1={0}
            x2={i * cell}
            y2={size}
            stroke="#31405e"
            strokeWidth="1"
          />
        ))}
        {opponentStones.map(([x, y, type], i) => (
          <Circle
            key={`s${i}`}
            cx={x * cell}
            cy={y * cell}
            r={mini ? 7 : 11}
            fill={type === "black" ? "#111827" : "#dce4f2"}
            stroke={type === "black" ? "#67708a" : "#fff"}
            strokeWidth="1.5"
          />
        ))}
        <Circle
          cx={6 * cell}
          cy={5 * cell}
          r={mini ? 10 : 14}
          fill="none"
          stroke="#ffcd50"
          strokeWidth="1"
          opacity="0.8"
        />
      </Svg>
    </View>
  );
}

function ResultScreen({ setScreen, victory = true, onProfileChange }) {
  const rewardedRef = useRef(false);

  useEffect(() => {
    if (!victory || rewardedRef.current) return;
    rewardedRef.current = true;
    addGameReward({ coins: 10, exp: 10 })
      .then((nextProfile) => onProfileChange?.(nextProfile))
      .catch(() => {});
  }, [onProfileChange, victory]);

  return (
    <Background>
      <View style={styles.resultScreen}>
        <Image
          source={victory ? uiIcons.result.victory : uiIcons.result.defeat}
          style={styles.resultBadgeImage}
        />
        <Text
          style={[
            styles.resultTitle,
            victory ? styles.victoryText : styles.defeatText,
          ]}
        >
          {victory ? "VICTORY" : "DEFEAT"}
        </Text>
        {victory ? (
          <>
            <Text style={styles.xp}>+10 经验</Text>
            <View style={styles.rewardRow}>
              <Reward icon={profileArt.coin} text="金币 +10" />
              <Reward icon={profileArt.exp} text="经验 +10" />
            </View>
          </>
        ) : (
          <View style={styles.defeatPanel}>
            <Text style={styles.defeatPanelTitle}>本局表现</Text>
            <View style={styles.performanceRow}>
              <Text style={styles.performance}>最佳操作{"\n"}3 次</Text>
              <Text style={styles.performance}>失误决策{"\n"}2 次</Text>
            </View>
            <Text style={styles.aiAdvice}>
              你在第 8 步选择了防守，更优解能控制左上角。
            </Text>
          </View>
        )}
        <PrimaryButton
          onPress={() => setScreen("battle")}
          style={styles.resultButton}
        >
          {victory ? "再来一局" : "复盘分析"}
        </PrimaryButton>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("match")}
        >
          <Text style={styles.secondaryText}>
            {victory ? "分享战绩" : "再战一局"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("home")}
        >
          <Text style={styles.secondaryText}>返回大厅</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

function Reward({ icon, text }) {
  return (
    <View style={styles.reward}>
      <AssetIcon source={icon} size={38} />
      <Text style={styles.rewardText}>{text}</Text>
    </View>
  );
}

function RankingScreen({ profile }) {
  const profileName = profile?.nickname || "玩家";
  const visibleRanking = ranking.map(([name, score]) => [
    name === "玩家" ? profileName : name,
    score,
  ]);
  const myRankIndex = visibleRanking.findIndex(
    ([name]) => name === profileName,
  );
  return (
    <Background tight>
      <View style={styles.rankTabs}>
        <Gradient style={styles.rankTab} radius={10}>
          <Text style={styles.rankTabText}>全球榜</Text>
        </Gradient>
        <View style={styles.rankTabMuted}>
          <Text style={styles.rankMutedText}>好友榜</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.rankList}>
        {visibleRanking.map(([name, score], i) => (
          <View
            key={name}
            style={[styles.rankRow, name === profileName && styles.rankMe]}
          >
            <Text style={styles.rankNo}>{i + 1}</Text>
            <Image source={art.avatar} style={styles.rankAvatar} />
            <Text style={styles.rankName}>{name}</Text>
            <Text style={styles.rankScore}>{score}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.myRank}>
        <Text style={styles.myRankText}>我的排名：{myRankIndex + 1}</Text>
        <Text style={styles.myRankScore}>
          {visibleRanking[myRankIndex]?.[1] ?? 0} &gt;
        </Text>
      </View>
    </Background>
  );
}

function ProfileScreen({ profile, setScreen }) {
  const [summary, setSummary] = useState({
    totalGames: 0,
    favorites: 0,
    recent: 0,
  });

  useEffect(() => {
    let mounted = true;
    Promise.all([getPlayCounts(), getFavorites(), getRecentGames(20)])
      .then(([counts, favorites, recent]) => {
        if (!mounted) return;
        setSummary({
          totalGames: Object.values(counts).reduce(
            (sum, count) => sum + count,
            0,
          ),
          favorites: favorites.length,
          recent: recent.length,
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [profile]);

  const exp = profile?.exp ?? 0;
  const currentLevelExp = exp % 100;
  const expProgress = Math.max(0, Math.min(100, currentLevelExp));

  return (
    <Background tight>
      <ScrollView
        contentContainerStyle={styles.profileContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileHead}>
          <AvatarWithFrame
            profile={profile}
            size={128}
            editable
            onEdit={() => setScreen("profileEdit")}
          />
          <View style={styles.profileInfo}>
            <View style={styles.profileNameRow}>
              <Text style={styles.profileName}>
                {profile?.nickname || "玩家"}
              </Text>
              <Image
                source={getGenderIcon(profile?.gender)}
                style={styles.profileGenderIcon}
              />
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.vipPill}>Lv.{getPlayerLevel(exp)}</Text>
              <View style={styles.profileExpTrack}>
                <Gradient
                  style={[styles.profileExpFill, { width: `${expProgress}%` }]}
                  radius={8}
                  colors={["#1fcfff", "#855cff"]}
                />
                <View style={styles.profileExpValue}>
                  <AssetIcon source={profileArt.exp} size={18} />
                  <Text style={styles.profileExpText}>
                    {currentLevelExp}/100
                  </Text>
                </View>
              </View>
            </View>
            <Text style={styles.profileSignature} numberOfLines={2}>
              {profile?.signature ||
                "早呀！新的一天开始啦，希望你能活力满满\n把所有目标都拿下"}
            </Text>
          </View>
        </View>
        <View style={styles.profileStats}>
          <Stat
            icon={profileArt.coin}
            label="金币"
            value={profile?.coins ?? 0}
          />
          <Stat icon={profileArt.exp} label="经验" value={profile?.exp ?? 0} />
          <Stat
            icon={profileArt.total}
            label="总场次"
            value={summary.totalGames}
          />
        </View>
        {[
          [
            "排行榜",
            "查看玩家榜单与排名",
            profileArt.rank,
            "",
            () => setScreen("rank"),
          ],
          [
            "收藏游戏",
            "你收藏的游戏都在这里",
            profileArt.favorite,
            String(summary.favorites),
          ],
          [
            "最近对局",
            "回顾你的精彩对局",
            profileArt.recent,
            String(summary.recent),
          ],
          ["设置", "账号、隐私、通知等", profileArt.settings, ""],
        ].map(([label, subtitle, iconSource, extra, action]) => (
          <TouchableOpacity
            key={label}
            style={styles.profileRow}
            onPress={action}
          >
            <AssetIcon
              source={iconSource}
              size={34}
              style={styles.profileAssetIcon}
            />
            <View style={styles.profileRowCopy}>
              <Text style={styles.profileRowText}>{label}</Text>
              <Text style={styles.profileRowSub}>{subtitle}</Text>
            </View>
            <Text style={styles.profileRowExtra}>{extra}</Text>
            <Ionicons name="chevron-forward" size={18} color={neon.muted} />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </Background>
  );
}

function ProfileEditScreen({ profile, setScreen, onProfileChange }) {
  const [draft, setDraft] = useState(() => ({
    nickname: profile?.nickname || "玩家",
    avatarUri: profile?.avatarUri || null,
    gender: profile?.gender === "女" ? "女" : "男",
    signature: profile?.signature || "",
  }));

  useEffect(() => {
    setDraft({
      nickname: profile?.nickname || "玩家",
      avatarUri: profile?.avatarUri || null,
      gender: profile?.gender === "女" ? "女" : "男",
      signature: profile?.signature || "",
    });
  }, [profile]);

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("需要相册权限", "允许访问相册后才能选择头像。");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.length > 0) {
      setDraft((current) => ({
        ...current,
        avatarUri: result.assets[0].uri,
      }));
    }
  };

  const saveProfile = async () => {
    const nextProfile = await savePlayerProfile({
      ...draft,
      nickname: draft.nickname || "玩家",
    });
    onProfileChange?.(nextProfile);
    setScreen("profile");
  };

  return (
    <Background>
      <View style={styles.editHeader}>
        <TouchableOpacity
          onPress={() => setScreen("profile")}
          style={styles.detailIconButton}
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.editPageTitle}>编辑资料</Text>
        <View style={styles.detailIconButton} />
      </View>
      <ScrollView
        contentContainerStyle={styles.editContent}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={pickAvatar}
          accessibilityLabel="选择头像"
          style={styles.editAvatarTap}
        >
          <AvatarWithFrame
            profile={{ ...profile, avatarUri: draft.avatarUri }}
            size={118}
          />
          <View style={styles.editAvatarBadge}>
            <Ionicons name="image-outline" size={18} color="#fff" />
          </View>
        </TouchableOpacity>
        <FieldLabel text="昵称" count={`${draft.nickname.length}/6`} />
        <TextInput
          value={draft.nickname}
          onChangeText={(value) =>
            setDraft((current) => ({ ...current, nickname: value.slice(0, 6) }))
          }
          maxLength={6}
          style={styles.editTextInput}
          placeholder="输入昵称"
          placeholderTextColor={neon.muted}
        />
        <FieldLabel text="性别" />
        <View style={styles.genderRow}>
          {[
            ["男", profileArt.male],
            ["女", profileArt.female],
          ].map(([gender, icon]) => {
            const selected = draft.gender === gender;
            return (
              <TouchableOpacity
                key={gender}
                activeOpacity={0.82}
                onPress={() => setDraft((current) => ({ ...current, gender }))}
                style={[styles.genderOption, selected && styles.genderSelected]}
              >
                <Image source={icon} style={styles.genderIcon} />
                <Text
                  style={[
                    styles.genderText,
                    selected && styles.genderTextSelected,
                  ]}
                >
                  {gender}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <FieldLabel text="个性签名" count={`${draft.signature.length}/30`} />
        <TextInput
          value={draft.signature}
          onChangeText={(value) =>
            setDraft((current) => ({
              ...current,
              signature: value.slice(0, 30),
            }))
          }
          maxLength={30}
          multiline
          style={[styles.editTextInput, styles.signatureInput]}
          placeholder="写一句自己的游戏宣言"
          placeholderTextColor={neon.muted}
        />
        <PrimaryButton onPress={saveProfile} style={styles.saveProfileButton}>
          保存资料
        </PrimaryButton>
      </ScrollView>
    </Background>
  );
}

function FieldLabel({ text, count }) {
  return (
    <View style={styles.fieldLabelRow}>
      <Text style={styles.fieldLabel}>{text}</Text>
      {count ? <Text style={styles.fieldCount}>{count}</Text> : null}
    </View>
  );
}

function Stat({ icon, label, value }) {
  return (
    <View style={styles.stat}>
      {icon ? <AssetIcon source={icon} size={48} style={styles.statIcon} /> : null}
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ProScreen({ setScreen }) {
  const plans = [
    ["月度会员", "18"],
    ["年度会员", "98"],
    ["永久会员", "198"],
  ];
  return (
    <Background>
      <View style={styles.proScreen}>
        <Text style={styles.proLogo}>NEXPLAY PRO</Text>
        <Text style={styles.proHeadline}>解锁完整竞技体验</Text>
        <View style={styles.proBenefits}>
          {[
            [uiIcons.feature.points, "解锁高级段位房"],
            [uiIcons.achievements[2], "专属游戏皮肤"],
            [uiIcons.feature.network, "无广告体验"],
            [uiIcons.profile.rank, "战绩复盘分析"],
            [uiIcons.achievements[3], "云端存档同步"],
          ].map(([iconSource, text]) => (
            <View key={text} style={styles.benefitRow}>
              <AssetIcon
                source={iconSource}
                size={34}
                style={styles.benefitAssetIcon}
              />
              <Text style={styles.benefitText}>{text}</Text>
              <Ionicons name="chevron-forward" size={16} color={neon.muted} />
            </View>
          ))}
        </View>
        <View style={styles.plans}>
          {plans.map(([name, price], i) => (
            <TouchableOpacity
              key={name}
              style={[styles.plan, i === 1 && styles.planActive]}
            >
              {i === 1 && <Text style={styles.hotBadge}>热门推荐</Text>}
              <Text style={styles.planName}>{name}</Text>
              <Text style={styles.planPrice}>¥ {price}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <PrimaryButton
          onPress={() => Alert.alert("已选择年度会员", "支付功能后续接入。")}
        >
          立即开通
        </PrimaryButton>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("profile")}
        >
          <Text style={styles.secondaryText}>返回我的</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

function TabBar({ tab, setScreen }) {
  const tabs = [
    ["home", "大厅", uiIcons.nav.home, uiIcons.nav.homeActive],
    ["library", "游戏库", uiIcons.nav.library, uiIcons.nav.libraryActive],
    ["battle", "对战", uiIcons.nav.battle, uiIcons.nav.battleActive],
    ["profile", "我的", uiIcons.nav.profile, uiIcons.nav.profileActive],
  ];
  return (
    <View style={styles.tabBar}>
      {tabs.map(([key, label, icon, activeIcon]) => {
        const active = tab === key;
        return (
          <TouchableOpacity
            key={key}
            style={styles.tabItem}
            onPress={() => {
              setScreen(key);
            }}
          >
            <Image
              source={active ? activeIcon : icon}
              style={[
                styles.tabIconImage,
                key === "battle" && styles.tabBattleIcon,
                ["home", "library", "profile"].includes(key) &&
                  active &&
                  styles.tabActiveIcon,
              ]}
            />
            <Text style={[styles.tabLabel, active && styles.tabActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function NotifyModal({ visible, onClose }) {
  return (
    <Modal visible={visible} animationType="fade" transparent>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>消息中心</Text>
          <Text style={styles.noticeText}>
            今日登录奖励已到账。好友 Tom 邀请你进行一局五子棋。
          </Text>
        </View>
      </Pressable>
    </Modal>
  );
}

export default function NexplayPrototype() {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const [entered, setEntered] = useState(false);
  const [screen, setScreen] = useState("home");
  const [selectedGame, setSelectedGame] = useState(gameLibrary[0]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const appWidth = Math.min(width, 460);

  const refreshProfile = useCallback(async () => {
    const nextProfile = await getPlayerProfile();
    setProfile(nextProfile);
    return nextProfile;
  }, []);

  const handleInternalBack = useCallback(() => {
    if (noticeOpen) {
      setNoticeOpen(false);
      return true;
    }
    if (!entered) return false;

    const target = internalBackTargets[screen];
    if (!target) return false;

    setScreen(target);
    return true;
  }, [entered, noticeOpen, screen]);

  const canHandleInternalBack = useCallback(
    () => noticeOpen || (entered && Boolean(internalBackTargets[screen])),
    [entered, noticeOpen, screen],
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      handleInternalBack,
    );
    return () => subscription.remove();
  }, [handleInternalBack]);

  useEffect(() => {
    return navigation.addListener("beforeRemove", (event) => {
      if (!canHandleInternalBack()) return;
      event.preventDefault();
      handleInternalBack();
    });
  }, [canHandleInternalBack, handleInternalBack, navigation]);

  useEffect(() => {
    if (entered) {
      refreshProfile().catch(() => {});
    }
  }, [entered, refreshProfile]);

  const playGame = async (game, options = {}) => {
    if (!game?.route) return;
    await incrementPlayCount(game.id, game.title);
    router.push({
      pathname: game.route,
      params: {
        source: "detail",
        ...(options.mode ? { mode: options.mode } : {}),
        ...(options.difficulty ? { difficulty: options.difficulty } : {}),
      },
    });
  };

  const openGameDetail = (game) => {
    setSelectedGame(game);
    setScreen("detail");
  };

  if (!entered) {
    return (
      <View style={styles.desktopStage}>
        <View style={[styles.shell, { maxWidth: appWidth }]}>
          <AuthScreen onEnter={() => setEntered(true)} />
        </View>
      </View>
    );
  }

  const showTab = ["home", "library", "profile"].includes(screen);
  const activeTab = screen;

  return (
    <View style={styles.desktopStage}>
      <View style={[styles.shell, { maxWidth: appWidth }]}>
        {screen === "home" && (
          <HomeScreen
            profile={profile}
            setScreen={setScreen}
            openNotify={() => setNoticeOpen(true)}
            openGameDetail={openGameDetail}
          />
        )}
        {screen === "library" && (
          <LibraryScreen openGameDetail={openGameDetail} />
        )}
        {screen === "detail" && (
          <DetailScreen
            game={selectedGame}
            setScreen={setScreen}
            onPlayGame={playGame}
          />
        )}
        {screen === "match" && <MatchScreen setScreen={setScreen} />}
        {screen === "room" && (
          <RoomScreen profile={profile} setScreen={setScreen} />
        )}
        {screen === "battle" && (
          <BattleScreen profile={profile} setScreen={setScreen} />
        )}
        {screen === "victory" && (
          <ResultScreen
            setScreen={setScreen}
            victory
            onProfileChange={setProfile}
          />
        )}
        {screen === "defeat" && (
          <ResultScreen setScreen={setScreen} victory={false} />
        )}
        {screen === "rank" && <RankingScreen profile={profile} />}
        {screen === "profile" && (
          <ProfileScreen profile={profile} setScreen={setScreen} />
        )}
        {screen === "profileEdit" && (
          <ProfileEditScreen
            profile={profile}
            setScreen={setScreen}
            onProfileChange={setProfile}
          />
        )}
        {screen === "pro" && <ProScreen setScreen={setScreen} />}
        {showTab && <TabBar tab={activeTab} setScreen={setScreen} />}
        <NotifyModal
          visible={noticeOpen}
          onClose={() => setNoticeOpen(false)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  desktopStage: {
    flex: 1,
    backgroundColor: "#03050d",
    alignItems: "center",
  },
  shell: {
    flex: 1,
    width: "100%",
    backgroundColor: neon.bg,
  },
  background: {
    flex: 1,
    backgroundColor: neon.bg,
  },
  backgroundImage: {
    opacity: 0.28,
  },
  starWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(3, 6, 18, 0.78)",
  },
  safe: {
    flex: 1,
    paddingHorizontal: 16,
  },
  safeTight: {
    paddingBottom: 74,
  },
  authBackground: {
    flex: 1,
    backgroundColor: "#03050d",
  },
  authBackgroundImage: {
    resizeMode: "cover",
  },
  authShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.08)",
  },
  authSafe: {
    flex: 1,
    paddingHorizontal: 18,
  },
  authSpacer: {
    flex: 1,
  },
  authControls: {
    alignItems: "center",
    paddingBottom: 28,
    paddingTop: 18,
  },
  authPrimary: {
    width: "100%",
  },
  primaryButtonTouch: {
    minWidth: 190,
    height: 52,
    borderRadius: 15,
    alignSelf: "center",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: neon.blue,
    paddingHorizontal: 22,
  },
  primaryText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
    includeFontPadding: false,
    textAlign: "center",
  },
  guestButton: {
    width: "100%",
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  guestText: {
    color: "#fff",
    fontWeight: "700",
  },
  otherLoginRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 24,
  },
  otherLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(185, 197, 255, 0.24)",
  },
  otherLoginText: {
    color: "#b5bedc",
    fontSize: 12,
  },
  socialRow: {
    flexDirection: "row",
    gap: 24,
    marginTop: 26,
  },
  social: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: neon.stroke,
  },
  policy: {
    color: neon.muted,
    fontSize: 11,
    marginTop: 24,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 6,
    gap: 10,
  },
  avatarFrameWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  profileAvatarImage: {
    backgroundColor: "#121a34",
  },
  avatarFrameImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
  avatarEditButton: {
    position: "absolute",
    right: -2,
    bottom: -2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: neon.blue,
    borderWidth: 2,
    borderColor: "#091024",
  },
  avatarFrame: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#745cff",
    padding: 2,
  },
  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 22,
  },
  levelBadge: {
    position: "absolute",
    bottom: -7,
    left: 8,
    backgroundColor: "#5836ff",
    borderRadius: 8,
    paddingHorizontal: 5,
  },
  levelText: {
    color: "#fff",
    fontSize: 8,
    fontWeight: "800",
  },
  headerCopy: {
    flex: 1,
  },
  hello: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "800",
  },
  question: {
    color: neon.muted,
    fontSize: 12,
    marginTop: 3,
  },
  wallet: {
    gap: 2,
  },
  walletLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  walletAsset: {
    borderRadius: 0,
  },
  walletText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  pageContent: {
    paddingTop: 16,
    paddingBottom: 16,
  },
  hero: {
    height: 180,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#0b1026",
    borderWidth: 1,
    borderColor: "#293a6a",
  },
  heroScroller: {
    flex: 1,
  },
  heroSlide: {
    height: "100%",
  },
  heroBg: {
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: 18,
  },
  heroImage: {
    resizeMode: "cover",
  },
  heroShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  heroText: {
    position: "absolute",
    left: 18,
    bottom: 18,
    zIndex: 2,
    maxWidth: "68%",
  },
  heroTitle: {
    color: "#fff",
    fontSize: 27,
    fontWeight: "900",
  },
  heroTypeRow: {
    flexDirection: "row",
    gap: 7,
    marginTop: 8,
    flexWrap: "wrap",
  },
  heroType: {
    color: "#dce5ff",
    fontSize: 12,
    fontWeight: "800",
    backgroundColor: "rgba(91, 123, 255, 0.28)",
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: "hidden",
  },
  heroDots: {
    position: "absolute",
    right: 16,
    bottom: 24,
    flexDirection: "row",
    gap: 5,
    zIndex: 3,
  },
  heroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.38)",
  },
  heroDotOn: {
    width: 17,
    backgroundColor: "#fff",
  },
  quickRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  quickCard: {
    flex: 1,
    backgroundColor: "rgba(15, 22, 45, 0.94)",
    borderColor: neon.stroke,
    borderWidth: 1,
    borderRadius: 13,
    alignItems: "center",
    paddingVertical: 12,
  },
  quickIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    color: "#fff",
    fontSize: 11,
    marginTop: 8,
    fontWeight: "700",
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  sectionAction: {
    color: neon.muted,
    fontSize: 12,
  },
  continueGrid: {
    flexDirection: "row",
    gap: 10,
  },
  continueCard: {
    flex: 1,
    minHeight: 88,
    borderRadius: 14,
    backgroundColor: "rgba(13, 20, 43, 0.95)",
    borderWidth: 1,
    borderColor: neon.stroke,
    padding: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  continueImg: {
    width: 46,
    height: 46,
    borderRadius: 9,
  },
  continueInfo: {
    flex: 1,
  },
  continueTitle: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  continueMeta: {
    color: neon.muted,
    fontSize: 10,
    marginVertical: 5,
  },
  progressTrack: {
    height: 6,
    borderRadius: 4,
    backgroundColor: "#27304a",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
  },
  progressText: {
    color: neon.muted,
    fontSize: 10,
  },
  hotStrip: {
    gap: 12,
    paddingRight: 8,
  },
  smallGame: {
    width: 116,
    backgroundColor: "rgba(14, 20, 42, 0.94)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: neon.stroke,
    padding: 9,
  },
  smallGameImg: {
    width: "100%",
    height: 76,
    borderRadius: 10,
  },
  smallGameTitle: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 12,
    marginTop: 8,
  },
  librarySearchBox: {
    width: "100%",
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(14, 20, 42, 0.96)",
    overflow: "hidden",
    justifyContent: "center",
  },
  librarySearchInput: {
    height: "100%",
    paddingLeft: 15,
    paddingRight: 58,
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  librarySearchArt: {
    position: "absolute",
    right: 4,
    width: 44,
    height: 44,
    resizeMode: "contain",
    pointerEvents: "none",
  },
  categoryTabs: {
    gap: 8,
    paddingVertical: 10,
  },
  categoryPill: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 18,
    justifyContent: "center",
    backgroundColor: "rgba(17, 24, 49, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
  },
  categoryActive: {
    backgroundColor: neon.blue,
    borderColor: neon.blue,
  },
  categoryText: {
    color: neon.muted,
    fontWeight: "800",
    fontSize: 13,
  },
  categoryTextActive: {
    color: "#fff",
  },
  libraryScroll: {
    marginHorizontal: -16,
    marginTop: 10,
  },
  libraryGrid: {
    paddingBottom: 10,
    paddingHorizontal: 16,
  },
  libraryRow: {
    justifyContent: "space-between",
    marginBottom: 12,
  },
  libraryEmpty: {
    color: neon.muted,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 36,
  },
  libraryCard: {
    width: "48%",
    minHeight: 214,
    borderRadius: 14,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    overflow: "hidden",
  },
  libraryImg: {
    width: "100%",
    height: 132,
    resizeMode: "cover",
  },
  libraryCardBody: {
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  tagRow: {
    flexDirection: "row",
    gap: 7,
    flexWrap: "wrap",
    marginTop: 8,
  },
  microTag: {
    color: "#b6c5ff",
    fontSize: 11,
    backgroundColor: "rgba(91, 123, 255, 0.16)",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  libraryName: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
    marginTop: 8,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  ratingText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  users: {
    color: neon.muted,
    fontSize: 10,
  },
  detailTop: {
    position: "absolute",
    top: 25,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    zIndex: 20,
    elevation: 20,
  },
  detailIconButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  detailContent: {
    paddingBottom: 28,
  },
  detailHero: {
    marginHorizontal: -16,
    aspectRatio: 16 / 9,
    borderRadius: 0,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  detailHeroImage: {
    opacity: 0.85,
    resizeMode: "cover",
  },
  detailHeroImageLoaded: {
    opacity: 1,
  },
  detailHeroShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(2, 5, 16, 0.08)",
  },
  detailHeroFloor: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 0,
    backgroundColor: "rgba(3, 6, 18, 0.58)",
  },
  detailHeroCopy: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 24,
    zIndex: 2,
  },
  detailIconStage: {
    width: 154,
    height: 154,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(8, 13, 32, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(97, 118, 255, 0.35)",
  },
  detailGameIcon: {
    width: 118,
    height: 118,
    resizeMode: "contain",
  },
  detailTitle: {
    color: "#fff",
    fontSize: 34,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  detailTagRow: {
    flexDirection: "row",
    gap: 7,
    flexWrap: "wrap",
    marginTop: 10,
  },
  detailStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
  },
  detailScore: {
    color: "#fff",
    fontWeight: "900",
  },
  detailUsers: {
    color: neon.muted,
    fontSize: 12,
  },
  detailDesc: {
    color: "#d5ddff",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 18,
  },
  detailPlay: {
    marginTop: 20,
  },
  chooseTitle: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 16,
    marginTop: 24,
    marginBottom: 10,
  },
  modeRow: {
    minHeight: 64,
    borderRadius: 12,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 12,
    marginBottom: 10,
  },
  optionSelected: {
    borderColor: neon.cyan,
    backgroundColor: "rgba(37, 217, 255, 0.12)",
    shadowColor: neon.cyan,
    shadowOpacity: 0.22,
    shadowRadius: 12,
  },
  modeCopy: {
    flex: 1,
  },
  modeTitle: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
  optionTitleSelected: {
    color: neon.cyan,
  },
  modeSub: {
    color: neon.muted,
    fontSize: 11,
    marginTop: 3,
  },
  modeAssetIcon: {
    borderRadius: 9,
  },
  difficultyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  difficultyCard: {
    width: "48%",
    minHeight: 76,
    borderRadius: 12,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    padding: 12,
    justifyContent: "center",
  },
  difficultyTitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  difficultySub: {
    color: neon.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 5,
  },
  singlePlayCard: {
    minHeight: 82,
    borderRadius: 14,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    marginTop: 22,
  },
  singlePlayIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  singlePlayCopy: {
    flex: 1,
  },
  singlePlayTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  singlePlaySub: {
    color: neon.muted,
    fontSize: 12,
    marginTop: 5,
  },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    paddingTop: 58,
  },
  matchTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
  },
  matchSub: {
    color: neon.muted,
    marginTop: 8,
  },
  radar: {
    width: 250,
    height: 250,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 48,
  },
  matchTimer: {
    position: "absolute",
    color: neon.cyan,
    fontSize: 29,
    fontWeight: "900",
  },
  waitingText: {
    color: "#d7defe",
    marginTop: 44,
  },
  cancelMatch: {
    position: "absolute",
    bottom: 38,
    left: 0,
    right: 0,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#394463",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  cancelText: {
    color: "#fff",
    fontWeight: "800",
  },
  roomHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  roomTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  roomSub: {
    color: neon.muted,
    textAlign: "center",
    marginTop: 4,
  },
  roomGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-around",
    rowGap: 38,
    marginTop: 58,
  },
  playerSlot: {
    width: "31%",
    alignItems: "center",
  },
  playerAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: "#526080",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  playerJoined: {
    borderColor: neon.cyan,
  },
  playerImg: {
    width: "100%",
    height: "100%",
    borderRadius: 32,
  },
  playerName: {
    color: "#fff",
    fontWeight: "800",
    marginTop: 8,
    fontSize: 12,
  },
  playerRole: {
    color: neon.muted,
    fontSize: 11,
    marginTop: 3,
  },
  playerReady: {
    color: neon.green,
  },
  roomStart: {
    marginTop: 44,
    alignSelf: "center",
  },
  chatBar: {
    height: 42,
    borderRadius: 13,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 24,
  },
  chatText: {
    color: "#d9e1ff",
    fontSize: 12,
  },
  battleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  playerBadge: {
    minWidth: 118,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },
  playerBadgeImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  playerBadgeName: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  playerBadgeScore: {
    fontSize: 10,
    marginTop: 2,
    fontWeight: "800",
  },
  vsBlock: {
    alignItems: "center",
  },
  vsAsset: {
    marginBottom: -14,
  },
  battleTime: {
    color: "#fff",
    fontSize: 11,
  },
  aiBanner: {
    height: 48,
    borderRadius: 13,
    backgroundColor: "rgba(12, 18, 38, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    marginTop: 12,
  },
  aiBannerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  aiBannerTitle: {
    color: "#fff",
    fontWeight: "800",
  },
  aiBannerSub: {
    color: neon.muted,
    fontSize: 11,
  },
  boardPanel: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  gomoku: {
    backgroundColor: "rgba(13, 18, 34, 0.76)",
  },
  actionRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 10,
  },
  battleAction: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#536078",
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  dangerAction: {
    borderColor: "#974b42",
  },
  battleActionText: {
    color: "#fff",
    fontWeight: "800",
  },
  dangerText: {
    color: "#ff7a64",
  },
  turnBar: {
    minHeight: 38,
    borderRadius: 12,
    backgroundColor: "rgba(11, 18, 38, 0.95)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  turnText: {
    color: "#d9e1ff",
    fontSize: 12,
  },
  winShortcut: {
    alignSelf: "center",
    paddingVertical: 5,
  },
  winShortcutText: {
    color: neon.cyan,
    fontSize: 12,
  },
  resultScreen: {
    flex: 1,
    alignItems: "center",
    paddingTop: 34,
  },
  resultBadgeImage: {
    width: 178,
    height: 178,
    resizeMode: "contain",
    marginTop: 4,
  },
  resultTitle: {
    fontSize: 43,
    fontWeight: "900",
    marginTop: 12,
  },
  victoryText: {
    color: "#ffdc75",
  },
  defeatText: {
    color: "#9eb6ff",
  },
  xp: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
    marginTop: 18,
  },
  rewardRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 28,
    width: "100%",
  },
  reward: {
    flex: 1,
    height: 78,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  rewardText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  resultButton: {
    width: "100%",
    marginTop: 28,
  },
  secondaryButton: {
    width: "100%",
    height: 48,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.04)",
    marginTop: 12,
  },
  secondaryText: {
    color: "#fff",
    fontWeight: "800",
  },
  defeatPanel: {
    width: "100%",
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    padding: 16,
    marginTop: 28,
  },
  defeatPanelTitle: {
    color: "#fff",
    textAlign: "center",
    fontWeight: "800",
  },
  performanceRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 14,
  },
  performance: {
    color: "#fff",
    textAlign: "center",
    fontSize: 15,
    lineHeight: 26,
  },
  aiAdvice: {
    color: "#c8d2ff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#263b6d",
    padding: 12,
    marginTop: 16,
    lineHeight: 20,
  },
  rankTabs: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  rankTab: {
    flex: 1,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  rankTabMuted: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: "rgba(15, 22, 45, 0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  rankTabText: {
    color: "#fff",
    fontWeight: "900",
  },
  rankMutedText: {
    color: neon.muted,
    fontWeight: "800",
  },
  rankList: {
    paddingVertical: 16,
    gap: 10,
  },
  rankRow: {
    height: 56,
    borderRadius: 12,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 12,
  },
  rankMe: {
    backgroundColor: "rgba(67, 86, 255, 0.72)",
    borderColor: neon.purple,
  },
  rankNo: {
    width: 24,
    color: neon.amber,
    fontSize: 18,
    fontWeight: "900",
  },
  rankAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  rankName: {
    color: "#fff",
    flex: 1,
    fontWeight: "800",
  },
  rankScore: {
    color: "#fff",
    fontWeight: "900",
  },
  myRank: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  myRankText: {
    color: "#fff",
  },
  myRankScore: {
    color: "#fff",
    fontWeight: "900",
  },
  profileContent: {
    paddingTop: 24,
    paddingBottom: 18,
  },
  profileHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 18,
  },
  profileAvatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 2,
    borderColor: neon.cyan,
  },
  profileInfo: {
    flex: 1,
  },
  profileNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileName: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "900",
  },
  profileGenderIcon: {
    width: 26,
    height: 26,
    resizeMode: "contain",
  },
  profileMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  vipPill: {
    color: "#1b1320",
    backgroundColor: neon.amber,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: "900",
  },
  profileTiny: {
    color: neon.muted,
    fontSize: 11,
  },
  profileExpTrack: {
    flex: 1,
    height: 26,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(127, 149, 255, 0.38)",
  },
  profileExpFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    minWidth: 24,
  },
  profileExpValue: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  profileExpText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "900",
  },
  profileSignature: {
    color: "#cdd6ff",
    fontSize: 13,
    lineHeight: 22,
    marginTop: 18,
  },
  proCard: {
    height: 82,
    marginTop: 22,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  proTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  proSub: {
    color: "#f3d48a",
    fontSize: 12,
    marginTop: 5,
  },
  proButton: {
    backgroundColor: "#ffe29a",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  proButtonText: {
    color: "#3b2b07",
    fontWeight: "900",
    fontSize: 12,
  },
  profileStats: {
    flexDirection: "row",
    gap: 14,
    marginTop: 34,
    marginBottom: 18,
  },
  stat: {
    flex: 1,
    minHeight: 112,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(133, 112, 255, 0.48)",
    backgroundColor: "rgba(10, 15, 34, 0.76)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  statIcon: {
    width: 48,
    height: 48,
    marginBottom: 6,
  },
  statValue: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 32,
  },
  statLabel: {
    color: neon.muted,
    fontSize: 13,
    marginTop: 4,
  },
  badges: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  badge: {
    flex: 1,
    height: 60,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeImage: {
    width: 54,
    height: 54,
    resizeMode: "contain",
  },
  profileRow: {
    minHeight: 104,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(133, 112, 255, 0.5)",
    backgroundColor: "rgba(10, 15, 34, 0.78)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    gap: 16,
    marginBottom: 14,
  },
  profileRowCopy: {
    flex: 1,
    gap: 9,
  },
  profileRowText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 18,
  },
  profileRowSub: {
    color: neon.muted,
    fontSize: 13,
  },
  profileRowExtra: {
    color: "#b5b8ff",
    fontSize: 22,
    fontWeight: "800",
  },
  profileAssetIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
  },
  editHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
  },
  editPageTitle: {
    color: "#fff",
    fontSize: 19,
    fontWeight: "900",
  },
  editContent: {
    paddingTop: 22,
    paddingBottom: 32,
  },
  editAvatarTap: {
    width: 128,
    height: 128,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  editAvatarBadge: {
    position: "absolute",
    right: 4,
    bottom: 4,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: neon.blue,
    borderWidth: 2,
    borderColor: "#091024",
  },
  fieldLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 8,
  },
  fieldLabel: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 14,
  },
  fieldCount: {
    color: neon.muted,
    fontSize: 12,
  },
  editTextInput: {
    minHeight: 50,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    color: "#fff",
    fontSize: 15,
    paddingHorizontal: 14,
  },
  signatureInput: {
    height: 96,
    paddingTop: 13,
    textAlignVertical: "top",
  },
  genderRow: {
    flexDirection: "row",
    gap: 10,
  },
  genderOption: {
    flex: 1,
    minHeight: 82,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  genderSelected: {
    borderColor: neon.cyan,
    backgroundColor: "rgba(36, 216, 255, 0.12)",
  },
  genderIcon: {
    width: 42,
    height: 42,
    resizeMode: "contain",
  },
  genderText: {
    color: neon.muted,
    fontWeight: "800",
    fontSize: 12,
  },
  genderTextSelected: {
    color: "#fff",
  },
  saveProfileButton: {
    width: "100%",
    marginTop: 28,
  },
  proScreen: {
    flex: 1,
    alignItems: "center",
    paddingTop: 58,
  },
  proLogo: {
    color: "#ffe27b",
    fontSize: 24,
    fontWeight: "900",
  },
  proHeadline: {
    color: "#fff",
    fontSize: 17,
    marginTop: 12,
    marginBottom: 36,
  },
  proBenefits: {
    width: "100%",
    borderRadius: 15,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    borderWidth: 1,
    borderColor: neon.stroke,
    paddingVertical: 8,
  },
  benefitRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 12,
  },
  benefitAssetIcon: {
    borderRadius: 9,
  },
  benefitText: {
    color: "#fff",
    flex: 1,
    fontWeight: "800",
  },
  plans: {
    flexDirection: "row",
    gap: 9,
    marginVertical: 28,
  },
  plan: {
    flex: 1,
    minHeight: 92,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: neon.stroke,
    backgroundColor: "rgba(13, 19, 40, 0.96)",
    alignItems: "center",
    justifyContent: "center",
  },
  planActive: {
    borderColor: neon.purple,
  },
  hotBadge: {
    position: "absolute",
    top: -12,
    color: "#6b1d00",
    backgroundColor: "#ffb05b",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 10,
    fontWeight: "900",
  },
  planName: {
    color: "#fff",
    fontWeight: "800",
  },
  planPrice: {
    color: "#fff",
    fontSize: 26,
    fontWeight: "900",
    marginTop: 8,
  },
  tabBar: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
    height: 64,
    borderRadius: 18,
    backgroundColor: "rgba(9, 14, 30, 0.97)",
    borderWidth: 1,
    borderColor: "#26365f",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  tabItem: {
    alignItems: "center",
    gap: 4,
    minWidth: 54,
  },
  tabIconImage: {
    width: 25,
    height: 25,
    resizeMode: "contain",
  },
  tabActiveIcon: {
    width: 40,
    height: 40,
    marginTop: -4,
    marginBottom: -2,
  },
  tabBattleIcon: {
    width: 34,
    height: 30,
  },
  tabLabel: {
    color: neon.muted,
    fontSize: 11,
    fontWeight: "800",
  },
  tabActive: {
    color: neon.cyan,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.62)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  searchModal: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 18,
    backgroundColor: "#0c1226",
    borderWidth: 1,
    borderColor: neon.stroke,
    padding: 14,
  },
  searchLine: {
    height: 48,
    borderRadius: 13,
    backgroundColor: "#151c34",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    color: "#fff",
  },
  searchResult: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)",
  },
  searchIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  searchName: {
    color: "#fff",
    flex: 1,
    fontWeight: "800",
  },
  noticeCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 18,
    backgroundColor: "#0c1226",
    borderWidth: 1,
    borderColor: neon.stroke,
    padding: 18,
  },
  noticeTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
  noticeText: {
    color: "#cdd6f8",
    marginTop: 10,
    lineHeight: 22,
  },
});
