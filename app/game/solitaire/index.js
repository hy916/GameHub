import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const MIN_TOUCH = width >= 768 ? 64 : 48;
// Card dimensions: large for visibility, icon text stays fixed size
// Cards wider than 7-across so horizontal scroll kicks in
const CARD_W = Math.max(Math.floor((width - 64) / 7), 68);
const CARD_H = CARD_W * 1.45;
const GAP = 4;
const OVERLAP_FACE = Math.floor(CARD_H * 0.22);
const OVERLAP_BACK = Math.floor(CARD_H * 0.12);

const SUITS = ["♠", "♥", "♣", "♦"]; // spade, heart, club, diamond
const RANKS = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

function createDeck() {
  const deck = [];
  for (let s = 0; s < 4; s++) {
    for (let r = 0; r < 13; r++) {
      deck.push({ suit: s, rank: r, faceUp: false, id: `${s}-${r}` });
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
  const tableau = [[], [], [], [], [], [], []];
  for (let i = 0; i < 7; i++) {
    for (let j = i; j < 7; j++) {
      const card = deck.pop();
      card.faceUp = i === j;
      tableau[j].push(card);
    }
  }
  return {
    stock: deck.map((c) => ({ ...c, faceUp: false })),
    waste: [],
    foundations: [[], [], [], []],
    tableau,
  };
}

function isRed(suit) {
  return suit === 1 || suit === 3; // hearts, diamonds
}

function canPlaceOnFoundation(card, foundation) {
  if (foundation.length === 0) return card.rank === 0; // Ace
  const top = foundation[foundation.length - 1];
  return top.suit === card.suit && top.rank + 1 === card.rank;
}

function canPlaceOnTableau(card, pile) {
  if (pile.length === 0) return card.rank === 12; // King
  const top = pile[pile.length - 1];
  if (!top.faceUp) return false;
  return isRed(card.suit) !== isRed(top.suit) && top.rank === card.rank + 1;
}

function getCardDisplay(card) {
  if (!card.faceUp) return { text: "🂠", color: "#1a237e" };
  const suitStr = SUITS[card.suit];
  const rankStr = RANKS[card.rank];
  const color = isRed(card.suit) ? "#d32f2f" : "#212121";
  return { text: `${rankStr}${suitStr}`, color };
}

export default function SolitaireGame() {
  const [game, setGame] = useState(initGame);
  const [selected, setSelected] = useState(null); // { source: 'waste'|'tableau'|'foundation', pileIdx, cardIdx }
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const drawCard = useCallback(() => {
    if (winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const g = {
      ...game,
      stock: [...game.stock],
      waste: [...game.waste],
      foundations: game.foundations.map((f) => [...f]),
      tableau: game.tableau.map((p) => [...p]),
    };

    if (g.stock.length === 0) {
      // Reset waste to stock
      g.stock = g.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      g.waste = [];
    } else {
      const card = g.stock.pop();
      card.faceUp = true;
      g.waste.push(card);
    }

    setGame(g);
    setSelected(null);
  }, [game, winner]);

  const selectCard = useCallback(
    (source, pileIdx, cardIdx) => {
      if (winner) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      // If already selected, try to move
      if (selected) {
        const g = {
          ...game,
          stock: [...game.stock],
          waste: [...game.waste],
          foundations: game.foundations.map((f) => [...f]),
          tableau: game.tableau.map((p) => [...p]),
        };

        let moveCards = [];
        let sourcePile;

        if (selected.source === "waste") {
          moveCards = [g.waste[g.waste.length - 1]];
          sourcePile = g.waste;
        } else if (selected.source === "tableau") {
          const pile = g.tableau[selected.pileIdx];
          moveCards = pile.slice(selected.cardIdx);
          sourcePile = pile;
        } else if (selected.source === "foundation") {
          // Can't move from foundation
          setSelected(null);
          return;
        }

        if (moveCards.length === 0) {
          setSelected(null);
          return;
        }

        const movingCard = moveCards[0];

        // Try to place on foundation
        if (source === "foundation") {
          const foundation = g.foundations[pileIdx];
          if (
            moveCards.length === 1 &&
            canPlaceOnFoundation(movingCard, foundation)
          ) {
            sourcePile.splice(
              sourcePile.length - moveCards.length,
              moveCards.length,
            );
            foundation.push(movingCard);
            // Flip top of tableau if needed
            if (
              selected.source === "tableau" &&
              sourcePile.length > 0 &&
              !sourcePile[sourcePile.length - 1].faceUp
            ) {
              sourcePile[sourcePile.length - 1].faceUp = true;
            }
            setGame(g);
            setSelected(null);
            checkWin(g);
            return;
          }
        }

        // Try to place on tableau
        if (source === "tableau") {
          const pile = g.tableau[pileIdx];
          if (canPlaceOnTableau(movingCard, pile)) {
            sourcePile.splice(
              sourcePile.length - moveCards.length,
              moveCards.length,
            );
            pile.push(...moveCards);
            if (
              selected.source === "tableau" &&
              sourcePile.length > 0 &&
              !sourcePile[sourcePile.length - 1].faceUp
            ) {
              sourcePile[sourcePile.length - 1].faceUp = true;
            }
            setGame(g);
            setSelected(null);
            checkWin(g);
            return;
          }
        }

        // If clicking same source, deselect
        if (selected.source === source && selected.pileIdx === pileIdx) {
          setSelected(null);
        } else {
          // Try selecting new card
          if (source === "waste" && g.waste.length > 0) {
            setSelected({ source: "waste", pileIdx: 0, cardIdx: 0 });
          } else if (
            source === "tableau" &&
            g.tableau[pileIdx].length > cardIdx &&
            g.tableau[pileIdx][cardIdx].faceUp
          ) {
            setSelected({ source: "tableau", pileIdx, cardIdx });
          } else {
            setSelected(null);
          }
        }
        return;
      }

      // No selection - select
      if (source === "waste" && game.waste.length > 0) {
        setSelected({ source: "waste", pileIdx: 0, cardIdx: 0 });
      } else if (
        source === "tableau" &&
        game.tableau[pileIdx].length > cardIdx &&
        game.tableau[pileIdx][cardIdx].faceUp
      ) {
        setSelected({ source: "tableau", pileIdx, cardIdx });
      } else if (source === "foundation") {
        // Select foundation top to move back
        const f = game.foundations[pileIdx];
        if (f.length > 0) {
          setSelected({ source: "foundation", pileIdx, cardIdx: f.length - 1 });
        }
      }
    },
    [game, selected, winner],
  );

  const checkWin = (g) => {
    const allHome = g.foundations.every((f) => f.length === 13);
    if (allHome) setWinner(true);
  };

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGame(initGame());
    setSelected(null);
    setWinner(null);
  };

  const isSelected = (source, pileIdx, cardIdx) => {
    if (!selected) return false;
    if (selected.source !== source || selected.pileIdx !== pileIdx)
      return false;
    if (source === "tableau") return cardIdx >= selected.cardIdx;
    return cardIdx === selected.cardIdx;
  };

  const Card = ({ card, source, pileIdx, cardIdx, offsetY, isLast }) => {
    if (!card.faceUp) {
      return (
        <View style={[st.card, st.cardBack, { marginTop: offsetY || 0 }]}>
          <Text style={st.cardBackText}>{"🂠"}</Text>
        </View>
      );
    }

    const display = getCardDisplay(card);
    const sel = isSelected(source, pileIdx, cardIdx);

    return (
      <View
        style={[
          st.card,
          st.cardFace,
          {
            marginTop: offsetY || 0,
            borderColor: sel ? "#ffa726" : "#ccc",
            borderWidth: sel ? 2.5 : 1,
            marginLeft: sel ? -2 : 0,
          },
        ]}
      >
        <Text style={[st.cardCorner, { color: display.color }]}>
          {display.text}
        </Text>
      </View>
    );
  };

  const wasteCards =
    game.waste.length > 0 ? [game.waste[game.waste.length - 1]] : [];

  return (
    <SafeAreaView style={st.container} edges={["top"]}>
      <View style={st.topBar}>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>纸牌接龙</Text>
        <TouchableOpacity
          style={st.helpBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowHelp(true);
          }}
        >
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={st.mainScroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Stock and foundations row */}
        <View style={st.topRow}>
          {/* Stock */}
          <TouchableOpacity
            onPress={drawCard}
            activeOpacity={0.7}
            style={st.stockArea}
          >
            {game.stock.length > 0 ? (
              <View style={[st.card, st.cardBack, st.smallCard]}>
                <Text style={st.cardBackText}>{"🂠"}</Text>
              </View>
            ) : (
              <View style={[st.emptySlot, st.smallCard]} />
            )}
            <Text style={st.countText}>{game.stock.length}</Text>
          </TouchableOpacity>

          {/* Waste */}
          <TouchableOpacity
            onPress={() => selectCard("waste", 0, 0)}
            activeOpacity={0.7}
            style={st.wasteArea}
          >
            {wasteCards.map((card, i) => (
              <Card
                key={card.id}
                card={card}
                source="waste"
                pileIdx={0}
                cardIdx={game.waste.length - 1}
                offsetY={0}
                isLast
              />
            ))}
            {wasteCards.length === 0 && (
              <View style={[st.emptySlot, st.smallCard]} />
            )}
          </TouchableOpacity>

          {/* Empty spacer */}
          <View style={{ width: CARD_W * 0.5 }} />

          {/* Foundations */}
          {game.foundations.map((foundation, fi) => (
            <TouchableOpacity
              key={`f-${fi}`}
              onPress={() => {
                if (foundation.length > 0) {
                  selectCard("foundation", fi, foundation.length - 1);
                } else {
                  // Try to place selected card on empty foundation
                  if (selected && selected.source === "waste") {
                    selectCard("foundation", fi, 0);
                  } else if (selected) {
                    selectCard("foundation", fi, 0);
                  }
                }
              }}
              activeOpacity={0.7}
            >
              {foundation.length > 0 ? (
                <Card
                  card={foundation[foundation.length - 1]}
                  source="foundation"
                  pileIdx={fi}
                  cardIdx={0}
                  offsetY={0}
                />
              ) : (
                <View
                  style={[st.emptySlot, st.smallCard, { borderColor: "#bbb" }]}
                />
              )}
              <Text style={st.countText}>{foundation.length}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tableau */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={st.tableauScroll}
        >
          <View style={st.tableauRow}>
            {game.tableau.map((pile, pi) => (
              <View key={`t-${pi}`} style={st.tableauPile}>
                {pile.map((card, ci) => (
                  <TouchableOpacity
                    key={card.id}
                    onPress={() => selectCard("tableau", pi, ci)}
                    activeOpacity={0.7}
                  >
                    <Card
                      card={card}
                      source="tableau"
                      pileIdx={pi}
                      cardIdx={ci}
                      offsetY={
                        ci > 0 ? (card.faceUp ? OVERLAP_FACE : OVERLAP_BACK) : 0
                      }
                      isLast={ci === pile.length - 1}
                    />
                  </TouchableOpacity>
                ))}
                {pile.length === 0 && (
                  <TouchableOpacity
                    style={[st.emptySlot, st.smallCard]}
                    onPress={() => {
                      if (selected) selectCard("tableau", pi, 0);
                    }}
                    activeOpacity={0.7}
                  />
                )}
              </View>
            ))}
          </View>
        </ScrollView>
      </ScrollView>

      {winner && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>你赢了！</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={st.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
            >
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
                将全部52张牌按花色从A到K排列到右上角的收集区即可获胜。下方7列中牌面需红黑交替、从大到小排列。点击牌库翻牌到废牌堆，可将废牌或列中的牌移动到其他列或收集区。当牌库翻完时，点击空牌库位可将废牌重新放回牌库继续游戏。
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={st.helpCloseBtn}
              onPress={() => setShowHelp(false)}
            >
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#1b5e20" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backText: { fontSize: 16, color: "#a5d6a7", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#fff" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  mainScroll: { padding: 8, paddingBottom: 40 },
  topRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    alignItems: "flex-start",
    paddingHorizontal: 4,
    gap: 4,
  },
  stockArea: { alignItems: "center" },
  wasteArea: { alignItems: "center" },
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  smallCard: { width: CARD_W, height: CARD_H },
  cardBack: {
    backgroundColor: "#1a237e",
    borderWidth: 1,
    borderColor: "#0d47a1",
  },
  cardBackText: { fontSize: 16, color: "#fff" },
  cardFace: {
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  cardCorner: {
    position: "absolute",
    top: 3,
    left: 4,
    fontSize: 12,
    fontWeight: "700",
  },
  emptySlot: {
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.4)",
    borderRadius: 5,
    borderStyle: "dashed",
  },
  countText: { fontSize: 10, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  tableauScroll: { paddingBottom: CARD_H * 0.8 },
  tableauRow: {
    flexDirection: "row",
    marginTop: 12,
    gap: GAP,
  },
  tableauPile: { width: CARD_W + GAP, alignItems: "center" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 36,
    alignItems: "center",
    minWidth: 260,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  overlayBtn: {
    backgroundColor: "#42a5f5",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: "#888", fontSize: 14 },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  helpCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
