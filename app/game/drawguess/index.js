import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../../../contexts/OnlineContext';

const { width, height } = Dimensions.get('window');
const CANVAS_W = width;
const CANVAS_H = Math.floor(height * 0.56);
const DOT_R = 2.5;

const COLORS = ['#222','#e53935','#1e88e5','#43a047','#ff9800','#8e24aa','#00bcd4','#795548','#ffffff'];
const WORD_BANK = [
  '苹果','太阳','月亮','星星','房子','大树','花朵','小鱼','小鸟','汽车',
  '飞机','轮船','笑脸','雨伞','西瓜','草莓','大象','兔子','猫咪','小狗',
  '爱心','钟表','书本','铅笔','眼镜','帽子','鞋子','钥匙','蛋糕','冰淇淋',
  '圣诞树','彩虹','火箭','山峰','河流','蝴蝶','恐龙','足球','吉他','灯笼',
];

function shuffle(a) { const r=[...a]; for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];} return r; }

function renderStrokeDots(points, color) {
  return points.flatMap((p, i) => {
    if (i === 0) return [];
    const prev = points[i - 1];
    const dx = p.x - prev.x, dy = p.y - prev.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.5) return [];
    const count = Math.max(1, Math.ceil(dist / (DOT_R * 1.6)));
    return Array.from({ length: count }, (_, j) => {
      const t = j / count;
      return {
        x: prev.x + dx * t - DOT_R,
        y: prev.y + dy * t - DOT_R,
        color,
      };
    });
  });
}

