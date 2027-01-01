import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Background } from "../components";

const RIPPLE_COUNT = 5;
const DURATION = 3000;
const DELAY_STEP = DURATION / RIPPLE_COUNT;

export default function RadarAnimation() {
  const animations = useRef(
    Array.from({ length: RIPPLE_COUNT }, () => new Animated.Value(0)),
  ).current;

  const [visibleList, setVisibleList] = useState(
    Array.from({ length: RIPPLE_COUNT }, () => false),
  );

  const started = useRef(false);
  const timers = useRef([]);

  const startAnimation = () => {
    if (started.current) return;
    started.current = true;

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
    <Background>
      <View style={styles.body}>
        <View style={styles.main}>
          <View style={styles.staticCircle} />

          {animations.map((anim, index) => {
            const scale = anim.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 4],
            });

            const opacity = visibleList[index]
              ? anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.4, 0],
                })
              : 0;

            return (
              <Animated.View
                key={index}
                style={[
                  styles.circle,
                  {
                    opacity,
                    transform: [{ scale }],
                  },
                ]}
              />
            );
          })}

          <Pressable style={styles.center} onPress={startAnimation}>
            <Image
              source={require("../../../../assets/images/web/match.png")}
              style={styles.image}
              resizeMode="contain"
            />
          </Pressable>
        </View>
      </View>
    </Background>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  main: {
    width: 200,
    height: 200,
    position: "relative",
  },

  staticCircle: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
    borderColor: "#ccc",
    opacity: 0.4,
  },

  circle: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
    borderColor: "#ccc",
  },

  center: {
    position: "absolute",
    top: -6,
    left: -50,
    width: 230,
    height: 230,
  },

  image: {
    width: 300,
    height: 216,
  },
});
