import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLan } from '../../../contexts/LanContext';
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import GameHeader from "../../../components/game/GameHeader";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { sharedStyles } from "../../../constants/gameStyles";

const SOUND_KAPAI = require("../../../assets/audio/kapai.mp3");

const { width, height } = Dimensions.get("window");
const DEFAULT_CHIPS = 5000;
const DEFAULT_BET = 500;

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
const MODE = { SELECT: "select", LOCAL: "local", ONLINE: "online" };
const PLAYERS = ["black", "white"];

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
  return parseInt(rank);
}

function handValue(hand) {
  let sum = 0;
  let aces = 0;
  for (const card of hand) {
    if (!card.faceUp) continue;
    sum += cardValue(card.rank);
    if (card.rank === "A") aces++;
  }
  while (sum > 21 && aces > 0) {
    sum -= 10;
    aces--;
  }
  return sum;
}

function cardLabel(card) {
  if (!card.faceUp) return "🂠";
  return card.suit + card.rank;
}

function cardColor(card) {
  if (!card.faceUp) return "#999";
  return card.suit === "♥" || card.suit === "♦" ? "#e53935" : "#333";
}

function createOnlineState(
  chips = { black: DEFAULT_CHIPS, white: DEFAULT_CHIPS },
  bets = { black: DEFAULT_BET, white: DEFAULT_BET },
) {
  return {
    deck: [],
    dealerHand: [],
    hands: { black: [], white: [] },
    chips,
    bets,
    ready: { black: false, white: false },
    stood: { black: false, white: false },
    bust: { black: false, white: false },
    round: "betting",
    turn: null,
    result: null,
    message: "请选择筹码并准备",
  };
}

function publicDealerValue(dealerHand, round) {
  if (!dealerHand.length) return "-";
  if (round === "playing") return cardValue(dealerHand[0].rank);
  return handValue(dealerHand);
}

function resultForPlayer(player, state) {
  if (!state.result) return null;
  return state.result[player] || null;
}