export default function DrawGuessGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const [phase, setPhase] = useState('menu'); // menu | local_draw | local_guess | online_wait | online_playing
  const [role, setRole] = useState(null);
  const [word, setWord] = useState('');
  const [color, setColor] = useState('#222');
  const [guess, setGuess] = useState('');
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [msg, setMsg] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // 画笔数据：ref 持有全量（避免绘制中重渲染），state 用于触发最终渲染
  const strokesRef = useRef([]);
  const [strokesVersion, setStrokesVersion] = useState(0);
  const curStrokeRef = useRef([]);
  const drawingRef = useRef(false);

  const wordsRemaining = useRef(shuffle(WORD_BANK));
  const launchHandledRef = useRef(false);

  const {
    status: onlineStatus, myColor, opponentLeft,
    joinGame, sendMsg, leaveGame,
  } = useOnline();

  // 获取一个词语
  const pickWord = () => {
    if (wordsRemaining.current.length === 0) wordsRemaining.current = shuffle(WORD_BANK);
    return wordsRemaining.current.pop();
  };

  // --- 触摸绘图 ---
  const handleTouchStart = (e) => {
    if (role !== 'draw' || gameOver) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    drawingRef.current = true;
    const { locationX, locationY } = e.nativeEvent;
    curStrokeRef.current = [{ x: locationX, y: locationY }];
  };

  const handleTouchMove = (e) => {
    if (!drawingRef.current || role !== 'draw' || gameOver) return;
    const { locationX, locationY } = e.nativeEvent;
    curStrokeRef.current.push({ x: locationX, y: locationY });

    // 持续更新当前画笔（只触发轻量渲染）
    if (curStrokeRef.current.length % 3 === 0) {
      setStrokesVersion(v => v + 1);
    }
  };

  const handleTouchEnd = () => {
    if (!drawingRef.current || role !== 'draw') return;
    drawingRef.current = false;
    if (curStrokeRef.current.length < 2) { curStrokeRef.current = []; return; }

    const newStroke = {
      id: Date.now(),
      points: [...curStrokeRef.current],
      color,
    };
    strokesRef.current = [...strokesRef.current, newStroke];
    curStrokeRef.current = [];
    setStrokesVersion(v => v + 1);

    // 联机：发送笔画
    if (phase === 'online_playing') {
      sendMsg({ type: 'move', drawStroke: { points: newStroke.points, color: newStroke.color } });
    }
  };

  // 当前绘制中的笔触
  const activeStroke = drawingRef.current && curStrokeRef.current.length >= 2
    ? { points: curStrokeRef.current, color }
    : null;

  const allStrokes = [...strokesRef.current];
  if (activeStroke) allStrokes.push(activeStroke);

  // --- 本地模式 ---
  const startLocalDraw = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
    setRole('draw'); setWord(pickWord()); setGuess(''); setMsg('');
    setPhase('local_draw');
  };

  const submitLocalDrawWord = () => {
    if (!guess.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setWord(guess.trim()); setGuess('');
    setMsg(`词语已设：「${guess.trim()}」，给猜词者看`);
  };

  const submitLocalGuess = () => {
    if (!guess.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (guess.trim() === word) {
      setScore(s => s + 10); setMsg('✅ 猜对了！+10分');
    } else {
      setMsg(`❌ 猜错了，答案是「${word}」`);
    }
    setGuess('');
    setTimeout(nextLocalRound, 1500);
  };

  const nextLocalRound = () => {
    if (round >= 10) { setGameOver(true); return; }
    setRound(r => r + 1);
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
    setGuess(''); setMsg('');
    if (role === 'draw') { setRole('guess'); }
    else { setRole('draw'); setWord(pickWord()); }
  };

  // --- 联机 ---
  const enterOnline = () => {
    if (onlineStatus === 'idle') { alert('请先连接联机服务器'); return; }
    if (onlineStatus === 'playing') { alert('已有对局进行中'); return; }
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
    setGuess(''); setMsg(''); setScore(0); setRound(1); setGameOver(false);
    joinGame('drawguess', {
      onMove: (data) => {
        if (data.drawStroke) {
          strokesRef.current = [...strokesRef.current, { id: Date.now(), points: data.drawStroke.points, color: data.drawStroke.color }];
          setStrokesVersion(v => v + 1);
        } else if (data.guessWord) {
          setMsg(`对手猜：${data.guessWord}`);
          if (data.guessWord === word && role === 'draw') {
            setMsg(`✅ 对手猜对了！「${word}」`); advanceOnline();
          }
        } else if (data.drawClear) {
          strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(v => v + 1);
        } else if (data.setWord) {
          setWord(data.setWord); setMsg(data.setWord ? `对方出题了` : '');
        } else if (data.roundAdvance) {
          advanceOnline();
        }
      },
      onGameStart: () => {
        const imDrawer = myColor === 'black';
        setRole(imDrawer ? 'draw' : 'guess');
        strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
        setPhase('online_playing');
        setScore(0); setRound(1); setGameOver(false); setMsg(''); setGuess('');
        if (imDrawer) {
          const w = pickWord(); setWord(w);
          sendMsg({ type: 'move', setWord: w });
          setMsg(`你要画的词：${w}`);
        }
      },
    });
  };

  useEffect(() => {
    if (launchHandledRef.current) return;
    if (requestedMode === 'local') {
      launchHandledRef.current = true;
      startLocalDraw();
      return;
    }
    if (requestedMode === 'online') {
      launchHandledRef.current = true;
      enterOnline();
    }
  // The launch intent is only consumed once when the game screen opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedMode]);

  const submitOnlineGuess = () => {
    if (!guess.trim() || role !== 'guess') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendMsg({ type: 'move', guessWord: guess.trim() });
    if (guess.trim() === word) { setScore(s => s + 10); setMsg('✅ 猜对了！+10分'); advanceOnline(); }
    else setMsg('❌ 再猜猜');
    setGuess('');
  };

  const advanceOnline = () => {
    if (round >= 10) { setGameOver(true); return; }
    setRound(r => r + 1);
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
    setGuess(''); setMsg('');
    // 交换角色
    const newRole = role === 'draw' ? 'guess' : 'draw';
    setRole(newRole);
    if (newRole === 'draw') {
      const w = pickWord(); setWord(w);
      sendMsg({ type: 'move', drawClear: true, setWord: w, roundAdvance: true });
      setMsg(`你要画的词：${w}`);
    } else {
      sendMsg({ type: 'move', drawClear: true, roundAdvance: true });
    }
  };

  const clearCanvas = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(v => v + 1);
    if (phase === 'online_playing') sendMsg({ type: 'move', drawClear: true });
  };

  const undoStroke = () => {
    if (strokesRef.current.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokesVersion(v => v + 1);
    if (phase === 'online_playing') sendMsg({ type: 'move', drawUndo: true });
  };

  // 对手离开
  useEffect(() => {
    if (phase === 'online_playing' && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); setPhase('menu'); } },
      ]);
    }
  }, [leaveGame, opponentLeft, phase]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    strokesRef.current = []; curStrokeRef.current = []; setStrokesVersion(0);
    setScore(0); setRound(1); setGameOver(false); setGuess(''); setMsg('');
    if (phase === 'local_draw' || phase === 'local_guess') startLocalDraw();
  };

  // --- 渲染笔画（作为平面数组一次性渲染） ---
  const dotElements = useRef([]);
  const prevVersion = useRef(-1);
  if (strokesVersion !== prevVersion.current || activeStroke) {
    prevVersion.current = strokesVersion;
    const dots = [];
    allStrokes.forEach((s, si) => {
      const strokeDots = renderStrokeDots(s.points, s.color);
      strokeDots.forEach((d, di) => {
        dots.push({ ...d, key: `${si}-${di}` });
      });
    });
    dotElements.current = dots;
  }

  // --- 渲染 ---
  if (phase === 'menu') {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => router.back()}><Text style={st.backText}>← 返回</Text></TouchableOpacity>
          <Text style={st.title}>你画我猜</Text><View style={{ width: 50 }} />
        </View>
        <View style={st.center}>
          <Text style={st.logo}>🎨</Text>
          <Text style={st.logoText}>你画我猜</Text>
          <TouchableOpacity style={st.menuBtn} onPress={startLocalDraw}><Text style={st.menuBtnT}>👥 本地双人</Text></TouchableOpacity>
          <TouchableOpacity style={[st.menuBtn,{backgroundColor:'#8B7FCA'}]} onPress={enterOnline}><Text style={st.menuBtnT}>🌐 联机对战</Text></TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'online_playing' && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => { leaveGame(); setPhase('menu'); }}><Text style={st.backText}>← 返回</Text></TouchableOpacity>
          <Text style={st.title}>你画我猜</Text><View style={{ width: 50 }} />
        </View>
        <View style={st.center}><Text style={st.waitText}>正在匹配...</Text></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => {
          if (phase === 'online_playing') {
            Alert.alert('退出对战', '确定要退出当前对局吗？', [
              { text: '取消', style: 'cancel' },
              { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); setPhase('menu'); router.back(); } },
            ]);
            return;
          }
          setPhase('menu');
          router.back();
        }}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>你画我猜</Text>
        <View style={st.topAct}>
          <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.rstBtn} onPress={restart}><Text style={st.rstText}>↻</Text></TouchableOpacity>
        </View>
      </View>

      {/* 状态栏 */}
      <View style={st.info}>
        <Text style={st.infoText}>🏆 {score}</Text>
        <Text style={st.infoText}>📋 {round}/10</Text>
        <Text style={st.roleBadge}>{role === 'draw' ? '🖌 画画' : '🤔 猜词'}</Text>
      </View>

      {word !== '' && role === 'draw' && (
        <View style={st.wordBar}><Text style={st.wordText}>{word}</Text></View>
      )}

      {/* 工具栏 */}
      {role === 'draw' && (
        <View style={st.toolbar}>
          {COLORS.map(c => (
            <TouchableOpacity key={c} style={[st.clrBtn,{
              backgroundColor:c,
              borderWidth: color===c?3:1.5,
              borderColor: color===c?'#42a5f5': c==='#ffffff'?'#ccc':'transparent',
            }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setColor(c); }} />
          ))}
          <View style={{ width: 8 }} />
          <TouchableOpacity style={st.toolBtn} onPress={undoStroke}><Text style={st.toolBtnT}>↩</Text></TouchableOpacity>
          <TouchableOpacity style={st.toolBtn} onPress={clearCanvas}><Text style={st.toolBtnT}>🗑</Text></TouchableOpacity>
        </View>
      )}

      {/* 画布 */}
      <View style={[st.canvas,{width:CANVAS_W,height:CANVAS_H}]}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {dotElements.current.map(d => (
          <View key={d.key} pointerEvents="none" style={{
            position:'absolute', left:d.x, top:d.y,
            width:DOT_R*2, height:DOT_R*2, borderRadius:DOT_R,
            backgroundColor:d.color,
          }} />
        ))}
      </View>

      {/* 底部输入 */}
      <View style={st.bottom}>
        {role === 'draw' && (phase === 'local_draw' || phase === 'local_guess') && (
          <View style={st.guessRow}>
            <TextInput style={st.input} value={guess} onChangeText={setGuess}
              placeholder="输入要画的词语" placeholderTextColor="#aaa" />
            <TouchableOpacity style={st.submitBtn} onPress={submitLocalDrawWord}>
              <Text style={st.submitText}>设词</Text>
            </TouchableOpacity>
          </View>
        )}
        {(role === 'guess' || phase === 'local_guess') && (
          <View style={st.guessRow}>
            <TextInput style={st.input} value={guess} onChangeText={setGuess}
              placeholder="输入你的猜测" placeholderTextColor="#aaa" />
            <TouchableOpacity style={st.submitBtn}
              onPress={phase === 'online_playing' ? submitOnlineGuess : submitLocalGuess}>
              <Text style={st.submitText}>猜！</Text>
            </TouchableOpacity>
          </View>
        )}
        {msg !== '' && <Text style={[st.msg, msg.includes('✅')&&st.ok, msg.includes('❌')&&st.err]}>{msg}</Text>}
      </View>

      {gameOver && (
        <View style={st.overlay}><View style={st.ovCard}>
          <Text style={st.ovEmoji}>🎉</Text><Text style={st.ovTitle}>游戏结束！</Text>
          <Text style={st.ovSub}>得分：{score} / 10轮</Text>
          <TouchableOpacity style={st.ovBtn} onPress={restart}><Text style={st.ovBtnT}>再来一局</Text></TouchableOpacity>
          <TouchableOpacity style={st.ovBack} onPress={() => router.back()}><Text style={st.ovBackT}>返回首页</Text></TouchableOpacity>
        </View></View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.hOverlay}><View style={st.hCard}>
          <ScrollView style={{ maxHeight: height * 0.6 }}>
            <Text style={st.hTitle}>你画我猜 · 玩法介绍</Text>
            <Text style={st.hText}>
              一人画画，一人猜词。共 10 轮，每轮画一个词。{'\n\n'}
              本地双人：画家设词后画，猜词者看图猜。猜对 +10 分。{'\n'}
              联机对战：匹配后自动分配角色，画板实时同步。{'\n\n'}
              工具栏：选颜色 → 在画布上画 → 撤销/清空。
            </Text>
          </ScrollView>
          <TouchableOpacity style={st.hClose} onPress={() => setShowHelp(false)}><Text style={st.hCloseT}>知道了</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: { flexDirection:'row', justifyContent:'space-between', alignItems:'center', paddingHorizontal:16, marginTop:10 },
  backText: { fontSize:16, color:'#42a5f5', fontWeight:'600' },
  title: { fontSize:20, fontWeight:'bold', color:'#333' },
  topAct: { flexDirection:'row', alignItems:'center', gap:8 },
  rstBtn: { width:36, height:36, borderRadius:18, backgroundColor:'#42a5f5', justifyContent:'center', alignItems:'center' },
  rstText: { color:'#fff', fontSize:20, fontWeight:'bold' },
  helpBtn: { width:28, height:28, borderRadius:14, backgroundColor:'#ddd', justifyContent:'center', alignItems:'center' },
  helpBtnText: { fontSize:16, fontWeight:'800', color:'#666' },

  center: { flex:1, justifyContent:'center', alignItems:'center', gap:16 },
  logo: { fontSize:64 },
  logoText: { fontSize:28, fontWeight:'bold', color:'#333' },
  menuBtn: { backgroundColor:'#42a5f5', paddingHorizontal:32, paddingVertical:16, borderRadius:16, minWidth:200, alignItems:'center' },
  menuBtnT: { fontSize:18, fontWeight:'600', color:'#fff' },
  waitText: { fontSize:18, color:'#666', fontWeight:'600' },

  info: { flexDirection:'row', justifyContent:'center', alignItems:'center', gap:12, paddingVertical:4 },
  infoText: { fontSize:14, fontWeight:'600', color:'#555' },
  roleBadge: { fontSize:13, fontWeight:'700', color:'#42a5f5', backgroundColor:'#e3f2fd', paddingHorizontal:8, paddingVertical:2, borderRadius:10 },

  wordBar: { alignItems:'center', paddingVertical:3 },
  wordText: { fontSize:22, fontWeight:'bold', color:'#e53935' },

  toolbar: { flexDirection:'row', justifyContent:'center', alignItems:'center', gap:6, paddingVertical:5 },
  clrBtn: { width:26, height:26, borderRadius:13 },
  toolBtn: { width:32, height:32, borderRadius:16, backgroundColor:'#eee', justifyContent:'center', alignItems:'center' },
  toolBtnT: { fontSize:16 },

  canvas: { backgroundColor:'#fff', borderTopWidth:1, borderBottomWidth:1, borderColor:'#ddd', overflow:'hidden' },

  bottom: { paddingHorizontal:12, paddingVertical:6 },
  guessRow: { flexDirection:'row', gap:8 },
  input: { flex:1, backgroundColor:'#fff', borderRadius:12, paddingHorizontal:14, paddingVertical:10, fontSize:16, borderWidth:1, borderColor:'#e0d8c8' },
  submitBtn: { backgroundColor:'#42a5f5', borderRadius:12, paddingHorizontal:20, justifyContent:'center' },
  submitText: { color:'#fff', fontSize:16, fontWeight:'600' },
  msg: { textAlign:'center', fontSize:15, fontWeight:'600', color:'#555', marginTop:4 },
  ok: { color:'#43a047' },
  err: { color:'#e53935' },

  overlay: { ...StyleSheet.absoluteFill, backgroundColor:'rgba(0,0,0,0.5)', justifyContent:'center', alignItems:'center', zIndex:100 },
  ovCard: { backgroundColor:'#fff', borderRadius:24, padding:36, alignItems:'center', minWidth:260 },
  ovEmoji: { fontSize:48, marginBottom:12 },
  ovTitle: { fontSize:24, fontWeight:'bold', color:'#333', marginBottom:8 },
  ovSub: { fontSize:16, color:'#ff4578', fontWeight:'600', marginBottom:16 },
  ovBtn: { backgroundColor:'#42a5f5', paddingHorizontal:32, paddingVertical:12, borderRadius:24, marginBottom:10 },
  ovBtnT: { color:'#fff', fontSize:16, fontWeight:'600' },
  ovBack: { paddingVertical:8 },
  ovBackT: { color:'#888', fontSize:14 },

  hOverlay: { flex:1, backgroundColor:'rgba(0,0,0,0.5)', justifyContent:'center', alignItems:'center' },
  hCard: { backgroundColor:'#fff', borderRadius:20, padding:24, marginHorizontal:24, maxHeight:height*0.7 },
  hTitle: { fontSize:20, fontWeight:'bold', color:'#333', textAlign:'center', marginBottom:12 },
  hText: { fontSize:15, color:'#555', lineHeight:24 },
  hClose: { marginTop:16, backgroundColor:'#42a5f5', borderRadius:20, paddingVertical:12, alignItems:'center' },
  hCloseT: { color:'#fff', fontSize:16, fontWeight:'600' },
});
