import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BG_SOURCE_WIDTH = 2732;
const BG_SOURCE_HEIGHT = 1534;
const BG_ROAD_TOP = 910;
const BG_ROAD_TOP_Y = height * 0.7;
const BG_SCALE = 0.9;
const ROAD_SURFACE_SOURCE_Y = 1010;
const BG_BASE_RENDER_HEIGHT = (BG_ROAD_TOP_Y * BG_SOURCE_HEIGHT) / BG_ROAD_TOP;
const BG_RENDER_HEIGHT = Math.ceil(BG_BASE_RENDER_HEIGHT * BG_SCALE);
const BG_TOP_OFFSET = BG_ROAD_TOP_Y - (BG_RENDER_HEIGHT * BG_ROAD_TOP) / BG_SOURCE_HEIGHT;
const BG_TILE_WIDTH = Math.ceil(BG_RENDER_HEIGHT * ((BG_SOURCE_WIDTH * 2) / BG_SOURCE_HEIGHT));
const GROUND_Y = BG_TOP_OFFSET + (ROAD_SURFACE_SOURCE_Y * BG_RENDER_HEIGHT) / BG_SOURCE_HEIGHT;
const PLAYER_X = 80;
const PLAYER_WIDTH = Math.floor(48 * scale);
const PLAYER_HEIGHT = Math.floor(58 * scale);
const PLAYER_CROUCH_HEIGHT = Math.floor(34 * scale);
const INITIAL_SPEED = 2.5;
const MAX_SPEED = 6;
const GRAVITY = 0.8;
const JUMP_VEL = -12;
const DOUBLE_JUMP_VEL = -9;
const TURTLE_CRAWL_DISTANCE = Math.max(5, Math.floor(10 * scale));
const SHIELD_SIZE = Math.floor(46 * scale);
const SHIELD_DURATION = 26000;
const CROUCH_DURATION = 820;
const SWIPE_DOWN_DISTANCE = Math.max(34, Math.floor(34 * scale));

const RUNNER_ASSETS = {
  bgSky: require('../../../assets/images/runner/bg_sky.png'),
  bgTrees: require('../../../assets/images/runner/bg_trees.png'),
  bgUnderground: require('../../../assets/images/runner/bg_underground.png'),
  bgGround: require('../../../assets/images/runner/bg_ground.png'),
  playerRun: require('../../../assets/images/runner/player_run.png'),
  playerDuck: require('../../../assets/images/runner/player_duck.png'),
  playerShielded: require('../../../assets/images/runner/player_shielded.png'),
  shield: require('../../../assets/images/runner/power_shield.png'),
  obstacles: {
    rock: require('../../../assets/images/runner/obstacle_rock.png'),
    snail: require('../../../assets/images/runner/obstacle_snail.png'),
    turtle: require('../../../assets/images/runner/obstacle_turtle.png'),
    cactus: require('../../../assets/images/runner/obstacle_cactus.png'),
    tire: require('../../../assets/images/runner/obstacle_tire.png'),
  },
};

const OBSTACLE_META = {
  rock: { width: Math.floor(54 * scale), height: Math.floor(38 * scale), weight: 0.21 },
  snail: { width: Math.floor(60 * scale), height: Math.floor(38 * scale), weight: 0.2 },
  turtle: { width: Math.floor(62 * scale), height: Math.floor(40 * scale), weight: 0.18 },
  cactus: { width: Math.floor(44 * scale), height: Math.floor(116 * scale), weight: 0.23 },
  tire: { width: Math.floor(54 * scale), height: Math.floor(74 * scale), weight: 0.18 },
};

const OBSTACLE_TYPES = Object.keys(OBSTACLE_META);

function pickObstacleType() {
  const roll = Math.random();
  let cursor = 0;
  for (const type of OBSTACLE_TYPES) {
    cursor += OBSTACLE_META[type].weight;
    if (roll <= cursor) return type;
  }
  return 'rock';
}

