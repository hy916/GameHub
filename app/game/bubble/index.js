import { Ionicons } from "@expo/vector-icons";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Rect,
  vec,
} from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import PanGestureView from "../../../components/game/PanGestureView";
import { addGameReward } from "../../../utils/storage";
import {
  BASE_HEIGHT,
  BASE_WIDTH,
  COLORS,
  DIAMETER,
  RADIUS,
  collidesWithGrid,
  gridToPixel,
  makeFlying,
  makeLevel,
  randomColor,
  resolveShot,
} from "../../../constants/bubble";

const BUBBLE_IMAGES = {
  red: require("../../../assets/balls/ball_red.png"),
  blue: require("../../../assets/balls/ball_blue.png"),
  green: require("../../../assets/balls/ball_green.png"),
  yellow: require("../../../assets/balls/ball_yellow.png"),
  purple: require("../../../assets/balls/ball_purple.png"),
  orange: require("../../../assets/balls/ball_orange.png"),
};

const SOUND_BGM = require("../../../assets/audio/bgm.mp3");
const SOUND_POP = require("../../../assets/audio/pop.mp3");
const SHOOTER = { x: BASE_WIDTH / 2, y: BASE_HEIGHT - 78 };
const NEXT_BUBBLE_SIZE = 32;
const AIM_THROTTLE_MS = 25;

