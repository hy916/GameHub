import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const STATS = [
  { label: "游戏次数", value: "128" },
  { label: "最高分", value: "2560" },
  { label: "收藏游戏", value: "5" },
];

const MENU_ITEMS = [
  { icon: "trophy-outline", label: "我的成就", color: "#FFB84D" },
  { icon: "time-outline", label: "游戏记录", color: "#5B9DFF" },
  { icon: "settings-outline", label: "设置", color: "#999" },
  { icon: "information-circle-outline", label: "关于", color: "#5CDB7E" },
];

export default function Profile() {
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.avatarSection}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={40} color="#fff" />
        </View>
        <Text style={styles.nickname}>游戏玩家</Text>
        <Text style={styles.id}>ID: BG20240511</Text>
      </View>

      <View style={styles.statsRow}>
        {STATS.map((item, index) => (
          <View
            key={item.label}
            style={[
              styles.statItem,
              index < STATS.length - 1 && styles.statBorder,
            ]}
          >
            <Text style={styles.statValue}>{item.value}</Text>
            <Text style={styles.statLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.menu}>
        {MENU_ITEMS.map((item) => (
          <View key={item.label} style={styles.menuItem}>
            <View
              style={[styles.menuIcon, { backgroundColor: item.color + "20" }]}
            >
              <Ionicons name={item.icon} size={20} color={item.color} />
            </View>
            <Text style={styles.menuLabel}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color="#ccc" />
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fc",
  },
  avatarSection: {
    alignItems: "center",
    paddingVertical: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#ff4578",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  nickname: {
    fontSize: 20,
    fontWeight: "700",
    color: "#333",
  },
  id: {
    fontSize: 13,
    color: "#aaa",
    marginTop: 4,
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statBorder: {
    borderRightWidth: 1,
    borderRightColor: "#f0f0f0",
  },
  statValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#ff4578",
  },
  statLabel: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  menu: {
    marginTop: 24,
    marginHorizontal: 20,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    color: "#333",
  },
});
