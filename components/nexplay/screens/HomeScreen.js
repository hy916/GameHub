import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  ImageBackground,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { getPlayerLevel } from "../../../utils/storage";
import {
  AssetIcon,
  AvatarWithFrame,
  Background,
  Gradient,
} from "../components";
import { featuredGames, getGameImage, profileArt, uiIcons } from "../constants";
import styles from "../styles";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { useLan } from "../../../contexts/LanContext";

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

function QuickActions({ onMode, onOpenLan }) {
  const actions = [
    [uiIcons.feature.local, "局域网", "lan"],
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
          onPress={() => (target === "lan" ? onOpenLan?.() : onMode(target))}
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

function GamePreviewStrip({ games, emptyText, openGameDetail }) {
  if (!games.length) {
    return <EmptyGameStrip text={emptyText} />;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.homeGameStrip}
      contentContainerStyle={styles.hotStrip}
    >
      {games.slice(0, 10).map((game) => (
        <SmallGameCard
          key={game.id}
          game={game}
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
  const { status: lanStatus, isHost, disconnect } = useLan();
  const [showLan, setShowLan] = useState(false);

  return (
    <Background tight>
      <Header profile={profile} onNotify={openNotify} />
      <View style={styles.homeContent}>
        <HeroCarousel games={featuredGames} openGameDetail={openGameDetail} />
        <QuickActions onMode={setScreen} onOpenLan={() => setShowLan(true)} />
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
        />
      </View>
      <LanRoomModal
        visible={showLan}
        onClose={() => setShowLan(false)}
        onConnected={() => setShowLan(false)}
      />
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

function SmallGameCard({ game, onPress }) {
  return (
    <TouchableOpacity style={styles.smallGame} onPress={onPress}>
      <Image source={getGameImage(game)} style={styles.smallGameImg} />
      <View style={styles.smallGameBody}>
        <Text style={styles.smallGameTitle} numberOfLines={1}>
          {game.title}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default HomeScreen;
