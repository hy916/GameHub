import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import * as ScreenOrientation from "expo-screen-orientation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";

const SOUND_KAPAI = require("../../../assets/audio/kapai.mp3");

const DIFFICULTIES = [
  { label: "1花色", suits: 1, desc: "简单" },
  { label: "2花色", suits: 2, desc: "中等" },
  { label: "4花色", suits: 4, desc: "困难" },
];
const SUITS = ["♠", "♥", "♦", "♣"];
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
const COLORS = {
  "♠": "#1a1a1a",
  "♥": "#d32f2f",
  "♦": "#d32f2f",
  "♣": "#1a1a1a",
};

const COLS = 10;
const COLS_DEAL = [6, 6, 6, 6, 5, 5, 5, 5, 5, 5];
const TOTAL_SETS = 8;
const CARD_GAP = 2;
const BOARD_PADDING_X = 6;
const BOTTOM_PANEL_H = 58;
const SAFE_TOP_PAD = 4;
const HISTORY_LIMIT = 100;
const DRAG_LONG_PRESS_MS = 500;
const DRAG_MOVE_THRESHOLD = 5;
const MAX_DROP_SEARCH_RADIUS = 1;

function buildLayoutMetrics(windowWidth, windowHeight) {
  const screenW = Math.max(windowWidth, windowHeight);
  const screenH = Math.min(windowWidth, windowHeight);
  const isTablet = Math.min(windowWidth, windowHeight) >= 600;

  // 横屏手机不额外放大，只保证 10 列能完整放下；平板才自动放大。
  const boardMaxW = Math.max(320, screenW - 12);
  const maxPhoneCardW = 54;
  const maxTabletCardW = 78;
  const maxCardW = isTablet ? maxTabletCardW : maxPhoneCardW;
  const fitCardW = Math.floor(
    (boardMaxW - BOARD_PADDING_X * 2 - CARD_GAP * (COLS - 1) - 4 * COLS) / COLS,
  );
  const cardW = Math.max(36, Math.min(fitCardW, maxCardW));
  const cardH = Math.floor(cardW * 1.42);
  const colW = cardW + 4;
  const boardW = COLS * colW + (COLS - 1) * CARD_GAP + BOARD_PADDING_X * 2;

  // 预留底部按钮区，动态压缩叠牌距离，避免顶部/底部超屏。
  const maxPileH = Math.max(120, screenH - BOTTOM_PANEL_H - SAFE_TOP_PAD - 8);
  const faceOverlapByHeight = Math.floor((maxPileH - cardH) / 17); // 常见长列 18 张左右
  const faceOverlap = Math.max(
    isTablet ? 24 : 18,
    Math.min(Math.floor(cardH * 0.3), faceOverlapByHeight),
  );
  const backOverlap = Math.max(
    isTablet ? 13 : 8,
    Math.floor(faceOverlap * 0.72),
  );
  const colStep = colW + CARD_GAP;
  const boardH = maxPileH;

  return {
    screenW,
    screenH,
    isTablet,
    cardW,
    cardH,
    colW,
    colStep,
    faceOverlap,
    backOverlap,
    boardW,
    boardH,
  };
}

function cloneGame(g) {
  return {
    stock: g.stock.map((c) => ({ ...c })),
    tableau: g.tableau.map((p) => p.map((c) => ({ ...c }))),
    completed: g.completed,
    score: g.score,
    moves: g.moves,
  };
}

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

function isSameSuitSequence(cards) {
  if (cards.length === 0 || !cards[0].faceUp) return false;
  const suit = cards[0].suit;
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp || cards[i].suit !== suit) return false;
    if (i > 0 && cards[i - 1].rank !== cards[i].rank + 1) return false;
  }
  return true;
}

function canMoveSequenceFrom(pile, fromIdx) {
  if (!pile || fromIdx < 0 || fromIdx >= pile.length) return false;
  const first = pile[fromIdx];
  if (!first?.faceUp) return false;
  const suit = first.suit;
  for (let i = fromIdx; i < pile.length; i++) {
    if (!pile[i].faceUp || pile[i].suit !== suit) return false;
    if (i > fromIdx && pile[i - 1].rank !== pile[i].rank + 1) return false;
  }
  return true;
}

