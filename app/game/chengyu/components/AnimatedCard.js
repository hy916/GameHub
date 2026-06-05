import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';

const colors = { gold: '#D4A853', gold2: '#FFD700', red: '#C94043', green: '#2D5F2D' };

export function AnimatedCard({ card, width, height, textSize, onPress, hinted }) {
  const scale = useSharedValue(0.92);
  const opacity = useSharedValue(0);
  const glow = useSharedValue(0);
  const lift = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 220 });
    scale.value = withDelay(card.layer * 30, withSpring(1, { damping: 12, stiffness: 150 }));
  }, [card.layer, opacity, scale]);

  useEffect(() => {
    if (hinted) {
      glow.value = withRepeat(withSequence(withTiming(1, { duration: 360 }), withTiming(0, { duration: 360 })), 4, false);
    } else {
      glow.value = withTiming(0, { duration: 180 });
    }
  }, [glow, hinted]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: -lift.value }, { scale: scale.value }],
  }));

  const innerStyle = useAnimatedStyle(() => ({
    borderColor: hinted ? colors.gold2 : 'rgba(212,168,83,0.65)',
    shadowOpacity: interpolate(glow.value, [0, 1], [0.25, 0.9]),
    shadowRadius: interpolate(glow.value, [0, 1], [6, 18]),
    elevation: hinted ? 12 : 5,
  }));

  return (
    <Animated.View style={[{ position: 'absolute', left: card.x, top: card.y, zIndex: card.layer + (hinted ? 100 : 0), width, height }, cardStyle]}>
      <Pressable
        onPressIn={() => { lift.value = withSpring(4); scale.value = withSpring(1.06); }}
        onPressOut={() => { lift.value = withSpring(0); scale.value = withSpring(1); }}
        onPress={() => onPress(card)}
        style={styles.pressable}
      >
        <Animated.View style={[styles.inner, card.part === 'front' ? styles.front : styles.back, innerStyle]}>
          <Text style={[styles.text, { fontSize: textSize }]}>{card.text}</Text>
          <View style={styles.dot} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

export function AnimatedSlotCard({ item, width, height }) {
  const scale = useSharedValue(0.7);
  const rotate = useSharedValue(-4);
  useEffect(() => {
    scale.value = withSpring(1, { damping: 10, stiffness: 180 });
    rotate.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.quad) });
  }, [item?.uid, rotate, scale]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { rotate: `${rotate.value}deg` }],
  }));
  if (!item) return null;
  return (
    <Animated.View style={[styles.slotCard, item.part === 'front' ? styles.slotFront : styles.slotBack, { width: '100%', height: '100%' }, style]}>
      <Text style={styles.slotText}>{item.text}</Text>
    </Animated.View>
  );
}

export function FloatingScore({ id, text, x = 0, y = 0, onDone }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 950 }, finished => {
      if (finished && onDone) runOnJS(onDone)(id);
    });
  }, [id, onDone, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [{ translateY: -60 * progress.value }, { scale: 1 + progress.value * 0.15 }],
  }));
  return <Animated.Text style={[styles.score, { left: x, top: y }, style]}>{text}</Animated.Text>;
}

const styles = StyleSheet.create({
  pressable: { flex: 1 },
  inner: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0d9b8',
    borderWidth: 2,
    shadowColor: colors.gold2,
    shadowOffset: { width: 0, height: 2 },
  },
  front: { borderLeftWidth: 5, borderLeftColor: 'rgba(201,64,67,0.75)' },
  back: { borderRightWidth: 5, borderRightColor: 'rgba(45,95,45,0.75)' },
  text: { color: '#3d1f00', fontWeight: '900' },
  dot: { position: 'absolute', bottom: 7, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.gold },
  slotCard: { position: 'absolute', borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0d9b8', borderWidth: 2, borderColor: 'rgba(212,168,83,0.65)' },
  slotFront: { borderLeftWidth: 4, borderLeftColor: colors.red },
  slotBack: { borderRightWidth: 4, borderRightColor: colors.green },
  slotText: { color: '#3d1f00', fontSize: 18, fontWeight: '900' },
  score: { position: 'absolute', color: colors.gold2, fontSize: 22, fontWeight: '900', textShadowColor: 'rgba(255,215,0,0.8)', textShadowRadius: 10, zIndex: 9999 },
});
