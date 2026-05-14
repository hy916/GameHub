import { useEffect, useRef } from 'react';
import { Image, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { BUBBLE_TYPES, GAME_STATE } from './constants';
import { styles } from './styles';

export function Explosion({ x, y, onFinish }) {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    scale.value = withSequence(
      withTiming(2, { duration: 180, easing: Easing.out(Easing.ease) }),
      withTiming(0, { duration: 220 }, () => {
        if (typeof onFinishRef.current === 'function') onFinishRef.current();
      }),
    );
    opacity.value = withTiming(0, { duration: 350 });
  }, [opacity, scale]);

  const ringStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x - 18,
    top: y - 18,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#ff6b9d',
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={ringStyle} />
    </View>
  );
}

export function ScorePopup({ score, x, y, onFinish }) {
  const top = useSharedValue(y);
  const opacity = useSharedValue(1);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    top.value = withTiming(y - 30, { duration: 600, easing: Easing.out(Easing.ease) });
    opacity.value = withTiming(0, { duration: 500 }, () => {
      if (typeof onFinishRef.current === 'function') onFinishRef.current();
    });
  }, [opacity, top, y]);

  const popupStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x - 20,
    top: top.value,
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={popupStyle}>
      <Text style={styles.popupText}>+{score}</Text>
    </Animated.View>
  );
}

export function GameOverlay({ state, score, onRestart, onBack }) {
  const isWin = state === GAME_STATE.WIN;
  const visible = state !== GAME_STATE.PLAYING;
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 400 });
    } else {
      opacity.value = 0;
    }
  }, [opacity, visible]);

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayAnimatedStyle]}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{isWin ? '🎉' : '💥'}</Text>
        <Text style={styles.overlayTitle}>{isWin ? '恭喜过关！' : '游戏结束'}</Text>
        <Text style={styles.overlayScore}>最终得分：{score}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={onRestart}>
          <Text style={styles.overlayBtnText}>重新开始</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={onBack}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

export function AimDots({ dots }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {dots.map((dot, index) => (
        <View
          key={index}
          style={[
            styles.aimDot,
            {
              left: dot.x - dot.size / 2,
              top: dot.y - dot.size / 2,
              width: dot.size,
              height: dot.size,
              borderRadius: dot.size / 2,
              opacity: dot.opacity,
            },
          ]}
        />
      ))}
    </View>
  );
}

export function TrailDots({ dots }) {
  return dots.map((dot) => (
    <View
      key={dot.id}
      style={[
        styles.trailDot,
        {
          left: dot.x - 2,
          top: dot.y - 2,
        },
      ]}
    />
  ));
}

export function BubbleGrid({ grid }) {
  return (
    <View style={styles.grid} pointerEvents="none">
      {grid.map((row, rowIndex) => (
        <View key={rowIndex} style={[styles.row, rowIndex % 2 === 1 && styles.rowOdd]}>
          {row.map((cell, colIndex) => (
            cell.exist ? (
              <Bubble key={colIndex} color={cell.color} style={styles.ball} />
            ) : (
              <View key={colIndex} style={styles.ballPlaceholder} />
            )
          ))}
        </View>
      ))}
    </View>
  );
}

export function ActiveBubble({ color, animatedStyle }) {
  return <Bubble color={color} style={animatedStyle} animated />;
}

export function NextBubble({ color }) {
  return (
    <View style={styles.nextBubble}>
      <Text style={styles.nextLabel}>下一发</Text>
      <Bubble color={color} style={styles.nextBall} />
    </View>
  );
}

export function Cannon() {
  return (
    <View style={styles.cannon} pointerEvents="none">
      <View style={styles.cannonDot} />
      <View style={styles.cannonRing} />
    </View>
  );
}

function Bubble({ color, style, animated = false }) {
  const bubble = BUBBLE_TYPES[color];

  if (bubble.source) {
    const ImageComponent = animated ? Animated.Image : Image;
    return <ImageComponent source={bubble.source} style={style} />;
  }

  const ViewComponent = animated ? Animated.View : View;
  return (
    <ViewComponent style={[style, styles.emojiBubble, { backgroundColor: bubble.color }]}>
      <Text style={styles.emojiBubbleText}>{bubble.emoji}</Text>
    </ViewComponent>
  );
}
