import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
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
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

const CHOICES = [
  { key: 'rock', label: '✊', name: '石头', beats: 'scissors' },
  { key: 'scissors', label: '✌️', name: '剪刀', beats: 'paper' },
  { key: 'paper', label: '🖐', name: '布', beats: 'rock' },
];

function getResult(player, ai) {
  if (player.key === ai.key) return 'draw';
  if (player.beats === ai.key) return 'win';
  return 'lose';
}

export default function RockPaperScissors() {
  const [playerChoice, setPlayerChoice] = useState(null);
  const [aiChoice, setAiChoice] = useState(null);
  const [result, setResult] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [score, setScore] = useState({ win: 0, lose: 0, draw: 0 });
  const [history, setHistory] = useState([]);
  const [showHelp, setShowHelp] = useState(false);
  const isTablet = width >= 768;
  const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = width >= 768 ? 64 : 48;

  const playerScale = useSharedValue(1);
  const aiScale = useSharedValue(1);

  const playerAnim = useAnimatedStyle(() => ({
    transform: [{ scale: playerScale.value }],
  }));
  const aiAnim = useAnimatedStyle(() => ({
    transform: [{ scale: aiScale.value }],
  }));

  const play = useCallback(
    (choice) => {
      if (revealing) return;
      setPlayerChoice(choice);
      setRevealing(true);
      setResult(null);

      playerScale.value = withSequence(
        withTiming(1.2, { duration: 150 }),
        withTiming(1, { duration: 150 }),
        withTiming(1.2, { duration: 150 }),
        withTiming(1, { duration: 300 }),
      );

      setTimeout(() => {
        const ai = CHOICES[Math.floor(Math.random() * CHOICES.length)];
        setAiChoice(ai);

        aiScale.value = withSequence(
          withTiming(1.3, { duration: 100 }),
          withTiming(1, { duration: 100 }),
        );

        const r = getResult(choice, ai);
        setResult(r);
        setScore((s) => ({
          win: s.win + (r === 'win' ? 1 : 0),
          lose: s.lose + (r === 'lose' ? 1 : 0),
          draw: s.draw + (r === 'draw' ? 1 : 0),
        }));
        setHistory((h) =>
          [{ player: choice, ai, result: r, id: Date.now() }, ...h].slice(0, 20)
        );
        setRevealing(false);
      }, 800);
    },
    [revealing],
  );

  const reset = useCallback(() => {
    setPlayerChoice(null);
    setAiChoice(null);
    setResult(null);
    setScore({ win: 0, lose: 0, draw: 0 });
    setHistory([]);
    setRevealing(false);
    playerScale.value = 1;
    aiScale.value = 1;
  }, []);

  const resultText = (r) => {
    if (r === 'win') return '你赢了！';
    if (r === 'lose') return '你输了';
    return '平局';
  };

  const resultColor = (r) => {
    if (r === 'win') return '#43a047';
    if (r === 'lose') return '#e53935';
    return '#ff9800';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>剪刀石头布</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scoreRow}>
        <View style={styles.scoreItem}>
          <Text style={[styles.scoreVal, { color: '#43a047' }]}>{score.win}</Text>
          <Text style={styles.scoreLabel}>胜</Text>
        </View>
        <View style={styles.scoreItem}>
          <Text style={[styles.scoreVal, { color: '#ff9800' }]}>{score.draw}</Text>
          <Text style={styles.scoreLabel}>平</Text>
        </View>
        <View style={styles.scoreItem}>
          <Text style={[styles.scoreVal, { color: '#e53935' }]}>{score.lose}</Text>
          <Text style={styles.scoreLabel}>负</Text>
        </View>
      </View>

      <View style={styles.arena}>
        <View style={styles.playerSection}>
          <Text style={styles.playerLabel}>你</Text>
          <Animated.View style={[styles.choiceCircle, playerAnim]}>
            <Text style={styles.choiceEmoji}>
              {playerChoice ? playerChoice.label : '❓'}
            </Text>
          </Animated.View>
          {playerChoice && <Text style={styles.choiceName}>{playerChoice.name}</Text>}
        </View>

        <View style={styles.vsWrap}>
          <Text style={styles.vsText}>VS</Text>
        </View>

        <View style={styles.playerSection}>
          <Text style={styles.playerLabel}>AI</Text>
          <Animated.View style={[styles.choiceCircle, aiAnim]}>
            <Text style={styles.choiceEmoji}>
              {revealing
                ? '🤔'
                : aiChoice
                ? aiChoice.label
                : '❓'}
            </Text>
          </Animated.View>
          {aiChoice && !revealing && <Text style={styles.choiceName}>{aiChoice.name}</Text>}
        </View>
      </View>

      {result && (
        <View style={[styles.resultBox, { borderColor: resultColor(result) }]}>
          <Text style={[styles.resultText, { color: resultColor(result) }]}>
            {resultText(result)}
          </Text>
        </View>
      )}

      <View style={styles.choices}>
        {CHOICES.map((c) => (
          <TouchableOpacity
            key={c.key}
            style={[styles.choiceBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN }, revealing && styles.choiceDisabled]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); play(c); }}
            disabled={revealing}
            activeOpacity={0.7}
          >
            <Text style={styles.choiceBtnEmoji}>{c.label}</Text>
            <Text style={styles.choiceBtnName}>{c.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.historyWrap}>
        <Text style={styles.historyTitle}>历史记录</Text>
        <View style={styles.historyList}>
          {history.slice(0, 10).map((h) => (
            <View key={h.id} style={styles.historyItem}>
              <Text style={styles.historyEmoji}>
                {h.player.label} vs {h.ai.label}
              </Text>
              <Text style={[styles.historyResult, { color: resultColor(h.result) }]}>
                {resultText(h.result)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>选择石头、剪刀或布与AI对战。石头胜剪刀，剪刀胜布，布胜石头。胜平负记录实时显示。</Text>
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
  scoreRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 8,
  },
  scoreItem: { alignItems: 'center' },
  scoreVal: { fontSize: 28, fontWeight: '800' },
  scoreLabel: { fontSize: 13, color: '#888', fontWeight: '600' },
  arena: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 20, gap: 20,
  },
  playerSection: { alignItems: 'center', gap: 8 },
  playerLabel: { fontSize: 16, fontWeight: '700', color: '#333' },
  choiceCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15, shadowRadius: 6, elevation: 4,
    borderWidth: 2, borderColor: '#e0d8c8',
  },
  choiceEmoji: { fontSize: 48 },
  choiceName: { fontSize: 14, fontWeight: '600', color: '#888' },
  vsWrap: { justifyContent: 'center', alignItems: 'center' },
  vsText: { fontSize: 24, fontWeight: '800', color: '#e53935' },
  resultBox: {
    marginHorizontal: 40, borderRadius: 12, borderWidth: 2,
    paddingHorizontal: 20, paddingVertical: 8, alignItems: 'center',
    backgroundColor: '#fff', alignSelf: 'center', marginBottom: 8,
  },
  resultText: { fontSize: 20, fontWeight: '800' },
  choices: {
    flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 16,
  },
  choiceBtn: {
    width: 80, height: 100, borderRadius: 16,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
    borderWidth: 1, borderColor: '#e0d8c8', gap: 4,
  },
  choiceDisabled: { opacity: 0.5 },
  choiceBtnEmoji: { fontSize: 36 },
  choiceBtnName: { fontSize: 12, fontWeight: '600', color: '#888' },
  historyWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 4 },
  historyTitle: { fontSize: 14, fontWeight: '700', color: '#555', marginBottom: 6 },
  historyList: { flex: 1 },
  historyItem: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#e8dcc8',
  },
  historyEmoji: { fontSize: 16 },
  historyResult: { fontSize: 14, fontWeight: '700' },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
