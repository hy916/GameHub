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
  withTiming,
  withSequence,
  withDelay,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SW, height: SH } = Dimensions.get('window');

const SYMBOLS = ['🍒', '🍋', '🍊', '🍇', '💎', '7️⃣'];
const REEL_COUNT = 3;
const SYMBOLS_STRIP = [...SYMBOLS, ...SYMBOLS, ...SYMBOLS];

const PAYOUT = {
  '🍒🍒🍒': 5,
  '🍋🍋🍋': 10,
  '🍊🍊🍊': 15,
  '🍇🍇🍇': 20,
  '💎💎💎': 50,
  '7️⃣7️⃣7️⃣': 100,
};

export default function SlotMachine() {
  const [credits, setCredits] = useState(100);
  const [bet, setBet] = useState(5);
  const [spinning, setSpinning] = useState(false);
  const [reels, setReels] = useState([0, 0, 0]);
  const [message, setMessage] = useState('');
  const [showOverlay, setShowOverlay] = useState(false);
  const [lastWin, setLastWin] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const isTablet = SW >= 768;
  const scale = Math.min(SW / 390, SH / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = SW >= 768 ? 64 : 48;

  const reelPositions = [
    useSharedValue(0),
    useSharedValue(0),
    useSharedValue(0),
  ];

  const spin = useCallback(() => {
    if (spinning) return;
    if (credits < bet) {
      setMessage('余额不足！');
      return;
    }

    setSpinning(true);
    setCredits((c) => c - bet);
    setMessage('');
    setShowOverlay(false);

    const results = [];
    for (let i = 0; i < REEL_COUNT; i++) {
      results[i] = Math.floor(Math.random() * SYMBOLS.length);
    }

    const delayPerReel = 300;
    let allStopped = false;

    setReels(results);

    for (let i = 0; i < REEL_COUNT; i++) {
      const extraSpins = 3 + i * 2;
      const symbolHeight = 80;
      const targetOffset = extraSpins * SYMBOLS_STRIP.length * symbolHeight + results[i] * symbolHeight;

      reelPositions[i].value = withSequence(
        withTiming(targetOffset, {
          duration: 1500 + i * 400,
          easing: Easing.out(Easing.cubic),
        }),
        withTiming(targetOffset, { duration: 0 }, (finished) => {
          if (finished && i === REEL_COUNT - 1 && !allStopped) {
            allStopped = true;
            runOnJS(setSpinning)(false);
            runOnJS(onSpinComplete)(results);
          }
        }),
      );
    }
  }, [spinning, credits, bet]);

  const onSpinComplete = useCallback((results) => {
    const combo = results.map((i) => SYMBOLS[i]).join('');
    const winAmount = PAYOUT[combo] ? PAYOUT[combo] * bet : 0;
    if (winAmount > 0) {
      setCredits((c) => c + winAmount);
      setLastWin(winAmount);
      setShowOverlay(true);
      setMessage(`🎉 中奖！赢得 ${winAmount} 积分`);
    } else {
      setMessage('未中奖，再试试吧！');
      setLastWin(0);
    }
  }, [bet]);

  const Reel = ({ reelIdx, result }) => {
    const animStyle = useAnimatedStyle(() => ({
      transform: [{ translateY: -reelPositions[reelIdx].value }],
    }));

    const renderSymbols = [];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < SYMBOLS_STRIP.length; j++) {
        renderSymbols.push(
          <View key={`${i}-${j}`} style={styles.symbolCell}>
            <Text style={styles.symbolText}>{SYMBOLS_STRIP[j]}</Text>
          </View>
        );
      }
    }

    return (
      <View style={styles.reelWrap}>
        <Animated.View style={[styles.reelStrip, animStyle]}>
          {renderSymbols}
        </Animated.View>
        <View style={styles.reelBorder}>
          <Text style={[styles.symbolText, { lineHeight: 80 }]}>
            {SYMBOLS[result]}
          </Text>
        </View>
      </View>
    );
  };

  const reset = useCallback(() => {
    setCredits(100);
    setBet(5);
    setSpinning(false);
    setMessage('');
    setShowOverlay(false);
    setLastWin(0);
    setReels([0, 0, 0]);
    reelPositions.forEach((r) => { r.value = 0; });
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>老虎机</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.creditsRow}>
        <Text style={styles.creditsText}>💰 {credits}</Text>
      </View>

      <View style={styles.payoutWrap}>
        <Text style={styles.payoutTitle}>赔率表</Text>
        <View style={styles.payoutRow}>
          <Text style={styles.payoutItem}>🍒 x3 → x5</Text>
          <Text style={styles.payoutItem}>🍋 x3 → x10</Text>
          <Text style={styles.payoutItem}>🍊 x3 → x15</Text>
        </View>
        <View style={styles.payoutRow}>
          <Text style={styles.payoutItem}>🍇 x3 → x20</Text>
          <Text style={styles.payoutItem}>💎 x3 → x50</Text>
          <Text style={styles.payoutItem}>7️⃣ x3 → x100</Text>
        </View>
      </View>

      <View style={styles.machine}>
        <View style={styles.machineBody}>
          <View style={styles.reelsRow}>
            {reels.map((r, i) => (
              <Reel key={i} reelIdx={i} result={r} />
            ))}
          </View>
        </View>
      </View>

      <Text style={styles.msg}>{message}</Text>

      <View style={styles.controls}>
        <View style={styles.betRow}>
          <TouchableOpacity
            style={[styles.betBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, bet === 1 && styles.betBtnActive]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (!spinning) setBet(1); }}
          >
            <Text style={styles.betText}>1</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.betBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, bet === 5 && styles.betBtnActive]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (!spinning) setBet(5); }}
          >
            <Text style={styles.betText}>5</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.betBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, bet === 10 && styles.betBtnActive]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (!spinning) setBet(10); }}
          >
            <Text style={styles.betText}>10</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.betBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, bet === 25 && styles.betBtnActive]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); if (!spinning) setBet(25); }}
          >
            <Text style={styles.betText}>25</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.spinBtn, { minHeight: MIN_BTN }, spinning && styles.spinDisabled]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); spin(); }}
          disabled={spinning}
        >
          <Text style={styles.spinBtnText}>
            {spinning ? '转动中...' : `🎰 下注 ${bet}`}
          </Text>
        </TouchableOpacity>
      </View>

      {showOverlay && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>恭喜中奖！</Text>
            <Text style={styles.overlayPrize}>+{lastWin} 积分</Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { minHeight: MIN_BTN }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowOverlay(false); }}
            >
              <Text style={styles.overlayBtnText}>再玩一次</Text>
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
              <Text style={styles.helpText}>选择下注金额，点击转盘按钮开始。三个转盘停止后，三个相同符号即可中奖。不同符号赔率不同，7️⃣7️⃣7️⃣赔率最高。</Text>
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
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  creditsRow: {
    alignItems: 'center', paddingVertical: 4,
  },
  creditsText: { fontSize: 22, fontWeight: '700', color: '#e53935' },
  payoutWrap: {
    paddingHorizontal: 16, paddingVertical: 4, alignItems: 'center',
  },
  payoutTitle: { fontSize: 12, fontWeight: '600', color: '#888', marginBottom: 2 },
  payoutRow: { flexDirection: 'row', gap: 12 },
  payoutItem: { fontSize: 10, color: '#999' },
  machine: {
    alignItems: 'center', paddingVertical: 12,
  },
  machineBody: {
    backgroundColor: '#d4a574',
    borderRadius: 20,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  reelsRow: {
    flexDirection: 'row', gap: 4,
  },
  reelWrap: {
    width: 80, height: 80,
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#8b7355',
  },
  reelStrip: {},
  symbolCell: {
    width: 80, height: 80,
    justifyContent: 'center', alignItems: 'center',
  },
  symbolText: { fontSize: 36 },
  reelBorder: {
    position: 'absolute', top: 0, left: 0,
    width: 76, height: 80, justifyContent: 'center', alignItems: 'center',
    zIndex: 2,
  },
  msg: {
    textAlign: 'center', fontSize: 16, fontWeight: '600', color: '#e53935',
    paddingHorizontal: 16, minHeight: 24,
  },
  controls: {
    paddingHorizontal: 16, paddingTop: 8, alignItems: 'center',
  },
  betRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  betBtn: {
    width: 50, height: 36, borderRadius: 18,
    backgroundColor: '#e8dcc8', justifyContent: 'center', alignItems: 'center',
  },
  betBtnActive: {
    backgroundColor: '#42a5f5',
  },
  betText: { fontSize: 16, fontWeight: '700', color: '#333' },
  spinBtn: {
    backgroundColor: '#e53935',
    paddingHorizontal: 48, paddingVertical: 14,
    borderRadius: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  spinDisabled: { backgroundColor: '#ccc' },
  spinBtnText: { fontSize: 18, fontWeight: '700', color: '#fff' },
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
