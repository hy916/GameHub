import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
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
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const COLS = 4;
const ROWS = 4;
const PAD = 12;
const TILE = Math.floor((width - PAD * 2) / COLS);

const EMOJIS = ['🍎','🍋','🍇','🍒','🌟','🎵','🔥','💎','🍕','🎸','🐶','🐱','🦊','🐼','🐨','🐸'];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateCards() {
  const selected = shuffle(EMOJIS).slice(0, (ROWS * COLS) / 2);
  const pairs = shuffle([...selected, ...selected]);
  return pairs.map((emoji, idx) => ({
    id: idx,
    emoji,
    flipped: false,
    matched: false,
  }));
}

function FlipCard({ card, onPress, disabled }) {
  const rotateY = useSharedValue(card.flipped || card.matched ? 180 : 0);

  useEffect(() => {
    rotateY.value = withTiming(card.flipped || card.matched ? 180 : 0, { duration: 250 });
  }, [card.flipped, card.matched]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value}deg` }],
    opacity: rotateY.value > 90 ? 0 : 1,
  }));

  const backStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value + 180}deg` }],
    opacity: rotateY.value > 90 ? 1 : 0,
  }));

  const isRevealed = card.flipped || card.matched;

  return (
    <TouchableOpacity
      style={[st.cardWrap, { width: TILE - 6, height: TILE - 6, margin: 3 }]}
      onPress={() => !disabled && !isRevealed && onPress(card.id)}
      activeOpacity={0.8}
      disabled={disabled || isRevealed}
    >
      <Animated.View style={[st.cardFace, st.cardFront, frontStyle]}>
        <Text style={st.cardQ}>?</Text>
      </Animated.View>
      <Animated.View style={[st.cardFace, st.cardBack, backStyle]}>
        <Text style={st.cardEmoji}>{card.emoji}</Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function Game() {
  const [cards, setCards] = useState(generateCards);
  const [firstPick, setFirstPick] = useState(null);
  const [secondPick, setSecondPick] = useState(null);
  const [moves, setMoves] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);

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

  const totalPairs = (ROWS * COLS) / 2;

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
          if (newMatched >= totalPairs) setWon(true);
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
  }, [cards, firstPick, secondPick, locked, matchedPairs]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCards(generateCards());
    setFirstPick(null);
    setSecondPick(null);
    setMoves(0);
    setMatchedPairs(0);
    setLocked(false);
    setWon(false);
  };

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
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={st.infoRow}>
        <Text style={st.infoText}>步数：{moves}</Text>
        <Text style={st.infoText}>已配对：{matchedPairs}/{totalPairs}</Text>
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {cards.map(card => (
            <FlipCard
              key={card.id}
              card={card}
              onPress={handleCardPress}
              disabled={locked}
            />
          ))}
        </View>
      </View>

      {won && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>全部配对成功！</Text>
            <Text style={st.overlaySubtitle}>总步数：{moves}</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={st.overlayBackText}>返回首页</Text>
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
                翻开卡片寻找相同的配对图案。每次可以翻开两张卡片，若图案相同则配对成功并消除，不同则翻回隐藏。记住卡片的位置和图案，用最少的步数完成全部配对即可获胜。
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
  boardWrap: { alignItems: 'center', marginTop: 4 },
  board: {
    flexDirection: 'row', flexWrap: 'wrap',
    width: TILE * COLS,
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
  cardQ: { fontSize: 28, fontWeight: 'bold', color: '#fff' },
  cardEmoji: { fontSize: 30 },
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
});
