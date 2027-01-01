import * as Haptics from "expo-haptics";
import { Pressable } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { motion } from "../../constants/appleTheme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Instant pointer-down feedback (scale 0.97 in ~120ms, ease-out).
 * Feedback lives on press-in, commit on press-out — never wait for onPress.
 * Pass `haptic="selection" | "light" | "medium"` for meaningful commits.
 */
export default function PressableScale({
  children,
  style,
  onPress,
  onPressIn,
  onPressOut,
  disabled = false,
  activeScale = motion.pressScale,
  haptic,
  hitSlop,
  ...rest
}) {
  const pressed = useSharedValue(0);
  const reduced = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduced ? 1 : 1 - pressed.get() * (1 - activeScale) }],
  }));

  const handlePressIn = (event) => {
    if (!disabled) {
      pressed.set(
        withTiming(1, {
          duration: motion.pressInDuration,
          easing: Easing.out(Easing.quad),
        }),
      );
      if (haptic === "selection") {
        Haptics.selectionAsync().catch(() => {});
      } else if (haptic === "light") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      } else if (haptic === "medium") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
    }
    onPressIn?.(event);
  };

  const handlePressOut = (event) => {
    pressed.set(
      withTiming(0, {
        duration: motion.pressOutDuration,
        easing: Easing.out(Easing.quad),
      }),
    );
    onPressOut?.(event);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