function canPlaceOn(card, targetPile) {
  if (!card) return false;
  if (targetPile.length === 0) return true;
  const top = targetPile[targetPile.length - 1];
  return top.faceUp && top.rank === card.rank + 1;
}

function getCardTop(pile, cardIdx, metrics) {
  let top = 0;
  for (let i = 0; i < cardIdx; i++) {
    top += pile[i].faceUp ? metrics.faceOverlap : metrics.backOverlap;
  }
  return top;
}

function getPileHeight(pile, metrics) {
  if (pile.length === 0) return metrics.cardH;
  let h = metrics.cardH;
  for (let i = 1; i < pile.length; i++) {
    h += pile[i].faceUp ? metrics.faceOverlap : metrics.backOverlap;
  }
  return h;
}

function removeCompletedSequences(g) {
  let changed = false;
  let firstCompletedCol = null;

  for (let i = 0; i < COLS; i++) {
    let keepChecking = true;
    while (keepChecking) {
      keepChecking = false;
      const pile = g.tableau[i];
      if (pile.length < 13) continue;
      const last13 = pile.slice(pile.length - 13);
      if (last13[0].rank === 12 && isSameSuitSequence(last13)) {
        pile.splice(pile.length - 13, 13);
        g.completed += 1;
        g.score += 100;
        changed = true;
        keepChecking = true;
        if (firstCompletedCol === null) firstCompletedCol = i;
        if (pile.length > 0 && !pile[pile.length - 1].faceUp) {
          pile[pile.length - 1].faceUp = true;
        }
      }
    }
  }

  return { changed, firstCompletedCol };
}

function tryMove(game, fromCol, fromIdx, toCol) {
  if (fromCol === toCol) return null;
  if (toCol < 0 || toCol >= COLS) return null;

  const sourcePile = game.tableau[fromCol];
  if (!canMoveSequenceFrom(sourcePile, fromIdx)) return null;
  const movingCard = sourcePile[fromIdx];
  if (!canPlaceOn(movingCard, game.tableau[toCol])) return null;

  const next = cloneGame(game);
  const src = next.tableau[fromCol];
  const dst = next.tableau[toCol];
  const movingCards = src.splice(fromIdx);
  dst.push(...movingCards);

  if (src.length > 0 && !src[src.length - 1].faceUp) {
    src[src.length - 1].faceUp = true;
  }

  next.moves += 1;
  next.score = Math.max(0, next.score - 1);

  const completeResult = removeCompletedSequences(next);
  return {
    game: next,
    completedCol: completeResult.firstCompletedCol,
    won: next.completed >= TOTAL_SETS,
  };
}

async function lockLandscape() {
  try {
    await ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE,
    );
  } catch (error) {
    if (__DEV__) console.warn("蜘蛛纸牌横屏锁定失败", error);
  }
}

async function restorePortrait() {
  try {
    await ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.PORTRAIT_UP,
    );
  } catch (error) {
    if (__DEV__) console.warn("蜘蛛纸牌竖屏恢复失败", error);
  }
}

