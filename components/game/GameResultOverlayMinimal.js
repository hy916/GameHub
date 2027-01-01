import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { useEffect, useRef } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { palette, radius, shadow } from "../../constants/appleTheme";
import PressableScale from "../ui/PressableScale";
import { addGameReward } from "../../utils/storage";

const resultIcon = {
  win: { name: "trophy", tint: "#ffffff", bg: palette.accent },
  lose: { name: "flag-outline", tint: palette.text2, bg: palette.track },
  draw: { name: "remove", tint: palette.text2, bg: palette.track },
};

function normalizeResult(result) {
  if (["win", "won", "victory", "success", "completed"].includes(result)) {
    return "win";
  }
  if (["draw", "tie"].includes(result)) return "draw";
  return "lose";
}

function normalizeActions({
  actions,
  primaryLabel,
  onPrimaryPress,
  secondaryLabel,
  onSecondaryPress,
  tertiaryLabel,
  onTertiaryPress,
}) {
  if (actions?.length) return actions.filter(Boolean);

  const normalizedActions = [];
  if (primaryLabel && onPrimaryPress) {
    normalizedActions.push({ label: primaryLabel, onPress: onPrimaryPress });
  }
  if (secondaryLabel && onSecondaryPress) {
    normalizedActions.push({
      label: secondaryLabel,
      onPress: onSecondaryPress,
      variant: "secondary",
    });
  }
  if (tertiaryLabel && onTertiaryPress) {
    normalizedActions.push({
      label: tertiaryLabel,
      onPress: onTertiaryPress,
      variant: "ghost",
    });
  }
  return normalizedActions;
}

