import {
  Image,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";

import { profileArt } from "./constants";
import { getNexplayLayout } from "./responsive";
import styles from "./styles";

function TabBar({ tab, setScreen }) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const tabs = [
    ["home", "大厅", profileArt.nav.home, profileArt.nav.homeActive],
    ["library", "游戏库", profileArt.nav.library, profileArt.nav.libraryActive],
    ["profile", "我的", profileArt.nav.profile, profileArt.nav.profileActive],
  ];
  return (
    <View style={styles.tabBarHost} pointerEvents="box-none">
      <View style={[styles.tabBar, layout.isTablet && styles.tabBarTablet]}>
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
                  style={[styles.tabIconImage, active && styles.tabActiveIcon]}
                />
              </View>
              <Text style={[styles.tabLabel, active && styles.tabActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default TabBar;
