import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const SOUND_KAPAI = require("../../../assets/audio/kapai.mp3");

const { width, height } = Dimensions.get("window");
const TABLEAU_COLS = 7;
const TOP_ROW_SLOTS = 7;
const CARD_GAP = 4;
const BOARD_PADDING = 8;
const MIN_CARD_W = 44;
const MAX_CARD_W = 86;
const availW = Math.min(width - BOARD_PADDING * 2, 900);
const CARD_W = Math.min(
  Math.max(
    Math.floor((availW - CARD_GAP * (TOP_ROW_SLOTS - 1)) / TOP_ROW_SLOTS),
    MIN_CARD_W,
  ),
  MAX_CARD_W,
);
const CARD_H = Math.floor(CARD_W * 1.42);
const OVERLAP_FACE = Math.max(16, Math.floor(CARD_H * 0.22));
const OVERLAP_BACK = Math.max(12, Math.floor(CARD_H * 0.16));
const PILE_W = CARD_W + 4;
const DRAG_THRESHOLD = 6;

const SUITS = ["♠", "♥", "♣", "♦"];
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
  let id = 0;
  for (let s = 0; s < 4; s++) {
    for (let r = 0; r < 13; r++) {
      deck.push({ suit: s, rank: r, faceUp: false, id: `${s}-${r}-${id++}` });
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
  const tableau = Array.from({ length: TABLEAU_COLS }, () => []);

  for (let col = 0; col < TABLEAU_COLS; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck.pop();
      tableau[col].push({ ...card, faceUp: row === col });
    }
  }

  return {
    stock: deck.map((c) => ({ ...c, faceUp: false })),
    waste: [],
    foundations: [[], [], [], []],
    tableau,
  };
}
const visibleBoardHeight = height * 0.62;

function cloneGame(game) {
  return {
    stock: game.stock.map((c) => ({ ...c })),
    waste: game.waste.map((c) => ({ ...c })),
    foundations: game.foundations.map((f) => f.map((c) => ({ ...c }))),
    tableau: game.tableau.map((p) => p.map((c) => ({ ...c }))),
  };
}

function isRed(suit) {
  return suit === 1 || suit === 3;
}

function canPlaceOnFoundation(card, foundation) {
  if (!card) return false;
  if (foundation.length === 0) return card.rank === 0;
  const top = foundation[foundation.length - 1];
  return top.suit === card.suit && top.rank + 1 === card.rank;
}

function canPlaceOnTableau(card, pile) {
  if (!card) {
    return false;
  }

  const top = pile.length ? pile[pile.length - 1] : null;

  if (pile.length === 0) return card.rank === 12;

  return (
    top.faceUp &&
    isRed(card.suit) !== isRed(top.suit) &&
    top.rank === card.rank + 1
  );
}

function cardLabel(card) {
  if (!card) return "";
  return `${SUITS[card.suit]}${RANKS[card.rank]}`;
}

function sourceLabel(source) {
  if (!source) return "";
  if (source.source === "waste") return "废牌区";
  if (source.source === "foundation") return `完成区${source.pileIdx + 1}`;
  if (source.source === "tableau") return `第${source.pileIdx + 1}列`;
  if (source.source === "stock") return "牌库";
  return "";
}

