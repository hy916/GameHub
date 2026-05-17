import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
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

const SOUND_KAPAI = require("../../../assets/audio/kapai.mp3");

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;

// Card dimensions: match Spider Solitaire exactly
const MIN_TOUCH = 52;
const cardGap = 2;
const COLS = 10;
const availW = Math.min(width - 16, isTablet ? 900 : width - 8);
const CARD_W = Math.max(Math.floor((availW - cardGap * (COLS - 1)) / COLS), MIN_TOUCH);
const CARD_H = Math.floor(CARD_W * 1.42);
const GAP = cardGap;
const OVERLAP_FACE = Math.floor(CARD_H * 0.22);
const OVERLAP_BACK = Math.floor(CARD_H * 0.16);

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


export default function SolitaireGame() {
  const [game, setGame] = useState(initGame);
  const [selected, setSelected] = useState(null); // { source: 'waste'|'tableau'|'foundation', pileIdx, cardIdx }
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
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
            playCardSound();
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
            playCardSound();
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
    [game, selected, winner, playCardSound],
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

  const Card = ({ card, source, pileIdx, cardIdx, offsetY }) => {
    if (!card.faceUp) {
      return (
        <View style={[st.card, st.cardBack, { marginTop: offsetY || 0 }]}>
          <Text style={st.cardBackText}>{"♠"}</Text>
        </View>
      );
    }

    const suitStr = SUITS[card.suit];
    const rankStr = RANKS[card.rank];
    const color = isRed(card.suit) ? "#d32f2f" : "#1a1a1a";
    const sel = isSelected(source, pileIdx, cardIdx);

    return (
      <View
        style={[
          st.card,
          st.cardFace,
          { marginTop: offsetY || 0 },
          sel && st.cardSelected,
        ]}
      >
        <View style={[st.cardCorner, { left: 4, top: 3 }]}>
          <Text style={[st.cornerRank, { color }]}>{rankStr}</Text>
          <Text style={[st.cornerSuit, { color }]}>{suitStr}</Text>
        </View>
        <Text style={[st.cardSuit, { color }]}>{suitStr}</Text>
        <View style={[st.cardCorner, { right: 4, bottom: 3 }]}>
          <Text style={[st.cornerRank, { color }]}>{rankStr}</Text>
          <Text style={[st.cornerSuit, { color }]}>{suitStr}</Text>
        </View>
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
                <Text style={st.cardBackText}>{"♠"}</Text>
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
            {wasteCards.map((card) => (
              <Card
                key={card.id}
                card={card}
                source="waste"
                pileIdx={0}
                cardIdx={game.waste.length - 1}
                offsetY={0}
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
          style={{ maxHeight: height * 0.75 }}
          contentContainerStyle={st.boardScroll}
        >
          {game.tableau.map((pile, pi) => {
            let pileHeight = CARD_H;
            for (let i = 1; i < pile.length; i++) {
              pileHeight += pile[i].faceUp ? OVERLAP_FACE : OVERLAP_BACK;
            }
            return (
              <View
                key={`t-${pi}`}
                style={[
                  st.tableauPile,
                  { height: Math.max(pileHeight, CARD_H) + 8 },
                ]}
              >
                {pile.length === 0 ? (
                  <TouchableOpacity
                    style={[st.emptySlot, { width: CARD_W, height: CARD_H }]}
                    onPress={() => {
                      if (selected) selectCard("tableau", pi, 0);
                    }}
                    activeOpacity={0.7}
                  />
                ) : (
                  pile.map((card, ci) => {
                    const faceUp = card.faceUp;
                    const sel = isSelected("tableau", pi, ci);
                    let top = 0;
                    for (let i = 0; i < ci; i++) {
                      top += pile[i].faceUp ? OVERLAP_FACE : OVERLAP_BACK;
                    }
                    const suitStr = SUITS[card.suit];
                    const rankStr = RANKS[card.rank];
                    const color = isRed(card.suit)
                      ? "#d32f2f"
                      : "#1a1a1a";

                    return (
                      <TouchableOpacity
                        key={card.id}
                        onPress={() => selectCard("tableau", pi, ci)}
                        activeOpacity={0.8}
                        style={[{ position: "absolute", top, left: 0 }]}
                      >
                        {!faceUp ? (
                          <View style={[st.card, st.cardBack]}>
                            <Text style={st.cardBackText}>{"♠"}</Text>
                          </View>
                        ) : (
                          <View
                            style={[
                              st.card,
                              st.cardFace,
                              sel && st.cardSelected,
                            ]}
                          >
                            <View style={[st.cardCorner, { left: 4, top: 3 }]}>
                              <Text style={[st.cornerRank, { color }]}>
                                {rankStr}
                              </Text>
                              <Text style={[st.cornerSuit, { color }]}>
                                {suitStr}
                              </Text>
                            </View>
                            <Text style={[st.cardSuit, { color }]}>
                              {suitStr}
                            </Text>
                            <View
                              style={[
                                st.cardCorner,
                                { right: 4, bottom: 3 },
                              ]}
                            >
                              <Text style={[st.cornerRank, { color }]}>
                                {rankStr}
                              </Text>
                              <Text style={[st.cornerSuit, { color }]}>
                                {suitStr}
                              </Text>
                            </View>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            );
          })}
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
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },
  smallCard: { width: CARD_W, height: CARD_H },
  cardBack: {
    backgroundColor: "#1a237e",
  },
  cardBackText: { fontSize: 16, color: "rgba(255,255,255,0.12)", fontWeight: "900" },
  cardFace: {
    backgroundColor: "#fafafa",
  },
  cardCorner: { position: "absolute", alignItems: "center" },
  cornerRank: { fontSize: 13, fontWeight: "700", lineHeight: 14 },
  cornerSuit: { fontSize: 9 },
  cardSuit: { fontSize: 22 },
  cardSelected: {
    borderColor: "#ffa726",
    borderWidth: 2.5,
    transform: [{ translateY: -2 }],
    shadowColor: "#ffa726",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 8,
    zIndex: 10,
  },
  emptySlot: {
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.3)",
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
  },
  countText: { fontSize: 10, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  boardScroll: { paddingHorizontal: 4, paddingBottom: 10, paddingTop: 4, alignItems: "flex-start" },
  tableauPile: { width: CARD_W + 4, alignItems: "center", marginRight: GAP },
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
