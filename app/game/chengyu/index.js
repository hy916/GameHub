import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";
import {
  haptic,
  playSound,
  preloadGameSounds,
  startBgm,
  stopBgm,
  unloadGameSounds,
} from "./utils/feedback";

import {
  AnimatedCard,
  AnimatedSlotCard,
  FloatingScore,
} from "./components/AnimatedCard";
import { LottieBurst } from "./components/LottieBurst";
import { IDIOMS } from "./constants/idioms";
import { IDIOM_STORIES } from "./constants/idiomStories";

const SLOT_MAX = 5;
const SAVE_KEY = "chengyu_save";

const LEVELS = [
  {
    name: "第一关·初入门径",
    short: "初入门径",
    tag: "简单",
    chengyuCount: 10,
    layers: 2,
    hintCount: 3,
    pointPerPair: 100,
  },
  {
    name: "第二关·渐入佳境",
    short: "渐入佳境",
    tag: "中等",
    chengyuCount: 20,
    layers: 3,
    hintCount: 2,
    pointPerPair: 150,
  },
  {
    name: "第三关·登峰造极",
    short: "登峰造极",
    tag: "困难",
    chengyuCount: 30,
    layers: 4,
    hintCount: 1,
    pointPerPair: 200,
  },
  {
    name: "第四关·万中无一",
    short: "万中无一",
    tag: "地狱",
    chengyuCount: 40,
    layers: 5,
    hintCount: 0,
    pointPerPair: 300,
  },
];

const defaultSave = {
  levelStars: [0, 0, 0, 0],
  bestScore: 0,
  dailyClearDate: null,
  dailyStreak: 0,
  dailyLastStreak: null,
  unlockedStories: [],
};

const todayKey = () => new Date().toISOString().slice(0, 10);
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const seededRandom = (seed) => {
  let x = Math.sin(seed) * 10000;
  return () => {
    x = Math.sin(x) * 10000;
    return x - Math.floor(x);
  };
};
const starText = (n) => ["☆☆☆", "★☆☆", "★★☆", "★★★"][n || 0];

function buildCards({ level, isDaily, screenW, screenH, cardW, cardH }) {
  const cfg = isDaily
    ? { chengyuCount: 35, layers: 5, hintCount: 1, pointPerPair: 500 }
    : LEVELS[level];
  const rand = isDaily
    ? seededRandom(Number(todayKey().replaceAll("-", "")))
    : Math.random;
  const pool = shuffle(IDIOMS).slice(0, cfg.chengyuCount);
  const parts = [];
  pool.forEach((idiom, idx) => {
    const chars = Array.from(idiom.w);
    parts.push({
      id: `${idx}-f`,
      chengyu: idiom.w,
      text: chars.slice(0, 2).join(""),
      part: "front",
      def: idiom.d,
    });
    parts.push({
      id: `${idx}-b`,
      chengyu: idiom.w,
      text: chars.slice(2).join(""),
      part: "back",
      def: idiom.d,
    });
  });
  const cards = shuffle(parts).map((p, i) => {
    const layer = i % cfg.layers;
    const topBase = 24 + layer * 18;
    const usableW = Math.max(1, screenW - cardW - 28);
    const areaH = Math.max(260, screenH - 260);
    return {
      ...p,
      uid: `${p.id}-${i}`,
      layer,
      x: 14 + rand() * usableW,
      y: topBase + rand() * Math.max(1, areaH - cardH - topBase),
      removed: false,
      selected: false,
    };
  });
  return { cfg, cards, usedIdioms: pool };
}

function getUnlockedByStars(usedIdioms, stars) {
  const count = stars >= 3 ? 5 : stars === 2 ? 3 : stars === 1 ? 1 : 0;
  return usedIdioms.slice(0, count).map((i) => i.w);
}

