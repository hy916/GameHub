import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useEffect, useRef } from "react";
import { profileArt } from "../nexplay/constants";
import { addGameReward } from "../../utils/storage";

const resultArt = {
  win: require("../../assets/images/nexplay/profile/victory.png"),
  lose: require("../../assets/images/nexplay/profile/defeat.png"),
  draw: require("../../assets/images/nexplay/profile/vs-ring.png"),
};

const resultConfig = {
  win: {
    title: "VICTORY",
    accent: "#31e4ff",
    titleColor: "#ffe27a",
    panelBorder: "rgba(49, 228, 255, 0.55)",
  },
  lose: {
    title: "DEFEAT",
    accent: "#ff586d",
    titleColor: "#ff9dad",
    panelBorder: "rgba(255, 88, 109, 0.55)",
  },
  draw: {
    title: "DRAW",
    accent: "#b68cff",
    titleColor: "#cbb7ff",
    panelBorder: "rgba(182, 140, 255, 0.5)",
  },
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
  imageStyle,
  onClose,
  reward,
  persistReward = false,
}) {
  const { width, height } = useWindowDimensions();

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
  const config = resultConfig[normalizedResult];
  const badgeSize = Math.max(
    compact ? 148 : 180,
    Math.min(compact ? 220 : 280, width - 88, height * 0.34),
  );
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
        style={[
          styles.card,
          compact && styles.compactCard,
          { borderColor: config.panelBorder },
          cardStyle,
        ]}
      >
        {onClose ? (
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>
        ) : null}
        <Image
          source={resultArt[normalizedResult] ?? resultArt.win}
          style={[
            styles.badge,
            compact && styles.compactBadge,
            normalizedResult === "draw" && styles.drawBadge,
            { width: badgeSize, height: badgeSize },
            imageStyle,
          ]}
        />
        <Text
          style={[
            styles.title,
            compact && styles.compactTitle,
            { color: config.titleColor },
          ]}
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
              <Image source={profileArt.coin} style={styles.rewardIcon} />
              <Text style={styles.rewardValue}>+{reward.coins}</Text>
              <Text style={styles.rewardLabel}>金币</Text>
            </View>
            <View style={styles.rewardItem}>
              <Image source={profileArt.exp} style={styles.rewardIcon} />
              <Text style={styles.rewardValue}>+{reward.exp}</Text>
              <Text style={styles.rewardLabel}>经验</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.actionStack}>
          {actionList.map((action, index) => (
            <TouchableOpacity
              key={`${action.label}-${index}`}
              activeOpacity={0.84}
              onPress={action.onPress}
              disabled={!action.onPress}
              style={[
                styles.actionButton,
                action.variant === "secondary" && styles.secondaryButton,
                action.variant === "ghost" && styles.ghostButton,
                action.variant !== "secondary" &&
                  action.variant !== "ghost" && {
                    backgroundColor: config.accent,
                  },
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  action.variant === "ghost" && styles.ghostText,
                  action.variant !== "secondary" &&
                    action.variant !== "ghost" &&
                    styles.primaryText,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {action.label}
              </Text>
            </TouchableOpacity>
          ))}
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
    backgroundColor: "rgba(3, 5, 16, 0.78)",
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
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 12,
    alignItems: "center",
    backgroundColor: "rgba(8, 12, 30, 0.94)",
  },
  compactCard: {
    maxWidth: 320,
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 8,
  },
  closeBtn: {
    position: "absolute",
    top: 8,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  closeBtnText: {
    color: "#93a1c7",
    fontSize: 16,
    fontWeight: "700",
  },
  badge: {
    width: 280,
    height: 280,
    marginTop: -20,
    resizeMode: "contain",
  },
  compactBadge: {
    width: 220,
    height: 220,
  },
  drawBadge: {
    height: 210,
    marginTop: 4,
  },
  title: {
    width: "100%",
    textAlign: "center",
    fontSize: 33,
    fontWeight: "900",
    letterSpacing: 0,
  },
  compactTitle: {
    fontSize: 27,
  },
  subtitle: {
    marginTop: 8,
    color: "#dfe8ff",
    fontSize: 15,
    fontWeight: "700",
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
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statLabel: {
    color: "#93a1c7",
    fontSize: 11,
    fontWeight: "800",
  },
  statValue: {
    marginTop: 3,
    color: "#fff",
    fontSize: 17,
    fontWeight: "900",
  },
  message: {
    color: "#c9d4f2",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 14,
  },
  extra: {
    width: "100%",
    marginTop: 14,
  },
  rewardRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  rewardItem: {
    alignItems: "center",
    gap: 2,
  },
  rewardIcon: {
    width: 26,
    height: 26,
    resizeMode: "contain",
  },
  rewardValue: {
    color: "#ffe27a",
    fontSize: 18,
    fontWeight: "900",
  },
  rewardLabel: {
    color: "#93a1c7",
    fontSize: 11,
    fontWeight: "600",
  },
  actionStack: {
    width: "100%",
    gap: 10,
    marginTop: 18,
  },
  actionButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryButton: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  ghostButton: {
    minHeight: 34,
    backgroundColor: "transparent",
  },
  actionText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
  primaryText: {
    color: "#061020",
  },
  ghostText: {
    color: "#b9c5ec",
  },
});

export default GameResultOverlay;