function getObstacleLeft(obs, offset = 0) {
  if (obs.type !== 'turtle') return obs.x;
  return obs.x + Math.sin(offset * 0.055 + obs.phase) * TURTLE_CRAWL_DISTANCE;
}

function isOverlapping(a, b) {
  return (
    a.right > b.left &&
    a.left < b.right &&
    a.bottom > b.top &&
    a.top < b.bottom
  );
}

export default function RunnerGame() {
  const [obstacles, setObstacles] = useState([]);
  const [powerups, setPowerups] = useState([]);
  const [score, setScore] = useState(0);
  const [speed, setSpeed] = useState(INITIAL_SPEED);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [jumpCount, setJumpCount] = useState(0); // 0 = ground, 1 = first jump, 2 = double jump
  const [shieldCharges, setShieldCharges] = useState(0);
  const [shieldExpiresAt, setShieldExpiresAt] = useState(0);
  const [isCrouching, setIsCrouching] = useState(false);
  const [worldOffset, setWorldOffset] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const playerYRef = useRef(GROUND_Y - PLAYER_HEIGHT);
  const playerVyRef = useRef(0);
  const playerY = useSharedValue(GROUND_Y - PLAYER_HEIGHT);
  const playerScale = useSharedValue(1);
  const playerRotation = useSharedValue(0);

  const obstaclesRef = useRef(obstacles);
  obstaclesRef.current = obstacles;
  const powerupsRef = useRef(powerups);
  powerupsRef.current = powerups;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const jumpCountRef = useRef(jumpCount);
  jumpCountRef.current = jumpCount;
  const shieldChargesRef = useRef(shieldCharges);
  shieldChargesRef.current = shieldCharges;
  const shieldExpiresAtRef = useRef(shieldExpiresAt);
  shieldExpiresAtRef.current = shieldExpiresAt;
  const isCrouchingRef = useRef(isCrouching);
  isCrouchingRef.current = isCrouching;
  const worldOffsetRef = useRef(worldOffset);
  worldOffsetRef.current = worldOffset;

  const gameLoopRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const crouchTimerRef = useRef(null);
  const touchStartRef = useRef({ x: 0, y: 0 });
  const hasSwipedDownRef = useRef(false);
  const ignoreNextPressRef = useRef(false);
  const overlayOpacity = useSharedValue(0);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const clearShield = useCallback(() => {
    shieldChargesRef.current = 0;
    shieldExpiresAtRef.current = 0;
    setShieldCharges(0);
    setShieldExpiresAt(0);
  }, []);

  const spawnEntity = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;

    if (Math.random() < 0.16 && shieldChargesRef.current === 0 && powerupsRef.current.length === 0) {
      setPowerups(p => [
        ...p,
        {
          id: Date.now() + Math.random(),
          x: width + SHIELD_SIZE,
          y: GROUND_Y - PLAYER_HEIGHT - SHIELD_SIZE * 0.45,
          width: SHIELD_SIZE,
          height: SHIELD_SIZE,
          phase: Math.random() * Math.PI * 2,
          type: 'shield',
        },
      ]);
      return;
    }

    const type = pickObstacleType();
    const meta = OBSTACLE_META[type];
    setObstacles(p => [
      ...p,
      {
        id: Date.now() + Math.random(),
        x: width + meta.width,
        width: meta.width,
        height: meta.height,
        phase: Math.random() * Math.PI * 2,
        type,
      },
    ]);
  }, []);

  const clearCrouch = useCallback(() => {
    if (crouchTimerRef.current) {
      clearTimeout(crouchTimerRef.current);
      crouchTimerRef.current = null;
    }
    isCrouchingRef.current = false;
    setIsCrouching(false);
  }, []);

  const triggerCrouch = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current || jumpCountRef.current !== 0) return;
    if (crouchTimerRef.current) clearTimeout(crouchTimerRef.current);
    isCrouchingRef.current = true;
    setIsCrouching(true);
    crouchTimerRef.current = setTimeout(() => {
      isCrouchingRef.current = false;
      setIsCrouching(false);
      crouchTimerRef.current = null;
    }, CROUCH_DURATION);
  }, []);

  const jump = useCallback(() => {
    if (!gameStartedRef.current || gameOverRef.current) return;
    const jc = jumpCountRef.current;
    if (jc >= 2) return;
    if (isCrouchingRef.current) {
      clearCrouch();
    }

    if (jc === 0) {
      playerVyRef.current = JUMP_VEL;
      setJumpCount(1);
      playerScale.value = withSpring(0.85, { damping: 10 });
      playerRotation.value = withSpring(-15, { damping: 15 });
    } else if (jc === 1) {
      playerVyRef.current = DOUBLE_JUMP_VEL;
      setJumpCount(2);
      playerScale.value = withSpring(0.75, { damping: 10 });
      playerRotation.value = withSpring(-30, { damping: 15 });
    }
  }, [clearCrouch, playerRotation, playerScale]);

  const endGame = useCallback(() => {
    setGameOver(true);
    gameStartedRef.current = false;
    clearCrouch();
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, [clearCrouch]);

  const gameLoopFn = useCallback(() => {
    if (gameOverRef.current) return;

    const curSpeed = speedRef.current;
    const now = Date.now();
    if (shieldChargesRef.current > 0 && shieldExpiresAtRef.current > 0 && now >= shieldExpiresAtRef.current) {
      clearShield();
    }
    const nextOffset = worldOffsetRef.current + curSpeed;
    worldOffsetRef.current = nextOffset;
    setWorldOffset(nextOffset);

    // Move obstacles
    setObstacles(p => {
      const updated = [];
      for (const obs of p) {
        const newX = obs.x - curSpeed;
        if (newX < -obs.width - 40) continue;
        updated.push({ ...obs, x: newX });
      }
      return updated;
    });

    setPowerups(p => {
      const updated = [];
      for (const item of p) {
        const newX = item.x - curSpeed;
        if (newX < -item.width - 40) continue;
        updated.push({ ...item, x: newX });
      }
      return updated;
    });

    // Player physics
    let py = playerYRef.current;
    let vy = playerVyRef.current;
    vy += GRAVITY;
    py += vy;

    if (py >= GROUND_Y - PLAYER_HEIGHT) {
      py = GROUND_Y - PLAYER_HEIGHT;
      vy = 0;
      if (jumpCountRef.current > 0) {
        setJumpCount(0);
        playerScale.value = withSpring(1, { damping: 10 });
        playerRotation.value = withSpring(0, { damping: 10 });
      }
    }
    if (py < GROUND_Y - PLAYER_HEIGHT && isCrouchingRef.current) {
      clearCrouch();
    }

    playerYRef.current = py;
    playerVyRef.current = vy;
    playerY.value = py;

    // Collision detection
    const playerBottom = py + PLAYER_HEIGHT;
    const playerHitHeight = isCrouchingRef.current ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT * 0.88;
    const playerBox = {
      left: PLAYER_X + PLAYER_WIDTH * 0.12,
      right: PLAYER_X + PLAYER_WIDTH * 0.88,
      top: playerBottom - playerHitHeight,
      bottom: playerBottom,
    };

    for (const item of powerupsRef.current) {
      const bob = Math.sin(nextOffset * 0.08 + item.phase) * 5 * scale;
      const itemBox = {
        left: item.x + item.width * 0.16,
        right: item.x + item.width * 0.84,
        top: item.y + bob + item.height * 0.16,
        bottom: item.y + bob + item.height * 0.84,
      };

      if (isOverlapping(playerBox, itemBox)) {
        const expiresAt = Date.now() + SHIELD_DURATION;
        shieldChargesRef.current = 1;
        shieldExpiresAtRef.current = expiresAt;
        setShieldCharges(1);
        setShieldExpiresAt(expiresAt);
        setPowerups(p => p.filter(powerup => powerup.id !== item.id));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    }

    for (const obs of obstaclesRef.current) {
      const obsLeft = getObstacleLeft(obs, nextOffset);
      const obstacleBox = {
        left: obsLeft + obs.width * 0.12,
        right: obsLeft + obs.width * 0.88,
        top: GROUND_Y - obs.height + (obs.type === 'tire' ? obs.height * 0.08 : obs.height * 0.05),
        bottom: GROUND_Y - (obs.type === 'tire' ? obs.height * 0.05 : 0),
      };

      if (isOverlapping(playerBox, obstacleBox)) {
        if (obs.type === 'tire' && isCrouchingRef.current) continue;

        if (shieldChargesRef.current > 0) {
          clearShield();
          setObstacles(p => p.filter(obstacle => obstacle.id !== obs.id));
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          continue;
        }

        endGame();
        return;
      }
    }

    // Score
    setScore(s => s + curSpeed / 5);
    if (speedRef.current < MAX_SPEED) {
      setSpeed(s => s + 0.001);
    }

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [clearCrouch, clearShield, endGame, playerRotation, playerScale, playerY]);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setObstacles([]);
    setPowerups([]);
    setScore(0);
    setSpeed(INITIAL_SPEED);
    setGameOver(false);
    setJumpCount(0);
    clearShield();
    clearCrouch();
    setWorldOffset(0);
    overlayOpacity.value = 0;
    playerY.value = GROUND_Y - PLAYER_HEIGHT;
    playerScale.value = 1;
    playerRotation.value = 0;
    playerYRef.current = GROUND_Y - PLAYER_HEIGHT;
    playerVyRef.current = 0;
    worldOffsetRef.current = 0;

    spawnTimerRef.current = setInterval(spawnEntity, 2100);
    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [clearCrouch, clearShield, gameLoopFn, overlayOpacity, playerRotation, playerScale, playerY, spawnEntity]);

  const restartGame = useCallback(() => {
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
      if (crouchTimerRef.current) clearTimeout(crouchTimerRef.current);
    };
  }, []);

  const playerAnimStyle = useAnimatedStyle(() => ({
    top: playerY.value,
    transform: [
      { scale: playerScale.value },
      { rotate: `${playerRotation.value}deg` },
    ],
  }));

  const handleGamePress = useCallback(() => {
    if (ignoreNextPressRef.current) {
      ignoreNextPressRef.current = false;
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!gameStarted) {
      startGame();
    } else {
      jump();
    }
  }, [gameStarted, jump, startGame]);

  const handleTouchStart = useCallback((event) => {
    const touch = event.nativeEvent.touches?.[0] || event.nativeEvent.changedTouches?.[0] || event.nativeEvent;
    touchStartRef.current = {
      x: touch.pageX ?? touch.locationX ?? 0,
      y: touch.pageY ?? touch.locationY ?? 0,
    };
    hasSwipedDownRef.current = false;
  }, []);

  const handleTouchMove = useCallback((event) => {
    if (hasSwipedDownRef.current) return;
    const touch = event.nativeEvent.touches?.[0] || event.nativeEvent.changedTouches?.[0] || event.nativeEvent;
    const currentX = touch.pageX ?? touch.locationX ?? 0;
    const currentY = touch.pageY ?? touch.locationY ?? 0;
    const deltaX = Math.abs(currentX - touchStartRef.current.x);
    const deltaY = currentY - touchStartRef.current.y;

    if (deltaY > SWIPE_DOWN_DISTANCE && deltaY > deltaX * 1.15) {
      hasSwipedDownRef.current = true;
      ignoreNextPressRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      triggerCrouch();
    }
  }, [triggerCrouch]);

  const handleTouchEnd = useCallback(() => {
    if (hasSwipedDownRef.current) {
      setTimeout(() => {
        ignoreNextPressRef.current = false;
      }, 260);
    }
    hasSwipedDownRef.current = false;
  }, []);

  const isRunningOnRoad = gameStarted && !gameOver && jumpCount === 0;
  const shieldSeconds = shieldCharges > 0 && shieldExpiresAt > 0
    ? Math.max(0, Math.ceil((shieldExpiresAt - Date.now()) / 1000))
    : 0;
  const runCycle = worldOffset * 0.22;
  const gait = Math.sin(runCycle);
  const stride = Math.sin(runCycle + Math.PI / 2);
  const playerMotionStyle = isRunningOnRoad
    ? {
        transform: [
          { translateY: -Math.abs(gait) * 2.2 * scale },
          { translateX: stride * 1.4 * scale },
          { rotate: `${gait * (isCrouching ? 1.4 : 3)}deg` },
          { scaleX: 1 + stride * 0.018 },
          { scaleY: 1 - stride * 0.012 },
        ],
      }
    : null;
  const runShadowStyle = isRunningOnRoad
    ? {
        opacity: 0.24 + Math.abs(stride) * 0.12,
        transform: [{ scaleX: 0.92 + Math.abs(stride) * 0.18 }],
      }
    : null;

  const renderScrollingLayer = (source, factor, zIndex) => {
    const offset = (worldOffset * factor) % BG_TILE_WIDTH;
    return (
      <>
        <Image
          source={source}
          style={[styles.backgroundLayer, { left: -offset, zIndex }]}
          resizeMode="stretch"
        />
        <Image
          source={source}
          style={[styles.backgroundLayer, { left: -offset + BG_TILE_WIDTH, zIndex }]}
          resizeMode="stretch"
        />
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>酷跑闯关</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.scoreText}>
          距离：{Math.floor(score / 10)}m
        </Text>
        <Text style={styles.shieldText}>
          护盾：{shieldSeconds > 0 ? `${shieldSeconds}s` : '无'}
        </Text>
        <Text style={styles.jumpHint}>
          {isCrouching ? '下蹲中' : jumpCount === 0 ? '点击跳跃' : jumpCount === 1 ? '再次点击二段跳' : '空中'}
        </Text>
      </View>

      <View style={styles.gameArea}>
        {renderScrollingLayer(RUNNER_ASSETS.bgSky, 0, 0)}
        {renderScrollingLayer(RUNNER_ASSETS.bgUnderground, 0.78, 1)}
        {renderScrollingLayer(RUNNER_ASSETS.bgTrees, 1, 2)}
        {renderScrollingLayer(RUNNER_ASSETS.bgGround, 1, 3)}

        {/* Obstacles */}
        {obstacles.map(obs => (
          <Image
            key={obs.id}
            source={RUNNER_ASSETS.obstacles[obs.type]}
            style={[
              styles.obstacleAsset,
              {
                left: getObstacleLeft(obs, worldOffset),
                top: GROUND_Y - obs.height,
                width: obs.width,
                height: obs.height,
              },
            ]}
            resizeMode="contain"
          />
        ))}

        {powerups.map(item => (
          <Image
            key={item.id}
            source={RUNNER_ASSETS.shield}
            style={[
              styles.powerup,
              {
                left: item.x,
                top: item.y + Math.sin(worldOffset * 0.08 + item.phase) * 5 * scale,
                width: item.width,
                height: item.height,
              },
            ]}
            resizeMode="contain"
          />
        ))}

        {/* Player */}
        <Animated.View style={[styles.player, playerAnimStyle]}>
          {isRunningOnRoad && <View style={[styles.runShadow, runShadowStyle]} />}
          {shieldCharges > 0 && isCrouching && <View style={styles.shieldAura} />}
          <Image
            source={isCrouching ? RUNNER_ASSETS.playerDuck : shieldCharges > 0 ? RUNNER_ASSETS.playerShielded : RUNNER_ASSETS.playerRun}
            style={[
              styles.playerImage,
              shieldCharges > 0 && !isCrouching && styles.playerShieldedImage,
              isCrouching && styles.playerDuckImage,
              playerMotionStyle,
            ]}
            resizeMode="contain"
          />
        </Animated.View>

        {!gameStarted && (
          <View style={styles.startWrap}>
            <Text style={styles.startTitle}>🏃 酷跑闯关</Text>
            <Text style={styles.startDesc}>点击跳跃，再点二段跳；向下滑动下蹲穿过彩色轮胎。</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </View>
        )}

        <Pressable
          style={styles.tapLayer}
          onPress={handleGamePress}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>
              距离：{Math.floor(score / 10)}m
            </Text>
            {bestScore > 0 && (
              <Text style={styles.bestText}>
                最高：{Math.floor(bestScore / 10)}m
              </Text>
            )}
            <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={s.helpOverlay}>
          <View style={s.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={s.helpTitle}>玩法介绍</Text>
              <Text style={s.helpText}>点击屏幕跳跃，在空中再次点击可触发二段跳。石头、蜗牛需要跳过；乌龟会左右慢慢爬行；仙人掌很高，需要二段跳；彩色轮胎需要向下滑动触发下蹲通过。拾取蓝色能量护盾后，可抵消一次障碍伤害。</Text>
            </ScrollView>
            <TouchableOpacity style={s.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={s.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#42a5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  shieldText: { fontSize: 13, color: '#178ed4', fontWeight: '700' },
  jumpHint: { fontSize: 12, color: '#aaa' },
  gameArea: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#b7e9ec',
  },
  backgroundLayer: {
    position: 'absolute',
    top: BG_TOP_OFFSET,
    width: BG_TILE_WIDTH,
    height: BG_RENDER_HEIGHT,
  },
  tapLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 30,
  },
  obstacleAsset: {
    position: 'absolute',
    zIndex: 12,
  },
  powerup: {
    position: 'absolute',
    zIndex: 14,
  },
  player: {
    position: 'absolute',
    left: PLAYER_X,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'center',
    zIndex: 20,
  },
  playerImage: {
    width: PLAYER_WIDTH * 1.62,
    height: PLAYER_HEIGHT * 1.34,
  },
  playerShieldedImage: {
    width: PLAYER_WIDTH * 1.9,
    height: PLAYER_HEIGHT * 1.58,
  },
  playerDuckImage: {
    width: PLAYER_WIDTH * 1.46,
    height: PLAYER_HEIGHT * 1.18,
  },
  runShadow: {
    position: 'absolute',
    bottom: -2,
    width: PLAYER_WIDTH * 1.6,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(27, 19, 14, 0.45)',
  },
  shieldAura: {
    position: 'absolute',
    bottom: -5,
    width: PLAYER_WIDTH * 1.85,
    height: PLAYER_HEIGHT * 1.15,
    borderRadius: PLAYER_HEIGHT,
    borderWidth: 3,
    borderColor: 'rgba(50, 185, 255, 0.78)',
    backgroundColor: 'rgba(78, 210, 255, 0.16)',
    shadowColor: '#23b9ff',
    shadowOpacity: 0.65,
    shadowRadius: 10,
    elevation: 8,
  },
  startWrap: {
    position: 'absolute',
    top: '25%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
    zIndex: 22,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#2c3e50' },
  startDesc: { fontSize: 14, color: '#34495e', textAlign: 'center' },
  startBtn: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    backgroundColor: '#e74c3c',
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 20,
    overflow: 'hidden',
    marginTop: 8,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 36,
    alignItems: 'center',
    minWidth: 260,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 8 },
  bestText: { fontSize: 14, color: '#42a5f5', fontWeight: '600', marginBottom: 16 },
  overlayBtn: {
    backgroundColor: '#42a5f5',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
});
