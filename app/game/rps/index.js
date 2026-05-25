import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Alert,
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
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../../../contexts/OnlineContext';

const { width, height } = Dimensions.get('window');

const CHOICES = [
  { key: 'rock', label: '✊', name: '石头', beats: 'scissors' },
  { key: 'scissors', label: '✌️', name: '剪刀', beats: 'paper' },
  { key: 'paper', label: '🖐', name: '布', beats: 'rock' },
];

const MODE = { SELECT: 'select', LOCAL: 'local', ONLINE: 'online' };

function getResult(player, opponent) {
  if (player.key === opponent.key) return 'draw';
  if (player.beats === opponent.key) return 'win';
  return 'lose';
}

function ModeSelect({ onSelect, onlineStatus }) {
  return (
    <ScrollView
      style={st.modeContainer}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <Text style={st.modeTitle}>选择模式</Text>

      <TouchableOpacity
        style={[st.modeCard, { backgroundColor: '#FFF8ED' }]}
        onPress={() => onSelect(MODE.LOCAL)}
        activeOpacity={0.7}
      >
        <Text style={st.modeEmoji}>🤖</Text>
        <View>
          <Text style={st.modeName}>人机对战</Text>
          <Text style={st.modeDesc}>与 AI 机器人对决</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[st.modeCard, { backgroundColor: '#F3F0FF' }]}
        onPress={() => {
          if (onlineStatus === 'idle') {
            alert('请先在游戏列表右上角连接联机服务器');
            return;
          }
          onSelect(MODE.ONLINE);
        }}
        activeOpacity={0.7}
      >
        <Text style={st.modeEmoji}>🌐</Text>
        <View>
          <Text style={st.modeName}>联机对战</Text>
          <Text style={st.modeDesc}>在线匹配其他玩家</Text>
        </View>
      </TouchableOpacity>

      <View style={st.lanGuide}>
        <Text style={st.lanGuideTitle}>📡 如何联机？</Text>
        <Text style={st.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{'\n'}
          2. 电脑启动服务器：cd server && node server.js{'\n'}
          3. 游戏列表右上角「联机」按钮配置服务器 IP{'\n'}
          4. 两台手机都连接后，进入游戏选「联机对战」{'\n'}
          5. 自动匹配对手！
        </Text>
      </View>
    </ScrollView>
  );
}