function getHintMove(game) {
  const tableauSources = [];

  for (let pi = 0; pi < game.tableau.length; pi++) {
    const pile = game.tableau[pi];
    for (let ci = 0; ci < pile.length; ci++) {
      if (pile[ci]?.faceUp) {
        tableauSources.push({ source: "tableau", pileIdx: pi, cardIdx: ci });
      }
    }
  }

  const wasteSource = game.waste.length
    ? { source: "waste", pileIdx: 0, cardIdx: game.waste.length - 1 }
    : null;

  const foundationSources = game.foundations
    .map((pile, pileIdx) =>
      pile.length
        ? { source: "foundation", pileIdx, cardIdx: pile.length - 1 }
        : null,
    )
    .filter(Boolean);

  const movableSources = [
    ...(wasteSource ? [wasteSource] : []),
    ...tableauSources,
  ];

  // 1. 优先把 A/低点数牌送入完成区。
  for (const source of movableSources) {
    const { cards } = getSelectedCards(game, source);
    if (cards.length !== 1) continue;
    const card = cards[0];
    if (!card?.faceUp) continue;
    const foundationIdx = game.foundations.findIndex((foundation) =>
      canPlaceOnFoundation(card, foundation),
    );
    if (foundationIdx >= 0) {
      return {
        source,
        target: { source: "foundation", pileIdx: foundationIdx },
        message: `可以把 ${cardLabel(card)} 从${sourceLabel(source)}移动到完成区。`,
      };
    }
  }

  // 2. 优先移动能翻开暗牌的牌列。
  const tableauMoves = [];
  for (const source of [
    ...tableauSources,
    ...(wasteSource ? [wasteSource] : []),
    ...foundationSources,
  ]) {
    const { cards } = getSelectedCards(game, source);
    if (!cards.length || !cards[0]?.faceUp) continue;
    const movingCard = cards[0];

    for (
      let targetPileIdx = 0;
      targetPileIdx < game.tableau.length;
      targetPileIdx++
    ) {
      if (source.source === "tableau" && source.pileIdx === targetPileIdx)
        continue;
      const targetPile = game.tableau[targetPileIdx];
      if (!canPlaceOnTableau(movingCard, targetPile)) continue;

      const revealsHidden =
        source.source === "tableau" &&
        source.cardIdx > 0 &&
        !game.tableau[source.pileIdx][source.cardIdx - 1]?.faceUp;

      tableauMoves.push({
        source,
        target: { source: "tableau", pileIdx: targetPileIdx },
        priority: revealsHidden ? 3 : targetPile.length === 0 ? 2 : 1,
        message: `可以把 ${cardLabel(movingCard)} 从${sourceLabel(source)}移动到第${targetPileIdx + 1}列。`,
      });
    }
  }

  if (tableauMoves.length) {
    tableauMoves.sort((a, b) => b.priority - a.priority);
    return tableauMoves[0];
  }

  // 3. 没有可移动牌时，提示翻牌或重置废牌区。
  if (game.stock.length > 0) {
    return {
      source: { source: "stock" },
      target: null,
      message: "当前没有明显可移动的牌，可以点击左上角牌库翻一张新牌。",
    };
  }

  if (game.waste.length > 0) {
    return {
      source: { source: "stock" },
      target: null,
      message: "牌库已空，可以点击左上角空位把废牌区重新翻回牌库。",
    };
  }

  return null;
}

function isGameWon(game) {
  return game.foundations.every((f) => f.length === 13);
}

function flipTopTableauCardIfNeeded(game, source) {
  if (source?.source !== "tableau") return;
  const pile = game.tableau[source.pileIdx];
  if (pile.length > 0 && !pile[pile.length - 1].faceUp) {
    pile[pile.length - 1] = { ...pile[pile.length - 1], faceUp: true };
  }
}

function getSelectedCards(game, source) {
  if (!source) return { cards: [], sourcePile: null };

  if (source.source === "waste") {
    const card = game.waste[game.waste.length - 1];
    return { cards: card ? [card] : [], sourcePile: game.waste };
  }

  if (source.source === "tableau") {
    const sourcePile = game.tableau[source.pileIdx];
    return { cards: sourcePile.slice(source.cardIdx), sourcePile };
  }

  if (source.source === "foundation") {
    const sourcePile = game.foundations[source.pileIdx];
    const card = sourcePile[sourcePile.length - 1];
    return { cards: card ? [card] : [], sourcePile };
  }

  return { cards: [], sourcePile: null };
}

function measureRef(ref) {
  return new Promise((resolve) => {
    if (!ref?.current) {
      resolve(null);
      return;
    }
    ref.current.measureInWindow((x, y, w, h) => resolve({ x, y, w, h }));
  });
}