export default function BubbleShooterScreen() {
  const { width, height } = useWindowDimensions();
  const [bodySize, setBodySize] = useState({
    width,
    height: Math.max(1, height - 118),
  });
  const scale = Math.min(
    bodySize.width / BASE_WIDTH,
    bodySize.height / BASE_HEIGHT,
  );
  const boardScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const boardW = BASE_WIDTH * boardScale;
  const boardH = BASE_HEIGHT * boardScale;

  const [level, setLevel] = useState(0);
  const [grid, setGrid] = useState(() => makeLevel(0));
  const [current, setCurrent] = useState(() => randomColor());
  const [next, setNext] = useState(() => randomColor());
  const [flying, setFlying] = useState(null);
  const [aim, setAim] = useState(() =>
    createAimLine(SHOOTER.x, SHOOTER.y - 180),
  );
  const [score, setScore] = useState(0);
  const [shots, setShots] = useState(0);
  const [status, setStatus] = useState("ready");
  const [isMuted, setIsMuted] = useState(false);

  const lastTime = useRef(null);
  const lastAimTime = useRef(0);
  const rewardGivenRef = useRef(false);
  const bgmRef = useRef(null);
  const popRef = useRef(null);
  const isMutedRef = useRef(isMuted);
  const statusRef = useRef(status);
  const levelRef = useRef(level);

  isMutedRef.current = isMuted;
  statusRef.current = status;
  levelRef.current = level;

  const activeColors = useMemo(
    () => [...new Set(grid.map((b) => b.color))],
    [grid],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadSounds() {
      try {
        const { sound: bgm } = await createGameSoundAsync(SOUND_BGM, {
          isLooping: true,
          volume: 0.25,
        });
        const { sound: pop } = await createGameSoundAsync(SOUND_POP, {
          volume: 0.45,
        });

        if (!isMounted) {
          await bgm.unloadAsync();
          await pop.unloadAsync();
          return;
        }

        bgmRef.current = bgm;
        popRef.current = pop;
        if (!isMutedRef.current) await bgm.playAsync();
      } catch (error) {
        console.warn("Failed to load bubble sounds", error);
      }
    }

    loadSounds();

    return () => {
      isMounted = false;
      if (bgmRef.current) bgmRef.current.unloadAsync();
      if (popRef.current) popRef.current.unloadAsync();
    };
  }, []);

  const playPopSound = useCallback(async () => {
    if (isMutedRef.current || !popRef.current) return;

    try {
      await popRef.current.replayAsync();
    } catch (error) {
      console.warn("Failed to play bubble pop sound", error);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const muted = !prev;
      if (bgmRef.current) {
        const action = muted
          ? bgmRef.current.pauseAsync()
          : bgmRef.current.playAsync();
        action.catch(() => {});
      }
      return muted;
    });
  }, []);

  const reset = useCallback((nextLevel = levelRef.current) => {
    rewardGivenRef.current = false;
    lastTime.current = null;
    setLevel(nextLevel);
    setGrid(makeLevel(nextLevel));
    setCurrent(randomColor());
    setNext(randomColor());
    setFlying(null);
    setAim(createAimLine(SHOOTER.x, SHOOTER.y - 180));
    setScore(0);
    setShots(0);
    setStatus("playing");
  }, []);

  const handleRestart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    reset(levelRef.current);
  }, [reset]);

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.back();
  }, []);

  useEffect(() => {
    setStatus("playing");
  }, []);

  useEffect(() => {
    if (status === "playing" || status === "ready" || rewardGivenRef.current) {
      return;
    }

    rewardGivenRef.current = true;
    const isWin = status === "won";
    addGameReward({
      coins: isWin ? 10 : 5,
      exp: isWin ? 10 : 5,
    }).catch(() => {});
  }, [status]);

  useEffect(() => {
    let frame = 0;
    const tick = (t) => {
      if (lastTime.current == null) lastTime.current = t;
      const dt = Math.min(0.024, (t - lastTime.current) / 1000);
      lastTime.current = t;
      setFlying((prev) => {
        if (!prev) return prev;
        let moved = {
          ...prev,
          x: prev.x + prev.vx * dt,
          y: prev.y + prev.vy * dt,
        };
        if (moved.x <= RADIUS || moved.x >= BASE_WIDTH - RADIUS) {
          moved.vx *= -1;
          moved.x = Math.max(RADIUS, Math.min(BASE_WIDTH - RADIUS, moved.x));
        }
        if (collidesWithGrid(grid, moved)) {
          const result = resolveShot(grid, moved);
          setGrid(result.grid);
          setScore(
            (s) => s + result.popped.length * 10 + result.dropped.length * 20,
          );
          setShots((s) => s + 1);
          setCurrent(next);
          setNext(randomColor(activeColors.length ? activeColors : undefined));
          Haptics.impactAsync(
            result.popped.length
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light,
          ).catch(() => {});
          if (result.popped.length) playPopSound();
          if (result.grid.length === 0) setStatus("won");
          if (
            result.grid.some(
              (b) => gridToPixel(b.row, b.col).y > SHOOTER.y - 72,
            )
          )
            setStatus("lost");
          return null;
        }
        return moved;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [activeColors, grid, next, playPopSound]);

  const shootAt = useCallback(
    (pageX, pageY) => {
      if (flying || status !== "playing") return;
      const x = pageX / boardScale;
      const y = pageY / boardScale;
      setFlying(makeFlying(SHOOTER.x, SHOOTER.y, x, y, current));
    },
    [boardScale, current, flying, status],
  );

  const updateAim = useCallback(
    (pageX, pageY) => {
      if (flying || statusRef.current !== "playing") return;

      const now = Date.now();
      if (now - lastAimTime.current < AIM_THROTTLE_MS) return;
      lastAimTime.current = now;

      const x = pageX / boardScale;
      const y = pageY / boardScale;
      const nextAim = createAimLine(x, y);
      if (nextAim) setAim(nextAim);
    },
    [boardScale, flying],
  );

  const aimHandlers = useMemo(
    () => ({
      onStartShouldSetPanResponder: () => statusRef.current === "playing",
      onMoveShouldSetPanResponder: () => statusRef.current === "playing",
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        updateAim(locationX, locationY);
      },
      onPanResponderMove: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        updateAim(locationX, locationY);
      },
      onPanResponderRelease: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        shootAt(locationX, locationY);
      },
    }),
    [shootAt, updateAim],
  );

  const handleBodyLayout = useCallback((event) => {
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    setBodySize((prev) => {
      if (
        Math.abs(prev.width - nextWidth) < 1 &&
        Math.abs(prev.height - nextHeight) < 1
      ) {
        return prev;
      }
      return { width: nextWidth, height: nextHeight };
    });
  }, []);

  const handleResultPrimary = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    reset(status === "won" ? level + 1 : level);
  }, [level, reset, status]);

  const aimDots = useMemo(() => createAimDots(aim), [aim]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="泡泡龙"
        onBack={handleBack}
        onRestart={handleRestart}
        auxiliaryContent={
          <View style={styles.topStatusBar}>
            <View style={styles.statRow}>
              <StatPill label="得分" value={score} />
              <StatPill label="发射" value={shots} />
              <StatPill label="关卡" value={level + 1} />
            </View>
            <TouchableOpacity
              style={styles.muteButton}
              onPress={toggleMute}
              accessibilityRole="button"
              accessibilityLabel={isMuted ? "开启声音" : "关闭声音"}
            >
              <Ionicons
                name={isMuted ? "volume-mute-outline" : "volume-high-outline"}
                size={20}
                color="#ffffff"
              />
            </TouchableOpacity>
          </View>
        }
      />
      <View style={styles.body} onLayout={handleBodyLayout}>
        <PanGestureView
          style={[styles.stage, { width: boardW, height: boardH }]}
          handlers={aimHandlers}
        >
          <Canvas style={StyleSheet.absoluteFill}>
            <Group transform={[{ scale: boardScale }]}>
              <Rect x={0} y={0} width={BASE_WIDTH} height={BASE_HEIGHT}>
                <LinearGradient
                  start={vec(0, 0)}
                  end={vec(0, BASE_HEIGHT)}
                  colors={["#111827", "#23345d", "#111827"]}
                />
              </Rect>
              <Group>
                <Circle
                  cx={SHOOTER.x}
                  cy={SHOOTER.y}
                  r={RADIUS + 12}
                  color="#24324f"
                />
                <Circle
                  cx={SHOOTER.x}
                  cy={SHOOTER.y}
                  r={RADIUS + 2}
                  color="white"
                  opacity={0.3}
                />
              </Group>
            </Group>
          </Canvas>

          <AimDots dots={aimDots} scale={boardScale} />

          {grid.map((bubble) => {
            const p = gridToPixel(bubble.row, bubble.col);
            return (
              <BubbleSprite
                key={bubble.id}
                x={p.x}
                y={p.y}
                color={bubble.color}
                scale={boardScale}
              />
            );
          })}

          {flying && (
            <BubbleSprite
              x={flying.x}
              y={flying.y}
              color={flying.color}
              scale={boardScale}
            />
          )}

          {status === "playing" && (
            <BubbleSprite
              x={SHOOTER.x}
              y={SHOOTER.y}
              color={current}
              scale={boardScale}
            />
          )}

          {status === "playing" && (
            <View
              style={[
                styles.nextBubble,
                {
                  right: 18 * boardScale,
                  bottom: 20 * boardScale,
                },
              ]}
              pointerEvents="none"
            >
              <Text style={styles.nextLabel}>下一发</Text>
              <BubbleSprite
                x={29}
                y={43}
                color={next}
                scale={1}
                local
                size={NEXT_BUBBLE_SIZE}
              />
            </View>
          )}
        </PanGestureView>
      </View>

      {status !== "playing" && status !== "ready" && (
        <GameResultOverlay
          result={status === "won" ? "win" : "lose"}
          title={status === "won" ? "恭喜过关！" : "游戏结束"}
          stats={[
            { label: "最终得分", value: score },
            { label: "发射次数", value: shots },
            { label: "当前关卡", value: level + 1 },
          ]}
          reward={{
            coins: status === "won" ? 10 : 5,
            exp: status === "won" ? 10 : 5,
          }}
          primaryLabel={status === "won" ? "下一关" : "重新开始"}
          onPrimaryPress={handleResultPrimary}
          secondaryLabel="返回首页"
          onSecondaryPress={handleBack}
        />
      )}
    </SafeAreaView>
  );
}

