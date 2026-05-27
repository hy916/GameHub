import { Image, Text, TouchableOpacity, View } from "react-native";

import { uiIcons } from "./constants";
import styles from "./styles";

function TabBar({ tab, setScreen }) {
  const tabs = [
    ["home", "大厅", uiIcons.nav.home, uiIcons.nav.homeActive],
    ["library", "游戏库", uiIcons.nav.library, uiIcons.nav.libraryActive],
    ["profile", "我的", uiIcons.nav.profile, uiIcons.nav.profileActive],
  ];
  return (
    <View style={styles.tabBar}>
      {tabs.map(([key, label, icon, activeIcon]) => {
        const active = tab === key;
        return (
          <TouchableOpacity
            key={key}
            style={styles.tabItem}
            onPress={() => {
              setScreen(key);
            }}
          >
            <View style={styles.tabIconSlot}>
              <Image
                source={active ? activeIcon : icon}
                style={[
                  styles.tabIconImage,
                  active && styles.tabActiveIcon,
                ]}
              />
            </View>
            <Text style={[styles.tabLabel, active && styles.tabActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default TabBar;