const Card = memo(function Card({
  card,
  selected = false,
  faded = false,
  offsetY = 0,
}) {
  if (!card?.faceUp) {
    return (
      <View
        style={[
          st.card,
          st.cardBack,
          { marginTop: offsetY },
          faded && st.cardFaded,
        ]}
      >
        <Text style={st.cardBackText}>♠</Text>
      </View>
    );
  }

  const suitStr = SUITS[card.suit];
  const rankStr = RANKS[card.rank];
  const color = isRed(card.suit) ? "#d32f2f" : "#1a1a1a";

  return (
    <View
      style={[
        st.card,
        st.cardFace,
        { marginTop: offsetY },
        selected && st.cardSelected,
        faded && st.cardFaded,
      ]}
    >
      <View style={[st.cardCorner, { left: 4, top: 3 }]}>
        <Text style={[st.cornerRank, { color }]}>{rankStr}</Text>
        <Text style={[st.cornerSuit, { color }]}>{suitStr}</Text>
      </View>
      <Text style={[st.cardSuit, { color }]}>{suitStr}</Text>
      <View style={[st.cardCorner, st.cardCornerBottom]}>
        <Text style={[st.cornerRank, { color }]}>{rankStr}</Text>
        <Text style={[st.cornerSuit, { color }]}>{suitStr}</Text>
      </View>
    </View>
  );
});

function DraggableCard({
  source,
  pileIdx,
  cardIdx,
  disabled,
  children,
  onTap,
  onDragStart,
  onDragMove,
  onDragEnd,
  style,
}) {
  const movedRef = useRef(false);
  const dragStartedRef = useRef(false);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: () => !disabledRef.current,
      onPanResponderGrant: () => {
        movedRef.current = false;
        dragStartedRef.current = false;
      },
      onPanResponderMove: (evt, gesture) => {
        if (disabledRef.current) return;

        const moved = Math.max(Math.abs(gesture.dx), Math.abs(gesture.dy)) > 3;

        if (moved) {
          movedRef.current = true;

          if (!dragStartedRef.current) {
            dragStartedRef.current = true;
            onDragStart?.(source, pileIdx, cardIdx, evt);
          }

          onDragMove?.(evt, gesture);
        }
      },
      onPanResponderRelease: (evt, gesture) => {
        if (disabledRef.current) return;

        const movedEnough =
          Math.max(Math.abs(gesture.dx), Math.abs(gesture.dy)) > 3;

        if (dragStartedRef.current || movedEnough) {
          onDragEnd?.(evt, gesture);
        } else {
          onTap?.();
        }

        movedRef.current = false;
        dragStartedRef.current = false;
      },
      onPanResponderTerminate: (evt, gesture) => {
        if (!disabledRef.current && dragStartedRef.current)
          onDragEnd?.(evt, gesture);
        movedRef.current = false;
        dragStartedRef.current = false;
      },
    }),
  ).current;

  return (
    <View style={style} {...panResponder.panHandlers}>
      {children}
    </View>
  );
}

