import { BlurView } from "expo-blur";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { motion, radius, shadow } from "../../constants/appleTheme";

/**
 * Centered iOS-style alert dialog. Materializes (scale 0.92 → 1 + opacity)
 * instead of popping, and is interruptible while it settles.
 */
export default function AppleDialog({
  visible,
  onClose,
  children,
  cardStyle,
  dismissOnBackdrop = true,
}) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const scale = useSharedValue(0.92);
  const opacity = useSharedValue(0);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finishClosed = () => setMounted(false);

  const runClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    opacity.set(
      withTiming(0, { duration: 140, easing: Easing.out(Easing.quad) }),
    );
    if (reduced) {
      scale.set(1);
      opacity.set(
        withTiming(0, { duration: 140 }, () => {
          scheduleOnRN(finishClosed);
        }),
      );
    } else {
      scale.set(withTiming(0.96, { duration: 160 }));
      opacity.set(
        withTiming(0, { duration: 160 }, () => {
          scheduleOnRN(finishClosed);
        }),
      );
    }
  };

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      setMounted(true);
    } else if (mounted) {
      runClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!mounted || !visible) return;
    opacity.set(
      withTiming(1, {
        duration: motion.fadeDuration,
        easing: Easing.out(Easing.quad),
      }),
    );
    scale.set(reduced ? 1 : withSpring(1, motion.settleSpring));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, visible]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => onCloseRef.current?.()}
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={dismissOnBackdrop ? () => onCloseRef.current?.() : undefined}
        />
        <Animated.View
          style={[styles.cardShadow, cardAnimatedStyle]}
          pointerEvents="box-none"
        >
          <View style={[styles.card, cardStyle]}>
            <BlurView
              pointerEvents="none"
              tint="systemThickMaterialLight"
              intensity={70}
              experimentalBlurMethod="dimezisBlurView"
              style={StyleSheet.absoluteFill}
            />
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.32)",
  },
  cardShadow: {
    width: "100%",
    maxWidth: 320,
    borderRadius: radius.panel,
    ...shadow.overlay,
  },
  card: {
    width: "100%",
    borderRadius: radius.panel,
    overflow: "hidden",
    backgroundColor: "rgba(245, 245, 247, 0.9)",
  },
});
