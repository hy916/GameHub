import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line } from "react-native-svg";

import { palette } from "../../constants/appleTheme";
import { art, getGameImage } from "./constants";
import { getNexplayLayout } from "./responsive";
import styles from "./styles";
import PressableScale from "../ui/PressableScale";

export { PressableScale };

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

/**
 * App screens sit on the grouped background (`--bg #f5f5f7`), not on cards.
 * Cards appear only for things you can touch and each one earns its place.
 */
function Background({
  children,
  tight = false,
  edges = ["top", "bottom"],
  tabletInset = false,
  style,
}) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  return (
    <View style={[styles.background, style]}>
      <SafeAreaView
        edges={edges}
        style={[
          styles.safe,
          { paddingHorizontal: layout.contentPadding },
          tight && styles.safeTight,
          tabletInset &&
            layout.isTablet && {
              paddingHorizontal: layout.isWideTablet ? 40 : 32,
            },
        ]}
      >
        {children}
      </SafeAreaView>
    </View>
  );
}

/**
 * Translucent material layer (blur + semi-transparent fill + hairline).
 * Only ever used where floating chrome overlaps content.
 */
function GlassSurface({
  children,
  style,
  tint = "systemChromeMaterialLight",
  intensity = 80,
  hairline = false,
  dark = false,
}) {
  return (
    <View style={style}>
      <BlurView
        pointerEvents="none"
        tint={tint}
        intensity={intensity}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      {children}
      {hairline ? (
        <View
          pointerEvents="none"
          style={[
            hairline === "top"
              ? styles.glassHairlineTop
              : styles.glassHairline,
            dark && styles.glassHairlineDark,
          ]}
        />
      ) : null}
    </View>
  );
}

/** 34pt bold large title, tightened tracking. */
function LargeTitle({ title, subtitle, right, style }) {
  return (
    <View style={[styles.largeTitleRow, style]}>
      <View style={styles.largeTitleCopy}>
        <Text style={styles.largeTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.largeTitleSub}>{subtitle}</Text>
        ) : null}
      </View>
      {right ? <View style={styles.largeTitleRight}>{right}</View> : null}
    </View>
  );
}

/**
 * Compact glass bar that fades in as a large title scrolls under it.
 * Bar title only (pointerEvents none) — trailing actions live in content.
 */
function CollapsedNav({ scrollY, title, threshold = 34 }) {
  const insets = useSafeAreaInsets();
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollY ? scrollY.get() : 1000,
      [threshold, threshold + 26],
      [0, 1],
      Extrapolation.CLAMP,
    ),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.collapsedNavWrap, { paddingTop: insets.top }, animatedStyle]}
    >
      <View style={styles.collapsedNavFill}>
        <BlurView
          pointerEvents="none"
          tint="systemChromeMaterialLight"
          intensity={80}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.glassHairline} />
      </View>
      <View style={styles.collapsedNavBar}>
        <Text style={styles.collapsedNavTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * 44pt compact nav bar for pushed screens (back chevron in accent, centered title).
 * Sits below the safe-area top inset; pair with <Background edges={["bottom"]}>.
 */
function ScreenNav({ title, onBack, right, showTitle = true }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screenNavWrap, { paddingTop: insets.top }]}>
      <BlurView
        pointerEvents="none"
        tint="systemChromeMaterialLight"
        intensity={80}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.glassHairline} />
      <View style={styles.screenNavBar}>
        <View style={styles.screenNavSide}>
          {onBack ? (
            <PressableScale
              onPress={onBack}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="返回"
              style={styles.navIconBtn}
            >
              <Ionicons name="chevron-back" size={26} color={palette.accent} />
            </PressableScale>
          ) : null}
        </View>
        {showTitle ? (
          <Text style={styles.screenNavTitle} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        <View style={[styles.screenNavSide, styles.screenNavSideRight]}>
          {right}
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Controls                                                            */
/* ------------------------------------------------------------------ */

function PrimaryButton({
  children,
  onPress,
  style,
  textStyle,
  disabled = false,
  haptic = "light",
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      haptic={haptic}
      accessibilityRole="button"
      style={[styles.primaryButton, disabled && styles.buttonDisabled, style]}
    >
      <Text
        style={[styles.primaryButtonText, textStyle]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {children}
      </Text>
    </PressableScale>
  );
}

function SecondaryButton({ children, onPress, style, textStyle, disabled }) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[styles.secondaryButton, style]}
    >
      <Text style={[styles.secondaryButtonText, textStyle]} numberOfLines={1}>
        {children}
      </Text>
    </PressableScale>
  );
}

