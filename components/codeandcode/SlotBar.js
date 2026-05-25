import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { GAME_CONFIG } from "../../constants/codeandcode/config";
import { CODEANDCODE_SVG_ICONS } from "./SvgIcons";

export function SlotBar({ slot }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(1.035, { duration: 80 }),
      withSpring(1)
    );
  }, [scale, slot.length]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.container, animatedStyle]}>
      {Array.from({ length: GAME_CONFIG.slotCapacity }).map((_, index) => {
        const item = slot[index];
        const meta = item?.icon ?? null;
        const SlotIcon = meta
          ? CODEANDCODE_SVG_ICONS[meta.iconIndex] ?? CODEANDCODE_SVG_ICONS[0]
          : null;

        return (
          <View
            key={index}
            style={[
              styles.cell,
              item && {
                backgroundColor: meta.color,
                borderColor: meta.glow,
                shadowColor: meta.glow,
              },
            ]}
          >
            {SlotIcon && <SlotIcon size={25} color="#fff" accent={meta.glow} />}
          </View>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 66,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginHorizontal: 14,
    paddingHorizontal: 8,
    borderRadius: 18,
    backgroundColor: "rgba(7, 13, 37, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.22)",
  },
  cell: {
    width: 38,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
});
