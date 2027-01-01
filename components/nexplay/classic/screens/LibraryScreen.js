import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { Background } from "../components";
import {
  art,
  gameLibrary,
  getGameImage,
  neon,
  playOptionConfig,
  profileArt,
} from "../constants";
import { getGridCardStyle, getNexplayLayout } from "../responsive";
import styles from "../styles";

const lanGameIds = new Set(
  Object.keys(playOptionConfig).filter((id) =>
    playOptionConfig[id]?.options?.some(([key]) => key === "online"),
  ),
);

const tabs = [
  { label: "全部", icon: "apps" },
  { label: "联机", icon: "wifi" },
  { label: "益智", icon: "brain" },
  { label: "棋类", icon: "chess-knight" },
  { label: "卡牌", icon: "cards-playing-spade-multiple" },
  { label: "动作", icon: "sword-cross" },
  { label: "消除", icon: "star-box" },
  { label: "趣味", icon: "emoticon-happy" },
];

function LibraryScreen({ openGameDetail }) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const cardStyle = getGridCardStyle(layout.gridColumns);
  const [activeTab, setActiveTab] = useState("全部");
  const [query, setQuery] = useState("");
  const tabCounts = useMemo(
    () =>
      gameLibrary.reduce(
        (counts, game) => ({
          ...counts,
          [game.tag]: (counts[game.tag] ?? 0) + 1,
        }),
        {
          全部: gameLibrary.length,
          联机: gameLibrary.filter((g) => lanGameIds.has(g.id)).length,
        },
      ),
    [],
  );
  const visibleGames = useMemo(() => {
    if (activeTab === "全部") return gameLibrary;
    if (activeTab === "联机")
      return gameLibrary.filter((game) => lanGameIds.has(game.id));
    return gameLibrary.filter((game) => game.tag === activeTab);
  }, [activeTab]);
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
    <Background tight tabletInset>
      <View
        style={[
          styles.librarySearchRow,
          layout.isTablet && styles.librarySearchRowTablet,
        ]}
      >
        <Image
          source={art.libraryTitle}
          style={[
            styles.librarySearchHero,
            layout.isTablet && styles.librarySearchHeroTablet,
          ]}
        />
        <View
          style={[
            styles.librarySearchBox,
            layout.isTablet && styles.librarySearchBoxTablet,
          ]}
        >
          <TextInput
            value={query}
            onChangeText={setQuery}
            style={[
              styles.librarySearchInput,
              layout.isTablet && styles.librarySearchInputTablet,
            ]}
            placeholder="搜索游戏名称或类型"
            placeholderTextColor={neon.muted}
            returnKeyType="search"
          />
        </View>
        <Image
          source={profileArt.searchGlow}
          style={[
            styles.librarySearchArt,
            layout.isTablet && styles.librarySearchArtTablet,
          ]}
        />
      </View>
      <View style={styles.categoryTabsFrame}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryTabsScroll}
          contentContainerStyle={[
            styles.categoryTabs,
            layout.isTablet && styles.categoryTabsTablet,
          ]}
        >
          {tabs.map((tab) => (
            <TouchableOpacity
              key={tab.label}
              style={[
                styles.categoryPill,
                layout.isTablet && styles.categoryPillTablet,
                activeTab === tab.label && styles.categoryActive,
              ]}
              onPress={() => setActiveTab(tab.label)}
            >
              <MaterialCommunityIcons
                name={tab.icon}
                size={layout.isTablet ? 17 : 15}
                color={activeTab === tab.label ? "#fff" : neon.muted}
                style={[
                  styles.categoryIcon,
                  layout.isTablet && styles.categoryIconTablet,
                ]}
              />
              <Text
                style={[
                  styles.categoryText,
                  layout.isTablet && styles.categoryTextTablet,
                  activeTab === tab.label && styles.categoryTextActive,
                ]}
              >
                {tab.label}
              </Text>
              <Text
                style={[
                  styles.categoryCount,
                  layout.isTablet && styles.categoryCountTablet,
                  activeTab === tab.label && styles.categoryCountActive,
                ]}
              >
                {tabCounts[tab.label] ?? 0}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <FlatList
        key={`library-${layout.gridColumns}`}
        data={filteredGames}
        keyExtractor={(game) => game.id}
        numColumns={layout.gridColumns}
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
            style={[
              styles.libraryCard,
              cardStyle,
              layout.isTablet && styles.libraryCardTablet,
            ]}
            onPress={() => openGameDetail(game)}
            activeOpacity={0.82}
          >
            <Image
              source={getGameImage(game)}
              style={[
                styles.libraryImg,
                layout.isTablet && styles.libraryImgTablet,
              ]}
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

export default LibraryScreen;
