import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

export function LottieEffectLayer({ status, matchedKind }) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.6);

  useEffect(() => {
    if (!matchedKind && status !== "won") return;

    opacity.value = withTiming(1, { duration: 120 });
    scale.value = withTiming(status === "won" ? 1.35 : 1, { duration: 360 });
    opacity.value = withDelay(560, withTiming(0, { duration: 240 }));
  }, [matchedKind, opacity, scale, status]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!matchedKind && status !== "won") return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.effect, animatedStyle]}>
        <View style={styles.ringOuter}>
          <View style={styles.ringInner}>
            <Text style={styles.effectText}>
              {status === "won" ? "CLEAR" : "MATCH"}
            </Text>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  effect: {
    position: "absolute",
    top: "32%",
    alignSelf: "center",
    width: 168,
    height: 168,
    alignItems: "center",
    justifyContent: "center",
  },
  ringOuter: {
    width: 168,
    height: 168,
    borderRadius: 84,
    borderWidth: 2,
    borderColor: "rgba(151, 71, 255, 0.85)",
    backgroundColor: "rgba(45, 107, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  ringInner: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.9)",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(3, 7, 18, 0.72)",
  },
  effectText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "900",
  },
});
