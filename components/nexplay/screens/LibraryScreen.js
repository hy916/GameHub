import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";

import { palette } from "../../../constants/appleTheme";
import {
  Background,
  CollapsedNav,
  GameCard,
  LargeTitle,
  PressableScale,
} from "../components";
import { gameLibrary, playOptionConfig } from "../constants";
import { getGridCardStyle, getNexplayLayout } from "../responsive";
import styles from "../styles";

const lanGameIds = new Set(
  Object.keys(playOptionConfig).filter((id) =>
    playOptionConfig[id]?.options?.some(([key]) => key === "online"),
  ),
);

const tabs = ["全部", "联机", "益智", "棋类", "卡牌", "动作", "消除", "趣味"];

function LibraryScreen({ openGameDetail }) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const cardStyle = getGridCardStyle(layout.gridColumns);
  const [activeTab, setActiveTab] = useState("全部");
  const [query, setQuery] = useState("");
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    "worklet";
    scrollY.set(event.contentOffset.y);
  });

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
    <Background edges={["top"]} tight>
      <CollapsedNav scrollY={scrollY} title="游戏库" />
      <Animated.FlatList
        key={`library-${layout.gridColumns}`}
        data={filteredGames}
        keyExtractor={(game) => game.id}
        numColumns={layout.gridColumns}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.libraryScroll}
        contentContainerStyle={styles.libraryGrid}
        columnWrapperStyle={styles.libraryRow}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        keyboardDismissMode="on-drag"
        removeClippedSubviews
        ListHeaderComponent={
          <View style={styles.libraryHeader}>
            <LargeTitle
              title="游戏库"
              subtitle={`${gameLibrary.length} 款单机与联机小游戏`}
            />
            <View style={styles.searchField}>
              <Ionicons name="search" size={17} color={palette.text3} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                style={styles.searchInput}
                placeholder="搜索游戏名称或类型"
                placeholderTextColor={palette.text3}
                returnKeyType="search"
                clearButtonMode="never"
                accessibilityLabel="搜索游戏"
              />
              {query ? (
                <PressableScale
                  onPress={() => setQuery("")}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="清除搜索"
                >
                  <Ionicons
                    name="close-circle"
                    size={17}
                    color={palette.text3}
                  />
                </PressableScale>
              ) : null}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -layout.contentPadding }}
              contentContainerStyle={[
                styles.chipRow,
                { paddingHorizontal: layout.contentPadding },
              ]}
            >
              {tabs.map((label) => {
                const active = activeTab === label;
                return (
                  <PressableScale
                    key={label}
                    onPress={() => setActiveTab(label)}
                    haptic="selection"
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                    <Text
                      style={[
                        styles.chipCount,
                        active && styles.chipCountActive,
                      ]}
                    >
                      {tabCounts[label] ?? 0}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.libraryEmptyWrap}>
            <Text style={styles.libraryEmptyTitle}>没有找到相关游戏</Text>
            <Text style={styles.libraryEmptyText}>
              换个关键词或分类试试
            </Text>
          </View>
        }
        renderItem={({ item: game }) => (
          <GameCard
            game={game}
            onPress={() => openGameDetail(game)}
            style={cardStyle}
            imageHeight={layout.isTablet ? 132 : 104}
          />
        )}
      />
    </Background>
  );
}

export default LibraryScreen;