export default function SpiderSolitaireGame() {
  const { width, height } = useWindowDimensions();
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
  const [winner, setWinner] = useState(false);
  const [animCol, setAnimCol] = useState(null);
  const [dragging, setDragging] = useState(null);
  const [selected, setSelected] = useState(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const metrics = useMemo(
    () => buildLayoutMetrics(width, height),
    [width, height],
  );

  const historyRef = useRef([]);
  const launchHandledRef = useRef(false);
  const soundRef = useRef(null);
  const boardRef = useRef(null);
  const boardPageXRef = useRef(0);
  const boardPageYRef = useRef(0);
  const animationTimerRef = useRef(null);
  const restoringOrientationRef = useRef(false);
  const gameRef = useRef(game);
  const winnerRef = useRef(winner);
  const metricsRef = useRef(metrics);
  const dragStartRef = useRef({ x: -9999, y: -9999 });
  const dragPan = useRef(new Animated.ValueXY({ x: -9999, y: -9999 })).current;

  gameRef.current = game;
  winnerRef.current = winner;
  metricsRef.current = metrics;

  useEffect(() => {
    lockLandscape();
    return () => {
      if (!restoringOrientationRef.current) {
        restoringOrientationRef.current = true;
        restorePortrait();
      }
    };
  }, []);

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
      .catch((error) => {
        if (__DEV__) console.warn("蜘蛛纸牌音效加载失败", error);
      });

    return () => {
      cancelled = true;
      const sound = soundRef.current;
      soundRef.current = null;
      if (sound) sound.unloadAsync().catch(() => {});
    };
  }, []);

  const refreshBoardMeasure = useCallback(() => {
    requestAnimationFrame(() => {
      boardRef.current?.measureInWindow((x, y) => {
        boardPageXRef.current = x;
        boardPageYRef.current = y;
      });
    });
  }, []);

  useEffect(() => {
    refreshBoardMeasure();
  }, [metrics.boardW, refreshBoardMeasure]);

  const clearAnimationTimer = useCallback(() => {
    if (animationTimerRef.current) {
      clearTimeout(animationTimerRef.current);
      animationTimerRef.current = null;
    }
  }, []);

  const flashCompletedColumn = useCallback(
    (col) => {
      if (col === null || col === undefined) return;
      clearAnimationTimer();
      setAnimCol(col);
      animationTimerRef.current = setTimeout(() => {
        setAnimCol(null);
        animationTimerRef.current = null;
      }, 400);
    },
    [clearAnimationTimer],
  );

  const pushHistory = useCallback((state) => {
    historyRef.current.push({
      ...cloneGame(state),
      winner: winnerRef.current,
      animCol: null,
    });
    if (historyRef.current.length > HISTORY_LIMIT) {
      historyRef.current.splice(0, historyRef.current.length - HISTORY_LIMIT);
    }
  }, []);

  useEffect(() => clearAnimationTimer, [clearAnimationTimer]);

  const playCardSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch (error) {
      if (__DEV__) console.warn("蜘蛛纸牌音效播放失败", error);
    }
  }, []);

  const startGame = useCallback(
    (suits, shouldHaptic = true) => {
      if (shouldHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      clearAnimationTimer();
      setDifficulty(suits);
      setGame(initGame(suits));
      setWinner(false);
      setAnimCol(null);
      setDragging(null);
      setSelected(null);
      dragPan.setValue({ x: -9999, y: -9999 });
      historyRef.current = [];
    },
    [clearAnimationTimer, dragPan],
  );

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

  const getDropColumnCandidates = useCallback((pageX, pageY) => {
    const m = metricsRef.current;
    const boardLeft = boardPageXRef.current;
    const boardTop = boardPageYRef.current;
    const boardRight = boardLeft + m.boardW;
    const boardBottom = boardTop + m.boardH;

    if (
      pageX < boardLeft ||
      pageX > boardRight ||
      pageY < boardTop ||
      pageY > boardBottom
    ) {
      return [];
    }

    const localX = pageX - boardLeft - BOARD_PADDING_X;
    const nearest = Math.round((localX - m.colW / 2) / m.colStep);
    if (nearest < 0 || nearest >= COLS) return [];

    const candidates = [nearest];
    for (let offset = 1; offset <= MAX_DROP_SEARCH_RADIUS; offset++) {
      const left = nearest - offset;
      const right = nearest + offset;
      if (left >= 0) candidates.push(left);
      if (right < COLS) candidates.push(right);
    }
    return candidates;
  }, []);

  const commitMove = useCallback(
    (fromCol, fromIdx, toCol) => {
      const current = gameRef.current;
      if (!current || winnerRef.current) return false;

      const result = tryMove(current, fromCol, fromIdx, toCol);
      if (!result) return false;

      pushHistory(current);
      setGame(result.game);
      setWinner(result.won);
      setSelected(null);
      playCardSound();

      flashCompletedColumn(result.completedCol);
      return true;
    },
    [flashCompletedColumn, playCardSound, pushHistory],
  );

  const commitDrop = useCallback(
    (fromCol, fromIdx, releasePageX, releasePageY) => {
      const candidates = getDropColumnCandidates(releasePageX, releasePageY);
      for (const toCol of candidates) {
        if (toCol === fromCol) continue;
        if (commitMove(fromCol, fromIdx, toCol)) return true;
      }
      return false;
    },
    [commitMove, getDropColumnCandidates],
  );

  const tapCard = useCallback(
    (col, cardIdx) => {
      const current = gameRef.current;
      if (!current || winnerRef.current) return;
      const pile = current.tableau[col];
      if (!pile || cardIdx < 0 || cardIdx >= pile.length) return;

      if (selected) {
        if (selected.col === col && selected.fromIdx === cardIdx) {
          setSelected(null);
          return;
        }
        if (commitMove(selected.col, selected.fromIdx, col)) return;
      }

      if (canMoveSequenceFrom(pile, cardIdx)) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSelected({ col, fromIdx: cardIdx });
      } else {
        setSelected(null);
      }
    },
    [commitMove, selected],
  );

  const tapColumn = useCallback(
    (col) => {
      if (!selected) return;
      if (!commitMove(selected.col, selected.fromIdx, col)) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    },
    [commitMove, selected],
  );

  const beginDrag = useCallback(
    (col, cardIdx, pageX, pageY) => {
      const current = gameRef.current;
      if (!current || winnerRef.current) return false;
      const pile = current.tableau[col];
      if (!pile || cardIdx < 0 || cardIdx >= pile.length) return false;

      if (!canMoveSequenceFrom(pile, cardIdx)) return false;
      const cards = pile.slice(cardIdx);

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const startX = pageX - metricsRef.current.cardW / 2;
      const startY = pageY - Math.min(24, metricsRef.current.cardH * 0.36);
      dragStartRef.current = { x: startX, y: startY };
      dragPan.setValue({ x: startX, y: startY });
      setDragging({
        col,
        fromIdx: cardIdx,
        cards: cards.map((c) => ({ ...c })),
      });
      return true;
    },
    [dragPan],
  );

  const moveDrag = useCallback(
    (dx, dy) => {
      dragPan.setValue({
        x: dragStartRef.current.x + dx,
        y: dragStartRef.current.y + dy,
      });
    },
    [dragPan],
  );

  const endDrag = useCallback(
    (fromCol, fromIdx, releasePageX, releasePageY) => {
      dragPan.setValue({ x: -9999, y: -9999 });
      setDragging(null);
      const moved = commitDrop(fromCol, fromIdx, releasePageX, releasePageY);
      if (!moved)
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    },
    [commitDrop, dragPan],
  );

  const dealNewRow = useCallback(() => {
    const current = gameRef.current;
    if (winnerRef.current || !current || current.stock.length === 0) return;

    const hasEmpty = current.tableau.some((p) => p.length === 0);
    if (hasEmpty) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pushHistory(current);

    const next = cloneGame(current);
    for (let col = 0; col < COLS; col++) {
      const card = next.stock.pop();
      if (!card) break;
      card.faceUp = true;
      next.tableau[col].push(card);
    }
    next.moves += 1;
    next.score = Math.max(0, next.score - 1);

    const completeResult = removeCompletedSequences(next);
    setGame(next);
    setWinner(next.completed >= TOTAL_SETS);
    setSelected(null);
    playCardSound();

    if (completeResult.firstCompletedCol !== null) {
      flashCompletedColumn(completeResult.firstCompletedCol);
    }
  }, [flashCompletedColumn, playCardSound, pushHistory]);

  const undo = useCallback(() => {
    if (historyRef.current.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const prev = historyRef.current.pop();
    setGame({
      stock: prev.stock,
      tableau: prev.tableau,
      completed: prev.completed,
      score: prev.score,
      moves: prev.moves,
    });
    setWinner(!!prev.winner);
    clearAnimationTimer();
    setAnimCol(prev.animCol ?? null);
    setDragging(null);
    setSelected(null);
    dragPan.setValue({ x: -9999, y: -9999 });
  }, [clearAnimationTimer, dragPan]);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    startGame(difficulty || 1, false);
  }, [difficulty, startGame]);

  const exitGame = useCallback(() => {
    router.back();
  }, []);

  const stockDeals = Math.floor(game.stock.length / COLS);
  const hasEmptyColumn = game.tableau.some((p) => p.length === 0);
  const cannotDeal = game.stock.length === 0 || hasEmptyColumn;
  const difficultyLabel =
    DIFFICULTIES.find((d) => d.suits === difficulty)?.label ?? "1花色";

  return (
    <SafeAreaView style={st.container} edges={[]}>
      <View style={st.fullScreen} onLayout={refreshBoardMeasure}>
        <View
          ref={boardRef}
          style={[
            st.boardInner,
            {
              width: metrics.boardW,
              minHeight: metrics.boardH,
              marginTop: SAFE_TOP_PAD,
            },
          ]}
          onLayout={refreshBoardMeasure}
        >
          {game.tableau.map((pile, pi) => {
            const pileHeight = getPileHeight(pile, metrics);
            return (
              <View
                key={`col-${pi}`}
                style={[
                  st.col,
                  {
                    width: metrics.colW,
                    height: Math.max(pileHeight, metrics.cardH),
                    marginRight: pi === COLS - 1 ? 0 : CARD_GAP,
                  },
                ]}
              >
                {pile.length === 0 ? (
                  <TouchableOpacity
                    style={[
                      st.emptyCol,
                      { width: metrics.cardW, height: metrics.cardH },
                    ]}
                    onPress={() => tapColumn(pi)}
                    activeOpacity={0.8}
                  >
                    <Text style={st.emptyText}>+</Text>
                  </TouchableOpacity>
                ) : (
                  pile.map((card, ci) => {
                    const top = getCardTop(pile, ci, metrics);
                    const nextTop =
                      ci < pile.length - 1
                        ? getCardTop(pile, ci + 1, metrics)
                        : top + metrics.cardH;
                    const visibleHeight = Math.max(1, nextTop - top);
                    const isHiddenByDrag =
                      dragging && dragging.col === pi && ci >= dragging.fromIdx;
                    const isDraggable = canMoveSequenceFrom(pile, ci);

                    return (
                      <DraggableCard
                        key={card.id}
                        card={card}
                        col={pi}
                        cardIdx={ci}
                        top={top}
                        visibleHeight={visibleHeight}
                        zIndex={ci}
                        hidden={!!isHiddenByDrag}
                        glowing={animCol === pi}
                        selected={
                          !!(
                            selected &&
                            selected.col === pi &&
                            ci >= selected.fromIdx
                          )
                        }
                        draggable={isDraggable}
                        metrics={metrics}
                        beginDrag={beginDrag}
                        moveDrag={moveDrag}
                        endDrag={endDrag}
                        tapCard={tapCard}
                      />
                    );
                  })
                )}
              </View>
            );
          })}
        </View>

        <View pointerEvents="box-none" style={st.bottomPanelWrap}>
          <View style={st.infoPanel}>
            {!panelCollapsed && (
              <>
                <Text style={st.titleText}>
                  ✅ {game.completed}/{TOTAL_SETS}
                </Text>
                <Text style={st.titleText}>💰 {game.score}</Text>
                {hasEmptyColumn && game.stock.length > 0 && (
                  <Text style={st.tipText}>空列不可发牌</Text>
                )}
                <TouchableOpacity
                  style={[
                    st.panelBtn,
                    historyRef.current.length === 0 && st.disabled,
                  ]}
                  onPress={undo}
                  disabled={historyRef.current.length === 0}
                >
                  <Text style={st.panelBtnText}>撤销</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[st.panelBtn, cannotDeal && st.disabled]}
                  onPress={dealNewRow}
                  disabled={cannotDeal}
                >
                  <Text style={st.panelBtnText}>
                    发牌{stockDeals > 0 ? ` ${stockDeals}` : ""}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={st.panelBtn} onPress={restart}>
                  <Text style={st.panelBtnText}>重开</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[st.panelBtn, st.exitBtn]}
                  onPress={exitGame}
                >
                  <Text style={st.panelBtnText}>退出游戏</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              style={[st.panelBtn, st.collapseBtn]}
              onPress={() => setPanelCollapsed((v) => !v)}
            >
              <Text style={st.panelBtnText}>
                {panelCollapsed ? "展开" : "收起"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {dragging && (
        <Animated.View
          pointerEvents="none"
          style={[
            st.dragLayer,
            {
              width: metrics.cardW,
              transform: dragPan.getTranslateTransform(),
            },
          ]}
        >
          {dragging.cards.map((card, index) => (
            <View
              key={`drag-${card.id}`}
              style={[st.dragCardWrap, { top: index * metrics.faceOverlap }]}
            >
              <CardView
                card={card}
                selected
                glowing={false}
                metrics={metrics}
              />
            </View>
          ))}
        </Animated.View>
      )}

      <GameResultOverlay
        visible={winner}
        onClose={() => setWinner(false)}
        result="win"
        title="恭喜通关！"
        reward={{ coins: 10, exp: 10 }}
        stats={[
          { label: "完成组数", value: TOTAL_SETS },
          { label: "得分", value: game.score },
          { label: "步数", value: game.moves },
        ]}
        primaryLabel="再来一局"
        onPrimaryPress={restart}
        secondaryLabel="返回列表"
        onSecondaryPress={exitGame}
      />
    </SafeAreaView>
  );
}

