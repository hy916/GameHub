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
const GRID = 16;
const CELL = Math.floor((width - 48) / GRID);

const WORD_BANK = [
  '苹果', '太阳', '月亮', '星星', '房子', '大树', '花朵',
  '小鱼', '小鸟', '汽车', '飞机', '轮船', '笑脸', '雨伞',
  '西瓜', '草莓', '大象', '兔子', '猫咪', '小狗', '爱心',
  '钟表', '书本', '铅笔', '眼镜', '帽子', '鞋子', '钥匙',
  '蛋糕', '冰淇淋', '圣诞树', '彩虹', '火箭', '山峰', '河流',
];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function DrawGuess() {
  const [phase, setPhase] = useState('select'); // select | draw | guess | result
  const [word, setWord] = useState('');
  const [grid, setGrid] = useState(
    Array.from({ length: GRID }, () => Array(GRID).fill('white'))
  );
  const [color, setColor] = useState('#333333');
  const [guess, setGuess] = useState('');
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [message, setMessage] = useState('');
  const [drawer, setDrawer] = useState(true);
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const isTablet = width >= 768;
  const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = width >= 768 ? 64 : 48;

  const isDrawing = useRef(false);
  const wordsRemaining = useRef(shuffle(WORD_BANK));

  const startDraw = useCallback(() => {
    if (wordsRemaining.current.length === 0) {
      wordsRemaining.current = shuffle(WORD_BANK);
    }
    const w = wordsRemaining.current.pop();
    setWord(w);
    setGrid(Array.from({ length: GRID }, () => Array(GRID).fill('white')));
    setPhase('draw');
    setGuess('');
    setMessage('');
    setDrawer(true);
  }, []);

  const startGuess = useCallback(() => {
    setGrid(Array.from({ length: GRID }, () => Array(GRID).fill('white')));
    setPhase('draw');
    setDrawer(false);
    setMessage('请画出要猜的词语');
  }, []);

  const handleCellPress = useCallback(
    (r, c) => {
      if (!drawer) return;
      const newGrid = grid.map((row) => [...row]);
      newGrid[r][c] = newGrid[r][c] === 'white' ? color : 'white';
      setGrid(newGrid);
    },
    [drawer, grid, color],
  );

  const handleTouchMove = useCallback(
    (r, c) => {
      if (!drawer || !isDrawing.current) return;
      const newGrid = grid.map((row) => [...row]);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < GRID && nc >= 0 && nc < GRID) {
            newGrid[nr][nc] = color;
          }
        }
      }
      setGrid(newGrid);
    },
    [drawer, grid, color],
  );

  const submitGuess = useCallback(() => {
    if (drawer && guess.trim()) {
      setWord(guess.trim());
      setGuess('');
      setDrawer(false);
      setMessage('等待对手猜词...');
      Alert.alert('词语已设置', `你要画的词语是「${guess.trim()}」`, [
        { text: '开始猜词', onPress: () => setPhase('guess') },
      ]);
    } else if (!drawer && guess.trim()) {
      if (guess.trim() === word) {
        setScore((s) => s + 10);
        setMessage('✅ 猜对了！+10分');
      } else {
        setMessage(`❌ 猜错了，正确答案是「${word}」`);
      }
      setGuess('');
      setTimeout(() => {
        if (round >= 10) {
          setGameOver(true);
        } else {
          setRound((r) => r + 1);
          setPhase('select');
        }
      }, 1500);
    }
  }, [drawer, guess, word, round]);

  const restart = useCallback(() => {
    wordsRemaining.current = shuffle(WORD_BANK);
    setRound(1);
    setScore(0);
    setGameOver(false);
    setPhase('select');
    setGuess('');
    setMessage('');
    setGrid(Array.from({ length: GRID }, () => Array(GRID).fill('white')));
  }, []);

  const COLORS = ['#333333', '#e53935', '#43a047', '#1e88e5', '#fdd835', '#8e24aa', '#ef6c00', '#000000', '#ffffff'];

  const renderGrid = () => (
    <View style={styles.gridWrap}>
      <View style={styles.grid}>
        {grid.map((row, rIdx) => (
          <View key={rIdx} style={styles.gridRow}>
            {row.map((clr, cIdx) => (
              <TouchableOpacity
                key={cIdx}
                style={[styles.gridCell, { backgroundColor: clr }]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleCellPress(rIdx, cIdx); }}
                onPressIn={() => { isDrawing.current = true; handleTouchMove(rIdx, cIdx); }}
                onPressOut={() => { isDrawing.current = false; }}
                activeOpacity={1}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>你画我猜</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scoreRow}>
        <Text style={styles.scoreText}>得分：{score}</Text>
        <Text style={styles.scoreText}>第 {round}/10 轮</Text>
      </View>

      {phase === 'select' && (
        <View style={styles.centerWrap}>
          <Text style={styles.phaseTitle}>你画我猜</Text>
          <Text style={styles.phaseDesc}>一名玩家画画，其他玩家猜词</Text>
          <TouchableOpacity style={[styles.modeBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startDraw(); }}>
            <Text style={styles.modeBtnText}>🖌 我画你猜</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.modeBtn, { backgroundColor: '#ef6c00', minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGuess(); }}>
            <Text style={styles.modeBtnText}>🤔 猜词模式</Text>
          </TouchableOpacity>
        </View>
      )}

      {phase === 'draw' && (
        <View style={styles.flex}>
          <View style={styles.wordBar}>
            {drawer ? (
              <Text style={styles.wordText}>词语：{word}</Text>
            ) : (
              <Text style={styles.wordHint}>请让同行玩家画出词后说出答案</Text>
            )}
          </View>
          <View style={styles.colorRow}>
            {COLORS.map((c) => (
              <TouchableOpacity
                key={c}
                style={[
                  styles.colorBtn,
                  { backgroundColor: c, borderWidth: color === c ? 3 : 1, borderColor: color === c ? '#42a5f5' : '#ccc' },
                ]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setColor(c); }}
              />
            ))}
          </View>
          {renderGrid()}
          <View style={styles.guessRow}>
            <TextInput
              style={styles.input}
              value={guess}
              onChangeText={setGuess}
              placeholder={drawer ? '输入要画的词语' : '输入你的猜测'}
              placeholderTextColor="#aaa"
            />
            <TouchableOpacity style={[styles.submitBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); submitGuess(); }}>
              <Text style={styles.submitText}>提交</Text>
            </TouchableOpacity>
          </View>
          {message ? (
            <Text style={[styles.message, message.includes('✅') && styles.correctText]}>
              {message}
            </Text>
          ) : null}
        </View>
      )}

      {phase === 'guess' && (
        <View style={styles.flex}>
          <View style={styles.wordBar}>
            <Text style={styles.wordHint}>请看下方图画，输入你的猜测</Text>
          </View>
          {renderGrid()}
          <View style={styles.guessRow}>
            <TextInput
              style={styles.input}
              value={guess}
              onChangeText={setGuess}
              placeholder="输入你的猜测"
              placeholderTextColor="#aaa"
            />
            <TouchableOpacity style={[styles.submitBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); submitGuess(); }}>
              <Text style={styles.submitText}>猜！</Text>
            </TouchableOpacity>
          </View>
          {message ? (
            <Text style={[styles.message, message.includes('✅') && styles.correctText]}>
              {message}
            </Text>
          ) : null}
        </View>
      )}

      {gameOver && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>游戏结束！</Text>
            <Text style={styles.overlaySubtitle}>总得分：{score}</Text>
            <TouchableOpacity style={[styles.overlayBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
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
              <Text style={styles.helpText}>选择模式后，画画者根据提示词语在格子上作画，猜词者看图猜词。猜对得分，共10轮。</Text>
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
    flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8,
  },
  scoreText: { fontSize: 16, fontWeight: '600', color: '#555' },
  centerWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20 },
  phaseTitle: { fontSize: 28, fontWeight: 'bold', color: '#333' },
  phaseDesc: { fontSize: 15, color: '#888' },
  modeBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 16,
    borderRadius: 16, minWidth: 200, alignItems: 'center',
  },
  modeBtnText: { fontSize: 18, fontWeight: '600', color: '#fff' },
  flex: { flex: 1 },
  wordBar: {
    alignItems: 'center', paddingVertical: 8,
  },
  wordText: { fontSize: 20, fontWeight: 'bold', color: '#e53935' },
  wordHint: { fontSize: 14, color: '#888' },
  colorRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 6,
  },
  colorBtn: {
    width: 28, height: 28, borderRadius: 14,
  },
  gridWrap: { alignItems: 'center', paddingTop: 4 },
  grid: { borderWidth: 1, borderColor: '#ccc' },
  gridRow: { flexDirection: 'row' },
  gridCell: {
    width: CELL, height: CELL,
    borderWidth: 0.5, borderColor: '#eee',
  },
  guessRow: {
    flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 12, gap: 8,
  },
  input: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 16,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  submitBtn: {
    backgroundColor: '#42a5f5', borderRadius: 12,
    paddingHorizontal: 20, justifyContent: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  message: { textAlign: 'center', fontSize: 16, fontWeight: '600', color: '#e53935' },
  correctText: { color: '#43a047' },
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
  overlaySubtitle: { fontSize: 16, color: '#ff4578', fontWeight: '600', marginBottom: 12 },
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
