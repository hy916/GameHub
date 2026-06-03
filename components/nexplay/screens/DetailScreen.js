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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AssetIcon,
  Background,
  GomokuBoard,
  PrimaryButton,
} from "../components";
import {
  art,
  difficultyOptionConfig,
  gameDescriptions,
  gameLibrary,
  getGameImage,
  levelOptionConfig,
  neon,
  playOptionConfig,
} from "../constants";
import styles from "../styles";
import LanRoomModal from "../../game/LanRoomModal";
import { useLan } from "../../../contexts/LanContext";
import { getNexplayLayout } from "../responsive";

function DetailScreen({
  game,
  setScreen,
  onPlayGame,
  isFavorite,
  onToggleFavorite,
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const { disconnect } = useLan();
  const currentGame = game ?? gameLibrary[0];
  const playConfig = playOptionConfig[currentGame.id];
  const difficultyConfig = difficultyOptionConfig[currentGame.id];
  const levelConfig = levelOptionConfig[currentGame.id];
  const [selectedMode, setSelectedMode] = useState(
    playConfig?.options[0]?.[0] ?? "solo",
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState(
    difficultyConfig?.options[0]?.[0] ?? "normal",
  );
  const [selectedLevel, setSelectedLevel] = useState(
    levelConfig?.options[0]?.[0] ?? 0,
  );
  const [showLanModal, setShowLanModal] = useState(false);
  const pendingOnlineOptionsRef = useRef(null);
  const launchingOnlineRef = useRef(false);

  useEffect(() => {
    setSelectedMode(playConfig?.options[0]?.[0] ?? "solo");
    setSelectedDifficulty(difficultyConfig?.options[0]?.[0] ?? "normal");
    setSelectedLevel(levelConfig?.options[0]?.[0] ?? 0);
  }, [currentGame.id, difficultyConfig, playConfig, levelConfig]);

  const visibleDifficulty =
    difficultyConfig &&
    (!difficultyConfig.modeKey || difficultyConfig.modeKey === selectedMode);

  const startGame = () => {
    const playParamKey = playConfig?.paramKey ?? "mode";
    const options = {
      [playParamKey]: selectedMode,
      difficulty: visibleDifficulty ? selectedDifficulty : undefined,
      ...(levelConfig ? { level: selectedLevel } : {}),
    };

    if (playParamKey === "mode" && selectedMode === "online") {
      pendingOnlineOptionsRef.current = options;
      launchingOnlineRef.current = false;
      setShowLanModal(true);
      return;
    }

    onPlayGame(currentGame, options);
  };

  const closeLanModal = () => {
    setShowLanModal(false);
    if (!launchingOnlineRef.current) {
      disconnect();
      pendingOnlineOptionsRef.current = null;
    }
    launchingOnlineRef.current = false;
  };

  const launchOnlineGame = () => {
    const options = pendingOnlineOptionsRef.current;
    if (!options) return;

    launchingOnlineRef.current = true;
    onPlayGame(currentGame, options);
  };

  return (
    <Background edges={["bottom"]}>
      <ImageBackground
        source={currentGame.heroImage ?? art.portal}
        style={[
          styles.detailHero,
          { marginHorizontal: -(layout.isTablet ? layout.contentPadding : 16) },
        ]}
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
      </ImageBackground>
      <ScrollView
        style={styles.detailScroll}
        contentContainerStyle={styles.detailContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.detailHeroCopy}>
          <View style={styles.detailTextBlock}>
            <Text style={styles.detailTitle}>{currentGame.title}</Text>

            <View style={styles.detailTagRow}>
              <Text style={styles.microTag}>{currentGame.tag}</Text>
              <Text style={styles.microTag}>{currentGame.mode}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={() => onToggleFavorite?.(currentGame.id)}
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? "取消收藏" : "收藏游戏"}
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={24}
              color={isFavorite ? neon.red : "#fff"}
            />
          </TouchableOpacity>
        </View>
        <View style={styles.detailStats}>
          <Ionicons name="star" size={14} color={neon.amber} />
          <Text style={styles.detailScore}>{currentGame.score}</Text>
          <Text style={styles.detailUsers}>{currentGame.users}</Text>
        </View>
        <Text style={styles.detailDesc}>
          {gameDescriptions[currentGame.id] ?? "随时进入游戏，轻松来一局。"}
        </Text>
        {playConfig && (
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
        {levelConfig && (
          <>
            <Text style={styles.chooseTitle}>{levelConfig.title}</Text>
            <View style={styles.levelGrid}>
              {levelConfig.options.map(([key, title, sub]) => {
                const selected = selectedLevel === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.levelCard,
                      selected && styles.optionSelected,
                    ]}
                    onPress={() => setSelectedLevel(key)}
                  >
                    <Text
                      style={[
                        styles.levelTitle,
                        selected && styles.optionTitleSelected,
                      ]}
                    >
                      {title}
                    </Text>
                    <Text style={styles.levelSub}>{sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
      <View
        pointerEvents="box-none"
        style={[
          styles.detailBottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <PrimaryButton onPress={startGame} style={styles.detailPlay}>
          开始游戏
        </PrimaryButton>
      </View>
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
      <LanRoomModal
        visible={showLanModal}
        onClose={closeLanModal}
        onConnected={launchOnlineGame}
      />
    </Background>
  );
}

export default DetailScreen;