export default function App() {
  const { width, height } = useWindowDimensions();
  const cardW = width < 380 ? 62 : 72;
  const cardH = width < 380 ? 74 : 84;
  const cardTextSize = width < 380 ? 17 : 20;
  const { difficulty: launchDifficulty, mode: launchMode } =
    useLocalSearchParams();
  const requestedDifficulty = Array.isArray(launchDifficulty)
    ? launchDifficulty[0]
    : launchDifficulty;
  const requestedLevel = Number.isInteger(Number(requestedDifficulty))
    ? Math.max(0, Math.min(3, Number(requestedDifficulty)))
    : null;
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialPage = requestedMode === "story" ? "story" : "home";
  const [page, setPage] = useState(initialPage);
  const [save, setSave] = useState(defaultSave);
  const [game, setGame] = useState(null);
  const [modal, setModal] = useState(null);
  const [storyWord, setStoryWord] = useState(null);
  const [filterDiff, setFilterDiff] = useState("all");
  const [toast, setToast] = useState(null);
  const [scorePopups, setScorePopups] = useState([]);
  const [burst, setBurst] = useState(null);
  const toastTimer = useRef(null);
  const launchHandledRef = useRef(false);
  const rewardGivenRef = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(SAVE_KEY)
      .then((raw) => {
        if (raw) setSave({ ...defaultSave, ...JSON.parse(raw) });
      })
      .catch(() => {});
    preloadGameSounds();
    return () => {
      stopBgm();
      unloadGameSounds();
    };
  }, []);

  const persist = useCallback((next) => {
    setSave(next);
    AsyncStorage.setItem(SAVE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  // 发放奖励
  useEffect(() => {
    if (!modal || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const isWin = modal.type === "win";
    const coins = isWin ? 10 : 5;
    const exp = isWin ? 10 : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [modal]);

  const startGame = useCallback(
    (level = 0, isDaily = false) => {
      rewardGivenRef.current = false;
      const built = buildCards({
        level,
        isDaily,
        screenW: width,
        screenH: height,
        cardW,
        cardH,
      });
      playSound("click");
      haptic.tap();
      startBgm();
      setGame({
        level,
        isDaily,
        ...built,
        slots: Array(SLOT_MAX).fill(null),
        score: 0,
        clearedPairs: 0,
        totalPairs: built.usedIdioms.length,
        hints: built.cfg.hintCount,
        startTime: Date.now(),
        hintIds: [],
      });
      setPage("game");
      setModal(null);
    },
    [cardH, cardW, height, width],
  );

  useEffect(() => {
    if (launchHandledRef.current) return;
    if (requestedMode === "daily") {
      launchHandledRef.current = true;
      startGame(0, true);
    } else if (requestedMode === "story") {
      launchHandledRef.current = true;
    } else if (requestedLevel !== null) {
      launchHandledRef.current = true;
      startGame(requestedLevel, false);
    }
  }, [requestedLevel, requestedMode, startGame]);

  const showToast = useCallback((chengyu, def) => {
    setToast({ chengyu, def });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const finishWin = useCallback(
    (g) => {
      const elapsed = (Date.now() - g.startTime) / 1000;
      const stars = elapsed < 90 ? 3 : elapsed < 150 ? 2 : 1;
      const newly = getUnlockedByStars(g.usedIdioms, stars).filter(
        (w) => !save.unlockedStories.includes(w),
      );
      const nextSave = { ...save };
      nextSave.bestScore = Math.max(nextSave.bestScore || 0, g.score);
      if (g.isDaily) {
        const today = todayKey();
        nextSave.dailyClearDate = today;
        nextSave.dailyStreak =
          nextSave.dailyLastStreak === today
            ? nextSave.dailyStreak
            : (nextSave.dailyStreak || 0) + 1;
        nextSave.dailyLastStreak = today;
      } else {
        nextSave.levelStars[g.level] = Math.max(
          nextSave.levelStars[g.level] || 0,
          stars,
        );
      }
      nextSave.unlockedStories = Array.from(
        new Set([...(nextSave.unlockedStories || []), ...newly]),
      );
      persist(nextSave);
      playSound("win");
      haptic.win();
      stopBgm();
      setBurst({ type: "success", id: Date.now() });
      setModal({ type: "win", stars, newly });
    },
    [persist, save],
  );

  const checkMatch = useCallback(
    (slots, g) => {
      for (let i = 0; i < slots.length; i += 1) {
        for (let j = i + 1; j < slots.length; j += 1) {
          const a = slots[i];
          const b = slots[j];
          if (a && b && a.chengyu === b.chengyu && a.part !== b.part) {
            const nextSlots = [...slots];
            nextSlots[i] = null;
            nextSlots[j] = null;
            const score = g.score + g.cfg.pointPerPair;
            const clearedPairs = g.clearedPairs + 1;
            showToast(a.chengyu, a.def);
            playSound("eliminate");
            haptic.eliminate();
            setBurst({ type: "eliminate", id: Date.now() });
            setScorePopups((prev) => [
              ...prev,
              {
                id: `${Date.now()}-${a.uid}`,
                text: `+${g.cfg.pointPerPair}`,
                x: width / 2 - 28,
                y: height - 190,
              },
            ]);
            const nextGame = { ...g, slots: nextSlots, score, clearedPairs };
            setGame(nextGame);
            if (clearedPairs >= g.totalPairs)
              setTimeout(() => finishWin(nextGame), 250);
            return;
          }
        }
      }
      if (slots.filter(Boolean).length >= SLOT_MAX) {
        playSound("fail");
        haptic.fail();
        stopBgm();
        setModal({ type: "fail" });
      }
    },
    [finishWin, height, showToast, width],
  );

  const pressCard = useCallback(
    (card) => {
      if (!game || card.removed) return;
      playSound("click");
      haptic.tap();
      const slotIndex = game.slots.findIndex((s) => !s);
      if (slotIndex < 0) return setModal({ type: "fail" });
      const nextCards = game.cards.map((c) =>
        c.uid === card.uid ? { ...c, removed: true } : c,
      );
      const nextSlots = [...game.slots];
      nextSlots[slotIndex] = card;
      const nextGame = {
        ...game,
        cards: nextCards,
        slots: nextSlots,
        hintIds: [],
      };
      setGame(nextGame);
      setTimeout(() => checkMatch(nextSlots, nextGame), 80);
    },
    [checkMatch, game],
  );

  const useHint = useCallback(() => {
    if (!game || game.hints <= 0) return;
    playSound("hint");
    haptic.hint();
    const active = game.cards.filter((c) => !c.removed);
    const pair = active.find((c) =>
      active.some(
        (d) => d.uid !== c.uid && d.chengyu === c.chengyu && d.part !== c.part,
      ),
    );
    if (!pair) return;
    const mate = active.find(
      (d) =>
        d.uid !== pair.uid &&
        d.chengyu === pair.chengyu &&
        d.part !== pair.part,
    );
    setGame({ ...game, hints: game.hints - 1, hintIds: [pair.uid, mate.uid] });
  }, [game]);

  if (page === "story") {
    return (
      <StoryCollection
        save={save}
        filterDiff={filterDiff}
        setFilterDiff={setFilterDiff}
        setPage={setPage}
        fromDetail={requestedMode !== null}
        setStoryWord={setStoryWord}
        storyWord={storyWord}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {page === "home" ? (
        <>
          <GameHeader title="成语消消乐" onBack={() => router.back()} />
          <Home save={save} startGame={startGame} setPage={setPage} />
        </>
      ) : (
        <GameScreen
          game={game}
          pressCard={pressCard}
          useHint={useHint}
          restart={() => startGame(game?.level || 0, !!game?.isDaily)}
          cardW={cardW}
          cardH={cardH}
          cardTextSize={cardTextSize}
        />
      )}
      {!!toast && (
        <View style={styles.toast}>
          <Text style={styles.toastTitle}>{toast.chengyu}</Text>
          <Text style={styles.toastText}>{toast.def}</Text>
        </View>
      )}
      {scorePopups.map((p) => (
        <FloatingScore
          key={p.id}
          {...p}
          onDone={(id) =>
            setScorePopups((prev) => prev.filter((i) => i.id !== id))
          }
        />
      ))}
      <LottieBurst
        key={burst?.id}
        type={burst?.type}
        visible={!!burst}
        onFinish={() => setBurst(null)}
      />
      <GameModal
        modal={modal}
        game={game}
        onClose={() => setModal(null)}
        replay={() => startGame(game?.level || 0, !!game?.isDaily)}
        home={() => {
          setModal(null);
          router.back();
        }}
        next={() => startGame(Math.min((game?.level || 0) + 1, 3), false)}
        setStoryWord={setStoryWord}
      />
    </SafeAreaView>
  );
}

function Home({ save, startGame, setPage }) {
  return (
    <View style={styles.home}>
      <Text style={styles.title}>成语消消乐</Text>
      <Text style={styles.subtitle}>· 以成语会千古 ·</Text>
      <View style={styles.divider} />
      <View style={styles.levelGrid}>
        {LEVELS.map((l, i) => {
          const locked = i > 0 && !(save.levelStars[i - 1] > 0);
          return (
            <Pressable
              key={l.name}
              disabled={locked}
              onPress={() => startGame(i, false)}
              style={[styles.levelBtn, locked && styles.locked]}
            >
              <Text style={[styles.levelTag, i === 0 && styles.easyTag]}>
                {locked ? "未解锁" : l.tag}
              </Text>
              <Text style={styles.levelNum}>{["一", "二", "三", "四"][i]}</Text>
              <Text style={styles.levelName}>{l.short}</Text>
              <Text style={styles.levelStars}>
                {starText(save.levelStars[i])}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable style={styles.dailyBtn} onPress={() => startGame(0, true)}>
        <Text style={styles.dailyIcon}>🌙</Text>
        <View>
          <Text style={styles.dailyTitle}>每日挑战</Text>
          <Text style={styles.dailySub}>今日挑战 · 极难</Text>
        </View>
      </Pressable>
      <Pressable style={styles.storyBtn} onPress={() => setPage("story")}>
        <Text style={styles.storyBtnText}>
          📜 典故图鉴 · 已解锁 {save.unlockedStories.length} / {IDIOMS.length}
        </Text>
      </Pressable>
      <Text style={styles.best}>最高分：{save.bestScore || 0}</Text>
    </View>
  );
}

function GameScreen({
  game,
  pressCard,
  useHint,
  restart,
  cardW,
  cardH,
  cardTextSize,
}) {
  if (!game) return null;
  const progress = `${game.clearedPairs} / ${game.totalPairs}`;
  return (
    <View style={styles.game}>
      <GameHeader
        title={game.isDaily ? "每日挑战" : game.cfg.name}
        onBack={() => router.back()}
        onRestart={restart}
        auxiliaryContent={
          <Pressable style={styles.headerBtn} onPress={useHint}>
            <Text style={styles.headerIcon}>💡</Text>
            <Text style={styles.badge}>{game.hints}</Text>
          </Pressable>
        }
      />
      <Text style={styles.headerScore}>
        得分 {game.score} · {progress}
      </Text>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${(game.clearedPairs / game.totalPairs) * 100}%` },
          ]}
        />
      </View>
      <View style={styles.cardArea}>
        {game.cards.map(
          (card) =>
            !card.removed && (
              <AnimatedCard
                key={card.uid}
                card={card}
                width={cardW}
                height={cardH}
                textSize={cardTextSize}
                hinted={game.hintIds.includes(card.uid)}
                onPress={pressCard}
              />
            ),
        )}
      </View>
      <View style={styles.slotArea}>
        <Text style={styles.slotLabel}>收集槽 · 前后两段组成成语即可消除</Text>
        <View style={styles.slots}>
          {game.slots.map((s, i) => (
            <View
              key={i}
              style={[
                styles.slot,
                { width: cardW, height: cardH },
                s && styles.slotFull,
              ]}
            >
              <AnimatedSlotCard item={s} width={cardW} height={cardH} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function GameModal({ modal, game, onClose, replay, home, next, setStoryWord }) {
  if (!modal || !game) return null;
  const win = modal.type === "win";
  return (
    <GameResultOverlay
      result={win ? "win" : "lose"}
      title={win ? "通关成功" : "槽位已满"}
      onClose={onClose}
      reward={{ coins: win ? 10 : 5, exp: win ? 10 : 5 }}
      subtitle={win ? starText(modal.stars) : undefined}
      stats={win ? [{ label: "得分", value: game.score }] : []}
      message={win ? undefined : "没有可匹配的成语，重来一局吧。"}
      actions={[
        win && !game.isDaily && game.level < 3
          ? { label: "下一关", onPress: next }
          : !win && { label: "继续看", onPress: onClose },
        { label: "重玩", onPress: replay, variant: "secondary" },
        { label: "返回", onPress: home, variant: "ghost" },
      ].filter(Boolean)}
    >
      <LottieBurst type={win ? "success" : "combo"} visible={win} size={180} />
      {win && modal.newly?.length > 0 && (
        <ScrollView style={styles.unlockBox}>
          {modal.newly.map((w) => (
            <Pressable key={w} onPress={() => setStoryWord(w)}>
              <Text style={styles.unlockItem}>📜 新解锁：{w}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </GameResultOverlay>
  );
}

function StoryCollection({
  save,
  filterDiff,
  setFilterDiff,
  setPage,
  fromDetail,
  setStoryWord,
  storyWord,
}) {
  const diffOf = (i) => (i < 150 ? 1 : i < 250 ? 2 : i < 330 ? 3 : 4);
  const list = useMemo(
    () =>
      IDIOMS.map((item, idx) => ({ ...item, diff: diffOf(idx) }))
        .filter((i) => filterDiff === "all" || i.diff === filterDiff)
        .sort(
          (a, b) =>
            (save.unlockedStories.includes(a.w) ? 0 : 1) -
            (save.unlockedStories.includes(b.w) ? 0 : 1),
        ),
    [filterDiff, save.unlockedStories],
  );
  const detail = storyWord ? IDIOM_STORIES[storyWord] : null;
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.storyHeader}>
        <Pressable
          onPress={() => (fromDetail ? router.back() : setPage("home"))}
        >
          <Text style={styles.headerIcon}>‹</Text>
        </Pressable>
        <Text style={styles.headerTitle}>典故图鉴</Text>
        <Text style={styles.headerScore}>
          {save.unlockedStories.length}/{IDIOMS.length}
        </Text>
      </View>
      <View style={styles.filterBar}>
        {["all", 1, 2, 3, 4].map((f) => (
          <Pressable
            key={String(f)}
            onPress={() => setFilterDiff(f)}
            style={[styles.filterBtn, filterDiff === f && styles.filterActive]}
          >
            <Text style={styles.filterText}>
              {f === "all" ? "全部" : ["简单", "中等", "困难", "地狱"][f - 1]}
            </Text>
          </Pressable>
        ))}
      </View>
      <FlatList
        data={list}
        numColumns={3}
        contentContainerStyle={styles.storyGrid}
        keyExtractor={(i) => i.w}
        renderItem={({ item }) => {
          const unlocked = save.unlockedStories.includes(item.w);
          return (
            <Pressable
              disabled={!unlocked}
              onPress={() => setStoryWord(item.w)}
              style={[styles.storyCard, unlocked && styles.storyUnlocked]}
            >
              <Text style={styles.storyIcon}>{unlocked ? "📜" : "🔒"}</Text>
              <Text
                style={[styles.storyWord, !unlocked && styles.storyLockedText]}
              >
                {item.w}
              </Text>
              <Text numberOfLines={1} style={styles.storySource}>
                {unlocked ? IDIOM_STORIES[item.w]?.source || "释义拓展" : ""}
              </Text>
            </Pressable>
          );
        }}
      />
      <Modal transparent visible={!!storyWord} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.storyDetail}>
            <Pressable style={styles.close} onPress={() => setStoryWord(null)}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
            <Text style={styles.storyDetailWord}>{storyWord}</Text>
            <Text style={styles.storyDetailSource}>
              {detail?.source || "释义拓展"}
            </Text>
            <Text style={styles.storyBody}>
              {detail?.story || "请牢记含义，灵活运用。"}
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const colors = {
  bg1: "#1a1a2e",
  bg2: "#16213e",
  gold: "#D4A853",
  gold2: "#FFD700",
  text: "#F5E6D0",
  red: "#C94043",
  green: "#2D5F2D",
};
const styles = StyleSheet.create({
  safe: sharedStyles.container,
  home: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#050611",
  },
  title: {
    fontSize: 48,
    fontWeight: "900",
    color: colors.gold2,
    letterSpacing: 6,
  },
  subtitle: {
    color: "rgba(245,230,208,0.6)",
    letterSpacing: 4,
    marginTop: 8,
    marginBottom: 34,
  },
  divider: {
    height: 1,
    width: 200,
    backgroundColor: colors.gold,
    opacity: 0.6,
    marginBottom: 28,
  },
  levelGrid: { width: 320, flexDirection: "row", flexWrap: "wrap", gap: 14 },
  levelBtn: {
    width: 153,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.35)",
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
  },
  locked: { opacity: 0.35 },
  levelTag: {
    position: "absolute",
    right: 8,
    top: 7,
    color: "#ff9999",
    fontSize: 10,
  },
  easyTag: { color: "#90ee90" },
  levelNum: { color: colors.gold, fontSize: 28, fontWeight: "900" },
  levelName: { color: colors.text, fontSize: 13, marginTop: 4 },
  levelStars: { fontSize: 18, marginTop: 6, color: colors.gold2 },
  dailyBtn: {
    width: 320,
    marginTop: 18,
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(201,64,67,0.18)",
    borderWidth: 1,
    borderColor: "rgba(201,64,67,0.5)",
  },
  dailyIcon: { fontSize: 28 },
  dailyTitle: { color: colors.gold, fontSize: 16, fontWeight: "700" },
  dailySub: { color: "rgba(245,230,208,0.55)", fontSize: 12 },
  storyBtn: {
    width: 320,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.25)",
    alignItems: "center",
  },
  storyBtnText: { color: colors.text },
  best: { marginTop: 16, color: "rgba(245,230,208,0.45)" },
  game: { flex: 1 },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  headerIcon: { color: "#F5E6D0", fontSize: 28 },
  headerScore: {
    color: "rgba(245,230,208,0.6)",
    fontSize: 12,
    textAlign: "center",
    paddingVertical: 4,
  },
  badge: {
    position: "absolute",
    right: -3,
    top: -4,
    color: "white",
    backgroundColor: "#C94043",
    width: 16,
    height: 16,
    borderRadius: 8,
    textAlign: "center",
    fontSize: 10,
  },
  progressTrack: { height: 4, backgroundColor: "rgba(255,255,255,0.1)" },
  progressFill: { height: 4, backgroundColor: colors.gold2 },
  cardArea: { flex: 1, overflow: "hidden" },
  card: { position: "absolute", borderRadius: 10 },
  hintCard: {
    shadowColor: colors.gold2,
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 10,
  },
  cardInner: {
    flex: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0d9b8",
    borderWidth: 2,
    borderColor: "rgba(212,168,83,0.65)",
  },
  frontBorder: { borderLeftWidth: 5, borderLeftColor: "rgba(201,64,67,0.7)" },
  backBorder: { borderRightWidth: 5, borderRightColor: "rgba(45,95,45,0.7)" },
  cardText: { color: "#3d1f00", fontWeight: "900" },
  cardDot: {
    position: "absolute",
    bottom: 7,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.gold,
  },
  slotArea: {
    padding: 12,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderTopWidth: 1,
    borderTopColor: "rgba(212,168,83,0.2)",
  },
  slotLabel: {
    textAlign: "center",
    color: "rgba(245,230,208,0.45)",
    fontSize: 11,
    marginBottom: 8,
  },
  slots: { flexDirection: "row", gap: 8, justifyContent: "center" },
  slot: {
    borderRadius: 10,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(212,168,83,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  slotFull: { borderStyle: "solid", borderColor: "rgba(212,168,83,0.55)" },
  slotCard: {
    color: "#3d1f00",
    backgroundColor: "#f0d9b8",
    overflow: "hidden",
    width: "100%",
    height: "100%",
    borderRadius: 8,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 18,
    fontWeight: "900",
  },
  frontText: { borderLeftWidth: 4, borderLeftColor: colors.red },
  backText: { borderRightWidth: 4, borderRightColor: colors.green },
  toast: {
    position: "absolute",
    top: 78,
    left: 40,
    right: 40,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(26,26,46,0.96)",
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.55)",
    alignItems: "center",
  },
  toastTitle: { color: colors.gold2, fontWeight: "900", fontSize: 16 },
  toastText: {
    color: "rgba(245,230,208,0.72)",
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalBox: {
    width: "90%",
    maxWidth: 340,
    borderRadius: 20,
    padding: 26,
    backgroundColor: colors.bg2,
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.4)",
    alignItems: "center",
  },
  modalIcon: { fontSize: 50 },
  modalTitle: {
    color: colors.gold,
    fontSize: 24,
    fontWeight: "900",
    marginTop: 8,
  },
  modalStars: {
    color: colors.gold2,
    fontSize: 30,
    letterSpacing: 3,
    marginTop: 12,
  },
  modalScore: { color: colors.gold2, fontSize: 18, marginTop: 8 },
  modalDesc: {
    color: "rgba(245,230,208,0.7)",
    marginTop: 12,
    textAlign: "center",
  },
  modalBtns: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 20,
    justifyContent: "center",
  },
  primaryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: colors.gold,
  },
  secondaryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.3)",
  },
  btnText: { color: colors.text },
  primaryText: { color: colors.bg1, fontWeight: "800" },
  unlockBox: { maxHeight: 120, width: "100%", marginTop: 12 },
  unlockItem: { color: colors.text, textAlign: "center", paddingVertical: 5 },
  storyHeader: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(212,168,83,0.2)",
  },
  filterBar: { flexDirection: "row", gap: 8, padding: 12 },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "rgba(245,230,208,0.06)",
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.18)",
  },
  filterActive: { backgroundColor: colors.gold },
  filterText: { color: colors.text, fontSize: 12 },
  storyGrid: { padding: 10, paddingBottom: 28 },
  storyCard: {
    flex: 1,
    margin: 5,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    backgroundColor: "rgba(245,230,208,0.05)",
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.12)",
  },
  storyUnlocked: {
    borderColor: "rgba(212,168,83,0.35)",
    backgroundColor: "rgba(212,168,83,0.10)",
  },
  storyIcon: { fontSize: 22 },
  storyWord: {
    color: colors.gold2,
    fontWeight: "900",
    marginTop: 4,
    fontSize: 13,
  },
  storyLockedText: { color: "rgba(245,230,208,0.32)" },
  storySource: { color: "rgba(245,230,208,0.35)", fontSize: 9, marginTop: 3 },
  storyDetail: {
    width: "92%",
    maxWidth: 390,
    maxHeight: "80%",
    borderRadius: 18,
    padding: 24,
    backgroundColor: "#1a1010",
    borderWidth: 1,
    borderColor: "rgba(212,168,83,0.35)",
  },
  close: { position: "absolute", right: 12, top: 10, zIndex: 2 },
  closeText: { color: colors.text, fontSize: 28 },
  storyDetailWord: {
    color: colors.gold2,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 3,
    textAlign: "center",
  },
  storyDetailSource: {
    color: "rgba(245,230,208,0.45)",
    textAlign: "center",
    marginVertical: 10,
    fontSize: 12,
  },
  storyBody: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 26,
    textAlign: "justify",
  },
});
