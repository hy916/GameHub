import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import { Background, PressableScale, ScreenNav } from "../components";

const RIPPLE_COUNT = 5;
const DURATION = 3000;
const DELAY_STEP = DURATION / RIPPLE_COUNT;

export default function RadarAnimation({ setScreen }) {
  const animations = useRef(
    Array.from({ length: RIPPLE_COUNT }, () => new Animated.Value(0)),
  ).current;

  const [visibleList, setVisibleList] = useState(
    Array.from({ length: RIPPLE_COUNT }, () => false),
  );
  const [started, setStarted] = useState(false);

  const startedRef = useRef(false);
  const timers = useRef([]);

  const startAnimation = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);

    animations.forEach((anim, index) => {
      const timer = setTimeout(() => {
        setVisibleList((prev) => {
          const next = [...prev];
          next[index] = true;
          return next;
        });

        Animated.loop(
          Animated.timing(anim, {
            toValue: 1,
            duration: DURATION,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
          {
            resetBeforeIteration: true,
          },
        ).start();
      }, index * DELAY_STEP);

      timers.current.push(timer);
    });
  };

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="随机匹配" onBack={() => setScreen?.("home")} />
      <View style={styles.matchBody}>
        <View style={styles.matchRadar}>
          <View style={styles.matchStaticCircle} />

          {animations.map((anim, index) => {
            const scale = anim.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 4],
            });

            const opacity = visibleList[index]
              ? anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.35, 0],
                })
              : 0;

            return (
              <Animated.View
                key={index}
                style={[
                  styles.matchRipple,
                  {
                    opacity,
                    transform: [{ scale }],
                  },
                ]}
              />
            );
          })}

          <PressableScale
            style={styles.matchCenter}
            onPress={startAnimation}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="开始匹配"
          >
            <Ionicons name="people" size={40} color={palette.accent} />
          </PressableScale>
        </View>
        <Text style={styles.matchTitle}>
          {started ? "正在寻找旗鼓相当的对手…" : "准备好了吗？"}
        </Text>
        <Text style={styles.matchSub}>
          {started
            ? "匹配成功后会自动进入对战房间"
            : "点击中间按钮开始随机匹配"}
        </Text>
      </View>
    </Background>
  );
}

const styles = StyleSheet.create({
  matchBody: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 40,
  },
  matchRadar: {
    width: 200,
    height: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  matchStaticCircle: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: "rgba(0, 113, 227, 0.22)",
  },
  matchRipple: {
    position: "absolute",
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: palette.accent,
  },
  matchCenter: {
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.surface,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  matchTitle: {
    marginTop: 44,
    fontSize: 20,
    fontWeight: "600",
    letterSpacing: -0.3,
    color: palette.text,
    textAlign: "center",
  },
  matchSub: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: palette.text2,
    textAlign: "center",
    paddingHorizontal: 20,
  },
});