function DraggableCard({
  card,
  col,
  cardIdx,
  top,
  visibleHeight,
  zIndex,
  hidden,
  glowing,
  selected,
  draggable,
  metrics,
  beginDrag,
  moveDrag,
  endDrag,
  tapCard,
}) {
  const longPressTimerRef = useRef(null);
  const dragActiveRef = useRef(false);
  const grantPageRef = useRef({ x: 0, y: 0 });
  const lastMovePageXRef = useRef(0);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > DRAG_MOVE_THRESHOLD ||
          Math.abs(gesture.dy) > DRAG_MOVE_THRESHOLD,
        onMoveShouldSetPanResponderCapture: () => false,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          dragActiveRef.current = false;
          grantPageRef.current = {
            x: evt.nativeEvent.pageX,
            y: evt.nativeEvent.pageY,
          };
          lastMovePageXRef.current = evt.nativeEvent.pageX;
          clearLongPressTimer();
          if (!draggable) return;
          longPressTimerRef.current = setTimeout(() => {
            dragActiveRef.current = beginDrag(
              col,
              cardIdx,
              grantPageRef.current.x,
              grantPageRef.current.y,
            );
            longPressTimerRef.current = null;
          }, DRAG_LONG_PRESS_MS);
        },
        onPanResponderMove: (evt, gesture) => {
          lastMovePageXRef.current = evt.nativeEvent.pageX;
          if (dragActiveRef.current) {
            moveDrag(gesture.dx, gesture.dy);
            return;
          }
          if (
            Math.abs(gesture.dx) > DRAG_MOVE_THRESHOLD ||
            Math.abs(gesture.dy) > DRAG_MOVE_THRESHOLD
          ) {
            clearLongPressTimer();
          }
        },
        onPanResponderRelease: (evt) => {
          clearLongPressTimer();
          if (dragActiveRef.current) {
            endDrag(
              col,
              cardIdx,
              evt.nativeEvent.pageX ?? lastMovePageXRef.current,
              evt.nativeEvent.pageY ?? grantPageRef.current.y,
            );
          } else {
            tapCard(col, cardIdx);
          }
          dragActiveRef.current = false;
        },
        onPanResponderTerminate: (evt) => {
          clearLongPressTimer();
          if (dragActiveRef.current) {
            endDrag(
              col,
              cardIdx,
              evt?.nativeEvent?.pageX ?? lastMovePageXRef.current,
              evt?.nativeEvent?.pageY ?? grantPageRef.current.y,
            );
          }
          dragActiveRef.current = false;
        },
        onShouldBlockNativeResponder: () => true,
      }),
    [
      beginDrag,
      cardIdx,
      clearLongPressTimer,
      col,
      draggable,
      endDrag,
      moveDrag,
      tapCard,
    ],
  );

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        st.cardWrap,
        {
          top,
          opacity: hidden ? 0 : 1,
          zIndex,
          width: metrics.cardW,
          height: metrics.cardH,
          overflow: "visible",
        },
      ]}
    >
      <CardView
        card={card}
        selected={selected}
        glowing={glowing}
        metrics={metrics}
      />
    </View>
  );
}

