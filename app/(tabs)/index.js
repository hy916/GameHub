import { useNavigation } from "@react-navigation/native";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import NotifyModal from "../../components/nexplay/NotifyModal";
import TabBar from "../../components/nexplay/TabBar";
import LanRoomModal from "../../components/game/LanRoomModal";
import { useLan } from "../../contexts/LanContext";
import {
  gameLibrary,
  getGamesByIds,
  getRecentGameList,
  internalBackTargets,
} from "../../components/nexplay/constants";
import AuthScreen from "../../components/nexplay/screens/AuthScreen";
import BattleScreen from "../../components/nexplay/screens/BattleScreen";
import DetailScreen from "../../components/nexplay/screens/DetailScreen";
import GameCollectionScreen from "../../components/nexplay/screens/GameCollectionScreen";
import HomeScreen from "../../components/nexplay/screens/HomeScreen";
import LibraryScreen from "../../components/nexplay/screens/LibraryScreen";
import MatchScreen from "../../components/nexplay/screens/MatchScreen";
import ProScreen from "../../components/nexplay/screens/ProScreen";
import ProfileEditScreen from "../../components/nexplay/screens/ProfileEditScreen";
import ProfileScreen from "../../components/nexplay/screens/ProfileScreen";
import RankingScreen from "../../components/nexplay/screens/RankingScreen";
import ResultScreen from "../../components/nexplay/screens/ResultScreen";
import RoomScreen from "../../components/nexplay/screens/RoomScreen";
import styles from "../../components/nexplay/styles";
import {
  getFavorites,
  getPlayerProfile,
  getRecentGames,
  incrementPlayCount,
  saveFavorites,
} from "../../utils/storage";

