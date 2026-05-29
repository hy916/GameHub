import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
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
import { useLan } from '../../../contexts/LanContext';
import { COLORS, sharedStyles } from '../../../constants/gameStyles';
import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from '../../../components/game/GameHeader';
import LanRoomModal from "../../../components/game/LanRoomModal";

const { width } = Dimensions.get('window');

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

function ModeSelect({ onSelect }) {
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
        onPress={() => onSelect(MODE.ONLINE)}
        activeOpacity={0.7}
      >
        <Text style={st.modeEmoji}>🌐</Text>
        <View>
          <Text style={st.modeName}>局域网对战</Text>
          <Text style={st.modeDesc}>在线匹配其他玩家</Text>
        </View>
      </TouchableOpacity>

      <View style={st.lanGuide}>
        <Text style={st.lanGuideTitle}>📡 两台手机同一 WiFi 对战</Text>
        <Text style={st.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{"\n"}
          2. 一人创建房间，另一人输入对方 IP 加入{"\n"}
          3. 连接成功后自动匹配开始对战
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
  const result = title.includes('平局')
    ? 'draw'
    : title.includes('赢')
      ? 'win'
      : 'lose';

  return (
    <GameResultOverlay
      result={result}
      title={title}
      subtitle={subtitle}
      primaryLabel={onRestartLabel || '再来一局'}
      onPrimaryPress={onRestart}
      secondaryLabel="返回首页"
      onSecondaryPress={onBack}
    />
  );
}

export default function RockPaperScissors() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === 'ai'
      ? MODE.LOCAL
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [playerChoice, setPlayerChoice] = useState(null);
  const [opponentChoice, setOpponentChoice] = useState(null);
  const [result, setResult] = useState(null);
  const [revealing, setRevealing] = useState(false);
  const [score, setScore] = useState({ win: 0, lose: 0, draw: 0 });
  const [history, setHistory] = useState([]);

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
  } = useLan();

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
    if (onlineStatus === 'idle') {
      setShowLanModal(true);
      return;
    }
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
    router.back();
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
        { text: '确定', onPress: () => { leaveGame(); router.back(); } },
      ]);
    }
  }, [opponentLeft, leaveGame]);

  // Mode selection
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader title="剪刀石头布" onBack={handleBack} />
        <ModeSelect
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              setShowLanModal(true);
            } else {
              resetAll();
              setGameMode(mode);
            }
          }}
        />
        <LanRoomModal
          visible={showLanModal}
          onClose={() => setShowLanModal(false)}
          onConnected={() => enterOnline()}
        />
      </SafeAreaView>
    );
  }

  // Online waiting
  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader title="剪刀石头布" onBack={cancelMatch} />
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  const opponentLabel = gameMode === MODE.ONLINE ? '对手' : 'AI';
  const isOnline = gameMode === MODE.ONLINE;
  const showOpponent = opponentChoice && !revealing;

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader title={`剪刀石头布${isOnline ? ' · 局域网' : ' · 人机'}`} onBack={handleBack} />
      <View style={st.actionRow}>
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

    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  actionRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 4 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  scoreRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 40, paddingVertical: 8,
  },
  scoreItem: { alignItems: 'center' },
  scoreVal: { fontSize: 28, fontWeight: '800' },
  scoreLabel: { fontSize: 13, color: '#d7def6', fontWeight: '600' },
  arena: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 20, gap: 20,
  },
  playerSection: { alignItems: 'center', gap: 8 },
  playerLabel: { fontSize: 16, fontWeight: '700', color: '#d7def6' },
  choiceCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: 'rgba(13, 15, 33, 0.92)', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 6, elevation: 4,
    borderWidth: 2, borderColor: 'rgba(139, 154, 190, 0.5)',
  },
  choiceEmoji: { fontSize: 48 },
  choiceName: { fontSize: 14, fontWeight: '600', color: '#d7def6' },
  onlineHint: { fontSize: 12, color: '#d7def6', fontWeight: '500' },
  vsWrap: { justifyContent: 'center', alignItems: 'center' },
  vsText: { fontSize: 24, fontWeight: '800', color: '#ff4f82' },
  resultBox: {
    marginHorizontal: 40, borderRadius: 12, borderWidth: 2,
    paddingHorizontal: 20, paddingVertical: 8, alignItems: 'center',
    backgroundColor: 'rgba(13, 15, 33, 0.92)', alignSelf: 'center', marginBottom: 8,
  },
  resultText: { fontSize: 20, fontWeight: '800' },
  choices: {
    flexDirection: 'row', justifyContent: 'center', gap: 16, paddingVertical: 16,
  },
  choiceBtn: {
    width: 80, height: 100, borderRadius: 16,
    backgroundColor: 'rgba(13, 15, 33, 0.92)', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 3,
    borderWidth: 1, borderColor: 'rgba(139, 154, 190, 0.5)', gap: 4,
  },
  choiceDisabled: { opacity: 0.5 },
  choiceBtnEmoji: { fontSize: 36 },
  choiceBtnName: { fontSize: 12, fontWeight: '600', color: '#d7def6' },
  historyWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 4 },
  historyTitle: { fontSize: 14, fontWeight: '700', color: '#d7def6', marginBottom: 6 },
  historyList: { flex: 1 },
  historyItem: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(139, 154, 190, 0.3)',
  },
  historyEmoji: { fontSize: 16 },
  historyResult: { fontSize: 14, fontWeight: '700' },
  // 模式选择
  modeContainer: sharedStyles.modeContainer,
  modeTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 30 },
  modeCard: sharedStyles.modeCard,
  modeEmoji: sharedStyles.modeEmoji,
  modeName: { fontSize: 18, fontWeight: '700', color: '#263128' },
  modeDesc: { fontSize: 13, color: '#6c6c60', marginTop: 4 },
  lanGuide: {
    marginTop: 28, backgroundColor: 'rgba(13, 15, 33, 0.92)', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: 'rgba(139, 154, 190, 0.5)',
  },
  lanGuideTitle: { fontSize: 15, fontWeight: '700', color: '#d7def6', marginBottom: 10 },
  lanGuideText: { fontSize: 13, color: '#d7def6', lineHeight: 22 },

  // 等待匹配
  waitingContainer: sharedStyles.waitingContainer,
  waitingText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,
});
