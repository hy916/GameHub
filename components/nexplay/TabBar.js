import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette } from "../../constants/appleTheme";
import PressableScale from "../ui/PressableScale";
import styles from "./styles";

const TABS = [
  ["home", "大厅", "home", "home-outline"],
  ["library", "游戏库", "grid", "grid-outline"],
  ["profile", "我的", "person", "person-outline"],
];

/**
 * Glass tab bar anchored to the bottom safe area.
 * Grayscale icons, exactly one accent (the current tab). Tab switches are instant.
 */
function TabBar({ tab, setScreen }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.tabBarHost, { paddingBottom: Math.max(insets.bottom, 8) }]}
      pointerEvents="box-none"
    >
      <BlurView
        pointerEvents="none"
        tint="systemChromeMaterialLight"
        intensity={80}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.tabBarHairline} />
      <View style={styles.tabBar}>
        {TABS.map(([key, label, activeIcon, icon]) => {
          const active = tab === key;
          return (
            <PressableScale
              key={key}
              style={styles.tabItem}
              activeScale={0.94}
              onPress={() => setScreen(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
            >
              <Ionicons
                name={active ? activeIcon : icon}
                size={24}
                color={active ? palette.accent : palette.text3}
              />
              <Text style={[styles.tabLabel, active && styles.tabActive]}>
                {label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export default TabBar;
