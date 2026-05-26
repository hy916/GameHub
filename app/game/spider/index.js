import { Audio } from 'expo-av';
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
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';

const SOUND_KAPAI = require('../../../assets/audio/kapai.mp3');

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;

// 难度：1 花色(简单) / 2 花色(中等) / 4 花色(困难)
const DIFFICULTIES = [
  { label: '1花色', suits: 1, desc: '简单' },
  { label: '2花色', suits: 2, desc: '中等' },
  { label: '4花色', suits: 4, desc: '困难' },
];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const COLORS = { '♠': '#1a1a1a', '♥': '#d32f2f', '♦': '#d32f2f', '♣': '#1a1a1a' };

const COLS = 10;
const COLS_DEAL = [6,6,6,6,5,5,5,5,5,5]; // 总计 54 张初始牌
const TOTAL_SETS = 8;

// 牌尺寸：自适应屏幕，MIN_TOUCH 为最小牌宽确保可点击
const MIN_TOUCH = 52;
const cardGap = 2;
const availW = Math.min(width - 16, isTablet ? 900 : width - 8);
const CARD_W = Math.max(Math.floor((availW - cardGap * (COLS - 1)) / COLS), MIN_TOUCH);
const CARD_H = Math.floor(CARD_W * 1.42);
const FACE_OVERLAP = Math.floor(CARD_H * 0.22);
const BACK_OVERLAP = Math.floor(CARD_H * 0.16);

