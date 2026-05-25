import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../../../contexts/OnlineContext';
import {
  countNextIdioms,
  getHintIdiom,
  getIdiomDetail,
  getNextIdioms,
  getRandomIdiom,
  getRandomStartChar,
  getStrategicIdiom,
  IDIOM_DICT,
  IDIOM_SET,
  searchIdiomsByPrefix,
} from '../../../constants/idioms';

const { width, height } = Dimensions.get('window');

const MODE = { SELECT: 'select', SOLO: 'solo', AI: 'ai', ONLINE: 'online' };

const DIFFICULTIES = [
  { key: 'easy', label: '简单', desc: '助手随机接龙' },
  { key: 'normal', label: '适中', desc: '助手略微卡位' },
  { key: 'hard', label: '困难', desc: '助手优先选最难接的词' },
];

function getLastWord(chain) {
  return chain.length > 0 ? chain[chain.length - 1] : '';
}

function getLastChar(word) {
  return word ? word[word.length - 1] : '';
}

function DifficultyTabs({ value, onChange }) {
  return (
    <View style={st.difficultyTabs}>
      {DIFFICULTIES.map((item) => {
        const active = value === item.key;
        return (
          <TouchableOpacity
            key={item.key}
            style={[st.difficultyTab, active && st.difficultyTabActive]}
            onPress={() => onChange(item.key)}
            activeOpacity={0.78}
          >
            <Text style={[st.difficultyLabel, active && st.difficultyLabelActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function ModeCard({ tone, title, desc, meta, onPress }) {
  return (
    <TouchableOpacity
      style={[st.modeCard, tone && { borderColor: tone, backgroundColor: `${tone}12` }]}
      onPress={onPress}
      activeOpacity={0.78}
    >
      <View style={[st.modeStripe, tone && { backgroundColor: tone }]} />
      <View style={st.modeTextWrap}>
        <Text style={st.modeName}>{title}</Text>
        <Text style={st.modeDesc}>{desc}</Text>
        {meta ? <Text style={st.modeMeta}>{meta}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

function ModeSelect({ aiDifficulty, onDifficultyChange, onSelect, onlineStatus }) {
  const difficulty = DIFFICULTIES.find((item) => item.key === aiDifficulty);

  return (
    <ScrollView
      style={st.modeContainer}
      contentContainerStyle={st.modeContent}
      showsVerticalScrollIndicator={false}
    >
      <Text style={st.modeTitle}>成语接龙</Text>
      <Text style={st.modeSubtitle}>大词库 · 提示 · 查词 · 人机对战</Text>

      <View style={st.libraryPanel}>
        <View style={st.libraryMetric}>
          <Text style={st.libraryNumber}>{IDIOM_DICT.length}</Text>
          <Text style={st.libraryLabel}>四字成语</Text>
        </View>
        <View style={st.libraryDivider} />
        <View style={st.libraryMetric}>
          <Text style={st.libraryNumber}>3</Text>
          <Text style={st.libraryLabel}>提示层级</Text>
        </View>
        <View style={st.libraryDivider} />
        <View style={st.libraryMetric}>
          <Text style={st.libraryNumber}>AI</Text>
          <Text style={st.libraryLabel}>卡位策略</Text>
        </View>
      </View>

      <Text style={st.sectionLabel}>选择模式</Text>
      <ModeCard
        title="自由练习"
        desc="随机给出开局字，连续接出更多成语"
        meta="适合背词和熟悉接龙"
        tone="#2f80ed"
        onPress={() => onSelect(MODE.SOLO)}
      />
      <ModeCard
        title="人机挑战"
        desc="你接一句，助手接一句，困难模式会主动卡你"
        meta={difficulty?.desc}
        tone="#00a884"
        onPress={() => onSelect(MODE.AI)}
      />

      <Text style={st.sectionLabel}>人机难度</Text>
      <DifficultyTabs value={aiDifficulty} onChange={onDifficultyChange} />

      <ModeCard
        title="联机对战"
        desc="在线匹配玩家，轮流接龙"
        meta={onlineStatus === 'idle' ? '需要先连接联机服务器' : '服务器已连接'}
        tone="#8e44ad"
        onPress={() => {
          if (onlineStatus === 'idle') {
            alert('请先在游戏列表右上角连接联机服务器');
            return;
          }
          onSelect(MODE.ONLINE);
        }}
      />

      <View style={st.lanGuide}>
        <Text style={st.lanGuideTitle}>联机说明</Text>
        <Text style={st.lanGuideText}>
          1. 两台设备连接同一个 WiFi{'\n'}
          2. 电脑启动服务器：cd server && node server.js{'\n'}
          3. 游戏列表右上角配置服务器 IP{'\n'}
          4. 进入联机对战后自动匹配
        </Text>
      </View>
    </ScrollView>
  );
}

function OnlineWaiting({ onCancel }) {
  return (
    <View style={st.waitingContainer}>
      <ActivityIndicator size="large" color="#2f80ed" />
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

function IdiomDetailModal({ idiom, visible, onClose }) {
  if (!visible) return null;

  const detail = getIdiomDetail(idiom);
  const rows = [
    ['拼音', detail?.pinyin],
    ['解释', detail?.explanation],
    ['出处', detail?.derivation],
    ['例句', detail?.example],
    ['简拼', detail?.abbreviation],
  ].filter(([, value]) => Boolean(value && value !== '无' && value !== 'nan'));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.modalOverlay}>
        <View style={st.detailCard}>
          <Text style={st.detailTitle}>{idiom || '成语介绍'}</Text>
          <ScrollView style={st.detailBody} showsVerticalScrollIndicator>
            {rows.length > 0 ? (
              rows.map(([label, value]) => (
                <View key={label} style={st.detailRow}>
                  <Text style={st.detailLabel}>{label}</Text>
                  <Text style={st.detailText}>{value}</Text>
                </View>
              ))
            ) : (
              <Text style={st.detailText}>暂无详细释义。</Text>
            )}
          </ScrollView>
          <TouchableOpacity style={st.primaryBtn} onPress={onClose}>
            <Text style={st.primaryBtnText}>知道了</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function LookupModal({ visible, onClose, onOpenDetail }) {
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => searchIdiomsByPrefix(query.trim(), [], 40),
    [query],
  );

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={st.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={st.lookupCard}>
          <View style={st.lookupHeader}>
            <Text style={st.lookupTitle}>查词库</Text>
            <TouchableOpacity onPress={onClose} style={st.lookupClose}>
              <Text style={st.lookupCloseText}>关闭</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={st.lookupInput}
            value={query}
            onChangeText={setQuery}
            placeholder="输入开头字或前几个字"
            placeholderTextColor="#9aa3af"
            autoCorrect={false}
          />
          <ScrollView style={st.lookupResults} keyboardShouldPersistTaps="handled">
            {query.trim() ? (
              results.length > 0 ? (
                results.map((word) => (
                  <TouchableOpacity
                    key={word}
                    style={st.lookupItem}
                    onPress={() => {
                      onClose();
                      onOpenDetail(word);
                    }}
                  >
                    <Text style={st.lookupWord}>{word}</Text>
                    <Text style={st.lookupPinyin}>{getIdiomDetail(word)?.pinyin}</Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={st.lookupEmpty}>没有找到匹配成语</Text>
              )
            ) : (
              <Text style={st.lookupEmpty}>可按首字或前缀搜索，例如“一”“一心”。</Text>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function IdiomChain() {
  const { mode: launchMode, difficulty: launchDifficulty } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const requestedDifficulty = Array.isArray(launchDifficulty)
    ? launchDifficulty[0]
    : launchDifficulty;
  const initialMode =
    requestedMode === MODE.SOLO || requestedMode === MODE.AI
      ? requestedMode
      : MODE.SELECT;
  const initialDifficulty = DIFFICULTIES.some(
    (item) => item.key === requestedDifficulty,
  )
    ? requestedDifficulty
    : 'normal';
  const [gameMode, setGameMode] = useState(initialMode);
  const [aiDifficulty, setAiDifficulty] = useState(initialDifficulty);
  const [seedChar, setSeedChar] = useState('');
  const [chain, setChain] = useState([]);
  const [input, setInput] = useState('');
  const [score, setScore] = useState(0);
  const [hint, setHint] = useState('');
  const [hintStep, setHintStep] = useState(0);
  const [hintTarget, setHintTarget] = useState('');
  const [message, setMessage] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [showLookup, setShowLookup] = useState(false);
  const [detailWord, setDetailWord] = useState('');
  const [gameOver, setGameOver] = useState(false);
  const [result, setResult] = useState(null);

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
  const chainRef = useRef(chain);
  const launchHandledRef = useRef(false);
  chainRef.current = chain;
  const seedCharRef = useRef(seedChar);
  seedCharRef.current = seedChar;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const aiDifficultyRef = useRef(aiDifficulty);
  aiDifficultyRef.current = aiDifficulty;
  const chainScrollRef = useRef(null);
  const myTurnRef = useRef(true);
  const gameOverRef = useRef(false);
  gameOverRef.current = gameOver;

  const getRequiredChar = useCallback((items = chainRef.current) => {
    const last = getLastWord(items);
    return last ? getLastChar(last) : seedCharRef.current;
  }, []);

  const resetGame = useCallback((mode = gameModeRef.current) => {
    const promptMode = mode === MODE.SOLO || mode === MODE.AI;
    const first = promptMode ? '' : getRandomIdiom();
    setSeedChar(promptMode ? getRandomStartChar() : '');
    setChain(promptMode ? [] : [first]);
    setScore(0);
    setInput('');
    setHint('');
    setHintStep(0);
    setHintTarget('');
    setMessage('');
    setGameOver(false);
    setResult(null);
    gameOverRef.current = false;
    myTurnRef.current = true;
  }, []);

  const enterOnline = useCallback(() => {
    if (onlineStatus === 'playing') {
      alert('当前已有对局进行中');
      return;
    }
    setGameMode(MODE.ONLINE);
    resetGame(MODE.ONLINE);
    joinGame('idiom', {
      onMove: (data) => {
        if (gameOverRef.current) return;
        if (data.idiom) {
          const idiom = data.idiom;
          setChain((current) => {
            const last = getLastWord(current);
            const lastChar = getLastChar(last);
            if (
              !last ||
              !IDIOM_SET.has(idiom) ||
              idiom[0] !== lastChar ||
              current.includes(idiom)
            ) {
              return current;
            }
            const next = [...current, idiom];
            if (data.win) {
              setResult({
                title: '你被对手卡住了',
                subtitle: `对手接出「${idiom}」，当前共 ${next.length} 个成语`,
              });
              setGameOver(true);
              gameOverRef.current = true;
            }
            return next;
          });
          myTurnRef.current = true;
          setMessage(data.win ? '本局结束' : '轮到你了');
        } else if (data.first) {
          if (!IDIOM_SET.has(data.first)) return;
          setSeedChar('');
          setChain([data.first]);
          myTurnRef.current = true;
          setMessage('轮到你了');
        }
      },
      onGameStart: (data) => {
        resetGame(MODE.ONLINE);
        if (data.color === 'black') {
          const first = getRandomIdiom();
          setSeedChar('');
          setChain([first]);
          sendMsg({ type: 'move', first });
          myTurnRef.current = false;
          setMessage('等待对手接龙...');
        } else {
          myTurnRef.current = false;
          setSeedChar('');
          setChain([]);
          setMessage('等待对手出题...');
        }
      },
    });
  }, [onlineStatus, joinGame, resetGame, sendMsg]);

  useEffect(() => {
    if (launchHandledRef.current) return;
    if (requestedMode === MODE.ONLINE) {
      launchHandledRef.current = true;
      enterOnline();
      return;
    }
    if (requestedMode === MODE.SOLO || requestedMode === MODE.AI) {
      launchHandledRef.current = true;
      resetGame(requestedMode);
    }
  }, [enterOnline, requestedMode, resetGame]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    setGameMode(MODE.SELECT);
  }, [leaveGame]);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        {
          text: '确定退出',
          style: 'destructive',
          onPress: () => {
            leaveGame();
            router.back();
          },
        },
      ]);
      return;
    }
    router.back();
  };

  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); setGameMode(MODE.SELECT); } },
      ]);
    }
  }, [opponentLeft, leaveGame]);

  const findHint = useCallback(() => {
    const requiredChar = getRequiredChar();
    if (!requiredChar) {
      setHint('当前还没有可提示的开头字。');
      return;
    }

    const used = chainRef.current;
    const canReuseTarget =
      hintTarget && hintTarget[0] === requiredChar && !used.includes(hintTarget);
    const target = canReuseTarget ? hintTarget : getHintIdiom(requiredChar, used);

    if (!target) {
      setHint(`找不到以「${requiredChar}」开头的可用成语。`);
      setHintTarget('');
      setHintStep(0);
      return;
    }

    const nextStep = canReuseTarget ? Math.min(hintStep + 1, 4) : 1;
    const detail = getIdiomDetail(target);

    if (nextStep === 1) {
      setHint(`提示：${detail?.explanation || `这是一个以「${requiredChar}」开头的成语。`}`);
    } else if (nextStep === 2) {
      setHint(`再提示：${target.slice(0, 3)}...`);
    } else if (nextStep === 3) {
      const candidates = searchIdiomsByPrefix(requiredChar, used, 8);
      setHint(`看看：${candidates.join('、') || target}`);
    } else {
      setHint(`答案：${target}`);
    }

    setHintTarget(target);
    setHintStep(nextStep);
  }, [getRequiredChar, hintStep, hintTarget]);

  const showCandidates = useCallback(() => {
    const requiredChar = getRequiredChar();
    if (!requiredChar) {
      setHint('当前还没有可查看的开头字。');
      return;
    }
    const candidates = searchIdiomsByPrefix(requiredChar, chainRef.current, 12);
    setHint(candidates.length
      ? `候选：${candidates.join('、')}`
      : `没有找到以「${requiredChar}」开头的可用成语。`);
  }, [getRequiredChar]);

  const openCurrentDetail = useCallback(() => {
    const last = getLastWord(chainRef.current);
    const word = last || hintTarget;
    if (!word) {
      setMessage('先接一个成语，或先点提示获得候选。');
      return;
    }
    setDetailWord(word);
  }, [hintTarget]);

  const submitIdiom = useCallback(() => {
    if (gameOverRef.current) return;

    const activeMode = gameModeRef.current;
    const isOnline = activeMode === MODE.ONLINE;
    if (isOnline && !myTurnRef.current) {
      setMessage('还没轮到你');
      return;
    }

    const trimmed = input.replace(/\s/g, '').trim();
    const currentChain = chainRef.current;
    const requiredChar = getRequiredChar(currentChain);

    if (!trimmed) {
      setMessage('请输入成语');
      return;
    }
    if (trimmed.length !== 4) {
      setMessage('成语必须是四个字');
      return;
    }
    if (!IDIOM_SET.has(trimmed)) {
      setMessage(`「${trimmed}」不在词库中`);
      return;
    }
    if (currentChain.includes(trimmed)) {
      setMessage('成语不能重复使用');
      return;
    }
    if (requiredChar && trimmed[0] !== requiredChar) {
      setMessage(`必须以「${requiredChar}」开头`);
      return;
    }

    const userChain = [...currentChain, trimmed];
    const nextScore = scoreRef.current + 10;
    setInput('');
    setHint('');
    setHintStep(0);
    setHintTarget('');
    setScore(nextScore);

    if (activeMode === MODE.AI) {
      const bot = getStrategicIdiom(
        getLastChar(trimmed),
        userChain,
        aiDifficultyRef.current,
      );

      if (!bot) {
        setChain(userChain);
        setScore(nextScore + 30);
        setMessage('助手接不上了');
        setResult({
          title: '你赢了',
          subtitle: `助手无法接「${getLastChar(trimmed)}」，本局 ${userChain.length} 个成语`,
        });
        setGameOver(true);
        gameOverRef.current = true;
        return;
      }

      const botChain = [...userChain, bot];
      const nextRequired = getLastChar(bot);
      const userCanContinue = getNextIdioms(nextRequired, botChain).length > 0;

      setChain(botChain);
      if (userCanContinue) {
        setMessage(`助手接：${bot}，请以「${nextRequired}」开头`);
      } else {
        setMessage(`助手接：${bot}`);
        setResult({
          title: '助手把你难住了',
          subtitle: `「${bot}」之后暂时没有可用成语`,
        });
        setGameOver(true);
        gameOverRef.current = true;
      }
      return;
    }

    setChain(userChain);
    setMessage('接上了，得分 +10');

    if (isOnline) {
      const nextChar = getLastChar(trimmed);
      const opponentCanMove = getNextIdioms(nextChar, userChain).length > 0;
      sendMsg({ type: 'move', idiom: trimmed, win: !opponentCanMove });
      myTurnRef.current = false;
      if (opponentCanMove) {
        setMessage('等待对手接龙...');
      } else {
        setResult({
          title: '你赢了',
          subtitle: `对手无法接「${nextChar}」，本局 ${userChain.length} 个成语`,
        });
        setGameOver(true);
        gameOverRef.current = true;
      }
    }
  }, [getRequiredChar, input, sendMsg]);

  const handleRestart = useCallback(() => {
    if (gameMode === MODE.ONLINE) {
      if (opponentRestart) {
        acceptRestart();
        resetGame(MODE.ONLINE);
      } else if (!restartSent) {
        offerRestart();
      }
    } else {
      resetGame(gameMode);
    }
  }, [gameMode, opponentRestart, restartSent, acceptRestart, offerRestart, resetGame]);

  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={handleBack}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>成语接龙</Text>
          <View style={{ width: 58 }} />
        </View>
        <ModeSelect
          aiDifficulty={aiDifficulty}
          onDifficultyChange={setAiDifficulty}
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              enterOnline();
            } else {
              setGameMode(mode);
              resetGame(mode);
            }
          }}
          onlineStatus={onlineStatus}
        />
      </SafeAreaView>
    );
  }

  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={cancelMatch}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>成语接龙</Text>
          <View style={{ width: 58 }} />
        </View>
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  const isOnline = gameMode === MODE.ONLINE;
  const isAi = gameMode === MODE.AI;
  const isMyTurn = !isOnline || myTurnRef.current;
  const modeLabel = isOnline ? '联机' : isAi ? '人机' : '练习';
  const requiredChar = getRequiredChar(chain);
  const candidateCount = requiredChar ? countNextIdioms(requiredChar, chain) : 0;
  const lastWord = getLastWord(chain);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <KeyboardAvoidingView
        style={st.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={handleBack}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>成语接龙 · {modeLabel}</Text>
          <View style={st.topActions}>
            <TouchableOpacity
              style={st.helpBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowHelp(true);
              }}
            >
              <Text style={st.helpBtnText}>?</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                st.restartBtn,
                isOnline && opponentRestart && { backgroundColor: '#00a884' },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                handleRestart();
              }}
            >
              <Text style={st.restartText}>
                {isOnline
                  ? opponentRestart ? '✓' : restartSent ? '…' : '↻'
                  : '↻'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={st.statsRow}>
          <View style={st.statBox}>
            <Text style={st.statLabel}>得分</Text>
            <Text style={st.statValue}>{score}</Text>
          </View>
          <View style={st.statBox}>
            <Text style={st.statLabel}>接龙</Text>
            <Text style={st.statValue}>{chain.length}</Text>
          </View>
          <View style={st.statBox}>
            <Text style={st.statLabel}>候选</Text>
            <Text style={st.statValue}>{candidateCount}</Text>
          </View>
        </View>

        <View style={st.promptPanel}>
          <View style={st.promptCharWrap}>
            <Text style={st.promptLabel}>{lastWord ? '末字' : '开局字'}</Text>
            <Text style={st.promptChar}>{requiredChar || '-'}</Text>
          </View>
          <View style={st.promptCopy}>
            <Text style={st.promptTitle}>
              {isOnline && !isMyTurn
                ? '等待对手接龙'
                : `请以「${requiredChar || '？'}」开头`}
            </Text>
            <Text style={st.promptDesc}>
              {isAi
                ? `人机难度：${DIFFICULTIES.find((item) => item.key === aiDifficulty)?.label}`
                : lastWord
                  ? `上一个成语：${lastWord}`
                  : '从随机开局字开始'}
            </Text>
          </View>
        </View>

        <View style={st.chainWrap}>
          <FlatList
            ref={chainScrollRef}
            data={chain}
            keyExtractor={(item, index) => `${item}-${index}`}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            contentContainerStyle={st.chainListContent}
            onContentSizeChange={() => {
              chainScrollRef.current?.scrollToEnd({ animated: true });
            }}
            ListEmptyComponent={
              <View style={st.emptyChain}>
                <Text style={st.emptyChainTitle}>还没有成语</Text>
                <Text style={st.emptyChainText}>
                  输入一个以「{requiredChar || '？'}」开头的四字成语开始。
                </Text>
              </View>
            }
            renderItem={({ item, index }) => {
              const isAssistant = isAi && index % 2 === 1;
              const isOpp = isOnline && index > 0 && index % 2 === 1;
              const alignRight = isAssistant || isOpp;
              const tag = isAssistant ? '助手' : isOpp ? '对手' : '你';
              return (
                <TouchableOpacity
                  style={[st.chainItem, alignRight && st.chainItemRight]}
                  activeOpacity={0.82}
                  onPress={() => setDetailWord(item)}
                >
                  <Text style={st.chainIdx}>{index + 1}</Text>
                  <View style={[st.idiomBox, alignRight && st.idiomBoxAlt]}>
                    <View style={st.wordRow}>
                      {item.split('').map((char, ci) => (
                        <Text
                          key={`${item}-${ci}`}
                          style={[
                            st.idiomChar,
                            index === chain.length - 1 &&
                              ci === item.length - 1 &&
                              st.lastChar,
                            alignRight && st.altChar,
                          ]}
                        >
                          {char}
                        </Text>
                      ))}
                    </View>
                    <Text style={[st.chainTag, alignRight && st.chainTagAlt]}>{tag}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>

        {message ? (
          <Text style={[st.msg, message.includes('接上') && st.msgOk]}>
            {message}
          </Text>
        ) : null}

        {hint ? (
          <View style={st.hintBox}>
            <Text style={st.hintText}>{hint}</Text>
          </View>
        ) : null}

        {isMyTurn && !gameOver && (
          <View style={st.inputPanel}>
            <View style={st.inputRow}>
              <TextInput
                style={st.input}
                value={input}
                onChangeText={setInput}
                placeholder="输入四字成语"
                placeholderTextColor="#9aa3af"
                maxLength={4}
                autoCorrect={false}
                returnKeyType="done"
                onFocus={() => {
                  chainScrollRef.current?.scrollToEnd({ animated: true });
                }}
                onSubmitEditing={submitIdiom}
              />
              <TouchableOpacity
                style={[st.submitBtn, { minHeight: MIN_BTN }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  submitIdiom();
                }}
              >
                <Text style={st.submitText}>确定</Text>
              </TouchableOpacity>
            </View>

            <View style={st.toolRow}>
              <TouchableOpacity style={st.toolBtn} onPress={findHint}>
                <Text style={st.toolBtnText}>提示</Text>
              </TouchableOpacity>
              <TouchableOpacity style={st.toolBtn} onPress={showCandidates}>
                <Text style={st.toolBtnText}>看看</Text>
              </TouchableOpacity>
              <TouchableOpacity style={st.toolBtn} onPress={openCurrentDetail}>
                <Text style={st.toolBtnText}>介绍</Text>
              </TouchableOpacity>
              <TouchableOpacity style={st.toolBtn} onPress={() => setShowLookup(true)}>
                <Text style={st.toolBtnText}>查词</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {!isMyTurn && isOnline && !gameOver && (
          <View style={st.waitingTurn}>
            <ActivityIndicator size="small" color="#2f80ed" />
            <Text style={st.waitingTurnText}>等待对手接龙...</Text>
          </View>
        )}
      </KeyboardAvoidingView>

      {gameOver && (
        <Overlay
          title={result?.title || `接龙了 ${chain.length} 个成语`}
          subtitle={result?.subtitle || `得分 ${score}`}
          onRestart={isOnline ? handleRestart : () => resetGame(gameMode)}
          onRestartLabel={
            isOnline
              ? opponentRestart ? '同意重新开始' : restartSent ? '已发送请求' : '重新开始'
              : '再来一局'
          }
          onBack={handleBack}
        />
      )}

      <Modal visible={showHelp} transparent animationType="fade" onRequestClose={() => setShowHelp(false)}>
        <View style={st.modalOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.62 }}>
              <Text style={st.helpTitle}>玩法说明</Text>
              <Text style={st.helpText}>
                当前词库包含 {IDIOM_DICT.length} 条四字成语。根据开局字或上一个成语末字，输入同字开头的四字成语，不可重复。{'\n\n'}
                人机挑战中，困难模式会参考后续候选数量，优先选择更难继续的成语。{'\n\n'}
                提示按钮会依次给出解释、前三个字、候选列表和完整答案；查词可按前缀搜索并查看释义。
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.primaryBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.primaryBtnText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <IdiomDetailModal
        visible={Boolean(detailWord)}
        idiom={detailWord}
        onClose={() => setDetailWord('')}
      />

      <LookupModal
        visible={showLookup}
        onClose={() => setShowLookup(false)}
        onOpenDetail={setDetailWord}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f7fb' },
  keyboardAvoid: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
    marginBottom: 8,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#2f80ed', fontWeight: '700' },
  title: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '800', color: '#1f2937' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpBtnText: { fontSize: 18, fontWeight: '900', color: '#4b5563' },
  restartBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2f80ed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: '900' },

  modeContainer: { flex: 1, paddingHorizontal: 22 },
  modeContent: { paddingTop: 24, paddingBottom: 40 },
  modeTitle: { fontSize: 32, fontWeight: '900', color: '#111827', textAlign: 'center' },
  modeSubtitle: { marginTop: 8, fontSize: 14, color: '#6b7280', textAlign: 'center' },
  libraryPanel: {
    marginTop: 24,
    marginBottom: 24,
    minHeight: 94,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  libraryMetric: { flex: 1, alignItems: 'center' },
  libraryNumber: { fontSize: 22, color: '#111827', fontWeight: '900' },
  libraryLabel: { marginTop: 5, color: '#6b7280', fontSize: 12, fontWeight: '700' },
  libraryDivider: { width: 1, height: 44, backgroundColor: '#e5e7eb' },
  sectionLabel: { marginTop: 8, marginBottom: 10, color: '#374151', fontSize: 15, fontWeight: '800' },
  modeCard: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    backgroundColor: '#fff',
    minHeight: 96,
    paddingVertical: 16,
    paddingLeft: 22,
    paddingRight: 16,
    marginBottom: 12,
  },
  modeStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
    backgroundColor: '#2f80ed',
  },
  modeTextWrap: { gap: 4 },
  modeName: { fontSize: 19, fontWeight: '900', color: '#111827' },
  modeDesc: { fontSize: 14, color: '#4b5563', lineHeight: 20 },
  modeMeta: { fontSize: 12, color: '#6b7280', fontWeight: '700' },
  difficultyTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  difficultyTab: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  difficultyTabActive: { backgroundColor: '#111827', borderColor: '#111827' },
  difficultyLabel: { color: '#4b5563', fontWeight: '800', fontSize: 14 },
  difficultyLabelActive: { color: '#fff' },
  lanGuide: {
    marginTop: 14,
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  lanGuideTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginBottom: 8 },
  lanGuideText: { fontSize: 13, color: '#4b5563', lineHeight: 22 },

  statsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statLabel: { color: '#6b7280', fontSize: 12, fontWeight: '700' },
  statValue: { marginTop: 3, color: '#111827', fontSize: 20, fontWeight: '900' },
  promptPanel: {
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 8,
    backgroundColor: '#102a43',
    minHeight: 94,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  promptCharWrap: {
    width: 68,
    height: 68,
    borderRadius: 8,
    backgroundColor: '#f2c94c',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptLabel: { color: '#4b3a00', fontSize: 11, fontWeight: '800' },
  promptChar: { color: '#111827', fontSize: 34, fontWeight: '900', lineHeight: 42 },
  promptCopy: { flex: 1 },
  promptTitle: { color: '#fff', fontSize: 19, fontWeight: '900' },
  promptDesc: { marginTop: 7, color: '#cbd5e1', fontSize: 13, lineHeight: 18 },
  chainWrap: { flex: 1, paddingHorizontal: 16 },
  chainListContent: { flexGrow: 1, paddingBottom: 12 },
  emptyChain: {
    flex: 1,
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
  },
  emptyChainTitle: { fontSize: 18, fontWeight: '900', color: '#1f2937', marginBottom: 8 },
  emptyChainText: { fontSize: 14, color: '#6b7280', textAlign: 'center', lineHeight: 20 },
  chainItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    maxWidth: '96%',
  },
  chainItemRight: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  chainIdx: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#dbeafe',
    textAlign: 'center',
    lineHeight: 28,
    fontSize: 12,
    fontWeight: '900',
    color: '#1d4ed8',
  },
  idiomBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  idiomBoxAlt: { backgroundColor: '#ecfdf5', borderColor: '#99f6e4' },
  wordRow: { flexDirection: 'row', gap: 4 },
  idiomChar: { fontSize: 19, fontWeight: '800', color: '#1f2937' },
  altChar: { color: '#047857' },
  lastChar: { color: '#e11d48', fontWeight: '900' },
  chainTag: { marginTop: 3, fontSize: 11, color: '#60a5fa', fontWeight: '800' },
  chainTagAlt: { color: '#00a884' },
  msg: {
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    color: '#dc2626',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  msgOk: { color: '#00a884' },
  hintBox: {
    marginHorizontal: 16,
    backgroundColor: '#fff7d6',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#f2c94c',
  },
  hintText: { fontSize: 15, fontWeight: '700', color: '#5f4300', lineHeight: 21, textAlign: 'center' },
  inputPanel: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: '#f5f7fb',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    color: '#111827',
  },
  submitBtn: {
    backgroundColor: '#2f80ed',
    borderRadius: 8,
    paddingHorizontal: 22,
    justifyContent: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  toolRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  toolBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBtnText: { color: '#374151', fontSize: 13, fontWeight: '900' },
  waitingTurn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 8,
  },
  waitingTurnText: { fontSize: 14, color: '#6b7280', fontWeight: '700' },
  waitingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20 },
  waitingText: { fontSize: 18, color: '#4b5563', fontWeight: '800' },
  cancelBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
  },
  cancelBtnText: { fontSize: 16, color: '#4b5563', fontWeight: '800' },

  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 28,
    alignItems: 'center',
    width: Math.min(width - 48, 340),
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  overlayTitle: { fontSize: 24, fontWeight: '900', color: '#111827', marginBottom: 8, textAlign: 'center' },
  overlaySubtitle: { fontSize: 15, color: '#4b5563', fontWeight: '700', marginBottom: 18, textAlign: 'center', lineHeight: 21 },
  overlayBtn: {
    backgroundColor: '#2f80ed',
    paddingHorizontal: 30,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#6b7280', fontSize: 14, fontWeight: '800' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  helpCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 22,
    width: Math.min(width - 40, 420),
    maxHeight: height * 0.78,
  },
  helpTitle: { fontSize: 21, fontWeight: '900', color: '#111827', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#4b5563', lineHeight: 24 },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: '#2f80ed',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '900' },
  detailCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 22,
    width: Math.min(width - 40, 440),
    maxHeight: height * 0.78,
  },
  detailTitle: { fontSize: 26, fontWeight: '900', color: '#111827', textAlign: 'center', marginBottom: 14 },
  detailBody: { maxHeight: height * 0.55 },
  detailRow: { marginBottom: 14 },
  detailLabel: { fontSize: 13, color: '#2f80ed', fontWeight: '900', marginBottom: 5 },
  detailText: { fontSize: 15, color: '#374151', lineHeight: 23 },
  lookupCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 18,
    width: Math.min(width - 36, 460),
    maxHeight: height * 0.78,
  },
  lookupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  lookupTitle: { fontSize: 21, fontWeight: '900', color: '#111827' },
  lookupClose: { paddingVertical: 6, paddingHorizontal: 8 },
  lookupCloseText: { color: '#2f80ed', fontSize: 15, fontWeight: '900' },
  lookupInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    color: '#111827',
    marginBottom: 10,
  },
  lookupResults: { maxHeight: height * 0.52 },
  lookupItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eef2f7',
  },
  lookupWord: { fontSize: 18, color: '#111827', fontWeight: '900' },
  lookupPinyin: { marginTop: 3, color: '#6b7280', fontSize: 13 },
  lookupEmpty: { paddingVertical: 26, textAlign: 'center', color: '#6b7280', lineHeight: 22 },
});
