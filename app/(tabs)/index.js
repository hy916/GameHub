import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  getFavorites,
  incrementPlayCount,
  saveFavorites,
} from "../../utils/storage";
import { useEasterEgg } from "./_layout";

const { width } = Dimensions.get("window");
const GAP = 14;
const PADDING = 16;
const COL_COUNT = 3;
const CARD_SIZE =
  Math.floor((width - PADDING * 2 - GAP * (COL_COUNT - 1)) / COL_COUNT) - 2;

const FEATURED_IDS = [
  "gomoku",
  "chinesechess",
  "go",
  "animalchess",
  "2048",
  "spaceshooter",
  "guessnum",
];

const EASTER_EGG_GAMES = [
  {
    id: "quanbu",
    name: "拳补高浩睿",
    desc: "???",
    route: null,
    cat: "easter_egg",
    color: "#CE93D8",
    icon: require("../../assets/balls/2048.png"),
  },
  {
    id: "renji",
    name: "人机高浩睿",
    desc: "???",
    route: null,
    cat: "easter_egg",
    color: "#CE93D8",
    icon: require("../../assets/balls/2048.png"),
  },
];

const CATEGORIES = [
  { key: "board", name: "♟️ 棋类/策略类", color: "#8B7FCA" },
  { key: "puzzle", name: "🧠 益智类", color: "#5B9DFF" },
  { key: "match", name: "🎯 消除类", color: "#FF6B8A" },
  { key: "action", name: "🎮 休闲动作类", color: "#5CDB7E" },
  { key: "other", name: "🎲 其他趣味类", color: "#FFB84D" },
];

