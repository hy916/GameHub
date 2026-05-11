import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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

const IDIOM_DICT = [
  '一心一意', '两全其美', '三心二意', '四面八方', '五光十色', '心想事成', '龙马精神', '马到成功', '画龙点睛', '守株待兔',
  '一马当先', '千军万马', '马不停蹄', '快马加鞭', '一鸣惊人', '人山人海', '海阔天空', '空前绝后', '后来居上', '上行下效',
  '叶公好龙', '龙飞凤舞', '龙腾虎跃', '虎头蛇尾', '虎背熊腰', '狐假虎威', '画蛇添足', '足智多谋', '谋事在人', '人尽其才',
  '才华横溢', '光彩夺目', '目不转睛', '惊天动地', '地大物博', '博大精深', '深入浅出', '出类拔萃', '万紫千红', '红红火火',
  '火冒三丈', '三言两语', '语重心长', '长话短说', '说三道四', '四通八达', '达官贵人', '人云亦云', '云开雾散', '三生有幸',
  '幸灾乐祸', '祸不单行', '行尸走肉', '弱不禁风', '风和日丽', '千变万化', '千丝万缕', '万无一失', '失而复得', '得心应手',
  '手忙脚乱', '七上八下', '五花八门', '门当户对', '对牛弹琴', '山清水秀', '秀色可餐', '惊天动地', '天翻地覆', '覆水难收',
  '收放自如', '如鱼得水', '水落石出', '出生入死', '死里逃生', '生龙活虎', '虎虎生威', '威风凛凛', '凛然正气', '气吞山河',
  '河清海晏', '奄奄一息', '息息相关', '关门大吉', '吉祥如意', '意味深长', '长风破浪', '浪子回头', '头头是道', '道听途说',
  '说一不二', '二话不说', '说长道短', '短兵相接', '接二连三', '三番五次', '五颜六色', '色香味全', '全力以赴', '赴汤蹈火',
];

const TURN_TIME = 30;

