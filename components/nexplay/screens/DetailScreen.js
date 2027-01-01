import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "../../../constants/appleTheme";
import { useLan } from "../../../contexts/LanContext";
import LanRoomModal from "../../game/LanRoomModal";
import {
  Background,
  GlassSurface,
  GroupPanel,
  IconTile,
  PressableScale,
  PrimaryButton,
} from "../components";
import {
  difficultyOptionConfig,
  gameDescriptions,
  gameLibrary,
  getGameImage,
  levelOptionConfig,
  playOptionConfig,
} from "../constants";
import { getNexplayLayout } from "../responsive";
import styles from "../styles";

function getModeIcon(key) {
  if (key === "ai") return "hardware-chip-outline";
  if (key === "online") return "wifi-outline";
  if (key === "basic" || key === "chance") return "layers-outline";
  return "game-controller-outline";
}

function OptionRow({ icon, title, subtitle, selected, onPress, showDivider }) {
  return (
    <>
      <PressableScale
        onPress={onPress}
        haptic="selection"
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={title}
      >
        <View style={styles.optionRow}>
          <IconTile
            icon={icon}
            size={34}
            bg={palette.track}
            color={palette.text2}
          />
          <View style={styles.optionCopy}>
            <Text style={styles.optionTitle}>{title}</Text>
            {subtitle ? (
              <Text style={styles.optionSub}>{subtitle}</Text>
            ) : null}
          </View>
          {selected ? (
            <Ionicons name="checkmark" size={21} color={palette.accent} />
          ) : null}
        </View>
      </PressableScale>
      {showDivider ? (
        <View style={[styles.rowDivider, { marginLeft: 16 + 34 + 12 }]} />
      ) : null}
    </>
  );
}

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

  const handleShare = () => {
    Share.share({
      message: `来「小忆游戏集」一起玩${currentGame.title}吧`,
    }).catch(() => {});
  };

  return (
    <Background edges={["bottom"]}>
      <ScrollView
        style={styles.detailScroll}
        contentContainerStyle={styles.detailContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.detailHeroWrap,
            layout.isTablet && styles.detailHeroWrapTablet,
            { marginHorizontal: -layout.contentPadding },
          ]}
        >
          <Image
            source={currentGame.heroImage ?? getGameImage(currentGame)}
            style={styles.detailHeroImage}
            contentFit="cover"
            transition={160}
          />
          <LinearGradient
            colors={[
              "rgba(0, 0, 0, 0.14)",
              "transparent",
              "rgba(245, 245, 247, 0.4)",
              palette.bg,
            ]}
            locations={[0, 0.32, 0.78, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
        </View>

        <View style={styles.detailTitleRow}>
          <View style={styles.detailTitleCopy}>
            <Text style={styles.detailTitle}>{currentGame.title}</Text>
            <View style={styles.detailTagRow}>
              <Text style={styles.microTag}>{currentGame.tag}</Text>
              <Text style={styles.microTag}>{currentGame.mode}</Text>
            </View>
          </View>
          <PressableScale
            style={styles.favoriteButton}
            onPress={() => onToggleFavorite?.(currentGame.id)}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? "取消收藏" : "收藏游戏"}
          >
            <Ionicons
              name={isFavorite ? "heart" : "heart-outline"}
              size={20}
              color={isFavorite ? palette.danger : palette.text}
            />
          </PressableScale>
        </View>

        <View style={styles.detailStatsRow}>
          <Ionicons name="star" size={13} color={palette.text3} />
          <Text style={styles.detailScore}>{currentGame.score}</Text>
          <Text style={styles.detailDot}>·</Text>
          <Text style={styles.detailUsers}>{currentGame.users}</Text>
        </View>

        <Text style={styles.detailDesc}>
          {gameDescriptions[currentGame.id] ?? "随时进入游戏，轻松来一局。"}
        </Text>

        {playConfig && (
          <>
            <Text style={styles.groupTitle}>{playConfig.title}</Text>
            <GroupPanel>
              {playConfig.options.map(([key, , title, sub], index) => (
                <OptionRow
                  key={key}
                  icon={getModeIcon(key)}
                  title={title}
                  subtitle={sub}
                  selected={selectedMode === key}
                  onPress={() => setSelectedMode(key)}
                  showDivider={index < playConfig.options.length - 1}
                />
              ))}
            </GroupPanel>
          </>
        )}

        {visibleDifficulty && (
          <>
            <Text style={styles.groupTitle}>{difficultyConfig.title}</Text>
            <GroupPanel>
              {difficultyConfig.options.map(([key, title, sub], index) => (
                <OptionRow
                  key={key}
                  icon="speedometer-outline"
                  title={title}
                  subtitle={sub}
                  selected={selectedDifficulty === key}
                  onPress={() => setSelectedDifficulty(key)}
                  showDivider={index < difficultyConfig.options.length - 1}
                />
              ))}
            </GroupPanel>
          </>
        )}

        {levelConfig && (
          <>
            <Text style={styles.groupTitle}>{levelConfig.title}</Text>
            <GroupPanel>
              {levelConfig.options.map(([key, title, sub], index) => (
                <OptionRow
                  key={key}
                  icon="flag-outline"
                  title={title}
                  subtitle={sub}
                  selected={selectedLevel === key}
                  onPress={() => setSelectedLevel(key)}
                  showDivider={index < levelConfig.options.length - 1}
                />
              ))}
            </GroupPanel>
          </>
        )}
      </ScrollView>

      <GlassSurface style={styles.detailBottomBar} hairline="top">
        <View
          style={[
            styles.detailBottomInner,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <PrimaryButton onPress={startGame}>开始游戏</PrimaryButton>
        </View>
      </GlassSurface>

      <View
        pointerEvents="box-none"
        style={[
          styles.detailTop,
          {
            top: insets.top + 6,
            paddingHorizontal: layout.contentPadding,
          },
        ]}
      >
        <GlassSurface style={styles.heroIconButton}>
          <PressableScale
            onPress={() => setScreen("library")}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="返回游戏库"
            style={styles.heroIconPress}
          >
            <Ionicons name="chevron-back" size={24} color={palette.text} />
          </PressableScale>
        </GlassSurface>
        <GlassSurface style={styles.heroIconButton}>
          <PressableScale
            onPress={handleShare}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="分享游戏"
            style={styles.heroIconPress}
          >
            <Ionicons name="share-outline" size={21} color={palette.text} />
          </PressableScale>
        </GlassSurface>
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