function createAimLine(targetX, targetY) {
  const dx = targetX - SHOOTER.x;
  const dy = targetY - SHOOTER.y;
  if (dy >= -1) return null;

  const length = Math.hypot(dx, dy) || 1;
  const nx = dx / length;
  const ny = dy / length;
  const topT = (RADIUS - SHOOTER.y) / ny;
  const leftWallT = nx < 0 ? (RADIUS - SHOOTER.x) / nx : Infinity;
  const rightWallT = nx > 0 ? (BASE_WIDTH - RADIUS - SHOOTER.x) / nx : Infinity;
  const t = Math.min(topT, leftWallT, rightWallT);

  return {
    x1: SHOOTER.x,
    y1: SHOOTER.y,
    x2: SHOOTER.x + nx * t,
    y2: SHOOTER.y + ny * t,
  };
}

function createAimDots(aimLine) {
  if (!aimLine) return [];

  const dx = aimLine.x2 - aimLine.x1;
  const dy = aimLine.y2 - aimLine.y1;
  const length = Math.hypot(dx, dy);
  if (length < 1) return [];

  const count = Math.floor(length / 12);
  return Array.from({ length: count }, (_, index) => {
    const t = (index + 1) / (count + 1);
    return {
      x: aimLine.x1 + dx * t,
      y: aimLine.y1 + dy * t,
      size: 5 - t * 2.5,
      opacity: 0.9 - t * 0.7,
    };
  });
}