function GameResultOverlay({
  visible = true,
  mode = "overlay",
  result = "win",
  title,
  subtitle,
  message,
  stats = [],
  children,
  actions,
  primaryLabel = "再来一局",
  onPrimaryPress,
  secondaryLabel,
  onSecondaryPress,
  tertiaryLabel,
  onTertiaryPress,
  compact = false,
  style,
  cardStyle,
  onClose,
  reward,
  persistReward = false,
}) {
  const { width } = useWindowDimensions();

  const rewardPersistedRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      rewardPersistedRef.current = false;
      return;
    }

    if (!persistReward || rewardPersistedRef.current || !reward) return;

    rewardPersistedRef.current = true;
    addGameReward(reward).catch(() => {
      rewardPersistedRef.current = false;
    });
  }, [persistReward, reward, visible]);

  if (!visible) return null;

  const normalizedResult = normalizeResult(result);
  const icon = resultIcon[normalizedResult];
  const medallionSize = compact
    ? 60
    : Math.min(76, Math.max(60, width * 0.18));
  const displayTitle =
    title ??
    (normalizedResult === "win"
      ? "恭喜你，获得了胜利"
      : normalizedResult === "draw"
        ? "棋逢对手，不分伯仲"
        : "不要气馁，再接再厉");
  const actionList = normalizeActions({
    actions,
    primaryLabel,
    onPrimaryPress,
    secondaryLabel,
    onSecondaryPress,
    tertiaryLabel,
    onTertiaryPress,
  });
  const hostStyle = mode === "screen" ? styles.screenHost : styles.overlayHost;

  return (
    <View style={[hostStyle, style]}>
      <View
        style={[styles.card, compact && styles.compactCard, cardStyle]}
      >
        {mode === "overlay" ? (
          <BlurView
            pointerEvents="none"
            tint="systemThickMaterialLight"
            intensity={70}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {onClose ? (
          <PressableScale
            style={styles.closeBtn}
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="关闭"
          >
            <Ionicons name="close" size={17} color={palette.text2} />
          </PressableScale>
        ) : null}

        <View
          style={[
            styles.medallion,
            {
              width: medallionSize,
              height: medallionSize,
              borderRadius: medallionSize / 2,
              backgroundColor: icon.bg,
            },
          ]}
        >
          <Ionicons
            name={icon.name}
            size={Math.round(medallionSize * 0.46)}
            color={icon.tint}
          />
        </View>

        <Text
          style={[styles.title, compact && styles.compactTitle]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {displayTitle}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

        {stats.length ? (
          <View style={styles.statsRow}>
            {stats.map((item, index) => {
              const stat =
                typeof item === "string" ? { label: item, value: "" } : item;
              return (
                <View key={`${stat.label}-${index}`} style={styles.statPill}>
                  <Text style={styles.statLabel}>{stat.label}</Text>
                  {stat.value !== undefined && stat.value !== "" ? (
                    <Text style={styles.statValue}>{stat.value}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {message ? <Text style={styles.message}>{message}</Text> : null}
        {children ? <View style={styles.extra}>{children}</View> : null}

        {reward ? (
          <View style={styles.rewardRow}>
            <View style={styles.rewardItem}>
              <Text style={styles.rewardValue}>+{reward.coins}</Text>
              <Text style={styles.rewardLabel}>金币</Text>
            </View>
            <View style={styles.rewardDivider} />
            <View style={styles.rewardItem}>
              <Text style={styles.rewardValue}>+{reward.exp}</Text>
              <Text style={styles.rewardLabel}>经验</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.actionStack}>
          {actionList.map((action, index) => {
            const variant = action.variant ?? "primary";
            return (
              <PressableScale
                key={`${action.label}-${index}`}
                onPress={action.onPress}
                disabled={!action.onPress}
                haptic={variant === "primary" ? "light" : undefined}
                accessibilityRole="button"
                style={[
                  styles.actionButton,
                  variant === "secondary" && styles.secondaryButton,
                  variant === "ghost" && styles.ghostButton,
                ]}
              >
                <Text
                  style={[
                    styles.actionText,
                    variant === "secondary" && styles.secondaryText,
                    variant === "ghost" && styles.ghostText,
                    variant === "primary" && styles.primaryText,
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {action.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayHost: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "rgba(0, 0, 0, 0.42)",
  },
  screenHost: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    paddingVertical: 18,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    borderRadius: radius.hero,
    paddingHorizontal: 22,
    paddingBottom: 22,
    paddingTop: 24,
    alignItems: "center",
    backgroundColor: "rgba(245, 245, 247, 0.96)",
    overflow: "hidden",
    ...shadow.overlay,
  },
  compactCard: {
    maxWidth: 320,
    paddingHorizontal: 18,
    paddingBottom: 18,
    paddingTop: 20,
  },
  closeBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    backgroundColor: palette.fill,
  },
  medallion: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    width: "100%",
    textAlign: "center",
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: palette.text,
  },
  compactTitle: {
    fontSize: 21,
  },
  subtitle: {
    marginTop: 6,
    color: palette.text2,
    fontSize: 15,
    fontWeight: "400",
    textAlign: "center",
  },
  statsRow: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  statPill: {
    minWidth: 84,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: "center",
    backgroundColor: "rgba(118, 118, 128, 0.1)",
  },
  statLabel: {
    color: palette.text2,
    fontSize: 11,
    fontWeight: "500",
  },
  statValue: {
    marginTop: 3,
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  message: {
    color: palette.text2,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 12,
  },
  extra: {
    width: "100%",
    marginTop: 12,
  },
  rewardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 14,
    backgroundColor: "rgba(118, 118, 128, 0.08)",
    gap: 22,
  },
  rewardItem: {
    alignItems: "center",
    gap: 2,
  },
  rewardDivider: {
    width: StyleSheet.hairlineWidth,
    height: 26,
    backgroundColor: palette.hairlineStrong,
  },
  rewardValue: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  rewardLabel: {
    color: palette.text2,
    fontSize: 11,
    fontWeight: "400",
  },
  actionStack: {
    width: "100%",
    gap: 8,
    marginTop: 18,
  },
  actionButton: {
    width: "100%",
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    backgroundColor: palette.accent,
  },
  secondaryButton: {
    backgroundColor: palette.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.hairlineStrong,
  },
  ghostButton: {
    height: 40,
    backgroundColor: "transparent",
  },
  actionText: {
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
  },
  primaryText: {
    color: "#ffffff",
  },
  secondaryText: {
    color: palette.accent,
  },
  ghostText: {
    color: palette.accent,
    fontWeight: "500",
    fontSize: 15,
  },
});

export default GameResultOverlay;
