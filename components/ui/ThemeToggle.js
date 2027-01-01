import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { palette } from "../../constants/appleTheme";
import {
  UI_THEME_CLASSIC,
  UI_THEME_MINIMAL,
  useUiTheme,
} from "../../contexts/UiThemeContext";
import PressableScale from "./PressableScale";

const OPTIONS = [
  { key: UI_THEME_CLASSIC, label: "游戏风", icon: "game-controller" },
  { key: UI_THEME_MINIMAL, label: "极简风", icon: "sparkles" },
];

/**
 * Two-way skin switch ("游戏风" neon UI vs "极简风" Apple UI).
 * Styled for whichever theme is currently active so it sits naturally on both.
 */
export default function ThemeToggle({ style }) {
  const { theme, setTheme } = useUiTheme();
  const classic = theme === UI_THEME_CLASSIC;

  return (
    <View
      style={[
        styles.wrap,
        classic ? styles.wrapClassic : styles.wrapMinimal,
        style,
      ]}
      accessibilityRole="tablist"
    >
      {OPTIONS.map((option) => {
        const active = theme === option.key;
        return (
          <PressableScale
            key={option.key}
            activeScale={0.96}
            haptic="selection"
            onPress={() => {
              if (!active) setTheme(option.key);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.item,
              classic ? styles.itemClassic : styles.itemMinimal,
              active &&
                (classic ? styles.itemClassicActive : styles.itemMinimalActive),
            ]}
          >
            <Ionicons
              name={option.icon}
              size={14}
              color={
                classic
                  ? active
                    ? "#39e7ff"
                    : "#8d98b8"
                  : active
                    ? palette.accent
                    : palette.text2
              }
            />
            <Text
              style={[
                styles.label,
                classic
                  ? active
                    ? styles.labelClassicActive
                    : styles.labelClassic
                  : active
                    ? styles.labelMinimalActive
                    : styles.labelMinimal,
              ]}
            >
              {option.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
  },
  wrapClassic: {
    padding: 3,
    borderRadius: 14,
    backgroundColor: "rgba(8, 13, 31, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.26)",
  },
  wrapMinimal: {
    padding: 2,
    borderRadius: 10,
    backgroundColor: "rgba(118, 118, 128, 0.12)",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 9,
  },
  itemClassic: {
    borderWidth: 1,
    borderColor: "transparent",
  },
  itemClassicActive: {
    backgroundColor: "rgba(57, 231, 255, 0.16)",
    borderColor: "rgba(57, 231, 255, 0.55)",
  },
  itemMinimal: {},
  itemMinimalActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  label: {
    fontSize: 13,
  },
  labelClassic: {
    color: "#8d98b8",
    fontWeight: "700",
  },
  labelClassicActive: {
    color: "#39e7ff",
    fontWeight: "800",
  },
  labelMinimal: {
    color: palette.text2,
    fontWeight: "500",
  },
  labelMinimalActive: {
    color: palette.text,
    fontWeight: "600",
  },
});
