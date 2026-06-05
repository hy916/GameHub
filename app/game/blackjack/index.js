import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { sharedStyles } from "../../../constants/gameStyles";
import { useLan } from "../../../contexts/LanContext";
import { backWithoutExitConfirm } from "../../../hooks/useExitConfirm";
import { addGameReward, getPlayerProfile } from "../../../utils/storage";

const SOUND_KAPAI = require("../../../assets/audio/kapai.mp3");

const { width } = Dimensions.get("window");
const DEFAULT_CHIPS = 5000;
const DEFAULT_BET = 500;
const BLACKJACK_PAYOUT = 2.5; // total return: original bet + 3:2 profit
const WIN_PAYOUT = 2; // total return: original bet + 1:1 profit
const PUSH_PAYOUT = 1; // return original bet
const DEALER_STAND_VALUE = 17;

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
const MODE = { LOCAL: "local", ONLINE: "online" };
const PLAYERS = ["black", "white"];
const BET_AMOUNTS = [100, 300, 500, 1000];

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
  if (rank === "A") return 11;
  if (["K", "Q", "J"].includes(rank)) return 10;
  return parseInt(rank, 10);
}

function handValue(hand, includeHidden = false) {
  let sum = 0;
  let aces = 0;
  for (const card of hand) {
    if (!includeHidden && !card.faceUp) continue;
    sum += cardValue(card.rank);
    if (card.rank === "A") aces++;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

function isBlackjack(hand) {
  return hand.length === 2 && handValue(hand, true) === 21;
}

function revealHand(hand) {
  return hand.map((card) => ({ ...card, faceUp: true }));
}

function cardLabel(card) {
  if (!card.faceUp) return "🂠";
  return card.suit + card.rank;
}

function cardColor(card) {
  if (!card.faceUp) return "#999";
  return card.suit === "♥" || card.suit === "♦" ? "#e53935" : "#333";
}

function settleAgainstDealer(playerHand, dealerHand) {
  const playerVal = handValue(playerHand, true);
  const dealerVal = handValue(dealerHand, true);
  const playerBust = playerVal > 21;
  const dealerBust = dealerVal > 21;
  const playerBj = isBlackjack(playerHand);
  const dealerBj = isBlackjack(dealerHand);

  if (playerBust) {
    return {
      outcome: "lose",
      title: "爆牌了！你输了",
      payout: 0,
      playerVal,
      dealerVal,
    };
  }
  if (playerBj && dealerBj) {
    return {
      outcome: "draw",
      title: "双方Blackjack，平局",
      payout: PUSH_PAYOUT,
      playerVal,
      dealerVal,
    };
  }
  if (playerBj) {
    return {
      outcome: "win",
      title: "Blackjack！你赢了！",
      payout: BLACKJACK_PAYOUT,
      playerVal,
      dealerVal,
    };
  }
  if (dealerBj) {
    return {
      outcome: "lose",
      title: "庄家Blackjack，你输了",
      payout: 0,
      playerVal,
      dealerVal,
    };
  }
  if (dealerBust) {
    return {
      outcome: "win",
      title: "庄家爆牌！你赢了！",
      payout: WIN_PAYOUT,
      playerVal,
      dealerVal,
    };
  }
  if (playerVal > dealerVal) {
    return {
      outcome: "win",
      title: "点数领先，你赢了！",
      payout: WIN_PAYOUT,
      playerVal,
      dealerVal,
    };
  }
  if (playerVal < dealerVal) {
    return {
      outcome: "lose",
      title: "你输了！",
      payout: 0,
      playerVal,
      dealerVal,
    };
  }
  return {
    outcome: "draw",
    title: "点数相同，平局！",
    payout: PUSH_PAYOUT,
    playerVal,
    dealerVal,
  };
}

function createOnlineState(
  chips = { black: DEFAULT_CHIPS, white: DEFAULT_CHIPS },
  bets = { black: DEFAULT_BET, white: DEFAULT_BET },
) {
  return {
    deck: [],
    hands: { black: [], white: [] },
    dealerHand: [],
    chips,
    bets,
    ready: { black: false, white: false },
    stood: { black: false, white: false },
    bust: { black: false, white: false },
    round: "betting", // betting | playing | dealerTurn | over
    turn: null,
    result: null,
    message: "请选择筹码并准备",
  };
}

function resultForPlayer(player, state) {
  if (!state.result) return null;
  return state.result[player] || null;
}

function nextActivePlayer(state) {
  return (
    PLAYERS.find((player) => !state.stood[player] && !state.bust[player]) ||
    null
  );
}

export default function Blackjack() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isTablet = Math.min(windowWidth, windowHeight) >= 600;
  const cardMetrics = useMemo(
    () => ({
      normal: {
        width: isTablet ? 64 : 40,
        height: isTablet ? 90 : 56,
      },
      small: {
        width: isTablet ? 54 : 34,
        height: isTablet ? 76 : 48,
      },
      fontSize: isTablet ? 24 : 16,
      smallFontSize: isTablet ? 20 : 16,
      emptyFontSize: isTablet ? 22 : 14,
    }),
    [isTablet],
  );
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === "solo"
      ? MODE.LOCAL
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [deck, setDeck] = useState(() => shuffle(createDeck()));
  const [playerHand, setPlayerHand] = useState([]);
  const [dealerHand, setDealerHand] = useState([]);
  const [chips, setChips] = useState(0);
  const [bet, setBet] = useState(DEFAULT_BET);
  const [gameState, setGameState] = useState("betting");
  const [message, setMessage] = useState("请下注");
  const [showOverlay, setShowOverlay] = useState(false);
  const [showLanModal, setShowLanModal] = useState(false);
  const rewardGivenRef = useRef(false);
  const [onlineState, setOnlineState] = useState(() => createOnlineState());
  const MIN_BTN = width >= 768 ? 64 : 48;

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    joinGame,
    sendMsg,
    leaveGame,
  } = useLan();

  const onlineStateRef = useRef(onlineState);
  const myColorRef = useRef(myColor);
  const gameModeRef = useRef(gameMode);
  const launchHandledRef = useRef(false);
  const soundRef = useRef(null);
  onlineStateRef.current = onlineState;
  myColorRef.current = myColor;
  gameModeRef.current = gameMode;

  useEffect(() => {
    let cancelled = false;
    createGameSoundAsync(SOUND_KAPAI, { volume: 0.3 })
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
      if (soundRef.current) soundRef.current.unloadAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    getPlayerProfile()
      .then((profile) => {
        if (cancelled) return;
        const coins = Number(profile?.coins || 0);
        setChips(coins);
        setBet((current) => {
          if (coins <= 0) return current;
          const affordableBets = BET_AMOUNTS.filter((amount) => amount <= coins);
          return affordableBets.length
            ? Math.min(current, affordableBets[affordableBets.length - 1])
            : BET_AMOUNTS[0];
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const playCardSound = useCallback(() => {
    const sound = soundRef.current;
    if (!sound) return;
    sound.replayAsync().catch(() => {
      sound
        .setPositionAsync(0)
        .then(() => sound.playAsync())
        .catch(() => {});
    });
  }, []);

  const isOnline = gameMode === MODE.ONLINE;
  const myOnlineColor = myColor || "black";
  const opponentColor = myOnlineColor === "black" ? "white" : "black";
  const isHost = myOnlineColor === "black";
  const onlineRound = onlineState.round;
  const myOnlineResult = resultForPlayer(myOnlineColor, onlineState);
  const opponentResult = resultForPlayer(opponentColor, onlineState);
  const betAmounts = BET_AMOUNTS;

  const broadcastOnlineState = useCallback(
    (nextState) => {
      setOnlineState(nextState);
      sendMsg({ type: "move", action: "blackjack_state", state: nextState });
    },
    [sendMsg],
  );

  const finishOnlineRound = useCallback((state) => {
    const revealedDealer = revealHand(state.dealerHand);
    const result = {};
    const chipsNext = { ...state.chips };

    for (const player of PLAYERS) {
      const settled = settleAgainstDealer(state.hands[player], revealedDealer);
      const payoutAmount = Math.floor(state.bets[player] * settled.payout);
      chipsNext[player] += payoutAmount;
      result[player] = {
        ...settled,
        title: settled.title,
        playerVal: settled.playerVal,
        dealerVal: settled.dealerVal,
      };
    }

    return {
      ...state,
      dealerHand: revealedDealer,
      chips: chipsNext,
      round: "over",
      turn: null,
      result,
      message: "本局结束",
    };
  }, []);

  const playDealerAndFinishOnline = useCallback(
    (state) => {
      let deckCopy = [...state.deck];
      let dealer = revealHand(state.dealerHand);

      while (handValue(dealer, true) < DEALER_STAND_VALUE) {
        dealer = [...dealer, deckCopy.pop()];
      }

      return finishOnlineRound({
        ...state,
        deck: deckCopy,
        dealerHand: dealer,
      });
    },
    [finishOnlineRound],
  );

  const advanceOnlineTurn = useCallback(
    (state) => {
      const active = nextActivePlayer(state);
      if (active) {
        return {
          ...state,
          round: "playing",
          turn: active,
          message: active === "black" ? "黑方行动中" : "白方行动中",
        };
      }
      return playDealerAndFinishOnline({
        ...state,
        round: "dealerTurn",
        turn: null,
        message: "庄家行动中",
      });
    },
    [playDealerAndFinishOnline],
  );

  const dealOnlineRound = useCallback(
    (state) => {
      playCardSound();
      const deckCopy = shuffle(createDeck());
      const dealer = [
        { ...deckCopy.pop(), faceUp: true },
        { ...deckCopy.pop(), faceUp: false },
      ];
      const hands = {
        black: [deckCopy.pop(), deckCopy.pop()],
        white: [deckCopy.pop(), deckCopy.pop()],
      };
      const stood = {
        black: isBlackjack(hands.black),
        white: isBlackjack(hands.white),
      };
      const dealerHasBlackjack = isBlackjack(revealHand(dealer));
      const next = {
        ...state,
        deck: deckCopy,
        dealerHand: dealer,
        hands,
        chips: {
          black: state.chips.black - state.bets.black,
          white: state.chips.white - state.bets.white,
        },
        ready: { black: true, white: true },
        stood,
        bust: { black: false, white: false },
        round: "playing",
        result: null,
        turn: "black",
        message: "黑方行动中",
      };

      if (dealerHasBlackjack || stood.black || stood.white) {
        return advanceOnlineTurn(next);
      }
      return next;
    },
    [advanceOnlineTurn, playCardSound],
  );

  const applyHostAction = useCallback(
    (action, player, payload = {}) => {
      if (!isHost) return;
      const state = onlineStateRef.current;
      let next = state;

      if (action === "ready" && state.round === "betting") {
        const wager = payload.bet || DEFAULT_BET;
        if (state.chips[player] < wager) return;

        next = {
          ...state,
          bets: { ...state.bets, [player]: wager },
          ready: { ...state.ready, [player]: true },
          message: `${player === "black" ? "黑方" : "白方"}已准备`,
        };

        if (next.ready.black && next.ready.white) next = dealOnlineRound(next);
        broadcastOnlineState(next);
        return;
      }

      if (
        action === "hit" &&
        state.round === "playing" &&
        state.turn === player
      ) {
        playCardSound();
        const deckCopy = [...state.deck];
        const hands = {
          ...state.hands,
          [player]: [...state.hands[player], deckCopy.pop()],
        };
        const value = handValue(hands[player], true);
        const bust = { ...state.bust, [player]: value > 21 };
        const stood = { ...state.stood, [player]: value >= 21 };
        next = advanceOnlineTurn({
          ...state,
          deck: deckCopy,
          hands,
          bust,
          stood,
          message:
            value > 21
              ? `${player === "black" ? "黑方" : "白方"}爆牌`
              : state.message,
        });
        broadcastOnlineState(next);
        return;
      }

      if (
        action === "stand" &&
        state.round === "playing" &&
        state.turn === player
      ) {
        next = advanceOnlineTurn({
          ...state,
          stood: { ...state.stood, [player]: true },
        });
        broadcastOnlineState(next);
        return;
      }

      if (action === "new_round" && state.round === "over") {
        rewardGivenRef.current = false;
        next = createOnlineState(state.chips, state.bets);
        broadcastOnlineState(next);
      }
    },
    [
      advanceOnlineTurn,
      broadcastOnlineState,
      dealOnlineRound,
      isHost,
      playCardSound,
    ],
  );

  const sendOnlineAction = useCallback(
    (action, payload = {}) => {
      if (!myOnlineColor) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (!isHost && action === "hit") playCardSound();
      if (isHost) {
        applyHostAction(action, myOnlineColor, payload);
      } else {
        sendMsg({ type: "move", action, player: myOnlineColor, ...payload });
      }
    },
    [applyHostAction, isHost, myOnlineColor, playCardSound, sendMsg],
  );

  const resetLocal = useCallback(() => {
    setBet(DEFAULT_BET);
    setGameState("betting");
    setPlayerHand([]);
    setDealerHand([]);
    setDeck(shuffle(createDeck()));
    setMessage("请下注");
    setShowOverlay(false);
    rewardGivenRef.current = false;
  }, []);

  const finishLocalRound = useCallback(
    (finalPlayerHand, finalDealerHand, finalDeck) => {
      const settlement = settleAgainstDealer(finalPlayerHand, finalDealerHand);
      setDeck(finalDeck);
      setPlayerHand(finalPlayerHand);
      setDealerHand(revealHand(finalDealerHand));
      const payout = Math.floor(bet * settlement.payout);
      if (payout > 0) {
        setChips((c) => c + payout);
        addGameReward({ coins: payout, exp: 0 }).catch(() => {});
      }
      setGameState("over");
      setMessage(settlement.title);
      setShowOverlay(true);
    },
    [bet],
  );

  const runDealerLocal = useCallback(
    (currentPlayerHand, currentDeck, currentDealerHand) => {
      setGameState("dealerTurn");
      let d = [...currentDeck];
      let dHand = revealHand(currentDealerHand);
      let val = handValue(dHand, true);
      setDealerHand(dHand);

      const interval = setInterval(() => {
        if (val < DEALER_STAND_VALUE) {
          playCardSound();
          dHand = [...dHand, d.pop()];
          val = handValue(dHand, true);
          setDeck(d);
          setDealerHand(dHand);
        } else {
          clearInterval(interval);
          finishLocalRound(currentPlayerHand, dHand, d);
        }
      }, 700);
    },
    [finishLocalRound, playCardSound],
  );

  const startRound = useCallback(() => {
    if (chips < bet) {
      setMessage("余额不足！");
      return;
    }
    playCardSound();
    const d = shuffle(createDeck());
    const pHand = [d.pop(), d.pop()];
    const dHand = [
      { ...d.pop(), faceUp: true },
      { ...d.pop(), faceUp: false },
    ];

    setDeck(d);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setChips((c) => c - bet);
    addGameReward({ coins: -bet, exp: 0 }).catch(() => {});
    setShowOverlay(false);
    rewardGivenRef.current = false;

    const dealerRevealed = revealHand(dHand);
    if (isBlackjack(pHand) || isBlackjack(dealerRevealed)) {
      setGameState("dealerTurn");
      setMessage("检查Blackjack...");
      setTimeout(() => finishLocalRound(pHand, dealerRevealed, d), 800);
      return;
    }

    setGameState("playing");
    setMessage("请选择操作");
  }, [chips, bet, finishLocalRound, playCardSound]);

  const stand = useCallback(() => {
    if (gameState !== "playing") return;
    runDealerLocal(playerHand, deck, dealerHand);
  }, [deck, dealerHand, gameState, playerHand, runDealerLocal]);

  const hit = useCallback(() => {
    if (gameState !== "playing") return;
    playCardSound();
    const d = [...deck];
    const pHand = [...playerHand, d.pop()];
    setDeck(d);
    setPlayerHand(pHand);
    const val = handValue(pHand, true);
    if (val > 21) {
      finishLocalRound(pHand, revealHand(dealerHand), d);
    } else if (val === 21) {
      runDealerLocal(pHand, d, dealerHand);
    }
  }, [
    deck,
    dealerHand,
    finishLocalRound,
    gameState,
    playerHand,
    playCardSound,
    runDealerLocal,
  ]);

  const enterOnline = useCallback(() => {
    if (onlineStatus === "idle") {
      setShowLanModal(true);
      return;
    }
    if (onlineStatus === "playing") {
      alert("当前已有对局进行中");
      return;
    }

    setGameMode(MODE.ONLINE);
    setOnlineState(createOnlineState());
    joinGame("blackjack", {
      onMove: (data) => {
        if (data.action === "blackjack_state") {
          setOnlineState(data.state);
          return;
        }
        if (myColorRef.current === "black") {
          applyHostAction(data.action, data.player, data);
        }
      },
      onGameStart: (data) => {
        setOnlineState(createOnlineState());
        if (data.color === "black") {
          setTimeout(() => {
            const fresh = createOnlineState();
            setOnlineState(fresh);
            sendMsg({ type: "move", action: "blackjack_state", state: fresh });
          }, 0);
        }
      },
    });
  }, [applyHostAction, joinGame, onlineStatus, sendMsg]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    router.back();
  }, []);

  const handleBack = useCallback(() => {
    if (gameModeRef.current === MODE.ONLINE) {
      Alert.alert("退出对战", "确定要退出当前对局吗？", [
        { text: "取消", style: "cancel" },
        {
          text: "确定退出",
          style: "destructive",
          onPress: () => {
            leaveGame();
            backWithoutExitConfirm();
          },
        },
      ]);
      return;
    }
    router.back();
  }, [leaveGame]);

  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert("对手已退出", "对手已退出对战，你获胜了！", [
        {
          text: "确定",
          onPress: () => {
            leaveGame();
            backWithoutExitConfirm();
          },
        },
      ]);
    }
  }, [leaveGame, opponentLeft]);

  useEffect(() => {
    if (rewardGivenRef.current) return;
    if (showOverlay && !isOnline) {
      rewardGivenRef.current = true;
      const res = message.includes("平")
        ? "draw"
        : message.includes("赢")
          ? "win"
          : "lose";
      const exp = res === "win" ? 10 : 5;
      addGameReward({ coins: 0, exp }).catch(() => {});
    } else if (isOnline && onlineRound === "over" && myOnlineResult) {
      rewardGivenRef.current = true;
      const res = myOnlineResult.title.includes("平")
        ? "draw"
        : myOnlineResult.title.includes("赢")
          ? "win"
          : "lose";
      const exp = res === "win" ? 10 : 5;
      addGameReward({ coins: 0, exp }).catch(() => {});
    }
  }, [showOverlay, isOnline, onlineRound, myOnlineResult, message]);

  const display = useMemo(() => {
    if (!isOnline) {
      return {
        chips,
        bet,
        playerHand,
        dealerHand,
        dealerValue: dealerHand.length
          ? gameState === "playing"
            ? cardValue(dealerHand[0].rank)
            : handValue(dealerHand, true)
          : "-",
        playerValue: playerHand.length ? handValue(playerHand, true) : "-",
        message,
      };
    }

    const mine = onlineState.hands[myOnlineColor] || [];
    const opponent = onlineState.hands[opponentColor] || [];
    return {
      chips: onlineState.chips[myOnlineColor],
      bet: onlineState.bets[myOnlineColor],
      playerHand: mine,
      opponentHand: opponent,
      dealerHand: onlineState.dealerHand || [],
      dealerValue: onlineState.dealerHand?.length
        ? onlineRound === "playing"
          ? cardValue(onlineState.dealerHand[0].rank)
          : handValue(onlineState.dealerHand, true)
        : "-",
      playerValue: mine.length ? handValue(mine, true) : "-",
      opponentValue: opponent.length ? handValue(opponent, true) : "-",
      message:
        onlineState.turn === myOnlineColor
          ? "轮到你操作"
          : onlineRound === "dealerTurn"
            ? "庄家行动中"
            : onlineRound === "playing"
              ? "等待对手操作"
              : onlineState.message,
    };
  }, [
    bet,
    chips,
    dealerHand,
    gameState,
    isOnline,
    message,
    myOnlineColor,
    onlineRound,
    onlineState,
    opponentColor,
    playerHand,
  ]);

  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
      resetLocal();
    }
  }, [gameMode, resetLocal]);

  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader title="21点" onBack={cancelMatch} />
        <View style={styles.waitingContainer}>
          <ActivityIndicator size="large" color="#39e7ff" />
          <Text style={styles.waitingText}>正在匹配牌友...</Text>
          <TouchableOpacity style={styles.cancelBtn} onPress={cancelMatch}>
            <Text style={styles.cancelBtnText}>取消匹配</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title={`21点${isOnline ? " · 局域网" : ""}`}
        onBack={handleBack}
        onRestart={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (isOnline) sendOnlineAction("new_round");
          else resetLocal();
        }}
      />

      <View style={styles.chipRow}>
        <Text style={styles.chipText}>💰 {display.chips}</Text>
        {isOnline && (
          <Text style={styles.onlineRole}>
            你是{myOnlineColor === "black" ? "黑方" : "白方"} · 对手{" "}
            {onlineState.chips[opponentColor]} 筹码
          </Text>
        )}
      </View>

      <View style={styles.gameArea}>
        <View style={styles.handSection}>
          <Text style={styles.handLabel}>庄家</Text>
          <View style={styles.handValue}>
            <Text style={styles.handValueText}>{display.dealerValue}</Text>
          </View>
          <View style={styles.cardsRow}>
            {display.dealerHand.map((card, i) => (
              <View
                key={i}
                style={[styles.card, styles.cardSmall, cardMetrics.small]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.cardText,
                    {
                      color: cardColor(card),
                      fontSize: cardMetrics.smallFontSize,
                    },
                  ]}
                >
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {display.dealerHand.length === 0 && (
              <View
                style={[
                  styles.card,
                  styles.cardSmall,
                  styles.cardEmpty,
                  cardMetrics.small,
                ]}
              >
                <Text
                  style={[
                    styles.cardEmptyText,
                    { fontSize: cardMetrics.emptyFontSize },
                  ]}
                >
                  🂠
                </Text>
              </View>
            )}
          </View>
        </View>

        {isOnline && (
          <>
            <View style={styles.divider} />
            <View style={styles.handSection}>
              <Text style={styles.handLabel}>对手</Text>
              <View style={styles.handValue}>
                <Text style={styles.handValueText}>
                  {display.opponentValue}
                </Text>
              </View>
              <View style={styles.cardsRow}>
                {display.opponentHand.map((card, i) => (
                  <View
                    key={i}
                    style={[styles.card, styles.cardSmall, cardMetrics.small]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[
                        styles.cardText,
                        {
                          color: cardColor(card),
                          fontSize: cardMetrics.smallFontSize,
                        },
                      ]}
                    >
                      {cardLabel(card)}
                    </Text>
                  </View>
                ))}
                {display.opponentHand.length === 0 && (
                  <View
                    style={[
                      styles.card,
                      styles.cardSmall,
                      styles.cardEmpty,
                      cardMetrics.small,
                    ]}
                  >
                    <Text
                      style={[
                        styles.cardEmptyText,
                        { fontSize: cardMetrics.emptyFontSize },
                      ]}
                    >
                      🂠
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </>
        )}

        <View style={styles.divider} />

        <View style={styles.handSection}>
          <Text style={styles.handLabel}>你</Text>
          <View style={styles.handValue}>
            <Text style={styles.handValueText}>{display.playerValue}</Text>
          </View>
          <View style={styles.cardsRow}>
            {display.playerHand.map((card, i) => (
              <View key={i} style={[styles.card, cardMetrics.normal]}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.cardText,
                    {
                      color: cardColor(card),
                      fontSize: cardMetrics.fontSize,
                    },
                  ]}
                >
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {display.playerHand.length === 0 && (
              <View style={[styles.card, styles.cardEmpty, cardMetrics.normal]}>
                <Text
                  style={[
                    styles.cardEmptyText,
                    { fontSize: cardMetrics.emptyFontSize },
                  ]}
                >
                  🂠
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <Text style={styles.msg}>{display.message}</Text>

      <View style={styles.actions}>
        {((!isOnline && gameState === "betting") ||
          (isOnline &&
            onlineRound === "betting" &&
            !onlineState.ready[myOnlineColor])) && (
          <View style={styles.betRow}>
            {betAmounts.map((b) => (
              <TouchableOpacity
                key={b}
                style={[
                  styles.betBtn,
                  { minWidth: MIN_BTN, minHeight: MIN_BTN * 0.7 },
                  display.bet === b && styles.betBtnActive,
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (isOnline) {
                    setOnlineState((s) => ({
                      ...s,
                      bets: { ...s.bets, [myOnlineColor]: b },
                    }));
                  } else {
                    setBet(b);
                  }
                }}
              >
                <Text
                  style={[
                    styles.betBtnText,
                    display.bet === b && styles.betBtnTextActive,
                  ]}
                >
                  {b}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {!isOnline && gameState === "betting" && (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              { backgroundColor: "#43a047", minHeight: MIN_BTN },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              startRound();
            }}
          >
            <Text style={styles.actionBtnText}>🎲 发牌 (下注{bet})</Text>
          </TouchableOpacity>
        )}
        {isOnline && onlineRound === "betting" && (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              {
                backgroundColor: onlineState.ready[myOnlineColor]
                  ? "#9e9e9e"
                  : "#43a047",
                minHeight: MIN_BTN,
              },
            ]}
            disabled={onlineState.ready[myOnlineColor]}
            onPress={() =>
              sendOnlineAction("ready", {
                bet: onlineState.bets[myOnlineColor],
              })
            }
          >
            <Text style={styles.actionBtnText}>
              {onlineState.ready[myOnlineColor]
                ? "已准备，等待对手"
                : `准备 (下注${onlineState.bets[myOnlineColor]})`}
            </Text>
          </TouchableOpacity>
        )}
        {!isOnline && gameState === "playing" && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                { backgroundColor: "#e53935", minHeight: MIN_BTN },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                hit();
              }}
            >
              <Text style={styles.actionBtnText}>🃏 要牌</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                { backgroundColor: "#42a5f5", minHeight: MIN_BTN },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                stand();
              }}
            >
              <Text style={styles.actionBtnText}>✋ 停牌</Text>
            </TouchableOpacity>
          </View>
        )}
        {isOnline && onlineRound === "playing" && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                {
                  backgroundColor:
                    onlineState.turn === myOnlineColor ? "#e53935" : "#9e9e9e",
                  minHeight: MIN_BTN,
                },
              ]}
              disabled={onlineState.turn !== myOnlineColor}
              onPress={() => sendOnlineAction("hit")}
            >
              <Text style={styles.actionBtnText}>🃏 要牌</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionBtn,
                {
                  backgroundColor:
                    onlineState.turn === myOnlineColor ? "#42a5f5" : "#9e9e9e",
                  minHeight: MIN_BTN,
                },
              ]}
              disabled={onlineState.turn !== myOnlineColor}
              onPress={() => sendOnlineAction("stand")}
            >
              <Text style={styles.actionBtnText}>✋ 停牌</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {showOverlay && !isOnline && (
        <GameResultOverlay
          result={
            message.includes("平")
              ? "draw"
              : message.includes("赢")
                ? "win"
                : "lose"
          }
          title={message}
          onClose={() => setShowOverlay(false)}
          stats={[{ label: "剩余筹码", value: chips }]}
          primaryLabel="再来一局"
          onPrimaryPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            rewardGivenRef.current = false;
            setShowOverlay(false);
            setGameState("betting");
            setPlayerHand([]);
            setDealerHand([]);
            setMessage("请下注");
          }}
          secondaryLabel="返回首页"
          onSecondaryPress={handleBack}
        />
      )}

      {isOnline && onlineRound === "over" && myOnlineResult && (
        <GameResultOverlay
          result={myOnlineResult.outcome}
          title={myOnlineResult.title}
          onClose={handleBack}
          stats={[
            { label: "你", value: myOnlineResult.playerVal },
            { label: "庄家", value: myOnlineResult.dealerVal },
            { label: "筹码", value: onlineState.chips[myOnlineColor] },
          ]}
          message={
            opponentResult
              ? `对手：${opponentResult.title} · ${onlineState.chips[opponentColor]}筹码`
              : undefined
          }
          primaryLabel="再来一局"
          onPrimaryPress={() => sendOnlineAction("new_round")}
          secondaryLabel="返回首页"
          onSecondaryPress={handleBack}
        />
      )}

      <LanRoomModal
        visible={showLanModal}
        onClose={() => setShowLanModal(false)}
        onConnected={() => enterOnline()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  chipRow: { alignItems: "center", paddingVertical: 6 },
  chipText: { fontSize: 22, fontWeight: "700", color: "#e53935" },
  onlineRole: {
    marginTop: 2,
    color: "#d7def6",
    fontSize: 13,
    fontWeight: "600",
  },
  betRow: { flexDirection: "row", gap: 8 },
  betBtn: {
    width: 44,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.1)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.3)",
  },
  betBtnActive: { backgroundColor: "#39e7ff" },
  betBtnText: { fontSize: 14, fontWeight: "700", color: "#d7def6" },
  betBtnTextActive: { color: "#050611" },
  gameArea: {
    marginHorizontal: 16,
    backgroundColor: "rgba(13, 18, 43, 0.94)",
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "rgba(74, 91, 152, 0.5)",
  },
  handSection: {
    alignItems: "center",
    paddingVertical: 7,
  },
  handLabel: { fontSize: 14, fontWeight: "700", color: "#fff" },
  handValue: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 2,
    marginVertical: 4,
  },
  handValueText: { fontSize: 16, fontWeight: "800", color: "#fff" },
  cardsRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 4,
  },
  card: {
    width: 40,
    height: 56,
    borderRadius: 6,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  cardSmall: { width: 34, height: 48 },
  cardEmpty: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderStyle: "dashed",
  },
  cardEmptyText: { fontSize: 14, color: "rgba(255,255,255,0.2)" },
  cardText: { fontSize: 16, fontWeight: "700" },
  divider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
    marginVertical: 6,
  },
  msg: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    color: "#e53935",
    paddingVertical: 8,
    minHeight: 32,
  },
  actions: { alignItems: "center", paddingVertical: 8, gap: 10 },
  actionRow: { flexDirection: "row", gap: 16 },
  actionBtn: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 28,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  actionBtnText: { fontSize: 17, fontWeight: "700", color: "#fff" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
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
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
    textAlign: "center",
  },
  overlaySubtitle: {
    fontSize: 16,
    color: "#ff4578",
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  overlayNote: {
    fontSize: 14,
    color: "#666",
    marginBottom: 16,
    textAlign: "center",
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
  waitingContainer: sharedStyles.waitingContainer,
  waitingText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,
});
