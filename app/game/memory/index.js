import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import ScaledGameBoard, {
  useGameBoardScale,
} from "../../../components/game/ScaledGameBoard";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";

const { width } = Dimensions.get("window");
const PAD = 12;
const CARD_GAP = 6;

const EMOJIS = [
  "🍎",
  "🍋",
  "🍇",
  "🍒",
  "🌟",
  "🎵",
  "🔥",
  "💎",
  "🍕",
  "🎸",
  "🐶",
  "🐱",
  "🦊",
  "🐼",
  "🐨",
  "🐸",
  "🍉",
  "🥝",
  "🍓",
  "🥑",
  "⚡",
  "🌈",
  "❄️",
  "🍀",
];

const DIFFICULTIES = {
  easy: { label: "简单", cols: 4, rows: 3, time: 30, desc: "4×3 · 6对 · 30秒" },
  medium: {
    label: "中等",
    cols: 4,
    rows: 4,
    time: 45,
    desc: "4×4 · 8对 · 45秒",
  },
  hard: {
    label: "困难",
    cols: 6,
    rows: 4,
    time: 60,
    desc: "6×4 · 12对 · 60秒",
  },
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateCards(cols, rows) {
  const pairCount = (rows * cols) / 2;
  const selected = shuffle(EMOJIS).slice(0, pairCount);
  const pairs = shuffle([...selected, ...selected]);
  return pairs.map((emoji, idx) => ({
    id: idx,
    emoji,
    flipped: false,
    matched: false,
  }));
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function getStars(moves, pairCount) {
  if (moves <= Math.ceil(pairCount * 1.5)) return 3;
  if (moves <= Math.ceil(pairCount * 2.5)) return 2;
  return 1;
}

function FlipCard({ card, onPress, disabled, tileSize }) {
  const rotateY = useSharedValue(card.flipped || card.matched ? 180 : 0);

  useEffect(() => {
    rotateY.value = withTiming(card.flipped || card.matched ? 180 : 0, {
      duration: 250,
    });
  }, [card.flipped, card.matched, rotateY]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value}deg` }],
    opacity: rotateY.value > 90 ? 0 : 1,
  }));

  const backStyle = useAnimatedStyle(() => ({
    transform: [{ rotateY: `${rotateY.value + 180}deg` }],
    opacity: rotateY.value > 90 ? 1 : 0,
  }));

  const isRevealed = card.flipped || card.matched;
  const s = tileSize - 6;
  const qSize = Math.max(18, Math.floor(s * 0.35));
  const emojiSize = Math.max(20, Math.floor(s * 0.38));

  return (
    <TouchableOpacity
      style={[st.cardWrap, { width: s, height: s, margin: 3 }]}
      onPress={() => !disabled && !isRevealed && onPress(card.id)}
      activeOpacity={0.8}
      disabled={disabled || isRevealed}
    >
      <Animated.View style={[st.cardFace, st.cardFront, frontStyle]}>
        <Text style={[st.cardQ, { fontSize: qSize }]}>?</Text>
      </Animated.View>
      <Animated.View style={[st.cardFace, st.cardBack, backStyle]}>
        <Text style={[st.cardEmoji, { fontSize: emojiSize }]}>
          {card.emoji}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function Game() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const initialDifficulty = DIFFICULTIES[requestedDifficulty]
    ? requestedDifficulty
    : "easy";
  const [difficulty, setDifficulty] = useState(initialDifficulty);
  const [config, setConfig] = useState(DIFFICULTIES[initialDifficulty]);
  const [cards, setCards] = useState(() =>
    generateCards(
      DIFFICULTIES[initialDifficulty].cols,
      DIFFICULTIES[initialDifficulty].rows,
    ),
  );
  const [firstPick, setFirstPick] = useState(null);
  const [secondPick, setSecondPick] = useState(null);
  const [moves, setMoves] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [timeLeft, setTimeLeft] = useState(
    DIFFICULTIES[initialDifficulty].time,
  );
  const soundRef = useRef(null);
  const timerRef = useRef(null);
  const launchHandledRef = useRef(false);

  const tileSize = config
    ? Math.floor((width - PAD * 2 - CARD_GAP * config.cols) / config.cols)
    : 0;
  const boardWidth = config ? (tileSize + CARD_GAP) * config.cols : 0;
  const boardHeight = config ? (tileSize + CARD_GAP) * config.rows : 0;
  const boardScale = useGameBoardScale(boardWidth || 1, boardHeight || 1, {
    reservedHeight: 210,
    horizontalPadding: 24,
    minScale: 0.35,
  });
  const pairCount = config ? (config.rows * config.cols) / 2 : 0;

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await createGameSoundAsync(
          require("../../../assets/audio/yinxiao.mp3"),
          { volume: 0.5 },
        );
        soundRef.current = sound;
      } catch {}
    })();
    return () => {
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playSound = async () => {
    if (soundRef.current)
      try {
        await soundRef.current.replayAsync();
      } catch {}
  };

  // Timer effect
  useEffect(() => {
    if (!config || won || gameOver) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          setLocked(true);
          setGameOver(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [config, won, gameOver]);

  const startGame = useCallback((key, shouldHaptic = true) => {
    if (shouldHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const cfg = DIFFICULTIES[key];
    if (!cfg) return;
    setConfig(cfg);
    setDifficulty(key);
    setCards(generateCards(cfg.cols, cfg.rows));
    setTimeLeft(cfg.time);
    setFirstPick(null);
    setSecondPick(null);
    setMoves(0);
    setMatchedPairs(0);
    setLocked(false);
    setWon(false);
    setGameOver(false);
  }, []);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTIES[requestedDifficulty || "easy"]
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || "easy", false);
  }, [requestedDifficulty, startGame]);

  const handleCardPress = useCallback(
    (id) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (locked) return;

      const card = cards.find((c) => c.id === id);
      if (!card || card.flipped || card.matched) return;

      const newCards = cards.map((c) =>
        c.id === id ? { ...c, flipped: true } : c,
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
        setMoves((m) => m + 1);
        playSound();

        const firstCard = cards.find((c) => c.id === firstPick);
        const secondCard = card;

        if (firstCard.emoji === secondCard.emoji) {
          // Match!
          const matched = newCards.map((c) =>
            c.id === firstPick || c.id === id ? { ...c, matched: true } : c,
          );
          setTimeout(() => {
            setCards(matched);
            setFirstPick(null);
            setSecondPick(null);
            setLocked(false);
            const newMatched = matchedPairs + 1;
            setMatchedPairs(newMatched);
            if (newMatched >= pairCount) setWon(true);
          }, 400);
        } else {
          // No match
          setTimeout(() => {
            const flipped = cards.map((c) =>
              c.id === firstPick || c.id === id ? { ...c, flipped: false } : c,
            );
            setCards(flipped);
            setFirstPick(null);
            setSecondPick(null);
            setLocked(false);
          }, 800);
        }
      }
    },
    [cards, firstPick, secondPick, locked, matchedPairs, pairCount],
  );

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!config) return;
    setCards(generateCards(config.cols, config.rows));
    setTimeLeft(config.time);
    setFirstPick(null);
    setSecondPick(null);
    setMoves(0);
    setMatchedPairs(0);
    setLocked(false);
    setWon(false);
    setGameOver(false);
  };

  const backToMenu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  };

  // Difficulty selection screen
  if (!difficulty || !config) {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader title="记忆配对" onBack={() => router.back()} />

        <View style={st.menuWrap}>
          <Text style={st.menuTitle}>选择难度</Text>
          {Object.entries(DIFFICULTIES).map(([key, d]) => (
            <TouchableOpacity
              key={key}
              style={st.diffCard}
              onPress={() => startGame(key)}
              activeOpacity={0.7}
            >
              <Text style={st.diffLabel}>{d.label}</Text>
              <Text style={st.diffDesc}>{d.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  // Game screen
  const stars = getStars(moves, pairCount);

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader title="记忆配对" onBack={backToMenu} onRestart={restart} />

      <View style={st.infoRow}>
        <Text style={st.infoText}>步数：{moves}</Text>
        <Text style={st.infoText}>
          已配对：{matchedPairs}/{pairCount}
        </Text>
        <Text style={[st.infoText, timeLeft <= 10 && st.timeWarn]}>
          ⏱ {formatTime(timeLeft)}
        </Text>
      </View>

      <View style={st.boardWrap}>
        <ScaledGameBoard width={boardWidth} height={boardHeight} scale={boardScale}>
          <View style={[st.board, { width: boardWidth, height: boardHeight }]}>
            {cards.map((card) => (
              <FlipCard
                key={card.id}
                card={card}
                onPress={handleCardPress}
                disabled={locked}
                tileSize={tileSize}
              />
            ))}
          </View>
        </ScaledGameBoard>
      </View>

      <GameResultOverlay
        visible={won || (gameOver && !won)}
        onClose={() => {
          setGameOver(false);
          setWon(false);
        }}
        result={won ? "win" : "lose"}
        title={won ? "全部配对成功！" : "时间到！"}
        reward={{ coins: won ? 10 : 5, exp: won ? 10 : 5 }}
        persistReward
        subtitle={
          won
            ? `${stars >= 1 ? "⭐" : "☆"}${stars >= 2 ? "⭐" : "☆"}${stars >= 3 ? "⭐" : "☆"}`
            : undefined
        }
        stats={
          won
            ? [
                { label: "总步数", value: moves },
                { label: "剩余时间", value: formatTime(timeLeft) },
              ]
            : [
                { label: "已配对", value: `${matchedPairs}/${pairCount}` },
                { label: "总步数", value: moves },
              ]
        }
        primaryLabel={won ? "再来一局" : "再试一次"}
        onPrimaryPress={restart}
        secondaryLabel="返回列表"
        onSecondaryPress={backToMenu}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  infoRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    paddingVertical: 8,
  },
  infoText: sharedStyles.infoText,
  timeWarn: { color: "#ff647a" },
  boardWrap: { alignItems: "center", marginTop: 4 },
  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  cardWrap: {
    borderRadius: 10,
  },
  cardFace: {
    position: "absolute",
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 10,
    backfaceVisibility: "hidden",
  },
  cardFront: {
    backgroundColor: "#42a5f5",
    borderWidth: 2,
    borderColor: "#1976d2",
  },
  cardBack: {
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "#4caf50",
  },
  cardQ: { fontWeight: "bold", color: "#fff" },
  cardEmoji: {},
  // Difficulty selection screen styles
  menuWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  menuTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 32,
  },
  diffCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: COLORS.cardAlt,
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 24,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  diffLabel: {
    fontSize: 22,
    fontWeight: "bold",
    color: COLORS.text,
    marginBottom: 6,
  },
  diffDesc: {
    fontSize: 15,
    color: COLORS.textMuted,
  },
});
