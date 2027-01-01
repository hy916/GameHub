import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";

import { palette } from "../../../constants/appleTheme";
import { getPlayerLevel } from "../../../utils/storage";
import {
  AvatarWithFrame,
  Background,
  CollapsedNav,
  PressableScale,
} from "../components";
import { art, featuredGames, getGameImage } from "../constants";
import { getNexplayLayout } from "../responsive";
import styles from "../styles";

function GreetingRow({ profile, onNotify }) {
  const level = getPlayerLevel(profile?.exp);
  return (
    <View style={styles.homeGreetRow}>
      <AvatarWithFrame profile={profile} size={44} />
      <View style={styles.homeGreetCopy}>
        <Text style={styles.homeGreetName} numberOfLines={1}>
          Hi，{profile?.nickname || "玩家"}
        </Text>
        <Text style={styles.homeGreetSub}>今天想玩什么游戏？</Text>
      </View>
      <View style={styles.wallet}>
        <View style={styles.walletPill}>
          <Ionicons name="star" size={12} color={palette.text2} />
          <Text style={styles.walletText}>{profile?.coins ?? 0}</Text>
        </View>
        <View style={styles.walletPill}>
          <Text style={styles.walletText}>Lv.{level}</Text>
        </View>
      </View>
      <PressableScale
        style={styles.notifyButton}
        onPress={onNotify}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="消息通知"
      >
        <Ionicons name="notifications-outline" size={20} color={palette.text} />
      </PressableScale>
    </View>
  );
}

function HeroCarousel({ games, openGameDetail, isTablet }) {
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
    <View
      style={[styles.heroWrap, isTablet && styles.heroWrapTablet]}
      onLayout={handleLayout}
    >
      <View style={[styles.hero, isTablet && styles.heroTablet]}>
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumEnd}
          scrollEventThrottle={16}
        >
          {games.map((game) => (
            <PressableScale
              key={game.id}
              activeScale={0.985}
              accessibilityRole="button"
              accessibilityLabel={game.title}
              onPress={() => openGameDetail(game)}
              style={[styles.heroSlide, { width: pageWidth || "100%" }]}
            >
              <Image
                source={game.heroImage ?? game.cardImage}
                style={styles.heroBg}
                contentFit="cover"
                transition={160}
              />
              <LinearGradient
                colors={["transparent", "rgba(0, 0, 0, 0.12)", "rgba(0, 0, 0, 0.62)"]}
                locations={[0.35, 0.6, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <View style={styles.heroText}>
                <Text style={styles.heroTitle}>{game.title}</Text>
                <View style={styles.heroTypeRow}>
                  <View style={styles.heroChip}>
                    <Text style={styles.heroChipText}>{game.tag}</Text>
                  </View>
                  <View style={styles.heroChip}>
                    <Text style={styles.heroChipText}>{game.mode}</Text>
                  </View>
                </View>
              </View>
            </PressableScale>
          ))}
        </ScrollView>
        <View style={styles.heroDots} pointerEvents="none">
          {games.map((game, index) => (
            <View
              key={game.id}
              style={[
                styles.heroDot,
                activeIndex === index && styles.heroDotOn,
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function QuickActions({ onMode }) {
  const actions = [
    ["shuffle", "随机匹配", "match"],
    ["people-outline", "好友房间", "room"],
    ["trophy-outline", "段位匹配", "match"],
    ["game-controller-outline", "本地双人", "room"],
  ];
  return (
    <View style={styles.quickPanel}>
      {actions.map(([icon, label, target], index) => (
        <View key={label} style={styles.quickCell}>
          {index > 0 ? <View style={styles.quickDivider} /> : null}
          <PressableScale
            style={styles.quickItem}
            haptic="selection"
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onMode(target)}
          >
            <Ionicons name={icon} size={22} color={palette.accent} />
            <Text style={styles.quickLabel}>{label}</Text>
          </PressableScale>
        </View>
      ))}
    </View>
  );
}

function SectionHead({ title, action, onAction }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <PressableScale
          onPress={onAction}
          disabled={!onAction}
          hitSlop={10}
          style={styles.sectionActionBtn}
          accessibilityRole="button"
        >
          <Text style={styles.sectionAction}>{action}</Text>
          <Ionicons name="chevron-forward" size={14} color={palette.accent} />
        </PressableScale>
      ) : null}
    </View>
  );
}

function EmptyGameStrip({ text }) {
  return (
    <View style={styles.emptyGameStrip}>
      <Text style={styles.emptyGameText}>{text}</Text>
    </View>
  );
}

function SmallGameCard({ game, onPress, isTablet }) {
  return (
    <PressableScale
      style={[styles.smallGame, isTablet && styles.smallGameTablet]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={game.title}
    >
      <Image
        source={getGameImage(game)}
        style={styles.smallGameImg}
        contentFit="cover"
        transition={120}
      />
      <Text style={styles.smallGameTitle} numberOfLines={1}>
        {game.title}
      </Text>
    </PressableScale>
  );
}

function GamePreviewStrip({
  games,
  emptyText,
  openGameDetail,
  isTablet,
  contentPadding,
}) {
  if (!games.length) {
    return <EmptyGameStrip text={emptyText} />;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -contentPadding }}
      contentContainerStyle={[
        styles.hotStrip,
        { paddingHorizontal: contentPadding },
      ]}
    >
      {games.slice(0, 10).map((game) => (
        <SmallGameCard
          key={game.id}
          game={game}
          isTablet={isTablet}
          onPress={() => openGameDetail(game)}
        />
      ))}
    </ScrollView>
  );
}

function HomeScreen({
  profile,
  setScreen,
  openCollectionList,
  openNotify,
  openGameDetail,
  recentGames,
  favoriteGames,
}) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    "worklet";
    scrollY.set(event.contentOffset.y);
  });

  return (
    <Background edges={["top"]} tight>
      <CollapsedNav scrollY={scrollY} title="小忆游戏集" />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.homeScroll,
          layout.isTablet && styles.homeScrollTablet,
        ]}
      >
        <View style={styles.brandHeader}>
          <Image
            source={art.brandLogo}
            style={[
              styles.brandLogo,
              layout.isTablet && styles.brandLogoTablet,
            ]}
            contentFit="contain"
            contentPosition="left"
            transition={120}
            accessibilityLabel="小忆游戏集"
          />
        </View>
        <GreetingRow profile={profile} onNotify={openNotify} />
        <HeroCarousel
          games={featuredGames}
          openGameDetail={openGameDetail}
          isTablet={layout.isTablet}
        />
        <QuickActions onMode={setScreen} />
        <SectionHead
          title="最近玩过"
          action="更多"
          onAction={() =>
            (openCollectionList ?? setScreen)("recentList", "home")
          }
        />
        <GamePreviewStrip
          games={recentGames}
          emptyText="还没有最近玩过的游戏"
          openGameDetail={openGameDetail}
          isTablet={layout.isTablet}
          contentPadding={layout.contentPadding}
        />
        <SectionHead
          title="我的收藏"
          action="更多"
          onAction={() =>
            (openCollectionList ?? setScreen)("favoriteList", "home")
          }
        />
        <GamePreviewStrip
          games={favoriteGames}
          emptyText="收藏会显示在这里"
          openGameDetail={openGameDetail}
          isTablet={layout.isTablet}
          contentPadding={layout.contentPadding}
        />
      </Animated.ScrollView>
    </Background>
  );
}

export default HomeScreen;
