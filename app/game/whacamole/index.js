import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { sharedStyles } from "../../../constants/gameStyles";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const COL_COUNT = 3;
const ROW_COUNT = 3;
const HOLE_SIZE = Math.floor(75 * scale);
const MOLE_SIZE = Math.floor(HOLE_SIZE * 0.8);
const GRID_GAP = Math.floor(14 * scale);
const GRID_WIDTH = COL_COUNT * HOLE_SIZE + (COL_COUNT - 1) * GRID_GAP;
const COUNTDOWN_SECONDS = 60;
const MAX_LIVES = 3;

// 难度	参数	调整前	调整后	变化
// 简单	出场间隔	1300ms	2000ms	↓54% 速度
// 最快间隔	550ms	900ms	上限放缓
// 增速	每分-3ms	每分-2ms	↓33% 递增
// 可见时间	0.8~1.3s	1.1~1.8s	更易击中
// 适中	出场间隔	950ms	1400ms	↓47% 速度
// 最快间隔	350ms	600ms	上限放缓
// 增速	每分-5ms	每分-3ms	↓40% 递增
// 可见时间	0.55~0.95s	0.75~1.3s	更易击中
// 困难	出场间隔	650ms	950ms	↓46% 速度
// 最快间隔	200ms	350ms	上限放缓
// 增速	每分-8ms	每分-4ms	↓50% 递增
// 可见时间	0.35~0.65s	0.5~0.9s	更易击中

const DIFFICULTY = {
  easy: {
    label: "简单",
    desc: "地鼠出现较慢，适合新手",
    minHide: 1100,
    maxHide: 1800,
    baseInterval: 2000,
    minInterval: 900,
    speedUp: 2,
  },
  medium: {
    label: "适中",
    desc: "地鼠速度适中，有一定挑战",
    minHide: 750,
    maxHide: 1300,
    baseInterval: 1400,
    minInterval: 600,
    speedUp: 3,
  },
  hard: {
    label: "困难",
    desc: "地鼠飞快，高手来战！",
    minHide: 500,
    maxHide: 900,
    baseInterval: 950,
    minInterval: 350,
    speedUp: 4,
  },
};