export default function IdiomChain() {
  const [chain, setChain] = useState([]);
  const [input, setInput] = useState('');
  const [score, setScore] = useState(0);
  const [timer, setTimer] = useState(TURN_TIME);
  const [gameOver, setGameOver] = useState(false);
  const [hint, setHint] = useState('');
  const [message, setMessage] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const timerRef = useRef(null);
  const isTablet = width >= 768;
  const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = width >= 768 ? 64 : 48;
  const chainRef = useRef(chain);
  chainRef.current = chain;

  useEffect(() => {
    startGame();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    let first = IDIOM_DICT[Math.floor(Math.random() * IDIOM_DICT.length)];
    while (first.length !== 4) {
      first = IDIOM_DICT[Math.floor(Math.random() * IDIOM_DICT.length)];
    }
    setChain([first]);
    setScore(0);
    setInput('');
    setTimer(TURN_TIME);
    setGameOver(false);
    setHint('');
    setMessage('');
    startTimer();
  }, []);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          setGameOver(true);
          clearInterval(timerRef.current);
          timerRef.current = null;
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  }, []);

  const findHint = useCallback(() => {
    const last = chainRef.current[chainRef.current.length - 1];
    if (!last) return;
    const lastChar = last[last.length - 1];
    const matches = IDIOM_DICT.filter(
      (idiom) => idiom[0] === lastChar && !chainRef.current.includes(idiom)
    );
    if (matches.length > 0) {
      setHint('提示：' + matches[Math.floor(Math.random() * matches.length)]);
    } else {
      setHint('找不到可接的成语了！');
    }
  }, []);

  const submitIdiom = useCallback(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      setMessage('请输入成语');
      return;
    }
    if (trimmed.length !== 4) {
      setMessage('成语必须是四个字');
      return;
    }
    if (!IDIOM_DICT.includes(trimmed)) {
      setMessage('「' + trimmed + '」不在词库中');
      return;
    }
    if (chain.includes(trimmed)) {
      setMessage('成语不能重复使用');
      return;
    }
    const last = chain[chain.length - 1];
    const lastChar = last[last.length - 1];
    if (trimmed[0] !== lastChar) {
      setMessage('必须以「' + lastChar + '」开头');
      return;
    }
    setChain((c) => [...c, trimmed]);
    setInput('');
    setScore((s) => s + 10);
    setTimer(TURN_TIME);
    setMessage('✅ 接上了！+10分');
    setHint('');
  }, [input, chain]);

  const handleKeyPress = useCallback(
    (e) => {
      if (e.nativeEvent.key === 'Enter') {
        submitIdiom();
      }
    },
    [submitIdiom],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>成语接龙</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.scoreRow}>
        <Text style={styles.scoreText}>得分：{score}</Text>
        <Text style={[styles.timerText, timer <= 10 && styles.timerWarn]}>
          剩余：{timer}s
        </Text>
        <Text style={styles.countText}>{chain.length} 个</Text>
      </View>

      <View style={styles.chainWrap}>
        <View style={styles.chainList}>
          {chain.map((idiom, idx) => (
            <View key={idx} style={styles.chainItem}>
              <Text style={styles.chainIdx}>{idx + 1}</Text>
              <View style={styles.idiomBox}>
                {idiom.split('').map((char, ci) => (
                  <Text
                    key={ci}
                    style={[
                      styles.idiomChar,
                      idx === chain.length - 1 && ci === idiom.length - 1 && styles.lastChar,
                    ]}
                  >
                    {char}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>

      {chain.length > 0 && (
        <View style={styles.lastInfo}>
          <Text style={styles.lastLabel}>下一个需以 「{chain[chain.length - 1][chain[chain.length - 1].length - 1]}」 开头</Text>
        </View>
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="输入成语..."
          placeholderTextColor="#aaa"
          maxLength={8}
          autoCorrect={false}
          onSubmitEditing={submitIdiom}
        />
        <TouchableOpacity style={[styles.submitBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); submitIdiom(); }}>
          <Text style={styles.submitText}>确定</Text>
        </TouchableOpacity>
      </View>

      {message ? (
        <Text style={[styles.msg, message.includes('✅') && styles.msgOk]}>
          {message}
        </Text>
      ) : null}

      {hint ? (
        <View style={styles.hintBox}>
          <Text style={styles.hintText}>{hint}</Text>
        </View>
      ) : null}

      <TouchableOpacity style={[styles.hintBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); findHint(); }}>
        <Text style={styles.hintBtnText}>💡 提示</Text>
      </TouchableOpacity>

      {gameOver && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>⏰</Text>
            <Text style={styles.overlayTitle}>时间到！</Text>
            <Text style={styles.overlaySubtitle}>
              接龙了 {chain.length} 个成语，得分 {score}
            </Text>
            <TouchableOpacity style={[styles.overlayBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}>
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
              <Text style={styles.helpText}>根据上一个成语的最后一个字，接一个以该字开头的成语。四字成语，不可重复，限时30秒。接上得分，超时结束。</Text>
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
    flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10,
  },
  scoreText: { fontSize: 16, fontWeight: '600', color: '#43a047' },
  timerText: { fontSize: 16, fontWeight: '600', color: '#555' },
  timerWarn: { color: '#e53935' },
  countText: { fontSize: 16, fontWeight: '600', color: '#555' },
  chainWrap: { flex: 1, paddingHorizontal: 16 },
  chainList: { flex: 1 },
  chainItem: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8,
  },
  chainIdx: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#e8dcc8', textAlign: 'center', lineHeight: 28,
    fontSize: 12, fontWeight: '700', color: '#666',
  },
  idiomBox: {
    flexDirection: 'row', gap: 4,
    backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  idiomChar: { fontSize: 18, fontWeight: '600', color: '#333' },
  lastChar: { color: '#e53935', fontWeight: '800' },
  lastInfo: {
    alignItems: 'center', paddingVertical: 12,
  },
  lastLabel: { fontSize: 16, fontWeight: '600', color: '#42a5f5' },
  inputRow: {
    flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 8,
  },
  input: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 18,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  submitBtn: {
    backgroundColor: '#42a5f5', borderRadius: 12,
    paddingHorizontal: 24, justifyContent: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  msg: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: '#e53935', marginBottom: 4 },
  msgOk: { color: '#43a047' },
  hintBox: {
    marginHorizontal: 16, backgroundColor: '#fff3cd', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 10, marginBottom: 8,
    borderWidth: 1, borderColor: '#ffc107',
  },
  hintText: { fontSize: 16, fontWeight: '600', color: '#856404', textAlign: 'center' },
  hintBtn: {
    alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 8,
    borderRadius: 20, backgroundColor: '#e8dcc8', marginBottom: 12,
  },
  hintBtnText: { fontSize: 14, fontWeight: '600', color: '#555' },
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
