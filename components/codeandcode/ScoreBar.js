import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export function ScoreBar({ score, combo, moves, level }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(1.12, { duration: 90 }),
      withSpring(1)
    );
  }, [scale, score]);

  const animatedScoreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={styles.container}>
      <View>
        <Text style={styles.caption}>分数</Text>
        <Animated.Text style={[styles.score, animatedScoreStyle]}>
          {score}
        </Animated.Text>
      </View>

      <View style={styles.statBox}>
        <Text style={styles.caption}>关卡</Text>
        <Text style={styles.combo}>{level}</Text>
      </View>

      <View style={styles.statBox}>
        <Text style={styles.caption}>步数</Text>
        <Text style={styles.moves}>{moves}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 18,
    marginTop: 8,
    marginBottom: 8,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(7, 13, 37, 0.78)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.2)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  caption: {
    color: "rgba(255,255,255,0.62)",
    fontSize: 12,
    marginBottom: 3,
  },
  score: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "900",
  },
  statBox: {
    minWidth: 58,
    alignItems: "flex-end",
  },
  combo: {
    color: "#FDE68A",
    fontSize: 20,
    fontWeight: "900",
  },
  moves: {
    color: "#7DD3FC",
    fontSize: 20,
    fontWeight: "900",
  },
});