export default function WhackAMoleGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const [screen, setScreen] = useState("game");
  const [difficulty, setDifficulty] = useState(
    DIFFICULTY[requestedDifficulty] ? requestedDifficulty : "easy",
  );
  const [gameMode, setGameMode] = useState("countdown");
  const [moles, setMoles] = useState(Array(9).fill(false));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(COUNTDOWN_SECONDS);
  const [lives, setLives] = useState(MAX_LIVES);
  const [gameOver, setGameOver] = useState(false);
  const [bestScore, setBestScore] = useState(0);

  const molesRef = useRef(moles);
  molesRef.current = moles;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const livesRef = useRef(lives);
  livesRef.current = lives;
  const difficultyRef = useRef(difficulty);
  difficultyRef.current = difficulty;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const launchHandledRef = useRef(false);

  const timerRef = useRef(null);
  const moleTimerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const lastMoleIdxRef = useRef(-1);
  const hitSoundRef = useRef(null);
  const missSoundRef = useRef(null);
  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);

  useEffect(() => {
    const loadSounds = async () => {
      try {
        const { sound: hit } = await Audio.Sound.createAsync(
          // TODO: 替换为击中音效文件
          require("../../../assets/audio/dazhong.mp3"),
          { shouldPlay: false, volume: 0.5 },
        );
        hitSoundRef.current = hit;
      } catch {
        /* 音效文件不存在时静默 */
      }

      try {
        const { sound: miss } = await Audio.Sound.createAsync(
          // TODO: 替换为失败音效文件
          require("../../../assets/audio/weidazhong.mp3"),
          { shouldPlay: false, volume: 0.4 },
        );
        missSoundRef.current = miss;
      } catch {
        /* 音效文件不存在时静默 */
      }
    };
    loadSounds();
    return () => {
      if (hitSoundRef.current) hitSoundRef.current.unloadAsync();
      if (missSoundRef.current) missSoundRef.current.unloadAsync();
    };
  }, []);

  const playHitSound = async () => {
    try {
      if (hitSoundRef.current) {
        await hitSoundRef.current.setPositionAsync(0);
        await hitSoundRef.current.playAsync();
      }
    } catch {}
  };

  const playMissSound = async () => {
    try {
      if (missSoundRef.current) {
        await missSoundRef.current.setPositionAsync(0);
        await missSoundRef.current.playAsync();
      }
    } catch {}
  };

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const getSpeed = useCallback(() => {
    const cfg = DIFFICULTY[difficultyRef.current] || DIFFICULTY.medium;
    return Math.max(
      cfg.minInterval,
      cfg.baseInterval - scoreRef.current * cfg.speedUp,
    );
  }, []);

  const spawnMole = useCallback(() => {
    if (gameOverRef.current || screenRef.current !== "game") return;
    const cfg = DIFFICULTY[difficultyRef.current] || DIFFICULTY.medium;

    // 避免上一只地鼠与当前地鼠在同一个洞里
    let idx;
    do {
      idx = Math.floor(Math.random() * 9);
    } while (idx === lastMoleIdxRef.current);
    lastMoleIdxRef.current = idx;

    setMoles((p) => {
      const n = [...p];
      n[idx] = true;
      return n;
    });

    const hideTime = Math.random() * (cfg.maxHide - cfg.minHide) + cfg.minHide;
    hideTimerRef.current = setTimeout(() => {
      // 地鼠超时未击打，判定为未打中
      if (molesRef.current[idx]) {
        playMissSound();
        if (gameModeRef.current === "lives") {
          const newLives = livesRef.current - 1;
          setLives(newLives);
          if (newLives <= 0) {
            setMoles((p) => {
              const n = [...p];
              n[idx] = false;
              return n;
            });
            endGame();
            return;
          }
        } else {
          setScore((s) => Math.max(0, s - 1));
        }
      }
      setMoles((p) => {
        const n = [...p];
        n[idx] = false;
        return n;
      });
    }, hideTime);
  }, [endGame]);

  const endGame = useCallback(() => {
    setGameOver(true);
    if (timerRef.current) clearInterval(timerRef.current);
    if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, []);

  const startGameLoop = useCallback(() => {
    const mode = gameModeRef.current;

    if (mode === "countdown") {
      timerRef.current = setInterval(() => {
        const t = timeLeftRef.current - 1;
        setTimeLeft(t);
        if (t <= 0) {
          endGame();
        }
      }, 1000);
    }

    const scheduleMole = () => {
      if (gameOverRef.current) return;
      spawnMole();
      const speed = getSpeed();
      moleTimerRef.current = setTimeout(scheduleMole, speed);
    };
    moleTimerRef.current = setTimeout(scheduleMole, 300);
  }, [endGame, getSpeed, spawnMole]);

  const startGame = useCallback(
    (diff, mode) => {
      setDifficulty(diff);
      setGameMode(mode);
      setScreen("game");
      setScore(0);
      setTimeLeft(COUNTDOWN_SECONDS);
      setLives(MAX_LIVES);
      setGameOver(false);
      setMoles(Array(9).fill(false));
      lastMoleIdxRef.current = -1;
      overlayOpacity.value = 0;

      difficultyRef.current = diff;
      gameModeRef.current = mode;

      setTimeout(() => {
        startGameLoop();
      }, 100);
    },
    [overlayOpacity, startGameLoop],
  );

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTY[requestedDifficulty || "easy"]
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || "easy", gameModeRef.current);
  }, [requestedDifficulty, startGame]);

  const whack = useCallback(
    (idx) => {
      if (screenRef.current !== "game" || gameOverRef.current) return;
      const mode = gameModeRef.current;

      if (!molesRef.current[idx]) {
        playMissSound();
        if (mode === "lives") {
          const newLives = livesRef.current - 1;
          setLives(newLives);
          if (newLives <= 0) {
            endGame();
          }
        } else {
          setScore((s) => Math.max(0, s - 1));
        }
        return;
      }

      playHitSound();
      setMoles((p) => {
        const n = [...p];
        n[idx] = false;
        return n;
      });
      setScore((s) => {
        const ns = s + 10;
        scoreRef.current = ns;
        return ns;
      });
      scoreScale.value = withSpring(1.3, { damping: 10 }, () => {
        scoreScale.value = withSpring(1);
      });
    },
    [endGame, scoreScale],
  );

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  const restartGame = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    startGame(difficulty, gameMode);
  }, [difficulty, gameMode, startGame]);

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (moleTimerRef.current) clearTimeout(moleTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    },
    [],
  );

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const renderHole = (idx) => {
    const col = idx % COL_COUNT;
    const row = Math.floor(idx / COL_COUNT);
    const left = col * (HOLE_SIZE + GRID_GAP);
    const top = row * (HOLE_SIZE + GRID_GAP + 10);

    return (
      <TouchableOpacity
        key={idx}
        style={[styles.holeCell, { left, top }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          whack(idx);
        }}
        activeOpacity={0.7}
      >
        <View style={styles.hole}>
          {moles[idx] && (
            <View style={styles.mole}>
              <Text style={styles.moleFace}>🐹</Text>
              <View style={styles.moleBody} />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderBottomPanel = () => {
    switch (screen) {
      case "menu":
        return (
          <View style={styles.bottomContent}>
            <Text style={styles.bottomTitle}>🔨 打地鼠</Text>
            <Text style={styles.bottomDesc}>快速点击冒出的地鼠！</Text>
            <Text style={styles.menuHint}>
              {gameMode === "countdown" ? "⏱ 倒计时" : "❤️ 三条命"} ·{" "}
              {DIFFICULTY[difficulty]?.label}
            </Text>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                startGame(difficulty, gameMode);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.actionBtnText}>点击开始</Text>
            </TouchableOpacity>
          </View>
        );

      case "game":
        return (
          <View style={styles.gameStatus}>
            <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
              得分：{score}
            </Animated.Text>
            {gameMode === "countdown" ? (
              <View style={styles.timerWrap}>
                <Text style={styles.timerText}>{timeLeft}s</Text>
              </View>
            ) : (
              <View style={styles.livesWrap}>
                {Array.from({ length: MAX_LIVES }, (_, i) => (
                  <Text key={i} style={styles.heartIcon}>
                    {i < lives ? "❤️" : "🖤"}
                  </Text>
                ))}
              </View>
            )}
          </View>
        );

      default:
        return null;
    }
  };

  const diffBadgeColors = {
    easy: { bg: "#e8f5e9", text: "#2e7d32" },
    medium: { bg: "#fff8e1", text: "#e65100" },
    hard: { bg: "#fce4ec", text: "#c62828" },
  };

  const renderSelectScreen = () => (
    <ScrollView
      style={styles.selectScroll}
      contentContainerStyle={styles.selectContent}
    >
      <Text style={styles.selectSectionTitle}>选择玩法</Text>
      <View style={styles.modeToggleRow}>
        <TouchableOpacity
          style={[
            styles.modeToggleBtn,
            gameMode === "countdown" && styles.modeToggleBtnActive,
          ]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setGameMode("countdown");
            gameModeRef.current = "countdown";
          }}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.modeToggleText,
              gameMode === "countdown" && styles.modeToggleTextActive,
            ]}
          >
            ⏱ 倒计时
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.modeToggleBtn,
            gameMode === "lives" && styles.modeToggleBtnActive,
          ]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setGameMode("lives");
            gameModeRef.current = "lives";
          }}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.modeToggleText,
              gameMode === "lives" && styles.modeToggleTextActive,
            ]}
          >
            ❤️ 三条命
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.selectSectionTitle}>选择难度</Text>
      {Object.entries(DIFFICULTY).map(([key, val]) => {
        const badge = diffBadgeColors[key];
        return (
          <TouchableOpacity
            key={key}
            style={[
              styles.selectCard,
              difficulty === key && styles.selectCardActive,
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setDifficulty(key);
              difficultyRef.current = key;
            }}
            activeOpacity={0.7}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.selectCardTitle}>{val.label}</Text>
              <Text style={styles.selectCardDesc}>{val.desc}</Text>
            </View>
            <View style={[styles.diffBadge, { backgroundColor: badge.bg }]}>
              <Text style={[styles.diffBadgeText, { color: badge.text }]}>
                {val.label}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        style={styles.startGameBtn}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setScreen("menu");
        }}
        activeOpacity={0.7}
      >
        <Text style={styles.startGameBtnText}>确认选择</Text>
      </TouchableOpacity>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="打地鼠"
        onBack={handleBack}
        rightContent={
          <TouchableOpacity
            style={styles.gameActionBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              restartGame();
            }}
          >
            <Text style={styles.gameActionText}>↻ </Text>
          </TouchableOpacity>
        }
      />

      {screen === "select" ? (
        renderSelectScreen()
      ) : (
        <>
          <View style={styles.gameArea}>
            <View style={styles.grid}>
              {Array.from({ length: 9 }, (_, i) => renderHole(i))}
            </View>
          </View>
          <View style={styles.bottomPanel}>{renderBottomPanel()}</View>
        </>
      )}

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <GameResultOverlay
            result="lose"
            title={gameMode === "lives" ? "没命了！" : "时间到！"}
            onClose={() => setGameOver(false)}
            reward={{ coins: 5, exp: 5 }}
            stats={[
              { label: "最终得分", value: score },
              bestScore > 0 && { label: "最高分", value: bestScore },
            ].filter(Boolean)}
            primaryLabel="再来一局"
            onPrimaryPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              restartGame();
            }}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          />
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  gameArea: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  grid: {
    position: "relative",
    width: GRID_WIDTH,
    height: (HOLE_SIZE + 10) * ROW_COUNT + GRID_GAP * 2,
  },
  holeCell: {
    position: "absolute",
    width: HOLE_SIZE,
    height: HOLE_SIZE + 20,
  },
  hole: {
    width: HOLE_SIZE,
    height: HOLE_SIZE,
    borderRadius: HOLE_SIZE / 2,
    backgroundColor: "#5D4037",
    justifyContent: "flex-end",
    alignItems: "center",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#3E2723",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  mole: {
    alignItems: "center",
    justifyContent: "center",
  },
  moleFace: { fontSize: MOLE_SIZE * 0.55 },
  moleBody: {
    width: MOLE_SIZE - 10,
    height: 20,
    backgroundColor: "#8D6E63",
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
  },
  bottomPanel: {
    backgroundColor: "rgba(13,15,33,0.92)",
    borderTopWidth: 1,
    borderTopColor: "rgba(139,154,190,0.3)",
    paddingHorizontal: 24,
    paddingBottom: 16,
  },
  bottomContent: {
    alignItems: "center",
    paddingTop: 12,
    gap: 8,
  },
  bottomTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 4,
  },
  bottomDesc: { fontSize: 14, color: "#d7def6", marginBottom: 4 },
  menuHint: {
    fontSize: 13,
    color: "#39e7ff",
    fontWeight: "600",
    marginBottom: 12,
  },
  actionBtn: {
    backgroundColor: "#ff647a",
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 24,
  },
  actionBtnText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  gameActions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 12,
  },
  gameActionBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(139,154,190,0.6)",
    backgroundColor: "rgba(13,15,33,0.92)",
  },
  gameActionText: {
    color: "#d7def6",
    fontSize: 14,
    fontWeight: "600",
  },
  // ---- Select screen ----
  selectScroll: { flex: 1 },
  selectContent: { padding: 20, paddingBottom: 40 },
  selectSectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#fff",
    textAlign: "center",
    marginBottom: 14,
    marginTop: 4,
  },
  modeToggleRow: {
    flexDirection: "row",
    marginBottom: 28,
    backgroundColor: "rgba(13,15,33,0.92)",
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 20,
    borderWidth: 1,
    borderColor: "rgba(139,154,190,0.3)",
  },
  modeToggleBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 11,
    alignItems: "center",
  },
  modeToggleBtnActive: {
    backgroundColor: "rgba(17,18,42,0.94)",
    borderWidth: 1,
    borderColor: "rgba(139,154,190,0.5)",
  },
  modeToggleText: { fontSize: 15, fontWeight: "600", color: "#888" },
  modeToggleTextActive: { color: "#fff" },
  selectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(13,15,33,0.92)",
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(139,154,190,0.5)",
  },
  selectCardActive: {
    borderColor: "#39e7ff",
    backgroundColor: "rgba(17,18,42,0.94)",
  },
  selectCardTitle: { fontSize: 18, fontWeight: "700", color: "#fff" },
  selectCardDesc: { fontSize: 13, color: "#d7def6", marginTop: 4 },
  diffBadge: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  diffBadgeText: { fontSize: 12, fontWeight: "700" },
  startGameBtn: {
    backgroundColor: "#39e7ff",
    marginHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 24,
    alignItems: "center",
    marginTop: 20,
  },
  startGameBtnText: { color: "#050611", fontSize: 18, fontWeight: "bold" },

  // ---- Game status ----
  gameStatus: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  scoreText: { fontSize: 20, fontWeight: "bold", color: "#ff647a" },
  timerWrap: {
    backgroundColor: "rgba(13,15,33,0.92)",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(139,154,190,0.3)",
  },
  timerText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  livesWrap: { flexDirection: "row", gap: 4 },
  heartIcon: { fontSize: 22 },

  // ---- Overlay ----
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
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  overlayScore: {
    fontSize: 18,
    color: "#ff4578",
    fontWeight: "600",
    marginBottom: 8,
  },
  bestText: {
    fontSize: 14,
    color: "#42a5f5",
    fontWeight: "600",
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
});
