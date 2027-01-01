import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "../../constants/appleTheme";
import PressableScale from "../ui/PressableScale";

/**
 * In-game top bar — dark translucent material so it sits over dark game canvases
 * (the app's dark band) while keeping the same type scale and accent as the shell.
 */
export default function GameHeader({
  title,
  onBack,
  onRestart,
  restartDisabled = false,
  rightContent,
  auxiliaryContent,
  showVS = false,
  leftPlayer,
  rightPlayer,
  vsSubtitle,
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      <BlurView
        pointerEvents="none"
        tint="systemChromeMaterialDark"
        intensity={80}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.hairline} />
      <View style={styles.topBar}>
        <PressableScale
          style={styles.backBtn}
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="返回"
        >
          <Ionicons name="chevron-back" size={26} color={palette.accentDark} />
        </PressableScale>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.rightSlot}>
          {onRestart || !rightContent ? (
            <PressableScale
              style={[
                styles.restartBtn,
                (restartDisabled || !onRestart) && styles.restartBtnDisabled,
              ]}
              onPress={onRestart}
              disabled={restartDisabled || !onRestart}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="重新开始"
            >
              <Text style={styles.restartText}>重来</Text>
            </PressableScale>
          ) : (
            (rightContent ?? <View style={styles.placeholder} />)
          )}
        </View>
      </View>

      {auxiliaryContent ? (
        <View style={styles.auxiliaryRow}>{auxiliaryContent}</View>
      ) : null}

      {showVS && (
        <View style={styles.matchHeader}>
          {leftPlayer ? (
            leftPlayer
          ) : (
            <View style={styles.playerCardPlaceholder} />
          )}
          <View style={styles.vsStack}>
            <Text style={styles.vsText}>VS</Text>
            {vsSubtitle ? (
              <Text style={styles.vsSubtitle}>{vsSubtitle}</Text>
            ) : null}
          </View>
          {rightPlayer ? (
            rightPlayer
          ) : (
            <View style={styles.playerCardPlaceholder} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: "rgba(29, 29, 31, 0.72)",
    zIndex: 10,
  },
  hairline: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairlineDark,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingLeft: 8,
    paddingRight: 12,
    height: 44,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: palette.onDark,
    textAlign: "center",
    marginHorizontal: 8,
  },
  rightSlot: {
    minWidth: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  placeholder: {
    width: 44,
  },
  restartBtn: {
    height: 36,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  restartBtnDisabled: {
    opacity: 0.35,
  },
  restartText: {
    fontSize: 16,
    fontWeight: "500",
    color: palette.accentDark,
  },
  auxiliaryRow: {
    minHeight: 36,
    paddingHorizontal: 16,
    paddingBottom: 6,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  matchHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  playerCardPlaceholder: {
    width: "34%",
    minWidth: 120,
    height: 88,
  },
  vsStack: {
    width: "25%",
    alignItems: "center",
    paddingTop: 16,
  },
  vsText: {
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "rgba(235, 235, 245, 0.5)",
  },
  vsSubtitle: {
    color: palette.onDark,
    fontSize: 13,
    fontWeight: "500",
    marginTop: 6,
  },
});
