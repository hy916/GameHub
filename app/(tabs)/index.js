import { useNavigation } from "@react-navigation/native";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, useWindowDimensions, View } from "react-native";

import { classicUi } from "../../components/nexplay/classicUi";
import { minimalUi } from "../../components/nexplay/minimalUi";
import {
  gameLibrary,
  getGamesByIds,
  getRecentGameList,
  internalBackTargets,
} from "../../components/nexplay/constants";
import { getNexplayLayout } from "../../components/nexplay/responsive";
import { useUiTheme } from "../../contexts/UiThemeContext";
import {
  getFavorites,
  getLocalConsent,
  getPlayerProfile,
  getRecentGames,
  incrementPlayCount,
  saveFavorites,
} from "../../utils/storage";

export default function GameHubLocalApp() {
  const navigation = useNavigation();
  const { theme } = useUiTheme();
  const ui = theme === "classic" ? classicUi : minimalUi;
  const { width, height } = useWindowDimensions();
  const [entered, setEntered] = useState(null);
  const [screen, setScreen] = useState("home");
  const [selectedGame, setSelectedGame] = useState(gameLibrary[0]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [recentItems, setRecentItems] = useState([]);
  const [collectionBackTarget, setCollectionBackTarget] = useState("home");
  const layout = getNexplayLayout(width, height);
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
    if (entered === null) {
      Promise.all([getPlayerProfile(), getLocalConsent()]).then(([p, consent]) => {
        if (consent && p?.nickname && p.nickname !== "玩家") {
          setEntered(true);
        } else {
          setEntered(false);
        }
      }).catch(() => setEntered(false));
      return;
    }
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
    refreshProfile().catch(() => {});
  }, [entered, refreshGameLists, refreshProfile, screen]);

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
        ...(options.chapter ? { chapter: String(options.chapter) } : {}),
        ...(options.difficulty ? { difficulty: options.difficulty } : {}),
        ...(options.level !== undefined ? { level: String(options.level) } : {}),
      },
    });
  };

  const openGameDetail = (game) => {
    setSelectedGame(game);
    setScreen("detail");
  };

  if (entered === null) return null;
  if (!entered) {
    return (
      <View style={ui.styles.desktopStage}>
        <View
          style={[
            ui.styles.shell,
            layout.isTablet && ui.styles.shellTablet,
            { maxWidth: layout.appWidth },
          ]}
        >
          <ui.AuthScreen onEnter={() => setEntered(true)} />
        </View>
      </View>
    );
  }

  const showTab = ["home", "library", "profile"].includes(screen);
  const activeTab = screen;

  return (
    <View style={ui.styles.desktopStage}>
      <View
        style={[
          ui.styles.shell,
          layout.isTablet && ui.styles.shellTablet,
          { maxWidth: layout.appWidth },
        ]}
      >
        <View style={ui.styles.screenHost}>
          <View
            style={[
              ui.styles.tabScreenHost,
              !showTab && ui.styles.tabScreenHostHidden,
            ]}
          >
            <View
              pointerEvents={activeTab === "home" ? "auto" : "none"}
              style={[
                ui.styles.tabPane,
                activeTab !== "home" && ui.styles.tabPaneHidden,
              ]}
            >
              <ui.HomeScreen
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
                ui.styles.tabPane,
                activeTab !== "library" && ui.styles.tabPaneHidden,
              ]}
            >
              <ui.LibraryScreen openGameDetail={openGameDetail} />
            </View>
            <View
              pointerEvents={activeTab === "profile" ? "auto" : "none"}
              style={[
                ui.styles.tabPane,
                activeTab !== "profile" && ui.styles.tabPaneHidden,
              ]}
            >
              <ui.ProfileScreen
                profile={profile}
                setScreen={setScreen}
                openCollectionList={openCollectionList}
              />
            </View>
          </View>
          {!showTab && (
            <>
              {screen === "recentList" && (
                <ui.GameCollectionScreen
                  title="最近玩过"
                  games={recentGames.slice(0, 20)}
                  emptyText="还没有最近玩过的游戏"
                  openGameDetail={openGameDetail}
                  onBack={() => setScreen(collectionBackTarget)}
                />
              )}
              {screen === "favoriteList" && (
                <ui.GameCollectionScreen
                  title="我的收藏"
                  games={favoriteGames}
                  emptyText="还没有收藏游戏"
                  openGameDetail={openGameDetail}
                  onBack={() => setScreen(collectionBackTarget)}
                />
              )}
              {screen === "detail" && (
                <ui.DetailScreen
                  game={selectedGame}
                  setScreen={setScreen}
                  onPlayGame={playGame}
                  isFavorite={favoriteIds.includes(selectedGame?.id)}
                  onToggleFavorite={toggleFavorite}
                />
              )}
              {screen === "match" && <ui.MatchScreen setScreen={setScreen} />}
              {screen === "room" && (
                <ui.RoomScreen profile={profile} setScreen={setScreen} />
              )}
              {screen === "battle" && (
                <ui.BattleScreen profile={profile} setScreen={setScreen} />
              )}
              {screen === "victory" && (
                <ui.ResultScreen
                  setScreen={setScreen}
                  victory
                  onProfileChange={setProfile}
                />
              )}
              {screen === "defeat" && (
                <ui.ResultScreen setScreen={setScreen} victory={false} />
              )}
              {screen === "rank" && (
                <ui.RankingScreen profile={profile} setScreen={setScreen} />
              )}
              {screen === "profileEdit" && (
                <ui.ProfileEditScreen
                  profile={profile}
                  setScreen={setScreen}
                  onProfileChange={setProfile}
                  onLocalDataReset={() => {
                    setProfile(null);
                    setFavoriteIds([]);
                    setRecentItems([]);
                    setScreen("home");
                    setEntered(false);
                  }}
                />
              )}
              {screen === "pro" && <ui.ProScreen setScreen={setScreen} />}
              {screen === "cloud" && (
                <ui.CloudAccountScreen
                  setScreen={setScreen}
                  onProfileChange={setProfile}
                  onSynced={() => {
                    refreshProfile().catch(() => {});
                    refreshGameLists().catch(() => {});
                  }}
                />
              )}
            </>
          )}
        </View>
        {showTab && <ui.TabBar tab={activeTab} setScreen={setScreen} />}
        <ui.NotifyModal
          visible={noticeOpen}
          onClose={() => setNoticeOpen(false)}
        />
      </View>
    </View>
  );
}
