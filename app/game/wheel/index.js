import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
  Easing,
  interpolate,
  Extrapolation,
  runOnJS,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SW, height: SH } = Dimensions.get('window');
const WHEEL_SIZE = SW - 64;
const SEGMENTS = [
  { label: '🍎', prize: '苹果', color: '#e53935', weight: 1 },
  { label: '🍋', prize: '柠檬', color: '#fdd835', weight: 2 },
  { label: '🍇', prize: '葡萄', color: '#8e24aa', weight: 1 },
  { label: '🍒', prize: '樱桃', color: '#e91e63', weight: 1 },
  { label: '💎', prize: '钻石', color: '#1e88e5', weight: 1 },
  { label: '7️⃣', prize: '777', color: '#ff9800', weight: 1 },
  { label: '⭐', prize: '星星', color: '#ffc107', weight: 1 },
  { label: '🎁', prize: '礼物', color: '#4caf50', weight: 1 },
];

const TOTAL_WEIGHT = SEGMENTS.reduce((s, seg) => s + seg.weight, 0);

export default function LuckyWheel() {
  const rotation = useSharedValue(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [showOverlay, setShowOverlay] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const isTablet = SW >= 768;
  const scale = Math.min(SW / 390, SH / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = SW >= 768 ? 64 : 48;

  const spin = useCallback(() => {
    if (spinning) return;
    setSpinning(true);
    setResult(null);
    setShowOverlay(false);

    const rand = Math.random() * TOTAL_WEIGHT;
    let cumulative = 0;
    let selectedIdx = 0;
    for (let i = 0; i < SEGMENTS.length; i++) {
      cumulative += SEGMENTS[i].weight;
      if (rand <= cumulative) {
        selectedIdx = i;
        break;
      }
    }

    const segAngle = 360 / SEGMENTS.length;
    const targetAngle = 360 * 5 + (360 - selectedIdx * segAngle - segAngle / 2);
    rotation.value = withTiming(targetAngle, {
      duration: 4000,
      easing: Easing.out(Easing.cubic),
    }, (finished) => {
      if (finished) {
        runOnJS(setSpinning)(false);
        runOnJS(setResult)(SEGMENTS[selectedIdx].prize + ' ' + SEGMENTS[selectedIdx].label);
        runOnJS(setHistory)((h) =>
          [{ prize: SEGMENTS[selectedIdx].prize, emoji: SEGMENTS[selectedIdx].label, id: Date.now() }, ...h].slice(0, 10)
        );
        runOnJS(setShowOverlay)(true);
      }
    });
  }, [spinning, rotation]);

  const wheelStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const segAngle = 360 / SEGMENTS.length;

  const reset = useCallback(() => {
    setResult(null);
    setShowOverlay(false);
    setHistory([]);
    rotation.value = 0;
  }, [rotation]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>幸运转盘</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.wheelWrap}>
        <View style={styles.wheelOuter}>
          <Animated.View style={[styles.wheel, wheelStyle]}>
            {SEGMENTS.map((seg, idx) => {
              const startAngle = idx * segAngle;
              const endAngle = startAngle + segAngle;
              return (
                <View
                  key={idx}
                  style={[
                    styles.segment,
                    {
                      backgroundColor: seg.color,
                      transform: [
                        { rotate: `${startAngle - 90}deg` },
                      ],
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segLabel,
                      {
                        transform: [
                          { rotate: `${segAngle / 2}deg` },
                          { translateX: WHEEL_SIZE * 0.25 },
                        ],
                      },
                    ]}
                  >
                    {seg.label}
                  </Text>
                </View>
              );
            })}
          </Animated.View>
          <View style={styles.pointer}>
            <Text style={styles.pointerText}>▼</Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.spinBtn, { minHeight: MIN_BTN }, spinning && styles.spinBtnDisabled]}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); spin(); }}
        disabled={spinning}
        activeOpacity={0.7}
      >
        <Text style={styles.spinBtnText}>
          {spinning ? '转动中...' : '🎯 开始抽奖'}
        </Text>
      </TouchableOpacity>

      {history.length > 0 && (
        <View style={styles.historyWrap}>
          <Text style={styles.historyTitle}>抽奖记录</Text>
          {history.map((h) => (
            <View key={h.id} style={styles.historyItem}>
              <Text style={styles.historyEmoji}>{h.emoji}</Text>
              <Text style={styles.historyPrize}>{h.prize}</Text>
            </View>
          ))}
        </View>
      )}

      {showOverlay && result && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>恭喜获得</Text>
            <Text style={styles.overlayPrize}>{result}</Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { minHeight: MIN_BTN }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowOverlay(false); setResult(null); }}
            >
              <Text style={styles.overlayBtnText}>再来一次</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: SH * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击转盘按钮开始抽奖，转盘旋转后随机停下。指针所指即为奖品，记录会保存在下方列表中。</Text>
            </ScrollView>
            <TouchableOpacity style={[styles.helpCloseBtn, { minHeight: MIN_BTN }]} onPress={() => setShowHelp(false)}>
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3', alignItems: 'center' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10, width: '100%',
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  wheelWrap: {
    alignItems: 'center', justifyContent: 'center',
    marginTop: 20,
  },
  wheelOuter: {
    width: WHEEL_SIZE + 20,
    height: WHEEL_SIZE + 20,
    borderRadius: (WHEEL_SIZE + 20) / 2,
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  wheel: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    borderRadius: WHEEL_SIZE / 2,
    borderWidth: 4,
    borderColor: '#ffd700',
    overflow: 'hidden',
    position: 'relative',
  },
  segment: {
    position: 'absolute',
    width: WHEEL_SIZE / 2,
    height: WHEEL_SIZE / 2,
    left: 0,
    top: 0,
    transformOrigin: '100% 100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  segLabel: {
    fontSize: 22,
    position: 'absolute',
  },
  pointer: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    zIndex: 10,
  },
  pointerText: {
    fontSize: 30,
    color: '#ffd700',
  },
  spinBtn: {
    marginTop: 30,
    backgroundColor: '#e53935',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  spinBtnDisabled: { backgroundColor: '#ccc' },
  spinBtnText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  historyWrap: {
    flex: 1, width: '100%', paddingHorizontal: 24, marginTop: 16,
  },
  historyTitle: {
    fontSize: 16, fontWeight: '700', color: '#555', marginBottom: 8,
  },
  historyItem: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#e8dcc8',
  },
  historyEmoji: { fontSize: 20 },
  historyPrize: { fontSize: 15, fontWeight: '500', color: '#333' },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayPrize: { fontSize: 22, fontWeight: '700', color: '#e53935', marginBottom: 16 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: SH * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