function OnlineWaiting({ onCancel }) {
  return (
    <View style={st.waitingContainer}>
      <ActivityIndicator size="large" color="#42a5f5" />
      <Text style={st.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={st.cancelBtn} onPress={onCancel}>
        <Text style={st.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
}

function Overlay({ title, subtitle, onRestart, onRestartLabel, onBack }) {
  return (
    <View style={st.overlay}>
      <View style={st.overlayCard}>
        <Text style={st.overlayEmoji}>
          {title.includes('赢') ? '🎉' : title.includes('平局') ? '🤝' : '💥'}
        </Text>
        <Text style={st.overlayTitle}>{title}</Text>
        {subtitle ? <Text style={st.overlaySubtitle}>{subtitle}</Text> : null}
        {onRestart ? (
          <TouchableOpacity style={st.overlayBtn} onPress={onRestart}>
            <Text style={st.overlayBtnText}>{onRestartLabel || '再来一局'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={st.overlayBackBtn} onPress={onBack}>
          <Text style={st.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function RockPaperScissors() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === 'ai'
      ? MODE.LOCAL
      : MODE.SELECT;
  const [gameMode, setGameMode] = useState(initialMode);
  const [playerChoice, setPlayerChoice] = useState(null);
  const [opponentChoice, setOpponentChoice] = useState(null);
  const [result, setResult] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [score, setScore] = useState({ win: 0, lose: 0, draw: 0 });
  const [history, setHistory] = useState([]);
  const [showHelp, setShowHelp] = useState(false);

  const {
    status: onlineStatus,
    opponentLeft,
    restartOffered: opponentRestart,
    restartSent,
    joinGame,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useOnline();

  const MIN_BTN = width >= 768 ? 64 : 48;

  const playerScale = useSharedValue(1);
  const opponentScale = useSharedValue(1);

  const playerAnim = useAnimatedStyle(() => ({
    transform: [{ scale: playerScale.value }],
  }));
  const opponentAnim = useAnimatedStyle(() => ({
    transform: [{ scale: opponentScale.value }],
  }));

  const gameModeRef = useRef(gameMode);
  const launchHandledRef = useRef(false);
  gameModeRef.current = gameMode;
  const playerChoiceRef = useRef(playerChoice);
  playerChoiceRef.current = playerChoice;
  const opponentChoiceRef = useRef(opponentChoice);
  opponentChoiceRef.current = opponentChoice;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const myChoiceRef = useRef(null);

  const resetRound = useCallback(() => {
    setPlayerChoice(null);
    setOpponentChoice(null);
    setResult(null);
    setRevealing(false);
    myChoiceRef.current = null;
    playerScale.value = 1;
    opponentScale.value = 1;
  }, [playerScale, opponentScale]);

  const resetAll = useCallback(() => {
    resetRound();
    setScore({ win: 0, lose: 0, draw: 0 });
    setHistory([]);
  }, [resetRound]);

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

  // Determine the result once both choices are known
  const resolveRound = useCallback((myChoice, oppChoice) => {
    const opp = CHOICES.find(c => c.key === oppChoice);
    const r = getResult(myChoice, opp);
    setResult(r);
    setScore((s) => ({
      win: s.win + (r === 'win' ? 1 : 0),
      lose: s.lose + (r === 'lose' ? 1 : 0),
      draw: s.draw + (r === 'draw' ? 1 : 0),
    }));
    setHistory((h) =>
      [{ player: myChoice, ai: opp, result: r, id: Date.now() }, ...h].slice(0, 20)
    );
    setRevealing(false);
  }, []);

  const play = useCallback(
    (choice) => {
      if (revealing || result) return;
      setPlayerChoice(choice);
      setRevealing(true);

      playerScale.value = withSequence(
        withTiming(1.2, { duration: 150 }),
        withTiming(1, { duration: 150 }),
        withTiming(1.2, { duration: 150 }),
        withTiming(1, { duration: 300 }),
      );

      if (gameModeRef.current === MODE.LOCAL) {
        // AI mode
        setTimeout(() => {
          const ai = CHOICES[Math.floor(Math.random() * CHOICES.length)];
          setOpponentChoice(ai);

          opponentScale.value = withSequence(
            withTiming(1.3, { duration: 100 }),
            withTiming(1, { duration: 100 }),
          );

          resolveRound(choice, ai.key);
        }, 800);
      } else if (gameModeRef.current === MODE.ONLINE) {
        // Online mode: send choice to opponent
        myChoiceRef.current = choice;
        sendMsg({ type: 'move', choice: choice.key });

        // If opponent already chose, resolve immediately
        if (opponentChoiceRef.current) {
          const opp = CHOICES.find(c => c.key === opponentChoiceRef.current.key);
          setOpponentChoice(opp);
          opponentScale.value = withSequence(
            withTiming(1.3, { duration: 100 }),
            withTiming(1, { duration: 100 }),
          );
          resolveRound(choice, opponentChoiceRef.current.key);
        }
      }
    },
    [revealing, result, playerScale, opponentScale, sendMsg, resolveRound],
  );

  // Enter online mode
  const enterOnline = useCallback(() => {
    if (onlineStatus === 'playing') {
      alert('当前已有对局进行中');
      return;
    }
    setGameMode(MODE.ONLINE);
    resetAll();
    joinGame('rps', {
      onMove: (data) => {
        const oppChoice = data.choice;
        const opp = CHOICES.find(c => c.key === oppChoice);
        if (!opp) return;
        setOpponentChoice(opp);
        opponentScale.value = withSequence(
          withTiming(1.3, { duration: 100 }),
          withTiming(1, { duration: 100 }),
        );
        // If we already chose, resolve
        if (myChoiceRef.current) {
          resolveRound(myChoiceRef.current, oppChoice);
        }
      },
      onGameStart: () => {
        resetRound();
      },
      onGameOver: (data) => {
        // Server-determined result, but we already resolve locally
      },
    });
  }, [onlineStatus, joinGame, resetAll, resetRound, opponentScale, resolveRound]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    setGameMode(MODE.SELECT);
  }, [leaveGame]);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  };

  const handleRestart = useCallback(() => {
    if (gameMode === MODE.ONLINE) {
      if (opponentRestart) {
        acceptRestart();
        resetRound();
      } else if (!restartSent) {
        offerRestart();
      }
    } else {
      resetAll();
    }
  }, [gameMode, opponentRestart, restartSent, acceptRestart, offerRestart, resetRound, resetAll]);

  // Opponent left
  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); setGameMode(MODE.SELECT); } },
      ]);
    }
  }, [opponentLeft, leaveGame]);

  // Mode selection
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={handleBack}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>剪刀石头布</Text>
          <View style={{ width: 50 }} />
        </View>
        <ModeSelect
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              enterOnline();
            } else {
              resetAll();
              setGameMode(mode);
            }
          }}
          onlineStatus={onlineStatus}
        />
      </SafeAreaView>
    );
  }

  // Online waiting
  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={cancelMatch}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>剪刀石头布</Text>
          <View style={{ width: 50 }} />
        </View>
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  const opponentLabel = gameMode === MODE.ONLINE ? '对手' : 'AI';
  const isOnline = gameMode === MODE.ONLINE;
  const showOpponent = opponentChoice && !revealing;

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity style={st.backBtn} onPress={handleBack}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>
          剪刀石头布{isOnline ? ' · 联机' : ' · 人机'}
        </Text>
        <View style={st.topActions}>
          <TouchableOpacity
            style={st.helpBtn}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}
          >
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              st.restartBtn,
              isOnline && opponentRestart && { backgroundColor: '#4CAF50' },
            ]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleRestart(); }}
          >
            <Text style={st.restartText}>
              {isOnline
                ? opponentRestart
                  ? '✓'
                  : restartSent
                    ? '⏳'
                    : '↻'
                : '↻'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={st.scoreRow}>
        <View style={st.scoreItem}>
          <Text style={[st.scoreVal, { color: '#43a047' }]}>{score.win}</Text>
          <Text style={st.scoreLabel}>胜</Text>
        </View>
        <View style={st.scoreItem}>
          <Text style={[st.scoreVal, { color: '#ff9800' }]}>{score.draw}</Text>
          <Text style={st.scoreLabel}>平</Text>
        </View>
        <View style={st.scoreItem}>
          <Text style={[st.scoreVal, { color: '#e53935' }]}>{score.lose}</Text>
          <Text style={st.scoreLabel}>负</Text>
        </View>
      </View>

      <View style={st.arena}>
        <View style={st.playerSection}>
          <Text style={st.playerLabel}>你</Text>
          <Animated.View style={[st.choiceCircle, playerAnim]}>
            <Text style={st.choiceEmoji}>
              {playerChoice ? playerChoice.label : '❓'}
            </Text>
          </Animated.View>
          {playerChoice && <Text style={st.choiceName}>{playerChoice.name}</Text>}
        </View>

        <View style={st.vsWrap}>
          <Text style={st.vsText}>VS</Text>
        </View>

        <View style={st.playerSection}>
          <Text style={st.playerLabel}>{opponentLabel}</Text>
          <Animated.View style={[st.choiceCircle, opponentAnim]}>
            <Text style={st.choiceEmoji}>
              {revealing
                ? '🤔'
                : showOpponent
                ? opponentChoice.label
                : '❓'}
            </Text>
          </Animated.View>
          {showOpponent && <Text style={st.choiceName}>{opponentChoice.name}</Text>}
          {isOnline && !playerChoice && !result && (
            <Text style={st.onlineHint}>等待双方出拳</Text>
          )}
          {isOnline && playerChoice && !opponentChoice && (
            <Text style={st.onlineHint}>等待对手出拳...</Text>
          )}
        </View>
      </View>

      {result && (
        <View style={[st.resultBox, { borderColor: resultColor(result) }]}>
          <Text style={[st.resultText, { color: resultColor(result) }]}>
            {resultText(result)}
          </Text>
        </View>
      )}

      <View style={st.choices}>
        {CHOICES.map((c) => (
          <TouchableOpacity
            key={c.key}
            style={[st.choiceBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN }, (revealing || result) && st.choiceDisabled]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); play(c); }}
            disabled={!!(revealing || result)}
            activeOpacity={0.7}
          >
            <Text style={st.choiceBtnEmoji}>{c.label}</Text>
            <Text style={st.choiceBtnName}>{c.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={st.historyWrap}>
        <Text style={st.historyTitle}>历史记录</Text>
        <View style={st.historyList}>
          {history.slice(0, 10).map((h) => (
            <View key={h.id} style={st.historyItem}>
              <Text style={st.historyEmoji}>
                {h.player.label} vs {h.ai.label}
              </Text>
              <Text style={[st.historyResult, { color: resultColor(h.result) }]}>
                {resultText(h.result)}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {result && (
        <Overlay
          title={resultText(result)}
          subtitle={isOnline
            ? result === 'win' ? '你战胜了对手！' : result === 'lose' ? '你输给了对手' : '双方打平'
            : result === 'win' ? '你战胜了 AI！' : result === 'lose' ? '你输给了 AI' : '与 AI 打平'}
          onRestart={handleRestart}
          onRestartLabel={
            isOnline
              ? opponentRestart
                ? '同意重新开始'
                : restartSent
                  ? '已发送重新开始请求'
                  : '重新开始'
              : '再来一局'
          }
          onBack={handleBack}
        />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>
                选择石头、剪刀或布进行对决。石头胜剪刀，剪刀胜布，布胜石头。{'\n\n'}
                · 人机对战：与 AI 机器人对决{'\n'}
                · 联机对战：实时匹配在线玩家，双方同时出拳后揭晓结果
              </Text>
            </ScrollView>
            <TouchableOpacity style={[st.helpCloseBtn, { minHeight: MIN_BTN }]} onPress={() => setShowHelp(false)}>
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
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
  onlineHint: { fontSize: 12, color: '#999', fontWeight: '500' },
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
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  // 模式选择
  modeContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  modeTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 30 },
  modeCard: {
    flexDirection: 'row', alignItems: 'center',
    padding: 20, borderRadius: 16, marginBottom: 16, gap: 16,
  },
  modeEmoji: { fontSize: 36 },
  modeName: { fontSize: 18, fontWeight: '700', color: '#333' },
  modeDesc: { fontSize: 13, color: '#888', marginTop: 4 },
  lanGuide: {
    marginTop: 28, backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: '#e0e0e0',
  },
  lanGuideTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 10 },
  lanGuideText: { fontSize: 13, color: '#555', lineHeight: 22 },

  // 等待匹配
  waitingContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20,
  },
  waitingText: { fontSize: 18, color: '#666', fontWeight: '600' },
  cancelBtn: {
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24,
    backgroundColor: '#e0e0e0',
  },
  cancelBtnText: { fontSize: 16, color: '#666', fontWeight: '600' },

  // 覆盖层
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    minWidth: 260,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#ff4578', fontWeight: '600', marginBottom: 12 },
  overlayBtn: {
    backgroundColor: '#42a5f5',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
});
