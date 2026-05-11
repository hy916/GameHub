import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, faceUp: true });
    }
  }
  return deck;
}

function shuffle(deck) {
  const d = [...deck];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function cardValue(rank) {
  if (rank === 'A') return 11;
  if (['K', 'Q', 'J'].includes(rank)) return 10;
  return parseInt(rank);
}

function handValue(hand) {
  let sum = 0;
  let aces = 0;
  for (const card of hand) {
    if (!card.faceUp) continue;
    sum += cardValue(card.rank);
    if (card.rank === 'A') aces++;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

function cardLabel(card) {
  if (!card.faceUp) return '🂠';
  return card.suit + card.rank;
}

function cardColor(card) {
  if (!card.faceUp) return '#999';
  return card.suit === '♥' || card.suit === '♦' ? '#e53935' : '#333';
}

export default function Blackjack() {
  const [deck, setDeck] = useState(() => shuffle(createDeck()));
  const [playerHand, setPlayerHand] = useState([]);
  const [dealerHand, setDealerHand] = useState([]);
  const [chips, setChips] = useState(500);
  const [bet, setBet] = useState(50);
  const [gameState, setGameState] = useState('betting'); // betting | playing | dealerTurn | over
  const [message, setMessage] = useState('请下注');
  const [showOverlay, setShowOverlay] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const isTablet = width >= 768;
  const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
  const MIN_BTN = width >= 768 ? 64 : 48;

  const startRound = useCallback(() => {
    if (chips < bet) {
      setMessage('余额不足！');
      return;
    }
    let d = shuffle(createDeck());
    const pHand = [d.pop(), d.pop()];
    const dHand = [{ ...d.pop(), faceUp: true }, { ...d.pop(), faceUp: false }];
    setDeck(d);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setChips((c) => c - bet);
    setGameState('playing');
    setMessage('请选择操作');
    setShowOverlay(false);

    const pVal = handValue(pHand);
    if (pVal === 21) {
      const dVal = handValue([{ ...dHand[0] }, { ...dHand[1], faceUp: true }]);
      let msg = '';
      let payout = 1.5;
      if (handValue([{ ...dHand[0] }, { ...dHand[1], faceUp: true }]) === 21) {
        msg = '双方都21点！平局';
        payout = 1;
      } else {
        msg = 'Blackjack！你赢了！';
      }
      setTimeout(() => {
        setDealerHand([{ ...dHand[0], faceUp: true }, { ...dHand[1], faceUp: true }]);
        setChips((c) => c + Math.floor(bet * payout));
        setGameState('over');
        setMessage(msg);
        setShowOverlay(true);
      }, 800);
    }
  }, [chips, bet]);

  const hit = useCallback(() => {
    if (gameState !== 'playing') return;
    const d = [...deck];
    const pHand = [...playerHand, d.pop()];
    setDeck(d);
    setPlayerHand(pHand);
    const val = handValue(pHand);
    if (val > 21) {
      setGameState('over');
      setMessage('爆牌了！你输了');
      setShowOverlay(true);
    } else if (val === 21) {
      stand();
    }
  }, [deck, playerHand, gameState]);

  const stand = useCallback(() => {
    if (gameState !== 'playing') return;
    setGameState('dealerTurn');

    let d = [...deck];
    let dHand = dealerHand.map((c) => ({ ...c, faceUp: true }));
    let val = handValue(dHand);

    const interval = setInterval(() => {
      if (val < 17) {
        dHand = [...dHand, d.pop()];
        val = handValue(dHand);
        setDeck(d);
        setDealerHand(dHand);
      } else {
        clearInterval(interval);
        const pVal = handValue(playerHand);
        const dVal = handValue(dHand);
        let msg = '';
        let payout = 0;
        if (dVal > 21) {
          msg = '庄家爆牌！你赢了！';
          payout = 2;
        } else if (pVal > dVal) {
          msg = '你赢了！';
          payout = 2;
        } else if (pVal === dVal) {
          msg = '平局！';
          payout = 1;
        } else {
          msg = '你输了！';
          payout = 0;
        }
        setMessage(msg);
        setChips((c) => c + (payout > 0 ? Math.floor(bet * payout) : 0));
        setGameState('over');
        setShowOverlay(true);
      }
    }, 700);

    return () => clearInterval(interval);
  }, [deck, dealerHand, gameState, playerHand, bet]);

  const processStand = useCallback(() => {
    stand();
  }, [stand]);

  const betAmounts = [10, 25, 50, 100];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>21点</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.restartBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setChips(500);
            setGameState('betting');
            setPlayerHand([]);
            setDealerHand([]);
            setMessage('请下注');
            setShowOverlay(false);
          }}
        >
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.chipRow}>
        <Text style={styles.chipText}>💰 {chips}</Text>
        {gameState === 'betting' && (
          <View style={styles.betRow}>
            {betAmounts.map((b) => (
              <TouchableOpacity
                key={b}
                style={[styles.betBtn, { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 }, bet === b && styles.betBtnActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setBet(b); }}
              >
                <Text style={[styles.betBtnText, bet === b && styles.betBtnTextActive]}>
                  {b}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <View style={styles.gameArea}>
        {/* Dealer */}
        <View style={styles.handSection}>
          <Text style={styles.handLabel}>庄家</Text>
          <View style={styles.handValue}>
            <Text style={styles.handValueText}>
              {dealerHand.length > 0
                ? gameState === 'playing'
                  ? cardValue(dealerHand[0].rank)
                : handValue(dealerHand)
                : '-'}
            </Text>
          </View>
          <View style={styles.cardsRow}>
            {dealerHand.map((card, i) => (
              <View key={i} style={[styles.card, styles.cardSmall]}>
                <Text style={[styles.cardText, { color: cardColor(card) }]}>
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {dealerHand.length === 0 && (
              <View style={[styles.card, styles.cardSmall, styles.cardEmpty]}>
                <Text style={styles.cardEmptyText}>🂠</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.divider} />

        {/* Player */}
        <View style={styles.handSection}>
          <Text style={styles.handLabel}>你</Text>
          <View style={styles.handValue}>
            <Text style={styles.handValueText}>
              {playerHand.length > 0 ? handValue(playerHand) : '-'}
            </Text>
          </View>
          <View style={styles.cardsRow}>
            {playerHand.map((card, i) => (
              <View key={i} style={styles.card}>
                <Text style={[styles.cardText, { color: cardColor(card) }]}>
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {playerHand.length === 0 && (
              <View style={[styles.card, styles.cardEmpty]}>
                <Text style={styles.cardEmptyText}>🂠</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <Text style={styles.msg}>{message}</Text>

      <View style={styles.actions}>
        {gameState === 'betting' && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#43a047', minHeight: MIN_BTN }]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); startRound(); }}
          >
            <Text style={styles.actionBtnText}>🎲 发牌 (下注{bet})</Text>
          </TouchableOpacity>
        )}
        {gameState === 'playing' && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#e53935', minHeight: MIN_BTN }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); hit(); }}
            >
              <Text style={styles.actionBtnText}>🃏 要牌</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#42a5f5', minHeight: MIN_BTN }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); stand(); }}
            >
              <Text style={styles.actionBtnText}>✋ 停牌</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {showOverlay && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>
              {message.includes('赢') ? '🎉' : message.includes('平') ? '🤝' : '😞'}
            </Text>
            <Text style={styles.overlayTitle}>
              {message.includes('爆牌') ? '你爆牌了！' : message}
            </Text>
            <Text style={styles.overlaySubtitle}>
              剩余筹码：{chips}
            </Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { minHeight: MIN_BTN }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowOverlay(false);
                setGameState('betting');
                setPlayerHand([]);
                setDealerHand([]);
                setMessage('请下注');
              }}
            >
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
              <Text style={styles.helpText}>选择筹码下注后发牌。目标是让手牌点数接近21点，超过则爆牌。A=1或11，JQK=10。可选择要牌或停牌，庄家不到17点必须继续要牌。</Text>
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
  chipRow: { alignItems: 'center', paddingVertical: 6 },
  chipText: { fontSize: 22, fontWeight: '700', color: '#e53935' },
  betRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  betBtn: {
    width: 44, height: 32, borderRadius: 16,
    backgroundColor: '#e8dcc8', justifyContent: 'center', alignItems: 'center',
  },
  betBtnActive: { backgroundColor: '#42a5f5' },
  betBtnText: { fontSize: 14, fontWeight: '700', color: '#555' },
  betBtnTextActive: { color: '#fff' },
  gameArea: {
    marginHorizontal: 16, backgroundColor: '#2e7d32', borderRadius: 20,
    paddingVertical: 16, paddingHorizontal: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15, shadowRadius: 6, elevation: 4,
  },
  handSection: {
    alignItems: 'center', paddingVertical: 8,
  },
  handLabel: { fontSize: 14, fontWeight: '700', color: '#fff' },
  handValue: {
    backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 2, marginVertical: 4,
  },
  handValueText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  cardsRow: {
    flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 4,
  },
  card: {
    width: 56, height: 80, borderRadius: 8,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 2, elevation: 3,
    borderWidth: 1, borderColor: '#ddd',
  },
  cardSmall: { width: 44, height: 64 },
  cardEmpty: { backgroundColor: '#f0f0f0', borderStyle: 'dashed' },
  cardEmptyText: { fontSize: 20, color: '#ccc' },
  cardText: { fontSize: 22, fontWeight: '700' },
  divider: {
    height: 1, backgroundColor: 'rgba(255,255,255,0.3)', marginVertical: 8,
  },
  msg: {
    textAlign: 'center', fontSize: 16, fontWeight: '600', color: '#e53935',
    paddingVertical: 8, minHeight: 32,
  },
  actions: { alignItems: 'center', paddingVertical: 8 },
  actionRow: { flexDirection: 'row', gap: 16 },
  actionBtn: {
    paddingHorizontal: 32, paddingVertical: 14, borderRadius: 28,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15, shadowRadius: 4, elevation: 3,
  },
  actionBtnText: { fontSize: 18, fontWeight: '700', color: '#fff' },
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
  overlayTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#ff4578', fontWeight: '600', marginBottom: 16 },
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