function CardView({ card, selected, glowing, metrics }) {
  const faceUp = card.faceUp;
  const cornerRankSize = Math.max(10, Math.floor(metrics.cardW * 0.25));
  const suitSize = Math.max(17, Math.floor(metrics.cardW * 0.4));

  return (
    <View
      style={[
        st.card,
        { width: metrics.cardW, height: metrics.cardH },
        faceUp ? st.cardFace : st.cardBack,
        selected && st.cardSelected,
        glowing && st.cardGlow,
      ]}
    >
      {faceUp ? (
        <>
          <View style={[st.cardCorner, { left: 4, top: 3 }]}>
            <Text
              style={[
                st.cornerRank,
                { color: COLORS[card.suit], fontSize: cornerRankSize },
              ]}
            >
              {RANKS[card.rank]}
            </Text>
            <Text style={[st.cornerSuit, { color: COLORS[card.suit] }]}>
              {card.suit}
            </Text>
          </View>
          <Text
            style={[
              st.cardSuit,
              { color: COLORS[card.suit], fontSize: suitSize },
            ]}
          >
            {card.suit}
          </Text>
          <View style={[st.cardCorner, { right: 4, bottom: 3 }]}>
            <Text
              style={[
                st.cornerRank,
                { color: COLORS[card.suit], fontSize: cornerRankSize },
              ]}
            >
              {RANKS[card.rank]}
            </Text>
            <Text style={[st.cornerSuit, { color: COLORS[card.suit] }]}>
              {card.suit}
            </Text>
          </View>
        </>
      ) : (
        <Text style={st.backPattern}>♠</Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  fullScreen: {
    flex: 1,
    justifyContent: "flex-start",
    alignItems: "center",
    overflow: "hidden",
  },
  boardInner: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    paddingHorizontal: BOARD_PADDING_X,
  },
  col: { alignItems: "center" },
  cardWrap: { position: "absolute", left: 0 },

  card: {
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },
  cardBack: { backgroundColor: "#1a237e" },
  backPattern: {
    fontSize: 16,
    color: "rgba(255,255,255,0.12)",
    fontWeight: "900",
  },
  cardFace: { backgroundColor: "#fafafa" },
  cardSelected: {
    borderColor: "#ff8800",
    borderWidth: 1.5,
    shadowColor: "#ffa726",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 8,
  },
  cardGlow: {
    borderColor: "#4caf50",
    borderWidth: 2,
    backgroundColor: "#e8f5e9",
  },
  cardCorner: { position: "absolute", alignItems: "center" },
  cornerRank: { fontWeight: "700", lineHeight: 14 },
  cornerSuit: { fontSize: 9 },
  cardSuit: { fontSize: 22 },

  emptyCol: {
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.3)",
    borderStyle: "dashed",
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    color: "rgba(255,255,255,0.3)",
    fontSize: 22,
    fontWeight: "300",
  },
  bottomPanelWrap: {
    position: "absolute",
    right: 10,
    bottom: 8,
    zIndex: 50,
    elevation: 50,
    alignItems: "flex-end",
  },
  infoPanel: {
    maxWidth: 520,
    backgroundColor: "rgba(12,18,34,0.78)",
    borderColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
    flexWrap: "wrap",
  },
  titleText: { color: "#fff", fontSize: 12, fontWeight: "900" },
  tipText: { color: "#ffd180", fontSize: 11, fontWeight: "700" },
  panelBtn: {
    backgroundColor: "rgba(255,255,255,0.22)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  exitBtn: { backgroundColor: "rgba(255,69,120,0.38)" },
  collapseBtn: { backgroundColor: "rgba(66,165,245,0.38)" },
  panelBtnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.35 },
  dragLayer: {
    position: "absolute",
    left: 0,
    top: 0,
    zIndex: 999,
    elevation: 999,
  },
  dragCardWrap: {
    position: "absolute",
    left: 0,
  },
});