function AimDots({ dots, scale }) {
  return (
    <View style={styles.aimLayer} pointerEvents="none">
      {dots.map((dot, index) => {
        const size = dot.size * scale;
        return (
          <View
            key={index}
            style={[
              styles.aimDot,
              {
                left: dot.x * scale - size / 2,
                top: dot.y * scale - size / 2,
                width: size,
                height: size,
                borderRadius: size / 2,
                opacity: dot.opacity,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function StatPill({ label, value }) {
  return (
    <View style={styles.statPill} pointerEvents="none">
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function BubbleSprite({ x, y, color, scale, local = false, size }) {
  const source = BUBBLE_IMAGES[color];
  const radius = (size ?? DIAMETER) / 2;
  const scaledSize = size ? size * scale : DIAMETER * scale;
  const spriteStyle = {
    left: local ? x - radius : (x - radius) * scale,
    top: local ? y - radius : (y - radius) * scale,
    width: scaledSize,
    height: scaledSize,
    borderRadius: scaledSize / 2,
  };

  if (!source) {
    return (
      <View
        pointerEvents="none"
        style={[
          styles.bubbleSprite,
          styles.placeholderBubble,
          spriteStyle,
          { backgroundColor: COLORS[color] ?? "#ff9a3d" },
        ]}
      />
    );
  }

  return (
    <Image
      pointerEvents="none"
      source={source}
      style={[styles.bubbleSprite, spriteStyle]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#050611",
  },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  muteButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  topStatusBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  statRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  stage: {
    overflow: "hidden",
    borderRadius: 8,
    backgroundColor: "#111827",
  },
  statPill: {
    flex: 1,
    minWidth: 0,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(5,6,17,0.62)",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statLabel: {
    color: "#b8c7de",
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
  statValue: {
    color: "#39e7ff",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 2,
    textAlign: "center",
  },
  aimLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
  aimDot: {
    position: "absolute",
    backgroundColor: "#ff6b9d",
  },
  bubbleSprite: {
    position: "absolute",
    zIndex: 3,
  },
  placeholderBubble: {
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.78)",
  },
  nextBubble: {
    position: "absolute",
    zIndex: 6,
    width: 58,
    height: 70,
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(5,6,17,0.62)",
    paddingTop: 7,
  },
  nextLabel: {
    color: "#d7def6",
    fontSize: 11,
    fontWeight: "700",
  },
});
