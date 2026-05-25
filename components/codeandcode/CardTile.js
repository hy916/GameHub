import React, { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { GAME_CONFIG } from "../../constants/codeandcode/config";
import { CODEANDCODE_SVG_ICONS } from "./SvgIcons";

export function CardTile({ tile, zIndex, onPick, onLockedPress }) {
  const scale = useSharedValue(0.82);
  const opacity = useSharedValue(0);
  const rotate = useSharedValue(-4);
  const meta = tile.icon;
  const TileIcon =
    CODEANDCODE_SVG_ICONS[meta.iconIndex] ?? CODEANDCODE_SVG_ICONS[0];

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 160 });
    rotate.value = withSpring(0, { damping: 13, stiffness: 140 });
    scale.value = withSpring(1, { damping: 12, stiffness: 180 });
  }, [opacity, rotate, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: tile.x },
      { translateY: tile.y },
      { scale: scale.value },
      { rotateZ: `${rotate.value}deg` },
    ],
  }));

  const handlePress = () => {
    if (tile.isCover) {
      scale.value = withSequence(
        withTiming(0.94, { duration: 70 }),
        withSpring(1)
      );
      onLockedPress?.();
      return;
    }

    scale.value = withSequence(
      withTiming(1.08, { duration: 70 }),
      withTiming(0.78, { duration: 100 }, () => {
        runOnJS(onPick)(tile);
      })
    );
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrap, animatedStyle, { zIndex }]}
    >
      <Pressable
        onPress={handlePress}
        style={[
          styles.tile,
          { backgroundColor: meta.color, shadowColor: meta.glow },
          tile.isCover && styles.locked,
        ]}
      >
        <View style={[styles.glowLine, { backgroundColor: meta.glow }]} />
        <TileIcon size={28} color="#fff" accent={meta.glow} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    width: GAME_CONFIG.tileSize,
    height: GAME_CONFIG.tileSize,
  },
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.72)",
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
    overflow: "hidden",
  },
  glowLine: {
    position: "absolute",
    top: 0,
    left: 7,
    right: 7,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  locked: {
    opacity: 0.36,
  },
});
