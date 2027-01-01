import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  ImageBackground,
  ScrollView,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { getPlayerLevel } from "../../../../utils/storage";
import {
  AssetIcon,
  AvatarWithFrame,
  Background,
  Gradient,
} from "../components";
import { featuredGames, getGameImage, profileArt } from "../constants";
import { getNexplayLayout } from "../responsive";
import styles from "../styles";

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
      style={[styles.hero, isTablet && styles.heroTablet]}
      onLayout={handleLayout}
    >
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

function QuickActions({ onMode, isTablet }) {
  const actions = [
    [profileArt.feature.friends, "随机匹配", "match"],
    [profileArt.feature.friends, "好友房间", "room"],
    [profileArt.feature.friends, "段位匹配", "match"],
    [profileArt.feature.friends, "本地双人", "room"],
  ];
  return (
    <View style={[styles.quickRow, isTablet && styles.quickRowTablet]}>
      {actions.map(([iconSource, label, target]) => (
        <TouchableOpacity
          key={label}
          style={[styles.quickCard, isTablet && styles.quickCardTablet]}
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

function EmptyGameStrip({ text }) {
  return (
    <View style={styles.emptyGameStrip}>
      <Text style={styles.emptyGameText}>{text}</Text>
    </View>
  );
}

function GamePreviewStrip({ games, emptyText, openGameDetail, isTablet }) {
  if (!games.length) {
    return <EmptyGameStrip text={emptyText} />;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.homeGameStrip, isTablet && styles.homeGameStripTablet]}
      contentContainerStyle={styles.hotStrip}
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

  return (
    <Background tight tabletInset>
      <Header profile={profile} onNotify={openNotify} />
      <View
        style={[
          styles.homeContent,
          layout.isTablet && styles.homeContentTablet,
        ]}
      >
        <HeroCarousel
          games={featuredGames}
          openGameDetail={openGameDetail}
          isTablet={layout.isTablet}
        />
        <QuickActions onMode={setScreen} isTablet={layout.isTablet} />
        <SectionTitle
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
        />
        <SectionTitle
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
        />
      </View>
    </Background>
  );
}

function SectionTitle({ title, action, onAction }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <TouchableOpacity
          onPress={onAction}
          disabled={!onAction}
          hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
        >
          <Text style={styles.sectionAction}>{action} &gt;</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function SmallGameCard({ game, onPress, isTablet }) {
  return (
    <TouchableOpacity
      style={[styles.smallGame, isTablet && styles.smallGameTablet]}
      onPress={onPress}
    >
      <Image
        source={getGameImage(game)}
        style={[styles.smallGameImg, isTablet && styles.smallGameImgTablet]}
      />
      <View style={styles.smallGameBody}>
        <Text style={styles.smallGameTitle} numberOfLines={1}>
          {game.title}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default HomeScreen;
