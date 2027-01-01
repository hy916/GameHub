import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  Image,
  ImageBackground,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { getAvatarFrameLevel } from "../../../utils/storage";
import { art, avatarFrames, opponentStones, profileArt } from "./constants";
import { getNexplayLayout } from "./responsive";
import styles from "./styles";

function Gradient({
  children,
  colors = ["#2d6bff", "#9829f7"],
  style,
  radius = 18,
}) {
  return (
    <View
      style={[
        {
          borderRadius: radius,
          overflow: "hidden",
          backgroundColor: colors[0],
        },
        style,
      ]}
    >
      <GradientLayer colors={colors} radius={radius} />
      {children}
    </View>
  );
}

function GradientLayer({ colors, radius }) {
  const gradientId = useMemo(
    () => `g-${Math.random().toString(36).slice(2)}`,
    [],
  );
  const [size, setSize] = useState({ width: 0, height: 0 });

  const handleLayout = ({ nativeEvent }) => {
    const width = Math.round(nativeEvent.layout.width);
    const height = Math.round(nativeEvent.layout.height);
    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
    }
  };

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, overflow: "hidden" },
      ]}
    >
      {size.width > 0 && size.height > 0 && (
        <Svg
          width={size.width}
          height={size.height}
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors[0]} />
              <Stop offset="1" stopColor={colors[1]} />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={size.width}
            height={size.height}
            rx={radius}
            ry={radius}
            fill={`url(#${gradientId})`}
          />
        </Svg>
      )}
    </View>
  );
}

function ButtonGradient({ radius = 15, colors = ["#2d6bff", "#9829f7"] }) {
  return <GradientLayer colors={colors} radius={radius} />;
}

function PrimaryButton({ children, onPress, style }) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.primaryButtonTouch, style]}
    >
      <ButtonGradient radius={15} />
      <Text style={styles.primaryText} numberOfLines={1} adjustsFontSizeToFit>
        {children}
      </Text>
    </TouchableOpacity>
  );
}

function AssetIcon({ source, size = 28, style }) {
  return (
    <Image
      source={source}
      style={[{ width: size, height: size, resizeMode: "contain" }, style]}
    />
  );
}

function getAvatarSource(profile) {
  return profile?.avatarUri ? { uri: profile.avatarUri } : art.avatar;
}

function getGenderIcon(gender) {
  return gender === "女" ? profileArt.female : profileArt.male;
}

function AvatarWithFrame({ profile, size = 76, editable = false, onEdit }) {
  const frameIndex = getAvatarFrameLevel(profile?.exp) - 1;
  const badgeSize = Math.round(size * 0.34);
  return (
    <View style={[styles.avatarFrameWrap, { width: size, height: size }]}>
      <Image
        source={getAvatarSource(profile)}
        style={[
          styles.profileAvatarImage,
          {
            width: Math.round(size * 0.66),
            height: Math.round(size * 0.66),
            borderRadius: Math.round(size * 0.33),
          },
        ]}
      />
      <Image
        source={avatarFrames[frameIndex]}
        style={styles.avatarFrameImage}
      />
      {editable && (
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onEdit}
          accessibilityLabel="编辑资料"
          style={[
            styles.avatarEditButton,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
            },
          ]}
        >
          <Ionicons
            name="create-outline"
            size={Math.max(14, size * 0.17)}
            color="#fff"
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

function Background({
  children,
  tight = false,
  edges = ["top", "bottom"],
  tabletInset = false,
}) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const tabletPadding = tabletInset
    ? layout.isWideTablet ? 44 : 36
    : layout.contentPadding;

  return (
    <ImageBackground
      source={art.pageBackground}
      resizeMode="cover"
      style={styles.background}
    >
      <View style={styles.starWash} />
      <SafeAreaView
        style={[
          styles.safe,
          layout.isTablet && { paddingHorizontal: tabletPadding },
          layout.isTablet && tabletInset && styles.safeTabletInset,
          tight && styles.safeTight,
        ]}
        edges={edges}
      >
        {children}
      </SafeAreaView>
    </ImageBackground>
  );
}

function PlayerBadge({ name, score, color, profile }) {
  return (
    <View style={[styles.playerBadge, { borderColor: color }]}>
      {profile ? (
        <Image
          source={getAvatarSource(profile)}
          style={styles.playerBadgeImg}
        />
      ) : (
        <Image source={art.avatar} style={styles.playerBadgeImg} />
      )}
      <View>
        <Text style={styles.playerBadgeName}>{name}</Text>
        <Text style={[styles.playerBadgeScore, { color }]}>{score}</Text>
      </View>
    </View>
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
            stroke="#31405e"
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
            stroke="#31405e"
            strokeWidth="1"
          />
        ))}
        {opponentStones.map(([x, y, type], i) => (
          <Circle
            key={`s${i}`}
            cx={x * cell}
            cy={y * cell}
            r={mini ? 7 : 11}
            fill={type === "black" ? "#111827" : "#dce4f2"}
            stroke={type === "black" ? "#67708a" : "#fff"}
            strokeWidth="1.5"
          />
        ))}
        <Circle
          cx={6 * cell}
          cy={5 * cell}
          r={mini ? 10 : 14}
          fill="none"
          stroke="#ffcd50"
          strokeWidth="1"
          opacity="0.8"
        />
      </Svg>
    </View>
  );
}

function Reward({ icon, text }) {
  return (
    <View style={styles.reward}>
      <AssetIcon source={icon} size={38} />
      <Text style={styles.rewardText}>{text}</Text>
    </View>
  );
}

function FieldLabel({ text, count }) {
  return (
    <View style={styles.fieldLabelRow}>
      <Text style={styles.fieldLabel}>{text}</Text>
      {count ? <Text style={styles.fieldCount}>{count}</Text> : null}
    </View>
  );
}

function Stat({ icon, label, value }) {
  return (
    <View style={styles.stat}>
      {icon ? (
        <AssetIcon source={icon} size={45} style={styles.statIcon} />
      ) : null}
      <View style={styles.statCopy}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

export {
  AssetIcon,
  AvatarWithFrame,
  Background,
  ButtonGradient,
  FieldLabel,
  getAvatarSource,
  getGenderIcon,
  GomokuBoard,
  Gradient,
  GradientLayer,
  PlayerBadge,
  PrimaryButton,
  Reward,
  Stat,
};