const GAMES = [
  // ===== 棋类/策略类 =====
  {
    id: "gomoku",
    name: "五子棋",
    desc: "五子连线即获胜",
    route: "/game/gomoku",
    cat: "board",
    icon: require("../../assets/balls/gomoku.png"),
  },
  {
    id: "chinesechess",
    name: "中国象棋",
    desc: "楚汉相争吃将获胜",
    route: "/game/chinesechess",
    cat: "board",
    icon: require("../../assets/balls/chinesechess.png"),
  },
  {
    id: "go",
    name: "围棋",
    desc: "围地吃子占地多胜",
    route: "/game/go",
    cat: "board",
    icon: require("../../assets/balls/go.png"),
  },
  {
    id: "tictactoe",
    name: "井字棋",
    desc: "三子连成一线获胜",
    route: "/game/tictactoe",
    cat: "board",
    icon: require("../../assets/balls/tictactoe.png"),
  },
  {
    id: "othello",
    name: "黑白棋",
    desc: "翻转棋子终局多胜",
    route: "/game/othello",
    cat: "board",
    icon: require("../../assets/balls/othello.png"),
  },
  {
    id: "animalchess",
    name: "斗兽棋",
    desc: "动物等级互吃制胜",
    route: "/game/animalchess",
    cat: "board",
    icon: require("../../assets/balls/animalchess.png"),
  },
  {
    id: "chess",
    name: "国际象棋",
    desc: "西洋棋吃掉王获胜",
    route: "/game/chess",
    cat: "board",
    icon: require("../../assets/balls/chess.png"),
  },
  {
    id: "solitaire",
    name: "纸牌接龙",
    desc: "按花色顺序清空桌面",
    route: "/game/solitaire",
    cat: "board",
    icon: require("../../assets/balls/solitaire.png"),
  },
  {
    id: "spider",
    name: "蜘蛛纸牌",
    desc: "多花色排序考验策略",
    route: "/game/spider",
    cat: "board",
    icon: require("../../assets/balls/spider.png"),
  },
  // ===== 益智类 =====
  {
    id: "2048",
    name: "2048",
    desc: "数字合并合成2048",
    route: "/game/2048",
    cat: "puzzle",
    icon: require("../../assets/balls/2048.png"),
  },
  {
    id: "sudoku",
    name: "数独",
    desc: "9×9数字填充推理",
    route: "/game/sudoku",
    cat: "puzzle",
    icon: require("../../assets/balls/sudoku.png"),
  },
  {
    id: "sokoban",
    name: "推箱子",
    desc: "逻辑推箱子解谜",
    route: "/game/sokoban",
    cat: "puzzle",
    icon: require("../../assets/balls/sokoban.png"),
  },
  {
    id: "klotski",
    name: "华容道",
    desc: "滑块逃脱经典解谜",
    route: "/game/klotski",
    cat: "puzzle",
    icon: require("../../assets/balls/klotski.png"),
  },
  {
    id: "onestroke",
    name: "一笔画",
    desc: "一笔连接所有节点",
    route: "/game/onestroke",
    cat: "puzzle",
    icon: require("../../assets/balls/onestroke.png"),
  },
  {
    id: "pipes",
    name: "管道连接",
    desc: "旋转拼接管道通路",
    route: "/game/pipes",
    cat: "puzzle",
    icon: require("../../assets/balls/pipes.png"),
  },
  {
    id: "maze",
    name: "迷宫闯关",
    desc: "滑动控制走出迷宫",
    route: "/game/maze",
    cat: "puzzle",
    icon: require("../../assets/balls/maze.png"),
  },
  {
    id: "memory",
    name: "记忆配对",
    desc: "翻牌匹配训练记忆力",
    route: "/game/memory",
    cat: "puzzle",
    icon: require("../../assets/balls/memory.png"),
  },
  // ===== 消除类 =====
  {
    id: "popstar",
    name: "消灭星星",
    desc: "点击连通块消除闯关",
    route: "/game/popstar",
    cat: "match",
    icon: require("../../assets/balls/popstar.png"),
  },
  {
    id: "brickclear",
    name: "砖了个砖",
    desc: "滑动砖块连通消除闯关",
    route: "/game/brickclear",
    cat: "match",
    icon: require("../../assets/balls/popstar.png"),
  },
  {
    id: "bubble",
    name: "泡泡龙",
    desc: "发射泡泡匹配消除",
    route: "/game/bubble",
    cat: "match",
    icon: require("../../assets/balls/bubble.png"),
  },
  {
    id: "linklink",
    name: "连连看",
    desc: "连接相同图案消除",
    route: "/game/linklink",
    cat: "match",
    icon: require("../../assets/balls/linklink.png"),
  },
  {
    id: "bejeweled",
    name: "宝石迷阵",
    desc: "宝石三消连锁反应",
    route: "/game/bejeweled",
    cat: "match",
    icon: require("../../assets/balls/bejeweled.png"),
  },
  {
    id: "fruitcrush",
    name: "水果消除",
    desc: "滑动水果匹配消除",
    route: "/game/fruitcrush",
    cat: "match",
    icon: require("../../assets/balls/fruitcrush.png"),
  },
  {
    id: "blockclear",
    name: "方块消除",
    desc: "填满行列消除方块",
    route: "/game/blockclear",
    cat: "match",
    icon: require("../../assets/balls/blockclear.png"),
  },

  // ===== 休闲动作类 =====
  {
    id: "snake",
    name: "贪吃蛇",
    desc: "吃食物变长别撞墙",
    route: "/game/snake",
    cat: "action",
    icon: require("../../assets/balls/snake.png"),
  },
  {
    id: "tetris",
    name: "俄罗斯方块",
    desc: "旋转填满一行消除",
    route: "/game/tetris",
    cat: "action",
    icon: require("../../assets/balls/tetris.png"),
  },
  {
    id: "breakout",
    name: "打砖块",
    desc: "反弹小球击碎砖块",
    route: "/game/breakout",
    cat: "action",
    icon: require("../../assets/balls/breakout.png"),
  },
  {
    id: "flappy",
    name: "Flappy Bird",
    desc: "点击飞行避开管道",
    route: "/game/flappy",
    cat: "action",
    icon: require("../../assets/balls/flappy.png"),
  },
  {
    id: "whacamole",
    name: "打地鼠",
    desc: "快速点击冒出的地鼠",
    route: "/game/whacamole",
    cat: "action",
    icon: require("../../assets/balls/whacamole.png"),
  },
  {
    id: "temprun",
    name: "神庙逃亡",
    desc: "滑动跳跃躲避障碍",
    route: "/game/temprun",
    cat: "action",
    icon: require("../../assets/balls/temprun.png"),
  },
  {
    id: "runner",
    name: "酷跑闯关",
    desc: "跳跃滑行通过关卡",
    route: "/game/runner",
    cat: "action",
    icon: require("../../assets/balls/runner.png"),
  },
  {
    id: "spaceshooter",
    name: "太空射击",
    desc: "飞船射击躲避子弹",
    route: "/game/spaceshooter",
    cat: "action",
    icon: require("../../assets/balls/spaceshooter.png"),
  },

  // ===== 其他趣味类 =====
  {
    id: "minesweeper",
    name: "扫雷",
    desc: "标记地雷揭开安全区",
    route: "/game/minesweeper",
    cat: "other",
    icon: require("../../assets/balls/minesweeper.png"),
  },
  {
    id: "drawguess",
    name: "你画我猜",
    desc: "画图猜词多人对战",
    route: "/game/drawguess",
    cat: "other",
    icon: require("../../assets/balls/drawguess.png"),
  },
  {
    id: "idiom",
    name: "成语接龙",
    desc: "首尾字相连比词汇",
    route: "/game/idiom",
    cat: "other",
    icon: require("../../assets/balls/idiom.png"),
  },
  {
    id: "wheel",
    name: "幸运转盘",
    desc: "旋转转盘随机奖励",
    route: "/game/wheel",
    cat: "other",
    icon: require("../../assets/balls/wheel.png"),
  },
  {
    id: "slot",
    name: "老虎机",
    desc: "匹配图案赢取奖励",
    route: "/game/slot",
    cat: "other",
    icon: require("../../assets/balls/slot.png"),
  },
  {
    id: "rps",
    name: "剪刀石头布",
    desc: "经典手势人机对战",
    route: "/game/rps",
    cat: "other",
    icon: require("../../assets/balls/rps.png"),
  },
  {
    id: "guessnum",
    name: "猜数字",
    desc: "猜随机数大小提示",
    route: "/game/guessnum",
    cat: "other",
    icon: require("../../assets/balls/guessnum.png"),
  },
  {
    id: "blackjack",
    name: "21点",
    desc: "纸牌点数接近21点",
    route: "/game/blackjack",
    cat: "other",
    icon: require("../../assets/balls/blackjack.png"),
  },
  {
    id: "spotdiff",
    name: "找不同",
    desc: "对比两张图找差异",
    route: "/game/spotdiff",
    cat: "other",
    icon: require("../../assets/balls/spotdiff.png"),
  },
  {
    id: "puzzle",
    name: "拼图",
    desc: "碎片拼接还原图片",
    route: "/game/puzzle",
    cat: "other",
    icon: require("../../assets/balls/puzzle.png"),
  },
];

