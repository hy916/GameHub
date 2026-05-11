import { router } from 'expo-router';
import { useCallback, useState } from 'react';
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

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const MIN_TOUCH = width >= 768 ? 64 : 48;
const COLS = 10;
const CARD_W = Math.max(Math.min(Math.floor((width - 24) / COLS), 50), MIN_TOUCH);
const CARD_H = CARD_W * 1.45;
const SUIT = '♠'; // Single suit for simplicity

const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];

function createDeck() {
  const deck = [];
  for (let i = 0; i < 8; i++) { // 8 full sets of single suit = 104 cards
    for (let r = 0; r < 13; r++) {
      deck.push({ rank: r, faceUp: false, id: `${i}-${r}` });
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

function initGame() {
  const deck = shuffle(createDeck());
  const tableau = Array.from({ length: COLS }, () => []);
  // Deal: 4 columns get 6 cards, 6 columns get 5 cards (total 54)
  const dealCounts = [6,6,6,6,5,5,5,5,5,5];
  for (let col = 0; col < COLS; col++) {
    for (let j = 0; j < dealCounts[col]; j++) {
      const card = deck.pop();
      card.faceUp = j === dealCounts[col] - 1;
      tableau[col].push(card);
    }
  }
  return {
    stock: deck.map(c => ({ ...c, faceUp: false })), // remaining 50 cards
    tableau,
    completed: 0, // number of completed sets
  };
}

function isInSequence(cards) {
  // Check if cards (from top to bottom) form a descending same-suit sequence
  for (let i = cards.length - 1; i > 0; i--) {
    if (cards[i - 1].rank !== cards[i].rank + 1) return false;
  }
  return true;
}

function getMovableSequence(pile, fromIdx) {
  // Return the sequence of face-up cards from fromIdx to end that form a valid sequence
  const cards = pile.slice(fromIdx);
  if (!isInSequence(cards)) return [];
  return cards;
}

function canPlace(card, targetPile) {
  if (targetPile.length === 0) return true;
  const top = targetPile[targetPile.length - 1];
  return top.rank === card.rank + 1;
}

export default function SpiderSolitaireGame() {
  const [game, setGame] = useState(initGame);
  const [selected, setSelected] = useState(null); // { col, fromIdx }
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const selectPile = useCallback((col, cardIdx) => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const pile = game.tableau[col];

    // If no selection
    if (!selected) {
      if (pile.length === 0) return;
      // Find all face-up cards from cardIdx
      const faceUpIdx = pile.findIndex(c => c.faceUp);
      if (cardIdx < faceUpIdx) return;
      const seq = getMovableSequence(pile, cardIdx);
      if (seq.length === 0) return;
      setSelected({ col, fromIdx: cardIdx });
      return;
    }

    // We have a selection - try to move
    if (selected.col === col && selected.fromIdx === cardIdx) {
      // Deselect
      setSelected(null);
      return;
    }

    const srcPile = game.tableau[selected.col];
    const seq = getMovableSequence(srcPile, selected.fromIdx);
    if (seq.length === 0) {
      setSelected(null);
      return;
    }

    const newGame = {
      ...game,
      stock: [...game.stock],
      tableau: game.tableau.map(p => [...p]),
    };

    const targetPile = newGame.tableau[col];

    if (canPlace(seq[0], targetPile)) {
      // Move the sequence
      const removed = srcPile.splice(selected.fromIdx, seq.length);
      targetPile.push(...removed);

      // Flip top of source if needed
      if (srcPile.length > 0 && !srcPile[srcPile.length - 1].faceUp) {
        srcPile[srcPile.length - 1].faceUp = true;
      }

      setSelected(null);
      setGame(newGame);

      // Check for completed sequence (K to A, 13 cards)
      checkComplete(newGame);
      return;
    }

    // Try selecting on target pile instead
    const targetFaceUpIdx = targetPile.findIndex(c => c.faceUp);
    if (targetPile.length > 0 && cardIdx >= targetFaceUpIdx && cardIdx < targetPile.length) {
      const targetSeq = getMovableSequence(targetPile, cardIdx);
      if (targetSeq.length > 0) {
        setSelected({ col, fromIdx: cardIdx });
        return;
      }
    }

    setSelected(null);
  }, [game, selected, winner]);

  const checkComplete = (g) => {
    let completed = g.completed;
    const newTableau = g.tableau.map(p => [...p]);
    for (let i = 0; i < COLS; i++) {
      const pile = newTableau[i];
      const faceUpIdx = pile.findIndex(c => c.faceUp);
      if (faceUpIdx === -1) continue;
      if (pile.length - faceUpIdx >= 13) {
        const seq = pile.slice(pile.length - 13);
        if (seq[0].rank === 12 && isInSequence(seq)) { // K to A
          pile.splice(pile.length - 13, 13);
          completed++;
          // Flip top
          if (pile.length > 0 && !pile[pile.length - 1].faceUp) {
            pile[pile.length - 1].faceUp = true;
          }
        }
      }
    }
    if (completed !== g.completed) {
      setGame({ ...g, tableau: newTableau, completed });
      if (completed >= 8) setWinner(true);
    }
  };

  const dealNewRow = useCallback(() => {
    if (winner || game.stock.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    // Can only deal if no empty columns
    const hasEmpty = game.tableau.some(p => p.length === 0);
    if (hasEmpty) return;

    const newGame = {
      ...game,
      stock: [...game.stock],
      tableau: game.tableau.map(p => [...p]),
    };

    for (let col = 0; col < COLS; col++) {
      if (newGame.stock.length === 0) break;
      const card = newGame.stock.pop();
      card.faceUp = true;
      newGame.tableau[col].push(card);
    }

    setGame(newGame);
    setSelected(null);
  }, [game, winner]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGame(initGame());
    setSelected(null);
    setWinner(null);
  };

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={s.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={s.title}>蜘蛛纸牌</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.restartBtn} onPress={restart}>
          <Text style={s.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      {/* Status */}
      <View style={s.statusRow}>
        <Text style={s.statusText}>完成: {game.completed}/8</Text>
        <TouchableOpacity
          style={[s.dealBtn, game.stock.length === 0 && s.dealBtnDisabled]}
          onPress={dealNewRow}
          disabled={game.stock.length === 0}
          activeOpacity={0.7}
        >
          <Text style={s.dealBtnText}>发牌 ({Math.floor(game.stock.length / COLS)})</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.mainScroll} showsVerticalScrollIndicator={false}>
        <View style={s.tableauRow}>
          {game.tableau.map((pile, pi) => (
            <View key={`col-${pi}`} style={s.tableauCol}>
              {pile.map((card, ci) => {
                const faceUpIdx = pile.findIndex(c => c.faceUp);
                const isFaceUp = card.faceUp;
                const isInSelection = selected && selected.col === pi && ci >= selected.fromIdx;
                const isLast = ci === pile.length - 1;

                return (
                  <TouchableOpacity
                    key={card.id}
                    onPress={() => selectPile(pi, ci)}
                    activeOpacity={0.7}
                  >
                    <View style={[
                      s.card,
                      isFaceUp ? s.cardFace : s.cardBack,
                      {
                        marginTop: ci > 0 ? (isFaceUp ? 22 : 12) : 0,
                        borderColor: isInSelection ? '#ffa726' : isFaceUp ? '#ccc' : '#0d47a1',
                        borderWidth: isInSelection ? 2.5 : 1,
                        marginLeft: isInSelection ? -2 : 0,
                      },
                    ]}>
                      {isFaceUp ? (
                        <Text style={[s.cardRank, {
                          color: '#212121',
                        }]}>
                          {RANKS[card.rank]}{SUIT}
                        </Text>
                      ) : (
                        <Text style={s.cardBackSym}>{'♠'}</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
              {pile.length === 0 && (
                <TouchableOpacity
                  style={[s.emptyCol]}
                  onPress={() => {
                    if (selected) selectPile(pi, 0);
                  }}
                  activeOpacity={0.7}
                />
              )}
            </View>
          ))}
        </View>
      </ScrollView>

      {winner && (
        <View style={s.overlay}>
          <View style={s.overlayCard}>
            <Text style={s.overlayEmoji}>🎉</Text>
            <Text style={s.overlayTitle}>你赢了！</Text>
            <TouchableOpacity style={s.overlayBtn} onPress={restart}>
              <Text style={s.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={s.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>蜘蛛纸牌使用8组同花色的104张牌。目标是在10列中按K到A的顺序整理出8组完整同花顺。点击已翻开的牌可选择连续递减序列，将其拖动到比目标列顶部大一级的牌上。当一组K到A完成后会自动移出。点击发牌可为每列增加一张新牌（前提是所有列非空）。完成8组即为获胜。</Text>
            </ScrollView>
            <TouchableOpacity style={s.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1b5e20' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#a5d6a7', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  statusRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 6,
  },
  statusText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  dealBtn: {
    backgroundColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 16,
  },
  dealBtnDisabled: { opacity: 0.3 },
  dealBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  mainScroll: { paddingHorizontal: 4, paddingBottom: 40 },
  tableauRow: { flexDirection: 'row', gap: 2, alignItems: 'flex-start' },
  tableauCol: { flex: 1, alignItems: 'center' },
  card: {
    width: CARD_W, height: CARD_H, borderRadius: 4,
    justifyContent: 'center', alignItems: 'center',
  },
  cardBack: {
    backgroundColor: '#1a237e',
    borderWidth: 1, borderColor: '#0d47a1',
  },
  cardBackSym: { fontSize: 14, color: '#fff' },
  cardFace: {
    backgroundColor: '#fff',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
  },
  cardRank: { fontSize: 11, fontWeight: '700' },
  emptyCol: {
    width: CARD_W, height: CARD_H, borderRadius: 4,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)',
    borderStyle: 'dashed',
  },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 16 },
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