export default function NexplayPrototype() {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const { status: lanStatus, isHost, disconnect } = useLan();
  const [entered, setEntered] = useState(false);
  const [screen, setScreen] = useState("home");
  const [showGlobalLan, setShowGlobalLan] = useState(false);
  const [selectedGame, setSelectedGame] = useState(gameLibrary[0]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [recentItems, setRecentItems] = useState([]);
  const [collectionBackTarget, setCollectionBackTarget] = useState("home");
  const appWidth = Math.min(width, 460);
  const favoriteGames = useMemo(
    () => getGamesByIds(favoriteIds),
    [favoriteIds],
  );
  const recentGames = useMemo(
    () => getRecentGameList(recentItems),
    [recentItems],
  );

  const refreshProfile = useCallback(async () => {
    const nextProfile = await getPlayerProfile();
    setProfile(nextProfile);
    return nextProfile;
  }, []);

  const refreshGameLists = useCallback(async () => {
    const [nextFavoriteIds, nextRecentItems] = await Promise.all([
      getFavorites(),
      getRecentGames(20),
    ]);
    setFavoriteIds(nextFavoriteIds);
    setRecentItems(nextRecentItems);
  }, []);

  const openCollectionList = useCallback((target, backTarget = "home") => {
    setCollectionBackTarget(backTarget);
    setScreen(target);
  }, []);

  const handleInternalBack = useCallback(() => {
    if (noticeOpen) {
      setNoticeOpen(false);
      return true;
    }
    if (!entered) return false;

    const target =
      screen === "recentList" || screen === "favoriteList"
        ? collectionBackTarget
        : internalBackTargets[screen];
    if (!target) return false;

    setScreen(target);
    return true;
  }, [collectionBackTarget, entered, noticeOpen, screen]);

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
      refreshGameLists().catch(() => {});
    }
  }, [entered, refreshGameLists, refreshProfile]);

  useEffect(() => {
    if (!entered) return;
    if (
      !["home", "recentList", "favoriteList", "detail", "profile"].includes(
        screen,
      )
    ) {
      return;
    }
    refreshGameLists().catch(() => {});
  }, [entered, refreshGameLists, screen]);

  const toggleFavorite = useCallback(
    async (gameId) => {
      if (!gameId) return;
      const nextFavoriteIds = favoriteIds.includes(gameId)
        ? favoriteIds.filter((id) => id !== gameId)
        : [gameId, ...favoriteIds.filter((id) => id !== gameId)];

      setFavoriteIds(nextFavoriteIds);
      try {
        await saveFavorites(nextFavoriteIds);
      } catch {
        refreshGameLists().catch(() => {});
      }
    },
    [favoriteIds, refreshGameLists],
  );

  const playGame = async (game, options = {}) => {
    if (!game?.route) return;
    await incrementPlayCount(game.id, game.title);
    refreshGameLists().catch(() => {});
    router.push({
      pathname: game.route,
      params: {
        source: "detail",
        ...(options.mode ? { mode: options.mode } : {}),
        ...(options.difficulty ? { difficulty: options.difficulty } : {}),
        ...(options.level !== undefined ? { level: String(options.level) } : {}),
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
        <View style={styles.screenHost}>
          <View
            style={[
              styles.tabScreenHost,
              !showTab && styles.tabScreenHostHidden,
            ]}
          >
            <View
              pointerEvents={activeTab === "home" ? "auto" : "none"}
              style={[
                styles.tabPane,
                activeTab !== "home" && styles.tabPaneHidden,
              ]}
            >
              <HomeScreen
                profile={profile}
                setScreen={setScreen}
                openCollectionList={openCollectionList}
                openNotify={() => setNoticeOpen(true)}
                openGameDetail={openGameDetail}
                recentGames={recentGames}
                favoriteGames={favoriteGames}
              />
            </View>
            <View
              pointerEvents={activeTab === "library" ? "auto" : "none"}
              style={[
                styles.tabPane,
                activeTab !== "library" && styles.tabPaneHidden,
              ]}
            >
              <LibraryScreen openGameDetail={openGameDetail} />
            </View>
            <View
              pointerEvents={activeTab === "profile" ? "auto" : "none"}
              style={[
                styles.tabPane,
                activeTab !== "profile" && styles.tabPaneHidden,
              ]}
            >
              <ProfileScreen
                profile={profile}
                setScreen={setScreen}
                openCollectionList={openCollectionList}
              />
            </View>
          </View>
          {!showTab && (
            <>
              {screen === "recentList" && (
                <GameCollectionScreen
                  title="最近玩过"
                  games={recentGames.slice(0, 20)}
                  emptyText="还没有最近玩过的游戏"
                  openGameDetail={openGameDetail}
                  onBack={() => setScreen(collectionBackTarget)}
                />
              )}
              {screen === "favoriteList" && (
                <GameCollectionScreen
                  title="我的收藏"
                  games={favoriteGames}
                  emptyText="还没有收藏游戏"
                  openGameDetail={openGameDetail}
                  onBack={() => setScreen(collectionBackTarget)}
                />
              )}
              {screen === "detail" && (
                <DetailScreen
                  game={selectedGame}
                  setScreen={setScreen}
                  onPlayGame={playGame}
                  isFavorite={favoriteIds.includes(selectedGame?.id)}
                  onToggleFavorite={toggleFavorite}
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
              {screen === "profileEdit" && (
                <ProfileEditScreen
                  profile={profile}
                  setScreen={setScreen}
                  onProfileChange={setProfile}
                />
              )}
              {screen === "pro" && <ProScreen setScreen={setScreen} />}
            </>
          )}
        </View>
        {showTab && <TabBar tab={activeTab} setScreen={setScreen} />}
        {showTab && (
          <TouchableOpacity
            style={{
              position: "absolute",
              top: 50,
              right: 16,
              zIndex: 50,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 20,
              backgroundColor:
                lanStatus === "connected"
                  ? "rgba(57, 231, 255, 0.18)"
                  : "rgba(139, 154, 190, 0.15)",
              borderWidth: 1,
              borderColor:
                lanStatus === "connected"
                  ? "rgba(57, 231, 255, 0.5)"
                  : "rgba(139, 154, 190, 0.3)",
            }}
            onPress={() => {
              if (lanStatus === "connected" || lanStatus === "playing") {
                disconnect();
              } else {
                setShowGlobalLan(true);
              }
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor:
                  lanStatus === "connected" || lanStatus === "playing"
                    ? "#39e7ff"
                    : "#66708e",
              }}
            />
            <Text
              style={{
                color:
                  lanStatus === "connected" || lanStatus === "playing"
                    ? "#39e7ff"
                    : "#93a1c7",
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              {lanStatus === "connected" || lanStatus === "playing"
                ? isHost
                  ? "关闭"
                  : "离开"
                : "局域网"}
            </Text>
          </TouchableOpacity>
        )}
        <LanRoomModal
          visible={showGlobalLan}
          onClose={() => setShowGlobalLan(false)}
          onConnected={() => setShowGlobalLan(false)}
        />
        <NotifyModal
          visible={noticeOpen}
          onClose={() => setNoticeOpen(false)}
        />
      </View>
    </View>
  );
}