function GameCard({ game, isFav, onLongPress, onPlay }) {
  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: game.bg }]}
      activeOpacity={0.7}
      onPress={() => onPlay(game.id, game.route)}
      onLongPress={onLongPress}
      delayLongPress={400}
    >
      {isFav && <Text style={styles.favStar}>⭐</Text>}
      <View style={[styles.iconWrap, { backgroundColor: game.color }]}>
        <Image source={game.icon} style={styles.icon} />
      </View>
      <Text style={styles.gameName} numberOfLines={1}>
        {game.name}
      </Text>
      <Text style={styles.gameDesc} numberOfLines={1}>
        {game.desc}
      </Text>
    </TouchableOpacity>
  );
}

export default function GameList() {
  const [query, setQuery] = useState("");
  const [favorites, setFavorites] = useState(new Set());
  const [loaded, setLoaded] = useState(false);
  const { unlocked: easterEggUnlocked, visible: easterEggVisible } = useEasterEgg();

  useEffect(() => {
    (async () => {
      const favs = await getFavorites();
      setFavorites(new Set(favs));
      setLoaded(true);
    })();
  }, []);

  const toggleFav = async (id) => {
    const next = new Set(favorites);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setFavorites(next);
    await saveFavorites(next);
  };

  const handlePlay = async (gameId, route) => {
    await incrementPlayCount(gameId);
    router.push(route);
  };

  const favGames = useMemo(
    () => GAMES.filter((g) => favorites.has(g.id)),
    [favorites],
  );

  const featuredGames = useMemo(
    () => GAMES.filter((g) => FEATURED_IDS.includes(g.id)),
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GAMES;

    const catMatch = CATEGORIES.find(
      (c) => c.name.includes(q) || c.key.includes(q),
    );
    return GAMES.filter((g) => {
      if (catMatch && g.cat === catMatch.key) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.desc.toLowerCase().includes(q) ||
        g.id.toLowerCase().includes(q)
      );
    });
  }, [query]);

  const grouped = useMemo(() => {
    const map = {};
    for (const g of filtered) {
      if (!map[g.cat]) map[g.cat] = [];
      map[g.cat].push(g);
    }
    return CATEGORIES.filter((c) => map[c.key]).map((c) => ({
      ...c,
      games: map[c.key],
    }));
  }, [filtered]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="搜索游戏名称、简介、类别..."
          placeholderTextColor="#bbb"
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
        {query !== "" && (
          <Text style={styles.searchResult}>找到 {filtered.length} 个游戏</Text>
        )}
      </View>

      {loaded && (
        <View>
          <View style={styles.catHeader}>
            <Text style={styles.catTitle}>⭐ 我的收藏</Text>
            <View style={[styles.catBadge, { backgroundColor: "#FFB84D" }]}>
              <Text style={styles.catBadgeText}>{favGames.length}</Text>
            </View>
            <Text style={styles.favHint}>长按收藏</Text>
          </View>
          {favGames.length > 0 ? (
            <View style={styles.grid}>
              {favGames.map((game) => (
                <GameCard
                  key={game.id}
                  game={game}
                  isFav
                  onLongPress={() => toggleFav(game.id)}
                  onPlay={handlePlay}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.favEmpty}>
              还没有收藏游戏，长按游戏卡片即可收藏
            </Text>
          )}
        </View>
      )}

      {/* Easter Egg Games */}
      {easterEggUnlocked && easterEggVisible && (
        <View>
          <View style={styles.catHeader}>
            <Text style={styles.catTitle}>🥚 彩蛋游戏</Text>
            <View style={[styles.catBadge, { backgroundColor: "#9C27B0" }]}>
              <Text style={styles.catBadgeText}>{EASTER_EGG_GAMES.length}</Text>
            </View>
          </View>
          <View style={styles.grid}>
            {EASTER_EGG_GAMES.map((game) => (
              <GameCard
                key={game.id}
                game={{ ...game, bg: "#f3e5f5" }}
                isFav={false}
                onLongPress={() => {}}
                onPlay={() => {}}
              />
            ))}
          </View>
        </View>
      )}

      {/* Featured Games */}
      <View>
        <View style={styles.catHeader}>
          <Text style={styles.catTitle}>✨ 精选游戏</Text>
          <View style={[styles.catBadge, { backgroundColor: "#FF4578" }]}>
            <Text style={styles.catBadgeText}>{featuredGames.length}</Text>
          </View>
        </View>
        <View style={styles.grid}>
          {featuredGames.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              isFav={favorites.has(game.id)}
              onLongPress={() => toggleFav(game.id)}
              onPlay={handlePlay}
            />
          ))}
        </View>
      </View>

      {grouped.map((cat) => (
        <View key={cat.key}>
          <View style={styles.catHeader}>
            <Text style={styles.catTitle}>{cat.name}</Text>
            <View style={[styles.catBadge, { backgroundColor: cat.color }]}>
              <Text style={styles.catBadgeText}>{cat.games.length}</Text>
            </View>
          </View>
          <View style={styles.grid}>
            {cat.games.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                isFav={favorites.has(game.id)}
                onLongPress={() => toggleFav(game.id)}
                onPlay={handlePlay}
              />
            ))}
          </View>
        </View>
      ))}

      {filtered.length === 0 && (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>没有找到匹配的游戏</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fc",
  },
  content: {
    paddingBottom: 32,
  },
  searchWrap: {
    paddingHorizontal: PADDING,
    paddingTop: 12,
    paddingBottom: 4,
  },
  searchInput: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: "#333",
    borderWidth: 1,
    borderColor: "#e8ecf0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  searchResult: {
    fontSize: 12,
    color: "#999",
    marginTop: 6,
    marginLeft: 4,
  },
  catHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: PADDING,
    paddingTop: 20,
    paddingBottom: 8,
    gap: 8,
  },
  catTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#333",
  },
  catBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  catBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#fff",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: PADDING,
    paddingTop: 4,
    justifyContent: "flex-start",
    columnGap: GAP,
  },
  card: {
    width: CARD_SIZE,
    height: CARD_SIZE + 20,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: GAP,
    paddingVertical: 12,
    backgroundColor: "#EEF4FF",
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  icon: {
    width: 45,
    height: 45,
  },
  favStar: {
    position: "absolute",
    top: 6,
    right: 8,
    fontSize: 14,
    zIndex: 2,
  },
  gameName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#333",
  },
  gameDesc: {
    fontSize: 11,
    color: "#999",
    marginTop: 2,
  },
  emptyWrap: {
    alignItems: "center",
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 15,
    color: "#999",
  },
  favHint: {
    fontSize: 11,
    color: "#ccc",
    marginLeft: 4,
  },
  favEmpty: {
    fontSize: 13,
    color: "#bbb",
    textAlign: "center",
    paddingVertical: 16,
  },
});
