import { BlurView } from "expo-blur";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { motion, radius, shadow } from "../../constants/appleTheme";

function rubberband(overshoot, dimension, constant = 0.55) {
  "worklet";
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}

// Apple's momentum projection: where would the flick come to rest?
function projectMomentum(initialVelocity, decelerationRate = 0.998) {
  "worklet";
  return (
    ((initialVelocity / 1000) * decelerationRate) / (1 - decelerationRate)
  );
}

/**
 * Edge-anchored iOS bottom sheet.
 * - Rises from the bottom edge, grab handle, top-rounded, home indicator kept clear
 * - Drag 1:1, rubber-bands past the top, hands release velocity to the spring
 * - Enter/exit along the same path; reduced motion cross-fades
 */
export default function AppleSheet({
  visible,
  onClose,
  children,
  sheetStyle,
  bodyStyle,
  dark = false,
  showGrabber = true,
  dismissOnBackdrop = true,
  maxHeightRatio = 0.9,
  blur = true,
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const [sheetHeight, setSheetHeight] = useState(
    Math.min(windowHeight * 0.5, 480),
  );

  const translateY = useSharedValue(windowHeight);
  const backdrop = useSharedValue(0);
  const dragStart = useSharedValue(0);

  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const finishClosed = () => {
    setMounted(false);
  };

  const handleDismissed = () => {
    setMounted(false);
    onCloseRef.current?.();
  };

  const requestClose = () => {
    if (closingRef.current) return;
    onCloseRef.current?.();
  };

  const runClose = (velocity = 0) => {
    if (closingRef.current) return;
    closingRef.current = true;
    const offscreen = Math.max(sheetHeight, windowHeight * 0.5, 320);
    if (reduced) {
      translateY.set(offscreen);
      backdrop.set(
        withTiming(0, { duration: 150 }, () => {
          scheduleOnRN(finishClosed);
        }),
      );
    } else {
      translateY.set(
        withSpring(
          offscreen,
          { ...motion.sheetDismissSpring, velocity },
          () => {
            scheduleOnRN(finishClosed);
          },
        ),
      );
      backdrop.set(withTiming(0, { duration: 200 }));
    }
  };

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      setMounted(true);
    } else if (mounted) {
      runClose(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!mounted || !visible) return;
    if (reduced) {
      translateY.set(0);
      backdrop.set(withTiming(1, { duration: motion.fadeDuration }));
      return;
    }
    backdrop.set(
      withTiming(1, {
        duration: motion.fadeDuration,
        easing: Easing.out(Easing.quad),
      }),
    );
    translateY.set(withSpring(0, motion.sheetSpring));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, visible]);

  const handleLayout = (event) => {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next > 0 && Math.abs(next - sheetHeight) > 1) {
      setSheetHeight(next);
    }
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!reduced)
        .onBegin(() => {
          dragStart.set(translateY.get());
        })
        .onUpdate((event) => {
          const next = dragStart.get() + event.translationY;
          if (next >= 0) {
            translateY.set(next);
          } else {
            translateY.set(-rubberband(-next, 160));
          }
        })
        .onEnd((event) => {
          const y = translateY.get();
          const projected = y + projectMomentum(event.velocityY);
          const shouldClose =
            projected > sheetHeight * 0.4 || event.velocityY > 1200;
          if (shouldClose) {
            closingRef.current = true;
            const offscreen = Math.max(sheetHeight, windowHeight * 0.5, 320);
            translateY.set(
              withSpring(
                offscreen,
                { ...motion.sheetDismissSpring, velocity: event.velocityY },
                () => {
                  scheduleOnRN(handleDismissed);
                },
              ),
            );
            backdrop.set(withTiming(0, { duration: 200 }));
          } else {
            translateY.set(
              withSpring(0, {
                ...motion.sheetDismissSpring,
                velocity: event.velocityY,
              }),
            );
          }
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduced, sheetHeight, windowHeight],
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdrop.get(),
  }));

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={requestClose}
    >
      <View style={styles.root}>
        <Animated.View
          pointerEvents="box-none"
          style={[styles.backdrop, backdropAnimatedStyle]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismissOnBackdrop ? requestClose : undefined}
          />
        </Animated.View>
        <View
          pointerEvents="box-none"
          style={[
            styles.bottomWrap,
            { maxHeight: windowHeight * maxHeightRatio },
          ]}
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[styles.sheetShadow, sheetAnimatedStyle]}
              onLayout={handleLayout}
            >
              <View
                style={[
                  styles.sheet,
                  dark ? styles.sheetDark : styles.sheetLight,
                  { paddingBottom: Math.max(insets.bottom, 16) },
                  sheetStyle,
                ]}
              >
                {blur ? (
                  <BlurView
                    pointerEvents="none"
                    tint={
                      dark ? "systemThickMaterialDark" : "systemThickMaterialLight"
                    }
                    intensity={dark ? 60 : 70}
                    experimentalBlurMethod="dimezisBlurView"
                    style={StyleSheet.absoluteFill}
                  />
                ) : null}
                {showGrabber ? (
                  <View
                    style={[styles.grabber, dark && styles.grabberDark]}
                  />
                ) : null}
                <View style={[styles.body, bodyStyle]}>{children}</View>
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.32)",
  },
  bottomWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
  },
  sheetShadow: {
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    ...shadow.overlay,
  },
  sheet: {
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    paddingHorizontal: 20,
    paddingTop: 8,
    overflow: "hidden",
  },
  sheetLight: {
    backgroundColor: "rgba(245, 245, 247, 0.94)",
  },
  sheetDark: {
    backgroundColor: "rgba(29, 29, 31, 0.94)",
  },
  grabber: {
    alignSelf: "center",
    width: 38,
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(60, 60, 67, 0.3)",
    marginBottom: 14,
  },
  grabberDark: {
    backgroundColor: "rgba(235, 235, 245, 0.3)",
  },
  body: {
    flexShrink: 1,
  },
});
