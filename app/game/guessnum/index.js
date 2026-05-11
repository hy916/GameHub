import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

function generateSecret() {
  const digits = [];
  const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    digits.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return digits;
}

function calcHint(guess, secret) {
  let a = 0;
  let b = 0;
  for (let i = 0; i < 4; i++) {
    if (guess[i] === secret[i]) {
      a++;
    } else if (secret.includes(guess[i])) {
      b++;
    }
  }
  return { a, b };
}

export default function GuessNumber() {
  const [secret] = useState(generateSecret);
  const [input, setInput] = useState('');
  const [guesses, setGuesses] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const isTablet = width >= 768;
  const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = width >= 768 ? 64 : 48;

  const submitGuess = useCallback(() => {
    if (gameOver) return;
    const trimmed = input.trim();
    if (trimmed.length !== 4) {
      Alert.alert('提示', '请输入4位数字');
      return;
    }
    if (!/^\d{4}$/.test(trimmed)) {
      Alert.alert('提示', '只能输入数字');
      return;
    }
    const guessDigits = trimmed.split('').map(Number);
    const unique = new Set(guessDigits);
    if (unique.size !== 4) {
      Alert.alert('提示', '四位数字不能重复');
      return;
    }

    const { a, b } = calcHint(guessDigits, secret);
    const newGuess = { digits: trimmed, a, b, id: Date.now() };
    const newGuesses = [newGuess, ...guesses];
    setGuesses(newGuesses);
    setInput('');

    if (a === 4) {
      setGameOver(true);
    }
  }, [input, guesses, gameOver, secret]);

  const reset = useCallback(() => {
    const s = generateSecret();
    Object.assign(secret, s);
    setInput('');
    setGuesses([]);
    setGameOver(false);
  }, []);

  const rating = (count) => {
    if (count <= 4) return '🎯 神级';
    if (count <= 7) return '👑 优秀';
    if (count <= 10) return '👍 不错';
    if (count <= 14) return '😐 一般';
    return '💪 加油';
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>猜数字</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.rules}>
        <Text style={styles.rulesTitle}>游戏规则</Text>
        <Text style={styles.rulesText}>
          系统生成4位不重复数字。每轮猜测后：
        </Text>
        <Text style={styles.rulesText}>
          A = 数字正确且位置正确 | B = 数字正确但位置不对
        </Text>
      </View>

      <View style={styles.inputRow}>
        <View style={styles.inputWrap}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={(t) => setInput(t.replace(/[^0-9]/g, '').slice(0, 4))}
            placeholder="输入4位数字"
            placeholderTextColor="#aaa"
            keyboardType="number-pad"
            maxLength={4}
            onSubmitEditing={submitGuess}
            editable={!gameOver}
            autoFocus
          />
          <Text style={styles.inputHint}>4位不重复数字</Text>
        </View>
        <TouchableOpacity
          style={[styles.submitBtn, { minHeight: MIN_BTN }, gameOver && styles.btnDisabled]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); submitGuess(); }}
          disabled={gameOver}
        >
          <Text style={styles.submitText}>猜测</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.guessHeader}>
        <Text style={[styles.headerCol, { flex: 1 }]}>#</Text>
        <Text style={[styles.headerCol, { flex: 2 }]}>猜测</Text>
        <Text style={[styles.headerCol, { flex: 1 }]}>A</Text>
        <Text style={[styles.headerCol, { flex: 1 }]}>B</Text>
        <Text style={[styles.headerCol, { flex: 1 }]}>结果</Text>
      </View>

      <ScrollView style={styles.guessList}>
        {guesses
          .slice()
          .sort((a, b) => a.id - b.id)
          .map((g, idx) => (
            <View key={g.id} style={styles.guessItem}>
              <Text style={[styles.guessCol, { flex: 1 }]}>{idx + 1}</Text>
              <Text style={[styles.guessCol, { flex: 2, fontWeight: '800' }]}>
                {g.digits}
              </Text>
              <Text style={[styles.guessCol, { flex: 1, color: '#43a047' }]}>
                {g.a}
              </Text>
              <Text style={[styles.guessCol, { flex: 1, color: '#e53935' }]}>
                {g.b}
              </Text>
              <Text style={[styles.guessCol, { flex: 1, color: '#ff9800' }]}>
                {g.a}A{g.b}B
              </Text>
            </View>
          ))}
        {guesses.length === 0 && (
          <Text style={styles.empty}>暂无猜测记录</Text>
        )}
      </ScrollView>

      {gameOver && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>恭喜猜中！</Text>
            <Text style={styles.overlaySubtitle}>
              答案：{secret.join('')}
            </Text>
            <Text style={styles.overlayInfo}>
              共 {guesses.length} 次猜测 · {rating(guesses.length)}
            </Text>
            <TouchableOpacity style={[styles.overlayBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); reset(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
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
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>系统生成4位不重复数字。每次猜测后会提示：A表示数字正确且位置正确，B表示数字正确但位置错误。猜中4A即可获胜。</Text>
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
  rules: {
    paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 12,
    marginVertical: 8, borderWidth: 1, borderColor: '#e0d8c8',
  },
  rulesTitle: { fontSize: 14, fontWeight: '700', color: '#555', marginBottom: 4 },
  rulesText: { fontSize: 12, color: '#888', lineHeight: 18 },
  inputRow: {
    flexDirection: 'row', paddingHorizontal: 16, gap: 8, paddingVertical: 8,
  },
  inputWrap: { flex: 1 },
  input: {
    backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 22,
    borderWidth: 1, borderColor: '#e0d8c8',
    textAlign: 'center', letterSpacing: 8, fontWeight: '700',
  },
  inputHint: { fontSize: 11, color: '#aaa', textAlign: 'center', marginTop: 4 },
  submitBtn: {
    backgroundColor: '#42a5f5', borderRadius: 12,
    paddingHorizontal: 24, justifyContent: 'center',
  },
  btnDisabled: { backgroundColor: '#ccc' },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  guessHeader: {
    flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8,
    borderBottomWidth: 2, borderBottomColor: '#e0d8c8', marginHorizontal: 16,
  },
  headerCol: { fontSize: 13, fontWeight: '700', color: '#888', textAlign: 'center' },
  guessList: { flex: 1, paddingHorizontal: 16 },
  guessItem: {
    flexDirection: 'row', paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: '#eee',
  },
  guessCol: { fontSize: 16, fontWeight: '600', color: '#333', textAlign: 'center' },
  empty: {
    textAlign: 'center', color: '#ccc', fontSize: 14, marginTop: 40,
  },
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
  overlaySubtitle: { fontSize: 22, fontWeight: '700', color: '#e53935', marginBottom: 4 },
  overlayInfo: { fontSize: 16, color: '#43a047', fontWeight: '600', marginBottom: 16 },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