export default function Blackjack() {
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
  const [chips, setChips] = useState(DEFAULT_CHIPS);
  const [bet, setBet] = useState(DEFAULT_BET);
  const [gameState, setGameState] = useState("betting"); // betting | playing | dealerTurn | over
  const [message, setMessage] = useState("请下注");
  const [showOverlay, setShowOverlay] = useState(false);
  const [showLanModal, setShowLanModal] = useState(false);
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
      if (soundRef.current) soundRef.current.unloadAsync().catch(() => {});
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
  const betAmounts = [100, 300, 500, 1000];

  const broadcastOnlineState = useCallback(
    (nextState) => {
      setOnlineState(nextState);
      sendMsg({ type: "move", action: "blackjack_state", state: nextState });
    },
    [sendMsg],
  );

  const finishOnlineRound = useCallback((state) => {
    let deckCopy = [...state.deck];
    let dealer = state.dealerHand.map((card) => ({ ...card, faceUp: true }));

    while (handValue(dealer) < 17) {
      dealer = [...dealer, deckCopy.pop()];
    }

    const dealerVal = handValue(dealer);
    const result = {};
    const chipsNext = { ...state.chips };

    for (const player of PLAYERS) {
      const playerVal = handValue(state.hands[player]);
      const wager = state.bets[player];
      let title = "";
      let payout = 0;

      if (playerVal > 21) {
        title = "爆牌输了";
      } else if (dealerVal > 21) {
        title = "庄家爆牌，你赢了";
        payout = 2;
      } else if (playerVal > dealerVal) {
        title = "你赢了";
        payout = 2;
      } else if (playerVal === dealerVal) {
        title = "平局";
        payout = 1;
      } else {
        title = "你输了";
      }

      chipsNext[player] += Math.floor(wager * payout);
      result[player] = { title, playerVal, dealerVal, payout };
    }

    return {
      ...state,
      deck: deckCopy,
      dealerHand: dealer,
      chips: chipsNext,
      round: "over",
      turn: null,
      result,
      message: "本局结束",
    };
  }, []);

  const advanceOnlineTurn = useCallback(
    (state) => {
      const active = PLAYERS.find(
        (player) => !state.stood[player] && !state.bust[player],
      );
      if (active)
        return {
          ...state,
          turn: active,
          message: active === "black" ? "黑方行动中" : "白方行动中",
        };
      return finishOnlineRound(state);
    },
    [finishOnlineRound],
  );

  const dealOnlineRound = useCallback(
    (state) => {
      playCardSound();
      const deckCopy = shuffle(createDeck());
      const next = {
        ...state,
        deck: deckCopy,
        dealerHand: [
          { ...deckCopy.pop(), faceUp: true },
          { ...deckCopy.pop(), faceUp: false },
        ],
        hands: {
          black: [deckCopy.pop(), deckCopy.pop()],
          white: [deckCopy.pop(), deckCopy.pop()],
        },
        chips: {
          black: state.chips.black - state.bets.black,
          white: state.chips.white - state.bets.white,
        },
        ready: { black: true, white: true },
        stood: {
          black: false,
          white: false,
        },
        bust: { black: false, white: false },
        round: "playing",
        result: null,
        turn: "black",
        message: "黑方行动中",
      };

      for (const player of PLAYERS) {
        if (handValue(next.hands[player]) === 21) next.stood[player] = true;
      }

      return advanceOnlineTurn(next);
    },
    [advanceOnlineTurn, playCardSound],
  );

  const applyHostAction = useCallback(
    (action, player, payload = {}) => {
      if (!isHost) return;
      let state = onlineStateRef.current;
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

        if (next.ready.black && next.ready.white) {
          next = dealOnlineRound(next);
        }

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
        const value = handValue(hands[player]);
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
    setChips(DEFAULT_CHIPS);
    setBet(DEFAULT_BET);
    setGameState("betting");
    setPlayerHand([]);
    setDealerHand([]);
    setDeck(shuffle(createDeck()));
    setMessage("请下注");
    setShowOverlay(false);
  }, []);

  const startRound = useCallback(() => {
    if (chips < bet) {
      setMessage("余额不足！");
      return;
    }
    playCardSound();
    let d = shuffle(createDeck());
    const pHand = [d.pop(), d.pop()];
    const dHand = [
      { ...d.pop(), faceUp: true },
      { ...d.pop(), faceUp: false },
    ];
    setDeck(d);
    setPlayerHand(pHand);
    setDealerHand(dHand);
    setChips((c) => c - bet);
    setGameState("playing");
    setMessage("请选择操作");
    setShowOverlay(false);

    const pVal = handValue(pHand);
    if (pVal === 21) {
      const dealerValue = handValue([
        { ...dHand[0] },
        { ...dHand[1], faceUp: true },
      ]);
      let msg = "";
      let payout = 1.5;
      if (dealerValue === 21) {
        msg = "双方都21点！平局";
        payout = 1;
      } else {
        msg = "Blackjack！你赢了！";
      }
      setTimeout(() => {
        setDealerHand([
          { ...dHand[0], faceUp: true },
          { ...dHand[1], faceUp: true },
        ]);
        setChips((c) => c + Math.floor(bet * payout));
        setGameState("over");
        setMessage(msg);
        setShowOverlay(true);
      }, 800);
    }
  }, [chips, bet, playCardSound]);

  const stand = useCallback(() => {
    if (gameState !== "playing") return;
    setGameState("dealerTurn");

    let d = [...deck];
    let dHand = dealerHand.map((c) => ({ ...c, faceUp: true }));
    let val = handValue(dHand);
    // 立即翻开庄家暗牌
    setDealerHand(dHand);

    const interval = setInterval(() => {
      if (val < 17) {
        playCardSound();
        dHand = [...dHand, d.pop()];
        val = handValue(dHand);
        setDeck(d);
        setDealerHand(dHand);
      } else {
        clearInterval(interval);
        const pVal = handValue(playerHand);
        const dVal = handValue(dHand);
        let msg = "";
        let payout = 0;
        if (dVal > 21) {
          msg = "庄家爆牌！你赢了！";
          payout = 2;
        } else if (pVal > dVal) {
          msg = "你赢了！";
          payout = 2;
        } else if (pVal === dVal) {
          msg = "平局！";
          payout = 1;
        } else {
          msg = "你输了！";
          payout = 0;
        }
        setMessage(msg);
        setChips((c) => c + (payout > 0 ? Math.floor(bet * payout) : 0));
        setGameState("over");
        setShowOverlay(true);
      }
    }, 700);

    return () => clearInterval(interval);
  }, [deck, dealerHand, gameState, playerHand, bet, playCardSound]);

  const hit = useCallback(() => {
    if (gameState !== "playing") return;
    playCardSound();
    const d = [...deck];
    const pHand = [...playerHand, d.pop()];
    setDeck(d);
    setPlayerHand(pHand);
    const val = handValue(pHand);
    if (val > 21) {
      setGameState("over");
      setMessage("爆牌了！你输了");
      setShowOverlay(true);
    } else if (val === 21) {
      stand();
    }
  }, [deck, playerHand, gameState, stand, playCardSound]);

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
    leaveGame();
    router.back();
  }, [leaveGame]);

  const handleBack = useCallback(() => {
    if (gameModeRef.current === MODE.ONLINE) {
      Alert.alert("退出对战", "确定要退出当前对局吗？", [
        { text: "取消", style: "cancel" },
        {
          text: "确定退出",
          style: "destructive",
          onPress: () => {
            leaveGame();
            router.back();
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
            router.back();
          },
        },
      ]);
    }
  }, [leaveGame, opponentLeft]);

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
            : handValue(dealerHand)
          : "-",
        playerValue: playerHand.length ? handValue(playerHand) : "-",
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
      dealerHand: onlineState.dealerHand,
      dealerValue: publicDealerValue(onlineState.dealerHand, onlineRound),
      playerValue: mine.length ? handValue(mine) : "-",
      opponentValue: opponent.length ? handValue(opponent) : "-",
      message:
        onlineState.turn === myOnlineColor
          ? "轮到你操作"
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

  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader title="21点" onBack={handleBack} />
        <View style={styles.modeWrap}>
          <Text style={styles.modeTitle}>选择模式</Text>
          <TouchableOpacity
            style={[styles.modeCard, { backgroundColor: "#FFF8ED" }]}
            onPress={() => {
              resetLocal();
              setGameMode(MODE.LOCAL);
            }}
          >
            <Text style={styles.modeEmoji}>🃏</Text>
            <View>
              <Text style={styles.modeName}>单人闯关</Text>
              <Text style={styles.modeDesc}>和庄家比拼点数</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeCard, { backgroundColor: "#F3F0FF" }]}
            onPress={enterOnline}
          >
            <Text style={styles.modeEmoji}>🌐</Text>
            <View>
              <Text style={styles.modeName}>局域网对战</Text>
              <Text style={styles.modeDesc}>两位玩家同桌挑战庄家</Text>
            </View>
          </TouchableOpacity>
          <View style={styles.lanGuide}>
            <Text style={styles.lanGuideTitle}>📡 两台手机同一 WiFi 对战</Text>
            <Text style={styles.lanGuideText}>
              1. 确保两台手机连接同一个 WiFi{"\n"}
              2. 一人创建房间，另一人输入对方 IP 加入{"\n"}
              3. 连接成功后自动匹配开始对战
            </Text>
          </View>
        </View>
        <LanRoomModal
          visible={showLanModal}
          onClose={() => setShowLanModal(false)}
          onConnected={() => enterOnline()}
        />
      </SafeAreaView>
    );
  }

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
        rightContent={
          <View style={styles.topActions}>
            <TouchableOpacity
              style={styles.restartBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (isOnline) sendOnlineAction("new_round");
                else resetLocal();
              }}
            >
              <Text style={styles.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.chipRow}>
        <Text style={styles.chipText}>💰 {display.chips}</Text>
        {isOnline && (
          <Text style={styles.onlineRole}>
            你是{myOnlineColor === "black" ? "黑方" : "白方"} · 对手{" "}
            {onlineState.chips[opponentColor]} 筹码
          </Text>
        )}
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
      </View>

      <View style={styles.gameArea}>
        <View style={styles.handSection}>
          <Text style={styles.handLabel}>庄家</Text>
          <View style={styles.handValue}>
            <Text style={styles.handValueText}>{display.dealerValue}</Text>
          </View>
          <View style={styles.cardsRow}>
            {display.dealerHand.map((card, i) => (
              <View key={i} style={[styles.card, styles.cardSmall]}>
                <Text style={[styles.cardText, { color: cardColor(card) }]}>
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {display.dealerHand.length === 0 && (
              <View style={[styles.card, styles.cardSmall, styles.cardEmpty]}>
                <Text style={styles.cardEmptyText}>🂠</Text>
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
                  <View key={i} style={[styles.card, styles.cardSmall]}>
                    <Text style={[styles.cardText, { color: cardColor(card) }]}>
                      {cardLabel(card)}
                    </Text>
                  </View>
                ))}
                {display.opponentHand.length === 0 && (
                  <View
                    style={[styles.card, styles.cardSmall, styles.cardEmpty]}
                  >
                    <Text style={styles.cardEmptyText}>🂠</Text>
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
              <View key={i} style={styles.card}>
                <Text style={[styles.cardText, { color: cardColor(card) }]}>
                  {cardLabel(card)}
                </Text>
              </View>
            ))}
            {display.playerHand.length === 0 && (
              <View style={[styles.card, styles.cardEmpty]}>
                <Text style={styles.cardEmptyText}>🂠</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <Text style={styles.msg}>{display.message}</Text>

      <View style={styles.actions}>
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
          result={message.includes("平") ? "draw" : message.includes("赢") ? "win" : "lose"}
          title={message === "爆牌了！你输了" ? "你爆牌了！" : message}
          stats={[{ label: "剩余筹码", value: chips }]}
          primaryLabel="再来一局"
          onPrimaryPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
          result={
            myOnlineResult.title.includes("平")
              ? "draw"
              : myOnlineResult.title.includes("赢")
                ? "win"
                : "lose"
          }
          title={myOnlineResult.title}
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
  onlineRole: { marginTop: 2, color: "#d7def6", fontSize: 13, fontWeight: "600" },
  betRow: { flexDirection: "row", gap: 8, marginTop: 8 },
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
  cardEmpty: { backgroundColor: "rgba(255,255,255,0.05)", borderStyle: "dashed" },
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
  actions: { alignItems: "center", paddingVertical: 8 },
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
  modeWrap: { padding: 24, gap: 16 },
  modeTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 4,
    textAlign: "center",
  },
  modeCard: sharedStyles.modeCard,
  modeEmoji: sharedStyles.modeEmoji,
  modeName: sharedStyles.modeName,
  modeDesc: sharedStyles.modeDesc,
  lanGuide: {
    marginTop: 8,
    padding: 16,
    borderRadius: 14,
    backgroundColor: "rgba(13, 18, 43, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(74, 91, 152, 0.4)",
  },
  lanGuideTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#39e7ff",
    marginBottom: 6,
  },
  lanGuideText: { fontSize: 13, color: "#d7def6", lineHeight: 21 },
  waitingContainer: sharedStyles.waitingContainer,
  waitingText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,
});