export default function SolitaireGame() {
  const [game, setGame] = useState(initGame);
  const [selected, setSelected] = useState(null);
  const [winner, setWinner] = useState(false);
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  const [dragging, setDragging] = useState(null);
  const rewardGivenRef = useRef(false);
  const soundRef = useRef(null);
  const dropTargetsRef = useRef({});
  const rootRef = useRef(null);
  const rootOffsetRef = useRef({ x: 0, y: 0 });
  const foundationRefs = useRef([]);
  const tableauRefs = useRef([]);
  const gameRef = useRef(game);
  const draggingRef = useRef(null);

  gameRef.current = game;
  draggingRef.current = dragging;

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_KAPAI, { volume: 0.3 })
      .then(({ sound }) => {
        if (cancelled) {
          sound.unloadAsync().catch(() => {});
          return;
        }
        soundRef.current = sound;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      soundRef.current?.unloadAsync().catch(() => {});
      soundRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!winner || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward({ coins: 10, exp: 10 }).catch(() => {});
  }, [winner]);

  const playCardSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.replayAsync();
    } catch {
      try {
        await sound.setPositionAsync(0);
        await sound.playAsync();
      } catch {}
    }
  }, []);

  const refreshRootOffset = useCallback(() => {
    rootRef.current?.measureInWindow((x, y) => {
      rootOffsetRef.current = { x, y };
    });
  }, []);

  const finishIfWon = useCallback((nextGame) => {
    if (!isGameWon(nextGame)) return;
    setWinner(true);
    setShowResultOverlay(true);
  }, []);

  const drawCard = useCallback(() => {
    if (winner || draggingRef.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setGame((prev) => {
      const next = cloneGame(prev);
      if (next.stock.length === 0) {
        next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
        next.waste = [];
      } else {
        const card = next.stock.pop();
        next.waste.push({ ...card, faceUp: true });
      }
      return next;
    });
    setSelected(null);
  }, [winner]);

  const selectOnly = useCallback(
    (source, pileIdx, cardIdx, currentGame = gameRef.current) => {
      if (source === "waste" && currentGame.waste.length > 0) {
        setSelected({
          source: "waste",
          pileIdx: 0,
          cardIdx: currentGame.waste.length - 1,
        });
        return;
      }
      if (source === "foundation") {
        const pile = currentGame.foundations[pileIdx];
        if (pile.length > 0)
          setSelected({
            source: "foundation",
            pileIdx,
            cardIdx: pile.length - 1,
          });
        else setSelected(null);
        return;
      }

      if (source === "tableau") {
        const pile = currentGame.tableau[pileIdx];
        if (pile?.[cardIdx]?.faceUp)
          setSelected({ source: "tableau", pileIdx, cardIdx });
        else setSelected(null);
        return;
      }

      setSelected(null);
    },
    [],
  );

  const performMove = useCallback(
    (moveSource, targetSource, targetPileIdx) => {
      if (winner || !moveSource) return false;

      const next = cloneGame(gameRef.current);
      const { cards: moveCards, sourcePile } = getSelectedCards(
        next,
        moveSource,
      );
      if (!sourcePile || moveCards.length === 0) {
        setSelected(null);
        return false;
      }

      const movingCard = moveCards[0];
      let moved = false;

      if (targetSource === "foundation") {
        const foundation = next.foundations[targetPileIdx];
        if (
          moveCards.length === 1 &&
          canPlaceOnFoundation(movingCard, foundation)
        ) {
          sourcePile.splice(
            sourcePile.length - moveCards.length,
            moveCards.length,
          );
          foundation.push(movingCard);
          moved = true;
        }
      }

      if (targetSource === "tableau") {
        const pile = next.tableau[targetPileIdx];
        if (canPlaceOnTableau(movingCard, pile)) {
          sourcePile.splice(
            sourcePile.length - moveCards.length,
            moveCards.length,
          );
          pile.push(...moveCards);
          moved = true;
        }
      }

      if (!moved) return false;

      flipTopTableauCardIfNeeded(next, moveSource);
      setGame(next);
      setSelected(null);
      playCardSound();
      finishIfWon(next);
      return true;
    },
    [winner, playCardSound, finishIfWon],
  );

  const tryMoveSelectedTo = useCallback(
    (targetSource, targetPileIdx) => {
      return performMove(selected, targetSource, targetPileIdx);
    },
    [selected, performMove],
  );

  const autoMoveCardToFoundation = useCallback(
    (source, pileIdx, cardIdx) => {
      if (winner) return false;
      const next = cloneGame(gameRef.current);
      let sourcePile = null;
      let card = null;

      if (source === "waste") {
        sourcePile = next.waste;
        card = sourcePile[sourcePile.length - 1];
      } else if (source === "tableau") {
        sourcePile = next.tableau[pileIdx];
        if (cardIdx !== sourcePile.length - 1) return false;
        card = sourcePile[cardIdx];
      } else if (source === "foundation") {
        return false;
      }

      if (!card?.faceUp) return false;
      const foundationIdx = next.foundations.findIndex((f) =>
        canPlaceOnFoundation(card, f),
      );
      if (foundationIdx < 0) return false;

      sourcePile.pop();
      next.foundations[foundationIdx].push(card);
      flipTopTableauCardIfNeeded(next, { source, pileIdx });
      setGame(next);
      setSelected(null);
      playCardSound();
      finishIfWon(next);
      return true;
    },
    [winner, playCardSound, finishIfWon],
  );

  const handleCardPress = useCallback(
    (source, pileIdx, cardIdx) => {
      if (winner || draggingRef.current) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (selected) {
        if (tryMoveSelectedTo(source, pileIdx)) return;
        if (
          selected.source === source &&
          selected.pileIdx === pileIdx &&
          selected.cardIdx === cardIdx
        ) {
          setSelected(null);
          return;
        }
      }

      selectOnly(source, pileIdx, cardIdx);
    },
    [winner, selected, tryMoveSelectedTo, selectOnly],
  );

  const handleCardDoublePress = useCallback(
    (source, pileIdx, cardIdx) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (!autoMoveCardToFoundation(source, pileIdx, cardIdx)) {
        handleCardPress(source, pileIdx, cardIdx);
      }
    },
    [autoMoveCardToFoundation, handleCardPress],
  );

  const handleHint = useCallback(() => {
    if (winner || draggingRef.current) return;

    const hint = getHintMove(gameRef.current);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (!hint) {
      setSelected(null);
      Alert.alert("提示", "暂时没有找到可用移动，可以尝试重新开始。");
      return;
    }

    if (hint.source?.source === "stock") {
      setSelected(null);
      Alert.alert("提示", hint.message);
      return;
    }

    setSelected(hint.source);
    Alert.alert("提示", hint.message);
  }, [winner]);

  const findDropTarget = useCallback(async (pageX, pageY) => {
    const targets = Object.values(dropTargetsRef.current);

    return (
      targets.find((target) => {
        const hit =
          pageX >= target.x &&
          pageX <= target.x + target.width &&
          pageY >= target.y &&
          pageY <= target.y + target.height;

        if (hit) {
        }

        return hit;
      }) || null
    );
  }, []);

  const beginDrag = useCallback(
    (source, pileIdx, cardIdx, evt) => {
      if (winner) return;
      const currentGame = gameRef.current;
      const dragSource = { source, pileIdx, cardIdx };
      const { cards } = getSelectedCards(currentGame, dragSource);
      if (cards.length === 0 || !cards[0]?.faceUp) return;

      refreshRootOffset();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const pageX = evt.nativeEvent.pageX;
      const pageY = evt.nativeEvent.pageY;
      const x = pageX - rootOffsetRef.current.x - CARD_W / 2;
      const y = pageY - rootOffsetRef.current.y - CARD_H / 2;

      setSelected(null);
      setDragging({ source: dragSource, cards, x, y });
    },
    [winner, refreshRootOffset],
  );

  const moveDrag = useCallback((evt) => {
    const current = draggingRef.current;
    if (!current) return;
    const pageX = evt.nativeEvent.pageX;
    const pageY = evt.nativeEvent.pageY;
    setDragging((prev) =>
      prev
        ? {
            ...prev,
            x: pageX - rootOffsetRef.current.x - CARD_W / 2,
            y: pageY - rootOffsetRef.current.y - CARD_H / 2,
          }
        : null,
    );
  }, []);

  const endDrag = useCallback(
    async (evt, gesture) => {
      const current = draggingRef.current;
      if (!current) return;

      const pageX = gesture?.moveX ?? evt.nativeEvent.pageX;
      const pageY = gesture?.moveY ?? evt.nativeEvent.pageY;

      const target = await findDropTarget(pageX, pageY);
      const source = current.source;

      setDragging(null);
      if (!target) return;
      if (
        source.source === target.source &&
        source.pileIdx === target.pileIdx
      ) {
        return;
      }

      const moved = performMove(source, target.source, target.pileIdx);
      if (!moved) {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Warning,
        ).catch(() => {});
      }
    },
    [findDropTarget, performMove],
  );
  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setGame(initGame());
    setSelected(null);
    setWinner(false);
    setShowResultOverlay(false);
    setDragging(null);
    rewardGivenRef.current = false;
  }, []);

  const isSelected = useCallback(
    (source, pileIdx, cardIdx) => {
      if (!selected) return false;
      if (selected.source !== source || selected.pileIdx !== pileIdx)
        return false;
      if (source === "tableau") return cardIdx >= selected.cardIdx;
      return cardIdx === selected.cardIdx;
    },
    [selected],
  );

  const isDraggingCard = useCallback(
    (source, pileIdx, cardIdx) => {
      const sourceInfo = dragging?.source;
      if (
        !sourceInfo ||
        sourceInfo.source !== source ||
        sourceInfo.pileIdx !== pileIdx
      )
        return false;
      if (source === "tableau") return cardIdx >= sourceInfo.cardIdx;
      return cardIdx === sourceInfo.cardIdx;
    },
    [dragging],
  );

  const topWasteCard = game.waste[game.waste.length - 1] || null;

  return (
    <SafeAreaView
      ref={rootRef}
      onLayout={refreshRootOffset}
      style={st.container}
      edges={["bottom"]}
    >
      <GameHeader
        title="纸牌接龙"
        onBack={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
        rightContent={
          <View style={st.topActions}>
            <TouchableOpacity style={st.restartBtn} onPress={restart}>
              <Text style={st.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={st.mainScroll}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!dragging}
      >
        <View style={st.topRow}>
          <TouchableOpacity
            onPress={drawCard}
            activeOpacity={0.7}
            style={st.stockArea}
          >
            {game.stock.length > 0 ? (
              <Card card={{ faceUp: false }} />
            ) : (
              <View style={st.emptySlot} />
            )}
            <Text style={st.countText}>{game.stock.length}</Text>
          </TouchableOpacity>

          <View style={st.wasteArea}>
            {topWasteCard ? (
              <DraggableCard
                source="waste"
                pileIdx={0}
                cardIdx={game.waste.length - 1}
                disabled={winner}
                onTap={() => handleCardPress("waste", 0, game.waste.length - 1)}
                onDragStart={beginDrag}
                onDragMove={moveDrag}
                onDragEnd={endDrag}
              >
                <Card
                  card={topWasteCard}
                  selected={isSelected("waste", 0, game.waste.length - 1)}
                  faded={isDraggingCard("waste", 0, game.waste.length - 1)}
                />
              </DraggableCard>
            ) : (
              <View style={st.emptySlot} />
            )}
          </View>

          <View style={st.topSpacer} />

          {game.foundations.map((foundation, fi) => {
            const top = foundation[foundation.length - 1] || null;
            return (
              <View
                key={`f-${fi}`}
                ref={(ref) => {
                  if (!ref) return;

                  requestAnimationFrame(() => {
                    ref.measureInWindow((x, y, width, height) => {
                      dropTargetsRef.current[`foundation-${fi}`] = {
                        source: "foundation",
                        pileIdx: fi,
                        x,
                        y,
                        width,
                        height,
                      };
                    });
                  });
                }}
                style={st.foundationArea}
              >
                {top ? (
                  <DraggableCard
                    source="foundation"
                    pileIdx={fi}
                    cardIdx={foundation.length - 1}
                    disabled={winner}
                    onTap={() =>
                      handleCardPress("foundation", fi, foundation.length - 1)
                    }
                    onDragStart={beginDrag}
                    onDragMove={moveDrag}
                    onDragEnd={endDrag}
                  >
                    <Card
                      card={top}
                      selected={isSelected(
                        "foundation",
                        fi,
                        foundation.length - 1,
                      )}
                      faded={isDraggingCard(
                        "foundation",
                        fi,
                        foundation.length - 1,
                      )}
                    />
                  </DraggableCard>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      selected && tryMoveSelectedTo("foundation", fi)
                    }
                    style={[st.emptySlot, st.foundationSlot]}
                  >
                    <Text style={st.foundationHint}>A</Text>
                  </TouchableOpacity>
                )}
                <Text style={st.countText}>{foundation.length}</Text>
              </View>
            );
          })}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={st.tableauScroll}
          contentContainerStyle={st.boardScroll}
          scrollEnabled={!dragging}
        >
          {game.tableau.map((pile, pi) => {
            let pileHeight = CARD_H;
            for (let i = 1; i < pile.length; i++) {
              pileHeight += pile[i].faceUp ? OVERLAP_FACE : OVERLAP_BACK;
            }

            return (
              <View
                key={`t-${pi}`}
                ref={(ref) => {
                  if (!ref) return;

                  requestAnimationFrame(() => {
                    ref.measureInWindow((x, y, width, height) => {
                      dropTargetsRef.current[`tableau-${pi}`] = {
                        source: "tableau",
                        pileIdx: pi,
                        x,
                        y,
                        width,
                        height,
                      };
                    });
                  });
                }}
                style={[
                  st.tableauPile,
                  { height: Math.max(pileHeight + 16, visibleBoardHeight) },
                ]}
              >
                {pile.length === 0 ? (
                  <TouchableOpacity
                    style={st.emptySlot}
                    onPress={() => selected && tryMoveSelectedTo("tableau", pi)}
                    activeOpacity={0.7}
                  />
                ) : (
                  pile.map((card, ci) => {
                    let top = 0;
                    for (let i = 0; i < ci; i++)
                      top += pile[i].faceUp ? OVERLAP_FACE : OVERLAP_BACK;
                    return (
                      <DraggableCard
                        key={card.id}
                        source="tableau"
                        pileIdx={pi}
                        cardIdx={ci}
                        disabled={winner || !card.faceUp}
                        onTap={() => handleCardPress("tableau", pi, ci)}
                        onDragStart={beginDrag}
                        onDragMove={moveDrag}
                        onDragEnd={endDrag}
                        style={[st.cardTouchable, { top }]}
                      >
                        <Card
                          card={card}
                          selected={isSelected("tableau", pi, ci)}
                          faded={isDraggingCard("tableau", pi, ci)}
                        />
                      </DraggableCard>
                    );
                  })
                )}
              </View>
            );
          })}
        </ScrollView>
      </ScrollView>

      {dragging && (
        <View
          pointerEvents="none"
          style={[st.dragLayer, { left: dragging.x, top: dragging.y }]}
        >
          {dragging.cards.map((card, index) => (
            <Card
              key={`drag-${card.id}`}
              card={card}
              selected={index === 0}
              offsetY={index === 0 ? 0 : OVERLAP_FACE}
            />
          ))}
        </View>
      )}

      <GameResultOverlay
        visible={showResultOverlay}
        onClose={() => setShowResultOverlay(false)}
        result="win"
        title="你赢了！"
        reward={{ coins: 10, exp: 10 }}
        primaryLabel="再来一局"
        onPrimaryPress={restart}
        secondaryLabel="返回首页"
        onSecondaryPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
      />

      <View style={st.actionRow}>
        <TouchableOpacity style={st.actionButton} onPress={handleHint}>
          <Text style={st.actionText}>提示</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={st.actionButton}
          // onPress={resign}
        >
          <Text style={st.actionText}>投降</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  hintBtn: {
    width: 60,
    height: 40,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 167, 38, 0.42)",
  },
  actionRow: {
    marginBottom: 12,
    flexDirection: "row",
    gap: 14,
  },
  actionButton: {
    flex: 1,
    height: 76,
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: "rgba(139, 154, 190, 0.86)",
    backgroundColor: "#050611",
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
  },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  mainScroll: { padding: BOARD_PADDING, paddingBottom: 40 },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 2,
    gap: CARD_GAP,
  },
  stockArea: { alignItems: "center" },
  wasteArea: { alignItems: "center" },
  foundationArea: { alignItems: "center" },
  topSpacer: { width: Math.max(8, CARD_W * 0.18) },
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },
  cardBack: { backgroundColor: "#1a237e" },
  cardBackText: {
    fontSize: Math.max(14, CARD_W * 0.34),
    color: "rgba(255,255,255,0.14)",
    fontWeight: "900",
  },
  cardFace: { backgroundColor: "#fafafa" },
  cardCorner: { position: "absolute", alignItems: "center" },
  cardCornerBottom: { right: 4, bottom: 3, transform: [{ rotate: "180deg" }] },
  cornerRank: {
    fontSize: Math.max(10, CARD_W * 0.23),
    fontWeight: "800",
    lineHeight: Math.max(11, CARD_W * 0.25),
  },
  cornerSuit: { fontSize: Math.max(8, CARD_W * 0.17) },
  cardSuit: { fontSize: Math.max(18, CARD_W * 0.42) },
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
  cardFaded: { opacity: 0.25 },
  emptySlot: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.3)",
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
  },
  foundationSlot: { borderColor: "#bbb" },
  foundationHint: {
    color: "rgba(255,255,255,0.35)",
    fontSize: Math.max(18, CARD_W * 0.42),
    fontWeight: "900",
  },
  countText: { fontSize: 10, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  tableauScroll: {
    flexGrow: 0,
    width: "100%",
    minHeight: height * 0.58,
    maxHeight: height * 0.72,
  },
  boardScroll: {
    paddingHorizontal: 2,
    paddingBottom: 10,
    paddingTop: 8,
    alignItems: "flex-start",
  },
  tableauPile: {
    width: PILE_W,
    alignItems: "center",
    marginRight: CARD_GAP,
  },
  cardTouchable: {
    position: "absolute",
    left: 0,
  },
  dragLayer: {
    position: "absolute",
    zIndex: 1000,
    elevation: 1000,
  },
});