function createDeck(numSuits) {
  const deck = [];
  for (let set = 0; set < TOTAL_SETS; set++) {
    const suit = SUITS[set % numSuits];
    for (let r = RANKS.length - 1; r >= 0; r--) {
      deck.push({ rank: r, suit, faceUp: false, id: `${set}-${r}-${suit}` });
    }
  }
  return deck;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function initGame(numSuits) {
  const deck = shuffle(createDeck(numSuits));
  const tableau = Array.from({ length: COLS }, () => []);
  for (let col = 0; col < COLS; col++) {
    for (let j = 0; j < COLS_DEAL[col]; j++) {
      const card = deck.pop();
      card.faceUp = j === COLS_DEAL[col] - 1;
      tableau[col].push(card);
    }
  }
  return { stock: deck, tableau, completed: 0, score: 500, moves: 0 };
}

// 检查牌组是否形成严格降序同花色序列
function isValidSequence(cards) {
  if (cards.length === 0) return false;
  for (let i = cards.length - 1; i > 0; i--) {
    if (cards[i - 1].rank !== cards[i].rank + 1) return false;
  }
  return true;
}

// 牌是否可放在目标列
function canPlaceOn(card, targetPile) {
  if (targetPile.length === 0) return true;
  const top = targetPile[targetPile.length - 1];
  return top.rank === card.rank + 1;
}

export default function SpiderSolitaireGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = DIFFICULTIES.some(
    (item) => item.suits === Number(requestedDifficulty),
  )
    ? Number(requestedDifficulty)
    : 1;
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [game, setGame] = useState(() => initGame(initialDifficulty));
  const [selected, setSelected] = useState(null);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [animCol, setAnimCol] = useState(null);
  const historyRef = useRef([]);
  const launchHandledRef = useRef(false);
  const soundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_KAPAI, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playCardSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const startGame = useCallback((suits, shouldHaptic = true) => {
    if (shouldHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDifficulty(suits);
    setGame(initGame(suits));
    setSelected(null);
    setWinner(null);
    historyRef.current = [];
  }, []);

  useEffect(() => {
    const suits = Number(requestedDifficulty || 1);
    if (
      launchHandledRef.current ||
      !DIFFICULTIES.some((item) => item.suits === suits)
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(suits, false);
  }, [requestedDifficulty, startGame]);

  const selectPile = useCallback((col, cardIdx) => {
    if (winner || !game) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const pile = game.tableau[col];

    if (!selected) {
      if (pile.length === 0) return;
      // 只允许选中已翻开的牌
      const firstFaceUp = pile.findIndex(c => c.faceUp);
      if (cardIdx < firstFaceUp) return;
      // 检查从 cardIdx 到末尾是否构成有效序列
      const seq = pile.slice(cardIdx);
      if (!isValidSequence(seq)) return;
      setSelected({ col, fromIdx: cardIdx });
      return;
    }

    // 同列同位置：取消选中
    if (selected.col === col && selected.fromIdx === cardIdx) {
      setSelected(null);
      return;
    }

    // 保存状态用于撤销
    const snapshot = JSON.parse(JSON.stringify({
      tableau: game.tableau, stock: game.stock,
      completed: game.completed, score: game.score, moves: game.moves,
    }));

    const srcPile = game.tableau[selected.col];
    const seq = srcPile.slice(selected.fromIdx);
    if (!isValidSequence(seq)) { setSelected(null); return; }

    const newGame = {
      ...game,
      stock: [...game.stock],
      tableau: game.tableau.map(p => p.map(c => ({ ...c }))),
    };
    const src = newGame.tableau[selected.col];
    const dst = newGame.tableau[col];
    const movSeq = src.slice(selected.fromIdx);

    if (!canPlaceOn(movSeq[0], dst)) {
      // 尝试在目标列重新选择
      const tFaceUp = dst.findIndex(c => c.faceUp);
      if (dst.length > 0 && cardIdx >= tFaceUp && cardIdx < dst.length) {
        const tSeq = dst.slice(cardIdx);
        if (isValidSequence(tSeq)) { setSelected({ col, fromIdx: cardIdx }); return; }
      }
      setSelected(null);
      return;
    }

    // 执行移动
    src.splice(selected.fromIdx, movSeq.length);
    dst.push(...movSeq);

    // 翻开源列顶部牌
    if (src.length > 0 && !src[src.length - 1].faceUp) {
      src[src.length - 1].faceUp = true;
    }

    newGame.moves++;
    newGame.score = Math.max(0, newGame.score - 1);
    setSelected(null);
    playCardSound();
    setGame(newGame);
    historyRef.current.push(snapshot);

    // 检查完成序列
    checkComplete(newGame);
  }, [game, selected, winner, playCardSound]);

  const checkComplete = (g) => {
    let changed = false;
    for (let i = 0; i < COLS; i++) {
      const pile = g.tableau[i];
      if (pile.length < 13) continue;
      const last13 = pile.slice(pile.length - 13);
      // K to A descending all same suit
      if (last13[0].rank === 12 && isValidSequence(last13)) {
        const allSameSuit = last13.every(c => c.suit === last13[0].suit);
        if (allSameSuit) {
          pile.splice(pile.length - 13, 13);
          g.completed++;
          g.score += 100;
          changed = true;
          if (pile.length > 0 && !pile[pile.length - 1].faceUp) {
            pile[pile.length - 1].faceUp = true;
          }
          setAnimCol(i);
          setTimeout(() => setAnimCol(null), 400);
        }
      }
    }
    if (changed) {
      setGame({ ...g });
      if (g.completed >= TOTAL_SETS) setWinner(true);
    }
  };

  const dealNewRow = useCallback(() => {
    if (winner || !game || game.stock.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const hasEmpty = game.tableau.some(p => p.length === 0);
    if (hasEmpty) {
      alert('所有列必须至少有一张牌才能发牌');
      return;
    }

    const snapshot = JSON.parse(JSON.stringify({
      tableau: game.tableau, stock: game.stock,
      completed: game.completed, score: game.score, moves: game.moves,
    }));
    historyRef.current.push(snapshot);

    const newGame = {
      ...game,
      stock: [...game.stock],
      tableau: game.tableau.map(p => p.map(c => ({ ...c }))),
    };
    for (let col = 0; col < COLS; col++) {
      if (newGame.stock.length === 0) break;
      const card = newGame.stock.pop();
      card.faceUp = true;
      newGame.tableau[col].push(card);
    }
    newGame.moves++;
    setGame(newGame);
    setSelected(null);
  }, [game, winner]);

  const undo = useCallback(() => {
    if (historyRef.current.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const prev = historyRef.current.pop();
    setGame(prev);
    setSelected(null);
  }, []);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (difficulty) { setGame(initGame(difficulty)); setSelected(null); setWinner(null); historyRef.current = []; }
  };

  // 难度选择
  if (!difficulty) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity onPress={() => router.back()}><Text style={st.backText}>← 返回</Text></TouchableOpacity>
          <Text style={st.title}>蜘蛛纸牌</Text>
          <View style={{ width: 50 }} />
        </View>
        <View style={st.modeWrap}>
          <Text style={st.modeTitle}>选择难度</Text>
          {DIFFICULTIES.map((d) => (
            <TouchableOpacity key={d.suits} style={st.modeBtn} onPress={() => startGame(d.suits)} activeOpacity={0.7}>
              <Text style={st.modeLabel}>{d.label}</Text>
              <Text style={st.modeDesc}>{d.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  if (!game) return null;

  const stockDeals = Math.floor(game.stock.length / COLS);

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      {/* 顶栏 */}
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => { setDifficulty(null); setGame(null); }}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>蜘蛛 {DIFFICULTIES.find(d => d.suits === difficulty)?.label}</Text>
        <View style={st.topActions}>
          <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={st.smallBtn} onPress={restart}>
            <Text style={st.smallBtnText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 状态栏 */}
      <View style={st.statusRow}>
        <Text style={st.statusText}>✅ {game.completed}/{TOTAL_SETS}</Text>
        <Text style={st.statusText}>💰 {game.score}</Text>
        <TouchableOpacity style={[st.undoBtn, historyRef.current.length === 0 && st.disabled]} onPress={undo} disabled={historyRef.current.length === 0}>
          <Text style={st.undoText}>↩ 撤销</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[st.dealBtn, (game.stock.length === 0 || game.tableau.some(p => p.length === 0)) && st.disabled]}
          onPress={dealNewRow}
          disabled={game.stock.length === 0}
        >
          <Text style={st.dealBtnText}>发牌 {stockDeals > 0 ? `(${stockDeals})` : ''}</Text>
        </TouchableOpacity>
      </View>

      {/* 牌列：水平滚动 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: height * 0.75 }}
        contentContainerStyle={st.boardScroll}
      >
        {game.tableau.map((pile, pi) => {
          let pileHeight = CARD_H;
          for (let i = 1; i < pile.length; i++) {
            pileHeight += pile[i].faceUp ? FACE_OVERLAP : BACK_OVERLAP;
          }
          return (
          <View key={`col-${pi}`} style={[st.col, { width: CARD_W + 4, height: Math.max(pileHeight, CARD_H) + 8 }]}>
            {pile.length === 0 ? (
              <TouchableOpacity style={[st.emptyCol, { width: CARD_W, height: CARD_H }]} onPress={() => selected && selectPile(pi, 0)} activeOpacity={0.7}>
                <Text style={st.emptyText}>+</Text>
              </TouchableOpacity>
            ) : (
              pile.map((card, ci) => {
                const faceUp = card.faceUp;
                const isSelected = selected && selected.col === pi && ci >= selected.fromIdx;
                let top = 0;
                for (let i = 0; i < ci; i++) {
                  top += pile[i].faceUp ? FACE_OVERLAP : BACK_OVERLAP;
                }
                return (
                  <TouchableOpacity
                    key={card.id}
                    onPress={() => selectPile(pi, ci)}
                    activeOpacity={0.8}
                    style={[{ position: 'absolute', top, left: 0 }]}
                  >
                    <View style={[
                      st.card,
                      { width: CARD_W, height: CARD_H },
                      faceUp ? st.cardFace : st.cardBack,
                      isSelected && st.cardSelected,
                      animCol === pi && st.cardGlow,
                    ]}>
                      {faceUp ? (
                        <>
                          <View style={[st.cardCorner, { left: 4, top: 3 }]}>
                            <Text style={[st.cornerRank, { color: COLORS[card.suit] }]}>{RANKS[card.rank]}</Text>
                            <Text style={[st.cornerSuit, { color: COLORS[card.suit] }]}>{card.suit}</Text>
                          </View>
                          <Text style={[st.cardSuit, { color: COLORS[card.suit] }]}>{card.suit}</Text>
                          <View style={[st.cardCorner, { right: 4, bottom: 3 }]}>
                            <Text style={[st.cornerRank, { color: COLORS[card.suit] }]}>{RANKS[card.rank]}</Text>
                            <Text style={[st.cornerSuit, { color: COLORS[card.suit] }]}>{card.suit}</Text>
                          </View>
                        </>
                      ) : (
                        <Text style={st.backPattern}>♠</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )})}
      </ScrollView>

      {winner && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>恭喜通关！</Text>
            <Text style={st.overlaySub}>完成 {TOTAL_SETS} 组 · 得分 {game.score}</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}><Text style={st.overlayBtnText}>再来一局</Text></TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => router.back()}>
              <Text style={st.overlayBackText}>返回列表</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>蜘蛛纸牌 · 玩法介绍</Text>
              <Text style={st.helpText}>
                目标：将 104 张牌整理成 8 组 K→A 的同花色降序序列。{'\n\n'}
                规则：{'\n'}
                · 点击选中一张或多张构成降序同花色的连续牌{'\n'}
                · 再点击目标列：目标列顶牌须比移动牌组底牌大一级{'\n'}
                · 空列可放置任意牌或序列{'\n'}
                · K→A 同花色完整序列自动移除并计分{'\n'}
                · 所有列都有牌时才能发新牌（每列发 1 张）{'\n\n'}
                难度：{'\n'}
                · 1花色（简单）：所有牌同花色{'\n'}
                · 2花色（中等）：两种花色交替{'\n'}
                · 4花色（困难）：四种花色混合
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
  container: { flex: 1, backgroundColor: '#1b5e20' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 10 },
  backText: { fontSize: 16, color: '#a5d6a7', fontWeight: '600' },
  title: { fontSize: 19, fontWeight: 'bold', color: '#fff' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  smallBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  smallBtnText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },

  modeWrap: { flex: 1, paddingHorizontal: 24, paddingTop: 50 },
  modeTitle: { fontSize: 24, fontWeight: 'bold', color: '#fff', textAlign: 'center', marginBottom: 30 },
  modeBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 20, paddingVertical: 18, borderRadius: 14, marginBottom: 12 },
  modeLabel: { fontSize: 20, fontWeight: '700', color: '#fff' },
  modeDesc: { fontSize: 15, color: '#a5d6a7', fontWeight: '500' },

  statusRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 6 },
  statusText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  undoBtn: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  undoText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  dealBtn: { backgroundColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 14, paddingVertical: 5, borderRadius: 14 },
  dealBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  disabled: { opacity: 0.3 },

  boardScroll: { paddingHorizontal: 4, paddingBottom: 10, paddingTop: 4, alignItems: 'flex-start' },
  col: { alignItems: 'center', marginRight: cardGap },

  card: { borderRadius: 6, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
  cardBack: { backgroundColor: '#1a237e' },
  backPattern: { fontSize: 16, color: 'rgba(255,255,255,0.12)', fontWeight: '900' },
  cardFace: { backgroundColor: '#fafafa' },
  cardSelected: { borderColor: '#ffa726', borderWidth: 2.5, transform: [{ translateY: -2 }], shadowColor: '#ffa726', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 6, elevation: 8, zIndex: 10 },
  cardGlow: { borderColor: '#4caf50', borderWidth: 2, backgroundColor: '#e8f5e9' },
  cardCorner: { position: 'absolute', alignItems: 'center' },
  cornerRank: { fontSize: 13, fontWeight: '700', lineHeight: 14 },
  cornerSuit: { fontSize: 9 },
  cardSuit: { fontSize: 22 },

  emptyCol: { borderRadius: 5, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: 'rgba(255,255,255,0.3)', fontSize: 22, fontWeight: '300' },

  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  overlayCard: { backgroundColor: '#fff', borderRadius: 24, padding: 36, alignItems: 'center', minWidth: 260 },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySub: { fontSize: 15, color: '#888', marginBottom: 20 },
  overlayBtn: { backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12, borderRadius: 24, marginBottom: 10 },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },

  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7, width: isTablet ? 500 : undefined },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
