import { Ionicons } from "@expo/vector-icons";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const VS_ICON = require("../../assets/images/nexplay/profile/vs-ring.png");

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
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack}>
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.rightSlot}>
          {onRestart || !rightContent ? (
            <TouchableOpacity
              style={[
                styles.restartBtn,
                (restartDisabled || !onRestart) && styles.restartBtnDisabled,
              ]}
              onPress={onRestart}
              disabled={restartDisabled || !onRestart}
              accessibilityRole="button"
              accessibilityLabel="重新开始"
            >
              <Ionicons name="refresh" size={20} color="#050611" />
            </TouchableOpacity>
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
            <Image source={VS_ICON} style={styles.vsImage} />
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
    backgroundColor: "#050611",
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingLeft: 8,
    paddingRight: 16,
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
    fontSize: 20,
    fontWeight: "bold",
    color: "#fff",
    textAlign: "center",
    marginHorizontal: 8,
  },
  rightSlot: {
    width: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  placeholder: {
    width: 40,
  },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#39e7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  restartBtnDisabled: {
    opacity: 0.45,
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
    paddingTop: 8,
  },
  vsImage: {
    width: 108,
    height: 78,
    resizeMode: "contain",
  },
  vsSubtitle: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
    marginTop: -8,
  },
});