/** White grouped panel with hairline-separated rows inside. */
function GroupPanel({ children, style }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

function IconTile({ icon, color = "#ffffff", bg = palette.accent, size = 30 }) {
  return (
    <View
      style={[
        styles.rowIconTile,
        {
          width: size,
          height: size,
          borderRadius: Math.max(7, size * 0.27),
          backgroundColor: bg,
        },
      ]}
    >
      <Ionicons name={icon} size={Math.round(size * 0.58)} color={color} />
    </View>
  );
}

function PressableRow({
  icon,
  iconBg = palette.accent,
  iconColor = "#ffffff",
  title,
  subtitle,
  value,
  onPress,
  right,
  showChevron = true,
  last = false,
  accessibilityLabel,
}) {
  const content = (
    <>
      <View style={styles.rowInner}>
        {icon ? <IconTile icon={icon} bg={iconBg} color={iconColor} /> : null}
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.rowSub} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {value ? <Text style={styles.rowValue}>{value}</Text> : null}
        {right}
        {showChevron ? (
          <Ionicons
            name="chevron-forward"
            size={17}
            color={palette.faint}
            style={styles.rowChevron}
          />
        ) : null}
      </View>
      {!last ? (
        <View
          style={[
            styles.rowDivider,
            { marginLeft: icon ? 16 + 30 + 12 : 16 },
          ]}
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
    >
      {content}
    </PressableScale>
  );
}

/* ------------------------------------------------------------------ */
/* Game cards                                                          */
/* ------------------------------------------------------------------ */

function GameCard({ game, onPress, style, imageHeight = 104 }) {
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={game.title}
      style={[styles.gameCard, style]}
    >
      <Image
        source={getGameImage(game)}
        style={[styles.gameCardImg, { height: imageHeight }]}
        contentFit="cover"
        transition={120}
      />
      <View style={styles.gameCardBody}>
        <Text style={styles.gameCardTitle} numberOfLines={1}>
          {game.title}
        </Text>
        <Text style={styles.gameCardMeta} numberOfLines={1}>
          {game.tag} · {game.mode}
        </Text>
        <View style={styles.gameCardRatingRow}>
          <Ionicons name="star" size={11} color={palette.text3} />
          <Text style={styles.gameCardScore}>{game.score}</Text>
          <Text style={styles.gameCardUsers} numberOfLines={1}>
            {game.users}
          </Text>
        </View>
      </View>
    </PressableScale>
  );
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

function AvatarWithFrame({ profile, size = 72, editable = false, onEdit }) {
  const badge = Math.max(26, Math.round(size * 0.32));
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={getAvatarSource(profile)}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.track,
        }}
        contentFit="cover"
        transition={120}
      />
      {editable ? (
        <PressableScale
          onPress={onEdit}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="编辑资料"
          style={[
            styles.avatarEdit,
            {
              width: badge,
              height: badge,
              borderRadius: badge / 2,
            },
          ]}
        >
          <Ionicons name="camera" size={Math.round(badge * 0.5)} color="#ffffff" />
        </PressableScale>
      ) : null}
    </View>
  );
}

function getAvatarSource(profile) {
  return profile?.avatarUri ? { uri: profile.avatarUri } : art.avatar;
}

function AssetIcon({ source, size = 40, style, tintColor, contentFit }) {
  return (
    <Image
      source={source}
      style={[
        { width: size, height: size },
        tintColor ? { tintColor } : null,
        style,
      ]}
      contentFit={contentFit ?? "contain"}
      transition={120}
    />
  );
}

function GomokuBoard({ mini = false }) {
  const size = mini ? 170 : 302;
  const cell = size / 10;
  return (
    <View style={[styles.gomoku, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {Array.from({ length: 11 }).map((_, i) => (
          <Line
            key={`h${i}`}
            x1={0}
            y1={i * cell}
            x2={size}
            y2={i * cell}
            stroke={palette.faint}
            strokeWidth="1"
          />
        ))}
        {Array.from({ length: 11 }).map((_, i) => (
          <Line
            key={`v${i}`}
            x1={i * cell}
            y1={0}
            x2={i * cell}
            y2={size}
            stroke={palette.faint}
            strokeWidth="1"
          />
        ))}
        {opponentStones.map(([x, y, type], i) => (
          <Circle
            key={`s${i}`}
            cx={x * cell}
            cy={y * cell}
            r={mini ? 7 : 11}
            fill={type === "black" ? palette.text : "#ffffff"}
            stroke={type === "black" ? palette.text : palette.faint}
            strokeWidth="1.2"
          />
        ))}
        <Circle
          cx={6 * cell}
          cy={5 * cell}
          r={mini ? 10 : 14}
          fill="none"
          stroke={palette.accent}
          strokeWidth="1.5"
          opacity="0.7"
        />
      </Svg>
    </View>
  );
}

const opponentStones = [
  [4, 4, "black"],
  [5, 5, "white"],
  [6, 6, "black"],
  [4, 6, "white"],
];

export {
  AssetIcon,
  AvatarWithFrame,
  Background,
  CollapsedNav,
  GameCard,
  GlassSurface,
  GomokuBoard,
  GroupPanel,
  IconTile,
  LargeTitle,
  PressableRow,
  PrimaryButton,
  ScreenNav,
  SecondaryButton,
  getAvatarSource,
};
