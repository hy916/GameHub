import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const PAD = 12;

const EMOJIS = ['🍎','🍋','🍇','🍒','🌟','🎵','🔥','💎','🍕','🎸','🐶','🐱','🦊','🐼','🐨','🐸','🍉','🥝','🍓','🥑','⚡','🌈','❄️','🍀'];

const DIFFICULTIES = {
  easy:   { label: '简单', cols: 4, rows: 3, time: 30, desc: '4×3 · 6对 · 30秒' },
  medium: { label: '中等', cols: 4, rows: 4, time: 45, desc: '4×4 · 8对 · 45秒' },
  hard:   { label: '困难', cols: 6, rows: 4, time: 60, desc: '6×4 · 12对 · 60秒' },
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateCards(cols, rows) {
  const pairCount = (rows * cols) / 2;
  const selected = shuffle(EMOJIS).slice(0, pairCount);
  const pairs = shuffle([...selected, ...selected]);
  return pairs.map((emoji, idx) => ({
    id: idx,
    emoji,
    flipped: false,
    matched: false,
  }));
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function getStars(moves, pairCount) {
  if (moves <= Math.ceil(pairCount * 1.5)) return 3;
  if (moves <= Math.ceil(pairCount * 2.5)) return 2;
  return 1;
}

function FlipCard({ card, onPress, disabled, tileSize }) {
  const rotateY = useSharedValue(card.flipped || card.matched ? 180 : 0);

  useEffect(() => {
    rotateY.value = withTiming(card.flipped || card.matched ? 180 : 0, { duration: 250 });
  }, [card.flipped, card.matched, rotateY]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value}deg` }],
    opacity: rotateY.value > 90 ? 0 : 1,
  }));

  const backStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value + 180}deg` }],
    opacity: rotateY.value > 90 ? 1 : 0,
  }));

  const isRevealed = card.flipped || card.matched;
  const s = tileSize - 6;
  const qSize = Math.max(18, Math.floor(s * 0.35));
  const emojiSize = Math.max(20, Math.floor(s * 0.38));

  return (
    <TouchableOpacity
      style={[st.cardWrap, { width: s, height: s, margin: 3 }]}
      onPress={() => !disabled && !isRevealed && onPress(card.id)}
      activeOpacity={0.8}
      disabled={disabled || isRevealed}
    >
      <Animated.View style={[st.cardFace, st.cardFront, frontStyle]}>
        <Text style={[st.cardQ, { fontSize: qSize }]}>?</Text>
      </Animated.View>
      <Animated.View style={[st.cardFace, st.cardBack, backStyle]}>
        <Text style={[st.cardEmoji, { fontSize: emojiSize }]}>{card.emoji}</Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = DIFFICULTIES[requestedDifficulty]
    ? requestedDifficulty
    : 'easy';
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [config, setConfig] = useState(DIFFICULTIES[initialDifficulty]);
  const [cards, setCards] = useState(() =>
    generateCards(
      DIFFICULTIES[initialDifficulty].cols,
      DIFFICULTIES[initialDifficulty].rows,
    ),
  );
  const [firstPick, setFirstPick] = useState(null);
  const [secondPick, setSecondPick] = useState(null);
  const [moves, setMoves] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [timeLeft, setTimeLeft] = useState(DIFFICULTIES[initialDifficulty].time);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const timerRef = useRef(null);
  const launchHandledRef = useRef(false);

  const tileSize = config ? Math.floor((width - PAD * 2) / config.cols) : 0;
  const pairCount = config ? (config.rows * config.cols) / 2 : 0;

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(
          require('../../../assets/audio/yinxiao.mp3'),
          { volume: 0.5 }
        );
        soundRef.current = sound;
      } catch {}
    })();
    return () => { if (soundRef.current) soundRef.current.unloadAsync(); };
  }, []);

  const playSound = async () => {
    if (soundRef.current) try { await soundRef.current.replayAsync(); } catch {}
  };

  // Timer effect
  useEffect(() => {
    if (!config || won || gameOver) {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
      return;
    }
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          setLocked(true);
          setGameOver(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    };
  }, [config, won, gameOver]);

  const startGame = useCallback((key, shouldHaptic = true) => {
    if (shouldHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const cfg = DIFFICULTIES[key];
    setConfig(cfg);
    setDifficulty(key);
    setCards(generateCards(cfg.cols, cfg.rows));
    setTimeLeft(cfg.time);
    setFirstPick(null);
    setSecondPick(null);
    setMoves(0);
    setMatchedPairs(0);
    setLocked(false);
    setWon(false);
    setGameOver(false);
  }, []);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTIES[requestedDifficulty || 'easy']
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || 'easy', false);
  }, [requestedDifficulty, startGame]);

  const handleCardPress = useCallback((id) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (locked) return;

    const card = cards.find(c => c.id === id);
    if (!card || card.flipped || card.matched) return;

    const newCards = cards.map(c =>
      c.id === id ? { ...c, flipped: true } : c
    );
    setCards(newCards);

    if (firstPick === null) {
      setFirstPick(id);
      playSound();
      return;
    }

    if (secondPick === null && firstPick !== id) {
      setSecondPick(id);
      setLocked(true);
      setMoves(m => m + 1);
      playSound();

      const firstCard = cards.find(c => c.id === firstPick);
      const secondCard = card;

      if (firstCard.emoji === secondCard.emoji) {
        // Match!
        const matched = newCards.map(c =>
          c.id === firstPick || c.id === id ? { ...c, matched: true } : c
        );
        setTimeout(() => {
          setCards(matched);
          setFirstPick(null);
          setSecondPick(null);
          setLocked(false);
          const newMatched = matchedPairs + 1;
          setMatchedPairs(newMatched);
          if (newMatched >= pairCount) setWon(true);
        }, 400);
      } else {
        // No match
        setTimeout(() => {
          const flipped = cards.map(c =>
            (c.id === firstPick || c.id === id) ? { ...c, flipped: false } : c
          );
          setCards(flipped);
          setFirstPick(null);
          setSecondPick(null);
          setLocked(false);
        }, 800);
      }
    }
  }, [cards, firstPick, secondPick, locked, matchedPairs, pairCount]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!config) return;
    setCards(generateCards(config.cols, config.rows));
    setTimeLeft(config.time);
    setFirstPick(null);
    setSecondPick(null);
    setMoves(0);
    setMatchedPairs(0);
    setLocked(false);
    setWon(false);
    setGameOver(false);
  };

  const backToMenu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setConfig(null);
    setCards([]);
    setWon(false);
    setGameOver(false);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    router.back();
  };

  // Difficulty selection screen
  if (!difficulty) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>记忆翻牌</Text>
          <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
        </View>

        <View style={st.menuWrap}>
          <Text style={st.menuTitle}>选择难度</Text>
          {Object.entries(DIFFICULTIES).map(([key, d]) => (
            <TouchableOpacity
              key={key}
              style={st.diffCard}
              onPress={() => startGame(key)}
              activeOpacity={0.7}
            >
              <Text style={st.diffLabel}>{d.label}</Text>
              <Text style={st.diffDesc}>{d.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Modal visible={showHelp} transparent animationType="fade">
          <View style={st.helpOverlay}>
            <View style={st.helpCard}>
              <ScrollView style={{ maxHeight: height * 0.6 }}>
                <Text style={st.helpTitle}>玩法介绍</Text>
                <Text style={st.helpText}>
                  翻开卡片寻找相同的配对图案。每次可以翻开两张卡片，若图案相同则配对成功并消除，不同则翻回隐藏。记住卡片的位置和图案，用最少的步数完成全部配对即可获胜。{'\n\n'}
                  注意时间限制，超时则游戏失败。完成配对所用步数越少，星级评价越高。
                </Text>
              </ScrollView>
              <TouchableOpacity style={st.helpCloseBtn} onPress={() => setShowHelp(false)}>
                <Text style={st.helpCloseText}>知道了</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // Game screen
  const stars = getStars(moves, pairCount);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={backToMenu}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>记忆翻牌</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>步数：{moves}</Text>
        <Text style={st.infoText}>已配对：{matchedPairs}/{pairCount}</Text>
        <Text style={[st.infoText, timeLeft <= 10 && st.timeWarn]}>
          ⏱ {formatTime(timeLeft)}
        </Text>
      </View>

      <View style={st.boardWrap}>
        <View style={[st.board, { width: tileSize * config.cols }]}>
          {cards.map(card => (
            <FlipCard
              key={card.id}
              card={card}
              onPress={handleCardPress}
              disabled={locked}
              tileSize={tileSize}
            />
          ))}
        </View>
      </View>

      {/* Win overlay */}
      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>全部配对成功！</Text>
            <Text style={st.starRow}>
              {stars >= 1 ? '⭐' : '☆'}{stars >= 2 ? '⭐' : '☆'}{stars >= 3 ? '⭐' : '☆'}
            </Text>
            <Text style={st.overlaySubtitle}>
              总步数：{moves}　剩余时间：{formatTime(timeLeft)}
            </Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={backToMenu}>
              <Text style={st.overlayBackText}>返回列表</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Game over overlay (time up) */}
      {gameOver && !won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>⏰</Text>
            <Text style={st.overlayTitle}>时间到！</Text>
            <Text style={st.overlaySubtitle}>
              已配对：{matchedPairs}/{pairCount}　总步数：{moves}
            </Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再试一次</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={backToMenu}>
              <Text style={st.overlayBackText}>返回列表</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>
                翻开卡片寻找相同的配对图案。每次可以翻开两张卡片，若图案相同则配对成功并消除，不同则翻回隐藏。记住卡片的位置和图案，用最少的步数完成全部配对即可获胜。{'\n\n'}
                注意时间限制，超时则游戏失败。完成配对所用步数越少，星级评价越高。
              </Text>
            </ScrollView>
            <TouchableOpacity style={st.helpCloseBtn} onPress={() => setShowHelp(false)}>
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
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: {
    flexDirection: 'row', justifyContent: 'center', gap: 20,
    paddingVertical: 8,
  },
  infoText: { fontSize: 15, fontWeight: '600', color: '#555' },
  timeWarn: { color: '#e53935' },
  boardWrap: { alignItems: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    justifyContent: 'center',
  },
  cardWrap: {
    borderRadius: 10,
  },
  cardFace: {
    position: 'absolute', width: '100%', height: '100%',
    justifyContent: 'center', alignItems: 'center',
    borderRadius: 10,
    backfaceVisibility: 'hidden',
  },
  cardFront: {
    backgroundColor: '#42a5f5',
    borderWidth: 2, borderColor: '#1976d2',
  },
  cardBack: {
    backgroundColor: '#fff',
    borderWidth: 2, borderColor: '#4caf50',
  },
  cardQ: { fontWeight: 'bold', color: '#fff' },
  cardEmoji: { },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  starRow: { fontSize: 36, marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#666', marginBottom: 16 },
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
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7, width: isTablet ? 500 : undefined },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  // Difficulty selection screen styles
  menuWrap: {
    flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24,
  },
  menuTitle: {
    fontSize: 28, fontWeight: 'bold', color: '#333', marginBottom: 32,
  },
  diffCard: {
    width: '100%', maxWidth: 320,
    backgroundColor: '#fff', borderRadius: 16,
    paddingVertical: 20, paddingHorizontal: 24,
    marginBottom: 16,
    borderWidth: 2, borderColor: '#e0e0e0',
    alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 8, elevation: 3,
  },
  diffLabel: {
    fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 6,
  },
  diffDesc: {
    fontSize: 15, color: '#888',
  },
});
