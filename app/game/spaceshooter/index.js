import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  ImageBackground,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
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

const PLAYER_WIDTH = Math.floor(58 * scale);
const PLAYER_HEIGHT = Math.floor(80 * scale);
const PLAYER_BOTTOM = Math.floor(30 * scale);
const PLAYER_SPREAD_WIDTH = Math.floor(150 * scale);
const PLAYER_SPREAD_HEIGHT = Math.floor(150 * scale);
const PLAYER_SHIELD_WIDTH = Math.floor(132 * scale);
const PLAYER_SHIELD_HEIGHT = Math.floor(124 * scale);
const BULLET_W = Math.max(10, Math.floor(12 * scale));
const BULLET_H = Math.max(28, Math.floor(34 * scale));
const ENEMY_SIZE = Math.floor(64 * scale);
const POWERUP_SIZE = Math.floor(44 * scale);
const EXPLOSION_SIZE = Math.floor(64 * scale);

const FIRE_INTERVAL = 280;
const ENEMY_SPAWN_INTERVAL = 760;
const POWERUP_SPAWN_CHANCE = 0.16;
const POWER_DURATION_MS = 8000;
const EXPLOSION_DURATION_MS = 420;
const BULLET_SPEED = 560;
const SPREAD_BULLET_X_SPEED = 170;
const POWERUP_SPEED = 108;

const ZERO_POWER_TIMERS = { spread: 0, shield: 0 };

const ENEMY_CONFIG = {
  basic: {
    hp: 1,
    speed: 138,
    score: 10,
    assetKey: 'enemyBasicFighter',
  },
  fast: {
    hp: 1,
    speed: 210,
    score: 15,
    assetKey: 'enemyFastFighter',
  },
  red: {
    hp: 3,
    speed: 118,
    score: 30,
    assetKey: 'enemyRedFighter',
  },
};

const SPACE_ASSET_SLOTS = {
  background: require('../../../assets/images/spaceshooter/background.png'),
  playerFighter: require('../../../assets/images/spaceshooter/player.png'),
  playerShieldFighter: require('../../../assets/images/spaceshooter/player-shield.png'),
  playerSpreadFighter: require('../../../assets/images/spaceshooter/player-spread.png'),
  enemyBasicFighter: require('../../../assets/images/spaceshooter/enemy.png'),
  enemyFastFighter: require('../../../assets/images/spaceshooter/enemy.png'),
  enemyRedFighter: require('../../../assets/images/spaceshooter/enemy.png'),
  playerBullet: require('../../../assets/images/spaceshooter/bullet.png'),
  enemyExplosion: null,
  spreadPowerup: require('../../../assets/images/spaceshooter/powerup-spread.png'),
  shieldPowerup: require('../../../assets/images/spaceshooter/powerup-shield.png'),
};

const SOUND_EXPLOSION = require('../../../assets/audio/feijibaozha.mp3');
const SOUND_POWERUP = require('../../../assets/audio/huodedaoju.mp3');
const SOUND_HIT = require('../../../assets/audio/weidazhong.mp3');

const STAR_FIELD = Array.from({ length: 48 }, (_, index) => ({
  id: `star-${index}`,
  x: ((index * 71 + 13) % 100) / 100,
  y: ((index * 113 + 29) % 100) / 100,
  size: 1 + (index % 3),
  opacity: 0.35 + (index % 4) * 0.14,
  drift: 0.4 + (index % 5) * 0.16,
}));

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const makeId = (prefix) => `${prefix}-${Date.now()}-${Math.random()}`;

const rectsOverlap = (a, b) =>
  a.x < b.x + b.width &&
  a.x + a.width > b.x &&
  a.y < b.y + b.height &&
  a.y + a.height > b.y;

const getPlayerTop = (arenaHeight) => arenaHeight - PLAYER_BOTTOM - PLAYER_HEIGHT;

function AssetImage({ source, style, resizeMode = 'contain', children }) {
  if (!source) return children;

  return <Image source={source} style={style} resizeMode={resizeMode} />;
}

function SpaceBackdrop({ arena, drift }) {
  const content = (
    <>
      <View style={styles.spaceTint} />
      <View style={styles.deepBand} />
      <View style={styles.horizonGlow} />
      {STAR_FIELD.map((star) => (
        <View
          key={star.id}
          style={[
            styles.star,
            {
              left: star.x * arena.width,
              top: (star.y * arena.height + drift * star.drift) % arena.height,
              width: star.size,
              height: star.size,
              opacity: star.opacity,
              borderRadius: star.size,
            },
          ]}
        />
      ))}
    </>
  );

  if (SPACE_ASSET_SLOTS.background) {
    return (
      <ImageBackground
        source={SPACE_ASSET_SLOTS.background}
        resizeMode="cover"
        style={styles.backdrop}
      />
    );
  }

  return <View style={styles.backdrop}>{content}</View>;
}

function PlayerShip({ shieldActive, spreadActive }) {
  const assetSource = shieldActive
    ? SPACE_ASSET_SLOTS.playerShieldFighter
    : spreadActive
      ? SPACE_ASSET_SLOTS.playerSpreadFighter
      : SPACE_ASSET_SLOTS.playerFighter;
  const assetStyle = shieldActive
    ? styles.playerShieldAsset
    : spreadActive
      ? styles.playerSpreadAsset
      : styles.playerAsset;

  return (
    <View style={styles.playerFrame}>
      {shieldActive && !SPACE_ASSET_SLOTS.playerShieldFighter && <View style={styles.shieldBubble} />}
      <AssetImage source={assetSource} style={assetStyle}>
        <View style={styles.playerPlaceholder}>
          <View style={styles.playerNose} />
          <View style={styles.playerBody} />
          <View style={styles.playerWingRow}>
            <View style={styles.playerWingLeft} />
            <View style={styles.playerEngine} />
            <View style={styles.playerWingRight} />
          </View>
          <View style={styles.engineGlow} />
        </View>
      </AssetImage>
    </View>
  );
}

function BulletSprite({ bullet }) {
  const angle = bullet.vx === 0 ? '0deg' : bullet.vx < 0 ? '-13deg' : '13deg';
  const bulletAssetStyle = [styles.assetFill, { transform: [{ rotate: angle }] }];

  return (
    <AssetImage source={SPACE_ASSET_SLOTS.playerBullet} style={bulletAssetStyle}>
      <View style={[styles.bulletFallback, { transform: [{ rotate: angle }] }]} />
    </AssetImage>
  );
}

function EnemyFighter({ enemy }) {
  const config = ENEMY_CONFIG[enemy.enemyType];
  const assetSource = SPACE_ASSET_SLOTS[config.assetKey];
  const hpPercent = `${(enemy.hp / enemy.maxHp) * 100}%`;

  return (
    <View style={styles.enemyFrame}>
      {enemy.enemyType === 'fast' && <View style={styles.fastEnemyAura} />}
      {enemy.enemyType === 'red' && <View style={styles.redEnemyAura} />}
      <AssetImage source={assetSource} style={[styles.assetFill, styles.enemyAsset]}>
        <View
          style={[
            styles.enemyPlaceholder,
            enemy.enemyType === 'fast' && styles.fastEnemy,
            enemy.enemyType === 'red' && styles.redEnemy,
          ]}
        >
          <View style={styles.enemyCockpit} />
          <View style={styles.enemyWingRow}>
            <View style={styles.enemyWing} />
            <View style={styles.enemyCore} />
            <View style={styles.enemyWing} />
          </View>
          <View style={styles.enemyTail} />
        </View>
      </AssetImage>
      {enemy.maxHp > 1 && (
        <View style={styles.hpBar}>
          <View style={[styles.hpFill, { width: hpPercent }]} />
        </View>
      )}
    </View>
  );
}

function PowerupSprite({ type }) {
  const isSpread = type === 'spread';
  const assetSource = isSpread
    ? SPACE_ASSET_SLOTS.spreadPowerup
    : SPACE_ASSET_SLOTS.shieldPowerup;

  return (
    <AssetImage source={assetSource} style={styles.assetFill}>
      <View style={[styles.powerupFallback, isSpread ? styles.spreadPowerup : styles.shieldPowerup]}>
        <Text style={styles.powerupText}>{isSpread ? 'S' : '盾'}</Text>
      </View>
    </AssetImage>
  );
}

function ExplosionSprite({ explosion }) {
  const progress = clamp((Date.now() - explosion.createdAt) / EXPLOSION_DURATION_MS, 0, 1);
  const scaleValue = 0.65 + progress * 0.65;
  const opacity = 1 - progress;

  return (
    <View style={[styles.explosionFrame, { opacity, transform: [{ scale: scaleValue }] }]}>
      <AssetImage source={SPACE_ASSET_SLOTS.enemyExplosion} style={styles.assetFill}>
        <View style={styles.explosionFallback}>
          <View style={styles.explosionCore} />
          <View style={[styles.explosionRing, explosion.kind === 'shield' && styles.shieldExplosionRing]} />
        </View>
      </AssetImage>
    </View>
  );
}

export default function SpaceShooterGame() {
  const [arena, setArena] = useState({
    width,
    height: Math.max(360, height - 150),
  });
  const [playerX, setPlayerX] = useState(width / 2 - PLAYER_WIDTH / 2);
  const [bullets, setBullets] = useState([]);
  const [enemies, setEnemies] = useState([]);
  const [powerups, setPowerups] = useState([]);
  const [explosions, setExplosions] = useState([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [powerTimers, setPowerTimers] = useState(ZERO_POWER_TIMERS);
  const [showHelp, setShowHelp] = useState(false);
  const [spaceDrift, setSpaceDrift] = useState(0);

  const arenaRef = useRef(arena);
  arenaRef.current = arena;
  const playerXRef = useRef(playerX);
  playerXRef.current = playerX;
  const bulletsRef = useRef(bullets);
  bulletsRef.current = bullets;
  const enemiesRef = useRef(enemies);
  enemiesRef.current = enemies;
  const powerupsRef = useRef(powerups);
  powerupsRef.current = powerups;
  const explosionsRef = useRef(explosions);
  explosionsRef.current = explosions;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const livesRef = useRef(lives);
  livesRef.current = lives;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;
  const powerTimerRef = useRef(powerTimers);
  powerTimerRef.current = powerTimers;

  const gameLoopRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const nextFireAtRef = useRef(0);
  const nextSpawnAtRef = useRef(0);
  const powerEndsRef = useRef({ spread: 0, shield: 0 });
  const driftRef = useRef(0);
  const driftPublishRef = useRef(0);

  const overlayOpacity = useSharedValue(0);
  const playerShake = useSharedValue(0);
  const scoreScale = useSharedValue(1);

  const explosionSoundRef = useRef(null);
  const powerupSoundRef = useRef(null);
  const hitSoundRef = useRef(null);

  useEffect(() => {
    (async () => {
      try { const { sound } = await Audio.Sound.createAsync(SOUND_EXPLOSION, { volume: 0.45 }); explosionSoundRef.current = sound; } catch {}
      try { const { sound } = await Audio.Sound.createAsync(SOUND_POWERUP, { volume: 0.5 }); powerupSoundRef.current = sound; } catch {}
      try { const { sound } = await Audio.Sound.createAsync(SOUND_HIT, { volume: 0.5 }); hitSoundRef.current = sound; } catch {}
    })();
    return () => {
      if (explosionSoundRef.current) explosionSoundRef.current.unloadAsync();
      if (powerupSoundRef.current) powerupSoundRef.current.unloadAsync();
      if (hitSoundRef.current) hitSoundRef.current.unloadAsync();
    };
  }, []);

  const playExplosion = useCallback(() => {
    if (explosionSoundRef.current) { try { explosionSoundRef.current.replayAsync(); } catch {} }
  }, []);
  const playPowerup = useCallback(() => {
    if (powerupSoundRef.current) { try { powerupSoundRef.current.replayAsync(); } catch {} }
  }, []);
  const playHit = useCallback(() => {
    if (hitSoundRef.current) { try { hitSoundRef.current.replayAsync(); } catch {} }
  }, []);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const stopTimers = useCallback(() => {
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
  }, []);

  const addExplosion = useCallback((x, y, kind = 'enemy') => {
    const now = Date.now();
    setExplosions((prev) => [
      ...prev,
      {
        id: makeId('explosion'),
        x,
        y,
        kind,
        createdAt: now,
        expiresAt: now + EXPLOSION_DURATION_MS,
      },
    ]);
  }, []);

  const updatePowerClock = useCallback((now) => {
    const nextTimers = {
      spread: Math.max(0, Math.ceil((powerEndsRef.current.spread - now) / 1000)),
      shield: Math.max(0, Math.ceil((powerEndsRef.current.shield - now) / 1000)),
    };

    if (
      nextTimers.spread !== powerTimerRef.current.spread ||
      nextTimers.shield !== powerTimerRef.current.shield
    ) {
      powerTimerRef.current = nextTimers;
      setPowerTimers(nextTimers);
    }
  }, []);

  const activatePower = useCallback((type) => {
    const now = Date.now();
    powerEndsRef.current = {
      ...powerEndsRef.current,
      [type]: now + POWER_DURATION_MS,
    };
    const nextTimers = {
      spread: Math.max(0, Math.ceil((powerEndsRef.current.spread - now) / 1000)),
      shield: Math.max(0, Math.ceil((powerEndsRef.current.shield - now) / 1000)),
    };
    powerTimerRef.current = nextTimers;
    setPowerTimers(nextTimers);
  }, []);

  const endGame = useCallback(() => {
    gameOverRef.current = true;
    gameStartedRef.current = false;
    setGameOver(true);
    setGameStarted(false);
    stopTimers();
    playExplosion();
    if (scoreRef.current > bestScoreRef.current) {
      bestScoreRef.current = scoreRef.current;
      setBestScore(scoreRef.current);
    }
  }, [stopTimers, playExplosion]);

  const loseLife = useCallback(() => {
    const nextLives = Math.max(0, livesRef.current - 1);
    livesRef.current = nextLives;
    setLives(nextLives);
    playerShake.value = withSpring(10, { damping: 5 }, () => {
      playerShake.value = withSpring(0);
    });
    playHit();

    if (nextLives <= 0) {
      endGame();
    }
  }, [endGame, playerShake, playHit]);

  const createPlayerBullets = useCallback(() => {
    const arenaHeight = arenaRef.current.height;
    const playerCenterX = playerXRef.current + PLAYER_WIDTH / 2;
    const startY = getPlayerTop(arenaHeight) - BULLET_H;
    const spreadActive = powerEndsRef.current.spread > Date.now();
    const nextBullets = [
      {
        id: makeId('bullet'),
        x: playerCenterX - BULLET_W / 2,
        y: startY,
        vx: 0,
        vy: -BULLET_SPEED,
      },
    ];

    if (spreadActive) {
      nextBullets.push(
        {
          id: makeId('bullet'),
          x: playerCenterX - BULLET_W / 2,
          y: startY + 4,
          vx: -SPREAD_BULLET_X_SPEED,
          vy: -BULLET_SPEED * 0.95,
        },
        {
          id: makeId('bullet'),
          x: playerCenterX - BULLET_W / 2,
          y: startY + 4,
          vx: SPREAD_BULLET_X_SPEED,
          vy: -BULLET_SPEED * 0.95,
        },
      );
    }

    return nextBullets;
  }, []);

  const createEnemyDrop = useCallback(() => {
    const arenaWidth = arenaRef.current.width;
    const roll = Math.random();
    const enemyType = roll > 0.78 ? 'red' : roll > 0.58 ? 'fast' : 'basic';
    const config = ENEMY_CONFIG[enemyType];

    const enemy = {
      id: makeId('enemy'),
      x: Math.random() * Math.max(0, arenaWidth - ENEMY_SIZE),
      y: -ENEMY_SIZE,
      enemyType,
      hp: config.hp,
      maxHp: config.hp,
      speed: config.speed,
    };

    let powerup = null;

    if (Math.random() < POWERUP_SPAWN_CHANCE) {
      const type = Math.random() > 0.5 ? 'spread' : 'shield';
      powerup = {
        id: makeId('powerup'),
        x: Math.random() * Math.max(0, arenaWidth - POWERUP_SIZE),
        y: -POWERUP_SIZE,
        type,
      };
    }

    return { enemy, powerup };
  }, []);

  const gameLoopFn = useCallback((frameTime = 0) => {
    if (gameOverRef.current || !gameStartedRef.current) return;

    const now = Date.now();
    const lastFrameTime = lastFrameTimeRef.current || frameTime;
    const dt = clamp((frameTime - lastFrameTime) / 1000, 0.001, 0.034);
    const currentArena = arenaRef.current;
    lastFrameTimeRef.current = frameTime;

    updatePowerClock(now);

    driftRef.current = (driftRef.current + dt * 34) % Math.max(1, currentArena.height);
    if (frameTime - driftPublishRef.current > 80) {
      driftPublishRef.current = frameTime;
      setSpaceDrift(driftRef.current);
    }

    const playerRect = {
      x: playerXRef.current + PLAYER_WIDTH * 0.16,
      y: getPlayerTop(currentArena.height) + PLAYER_HEIGHT * 0.08,
      width: PLAYER_WIDTH * 0.68,
      height: PLAYER_HEIGHT * 0.82,
    };

    let nextBullets = bulletsRef.current
      .map((bullet) => ({
        ...bullet,
        x: bullet.x + bullet.vx * dt,
        y: bullet.y + bullet.vy * dt,
      }))
      .filter(
        (bullet) =>
          bullet.y > -BULLET_H &&
          bullet.x > -BULLET_W * 3 &&
          bullet.x < currentArena.width + BULLET_W * 3,
      );

    let nextEnemies = enemiesRef.current
      .map((enemy) => ({
        ...enemy,
        y: enemy.y + enemy.speed * dt,
      }))
      .filter((enemy) => enemy.y < currentArena.height + ENEMY_SIZE);

    let nextPowerups = powerupsRef.current
      .map((powerup) => ({
        ...powerup,
        y: powerup.y + POWERUP_SPEED * dt,
      }))
      .filter((powerup) => powerup.y < currentArena.height + POWERUP_SIZE);

    if (now >= nextFireAtRef.current) {
      nextBullets = [...nextBullets, ...createPlayerBullets()];
      nextFireAtRef.current = now + FIRE_INTERVAL;
    }

    if (now >= nextSpawnAtRef.current) {
      const { enemy, powerup } = createEnemyDrop();
      nextEnemies = [...nextEnemies, enemy];
      if (powerup) nextPowerups = [...nextPowerups, powerup];
      nextSpawnAtRef.current = now + ENEMY_SPAWN_INTERVAL;
    }

    const keptBullets = [];
    const destroyedEnemyIds = new Set();
    const explosionQueue = [];
    let scoreGain = 0;

    for (const bullet of nextBullets) {
      let hitEnemy = null;
      for (const enemy of nextEnemies) {
        if (destroyedEnemyIds.has(enemy.id)) continue;
        const enemyRect = {
          x: enemy.x + ENEMY_SIZE * 0.08,
          y: enemy.y + ENEMY_SIZE * 0.08,
          width: ENEMY_SIZE * 0.84,
          height: ENEMY_SIZE * 0.84,
        };
        const bulletRect = {
          x: bullet.x,
          y: bullet.y,
          width: BULLET_W,
          height: BULLET_H,
        };

        if (rectsOverlap(bulletRect, enemyRect)) {
          hitEnemy = enemy;
          break;
        }
      }

      if (!hitEnemy) {
        keptBullets.push(bullet);
        continue;
      }

      hitEnemy.hp -= 1;
      if (hitEnemy.hp <= 0) {
        destroyedEnemyIds.add(hitEnemy.id);
        scoreGain += ENEMY_CONFIG[hitEnemy.enemyType].score;
        explosionQueue.push({
          x: hitEnemy.x + ENEMY_SIZE / 2,
          y: hitEnemy.y + ENEMY_SIZE / 2,
          kind: 'enemy',
        });
        playExplosion();
      }
    }

    nextBullets = keptBullets;
    nextEnemies = nextEnemies.filter((enemy) => !destroyedEnemyIds.has(enemy.id));

    if (scoreGain > 0) {
      const nextScore = scoreRef.current + scoreGain;
      scoreRef.current = nextScore;
      setScore(nextScore);
      scoreScale.value = withSpring(1.16, { damping: 10 }, () => {
        scoreScale.value = withSpring(1);
      });
    }

    const collectedPowerupIds = new Set();
    for (const powerup of nextPowerups) {
      const powerupRect = {
        x: powerup.x + POWERUP_SIZE * 0.12,
        y: powerup.y + POWERUP_SIZE * 0.12,
        width: POWERUP_SIZE * 0.76,
        height: POWERUP_SIZE * 0.76,
      };

      if (rectsOverlap(powerupRect, playerRect)) {
        collectedPowerupIds.add(powerup.id);
        activatePower(powerup.type);
        playPowerup();
      }
    }
    nextPowerups = nextPowerups.filter((powerup) => !collectedPowerupIds.has(powerup.id));

    const shieldActive = powerEndsRef.current.shield > now;
    const collidedEnemyIds = new Set();
    let tookDamage = false;

    for (const enemy of nextEnemies) {
      const enemyRect = {
        x: enemy.x + ENEMY_SIZE * 0.08,
        y: enemy.y + ENEMY_SIZE * 0.08,
        width: ENEMY_SIZE * 0.84,
        height: ENEMY_SIZE * 0.84,
      };

      if (rectsOverlap(enemyRect, playerRect)) {
        collidedEnemyIds.add(enemy.id);
        explosionQueue.push({
          x: enemy.x + ENEMY_SIZE / 2,
          y: enemy.y + ENEMY_SIZE / 2,
          kind: shieldActive ? 'shield' : 'enemy',
        });
        playExplosion();
        if (!shieldActive) tookDamage = true;
      }
    }

    if (collidedEnemyIds.size > 0) {
      nextEnemies = nextEnemies.filter((enemy) => !collidedEnemyIds.has(enemy.id));
    }

    if (tookDamage) {
      addExplosion(
        playerXRef.current + PLAYER_WIDTH / 2,
        getPlayerTop(currentArena.height) + PLAYER_HEIGHT / 2,
        'enemy',
      );
      loseLife();
    }

    if (explosionQueue.length > 0) {
      const queuedExplosions = explosionQueue.map((explosion) => ({
        ...explosion,
        id: makeId('explosion'),
        createdAt: now,
        expiresAt: now + EXPLOSION_DURATION_MS,
      }));
      setExplosions((prev) => [...prev, ...queuedExplosions].filter((explosion) => explosion.expiresAt > now));
    } else if (explosionsRef.current.length > 0) {
      setExplosions((prev) => prev.filter((explosion) => explosion.expiresAt > now));
    }

    setBullets(nextBullets);
    setEnemies(nextEnemies);
    setPowerups(nextPowerups);

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [
    activatePower,
    addExplosion,
    createEnemyDrop,
    createPlayerBullets,
    loseLife,
    playExplosion,
    playPowerup,
    scoreScale,
    updatePowerClock,
  ]);

  const startGame = useCallback(() => {
    stopTimers();
    gameStartedRef.current = true;
    gameOverRef.current = false;
    scoreRef.current = 0;
    livesRef.current = 3;
    powerEndsRef.current = { spread: 0, shield: 0 };
    powerTimerRef.current = { spread: 0, shield: 0 };
    lastFrameTimeRef.current = 0;
    nextFireAtRef.current = Date.now();
    nextSpawnAtRef.current = Date.now() + 420;

    setGameStarted(true);
    setGameOver(false);
    setScore(0);
    setLives(3);
    setBullets([]);
    setEnemies([]);
    setPowerups([]);
    setExplosions([]);
    const startX = (arenaRef.current.width - PLAYER_WIDTH) / 2;
    playerXRef.current = startX;
    setPowerTimers({ spread: 0, shield: 0 });
    setPlayerX(startX);
    overlayOpacity.value = 0;

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [gameLoopFn, overlayOpacity, stopTimers]);

  const restartGame = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    startGame();
  }, [startGame]);

  const movePlayerTo = useCallback((screenX) => {
    const nextX = clamp(screenX - PLAYER_WIDTH / 2, 0, arenaRef.current.width - PLAYER_WIDTH);
    playerXRef.current = nextX;
    setPlayerX(nextX);
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => gameStartedRef.current && !gameOverRef.current,
      onMoveShouldSetPanResponder: () => gameStartedRef.current && !gameOverRef.current,
      onPanResponderGrant: (_, gesture) => movePlayerTo(gesture.x0),
      onPanResponderMove: (_, gesture) => movePlayerTo(gesture.moveX),
    }),
  ).current;

  const handleArenaLayout = useCallback((event) => {
    const nextArena = {
      width: event.nativeEvent.layout.width,
      height: event.nativeEvent.layout.height,
    };
    arenaRef.current = nextArena;
    setArena((prev) => {
      if (prev.width === nextArena.width && prev.height === nextArena.height) return prev;
      return nextArena;
    });
    setPlayerX((currentX) => clamp(currentX, 0, nextArena.width - PLAYER_WIDTH));
  }, []);

  useEffect(() => stopTimers, [stopTimers]);

  const playerAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: playerShake.value }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const shieldActive = powerTimers.shield > 0;
  const spreadActive = powerTimers.spread > 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Text style={styles.backText}>返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>太空射击</Text>
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.restartBtn} onPress={restartGame}>
            <Text style={styles.restartText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>得分 {score}</Animated.Text>
        <Text style={styles.livesText}>生命 {lives}/3</Text>
        {spreadActive && (
          <View style={[styles.powerBadge, styles.spreadBadge]}>
            <Text style={styles.powerText}>散弹 {powerTimers.spread}s</Text>
          </View>
        )}
        {shieldActive && (
          <View style={[styles.powerBadge, styles.shieldBadge]}>
            <Text style={styles.powerText}>护盾 {powerTimers.shield}s</Text>
          </View>
        )}
      </View>

      <View style={styles.gameArea} onLayout={handleArenaLayout} {...panResponder.panHandlers}>
        <SpaceBackdrop arena={arena} drift={spaceDrift} />

        {bullets.map((bullet) => (
          <View
            key={bullet.id}
            style={[
              styles.bullet,
              {
                left: bullet.x,
                top: bullet.y,
              },
            ]}
          >
            <BulletSprite bullet={bullet} />
          </View>
        ))}

        {enemies.map((enemy) => (
          <View
            key={enemy.id}
            style={[
              styles.enemy,
              {
                left: enemy.x,
                top: enemy.y,
              },
            ]}
          >
            <EnemyFighter enemy={enemy} />
          </View>
        ))}

        {powerups.map((powerup) => (
          <View
            key={powerup.id}
            style={[
              styles.powerup,
              {
                left: powerup.x,
                top: powerup.y,
              },
            ]}
          >
            <PowerupSprite type={powerup.type} />
          </View>
        ))}

        {explosions.map((explosion) => (
          <View
            key={explosion.id}
            style={[
              styles.explosion,
              {
                left: explosion.x - EXPLOSION_SIZE / 2,
                top: explosion.y - EXPLOSION_SIZE / 2,
              },
            ]}
          >
            <ExplosionSprite explosion={explosion} />
          </View>
        ))}

        <Animated.View
          style={[
            styles.player,
            {
              left: playerX,
              top: getPlayerTop(arena.height),
            },
            playerAnimStyle,
          ]}
        >
          <PlayerShip shieldActive={shieldActive} spreadActive={spreadActive} />
        </Animated.View>

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              startGame();
            }}
            activeOpacity={0.72}
          >
            <Text style={styles.startTitle}>太空射击</Text>
            <Text style={styles.startDesc}>拖拽飞船，击毁来袭敌机</Text>
            <Text style={styles.startBtn}>开始</Text>
          </TouchableOpacity>
        )}
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>爆炸确认</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>最终得分 {score}</Text>
            {bestScore > 0 && <Text style={styles.bestText}>最高分 {bestScore}</Text>}
            <TouchableOpacity style={styles.overlayBtn} onPress={restartGame}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={styles.helpScroll}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                拖拽飞船左右移动，自动发射子弹攻击敌机。击毁敌机可得分，红色敌机需要多次射击才能摧毁。收集S道具获得散弹攻击，收集盾牌道具获得临时护盾。被敌机撞到损失一条命，三条命耗尽游戏结束。
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07101f',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
    minHeight: 40,
  },
  backBtn: {
    minWidth: 58,
    paddingVertical: 6,
    paddingRight: 12,
  },
  backText: {
    fontSize: 16,
    color: '#75d7ff',
    fontWeight: '700',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#f4fbff',
  },
  topActions: {
    minWidth: 78,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  helpBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1b3558',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#305b91',
  },
  helpBtnText: {
    color: '#d8f3ff',
    fontSize: 16,
    fontWeight: '900',
  },
  restartBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ff6f61',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '900',
  },
  infoRow: {
    minHeight: 42,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  scoreText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#ffd166',
  },
  livesText: {
    fontSize: 14,
    color: '#e7f6ff',
    fontWeight: '800',
  },
  powerBadge: {
    minHeight: 24,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    justifyContent: 'center',
  },
  spreadBadge: {
    backgroundColor: '#e7a22a',
  },
  shieldBadge: {
    backgroundColor: '#2f8fd3',
  },
  powerText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  gameArea: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#08111f',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#08111f',
  },
  spaceTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#07101f',
  },
  deepBand: {
    position: 'absolute',
    left: '-10%',
    right: '-10%',
    top: '24%',
    height: '22%',
    backgroundColor: 'rgba(20, 72, 112, 0.16)',
    transform: [{ rotate: '-9deg' }],
  },
  horizonGlow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '35%',
    backgroundColor: 'rgba(31, 91, 122, 0.18)',
  },
  star: {
    position: 'absolute',
    backgroundColor: '#f7fbff',
  },
  assetFill: {
    width: '100%',
    height: '100%',
  },
  bullet: {
    position: 'absolute',
    width: BULLET_W,
    height: BULLET_H,
    zIndex: 4,
  },
  bulletFallback: {
    width: BULLET_W,
    height: BULLET_H,
    borderRadius: BULLET_W,
    backgroundColor: '#ffe96a',
    shadowColor: '#ffe96a',
    shadowOpacity: 0.85,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  enemy: {
    position: 'absolute',
    width: ENEMY_SIZE,
    height: ENEMY_SIZE,
    zIndex: 5,
  },
  enemyFrame: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  enemyAsset: {
    transform: [{ rotate: '180deg' }],
  },
  fastEnemyAura: {
    position: 'absolute',
    width: ENEMY_SIZE * 0.86,
    height: ENEMY_SIZE * 0.86,
    borderRadius: ENEMY_SIZE,
    borderWidth: 2,
    borderColor: 'rgba(255, 209, 102, 0.72)',
    backgroundColor: 'rgba(255, 209, 102, 0.08)',
  },
  redEnemyAura: {
    position: 'absolute',
    width: ENEMY_SIZE * 0.96,
    height: ENEMY_SIZE * 0.96,
    borderRadius: ENEMY_SIZE,
    borderWidth: 3,
    borderColor: 'rgba(255, 82, 82, 0.86)',
    backgroundColor: 'rgba(255, 64, 64, 0.12)',
  },
  enemyPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  enemyCockpit: {
    width: ENEMY_SIZE * 0.34,
    height: ENEMY_SIZE * 0.22,
    borderRadius: 9,
    backgroundColor: '#9ee8ff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    marginBottom: -2,
    zIndex: 2,
  },
  enemyWingRow: {
    width: '100%',
    height: ENEMY_SIZE * 0.45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  enemyWing: {
    width: ENEMY_SIZE * 0.28,
    height: ENEMY_SIZE * 0.3,
    borderRadius: 6,
    backgroundColor: '#a9b4c7',
  },
  enemyCore: {
    width: ENEMY_SIZE * 0.42,
    height: ENEMY_SIZE * 0.46,
    borderRadius: 10,
    backgroundColor: '#d84852',
    borderWidth: 2,
    borderColor: '#7f1f2c',
  },
  enemyTail: {
    width: ENEMY_SIZE * 0.5,
    height: ENEMY_SIZE * 0.14,
    borderRadius: 8,
    backgroundColor: '#ffc857',
    marginTop: -3,
  },
  fastEnemy: {
    transform: [{ scaleX: 0.9 }, { scaleY: 1.08 }],
  },
  redEnemy: {
    transform: [{ scale: 1.08 }],
  },
  hpBar: {
    position: 'absolute',
    left: ENEMY_SIZE * 0.14,
    right: ENEMY_SIZE * 0.14,
    bottom: -7,
    height: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  hpFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#45e38b',
  },
  powerup: {
    position: 'absolute',
    width: POWERUP_SIZE,
    height: POWERUP_SIZE,
    zIndex: 6,
  },
  powerupFallback: {
    width: '100%',
    height: '100%',
    borderRadius: POWERUP_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    shadowOpacity: 0.6,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  spreadPowerup: {
    backgroundColor: '#f4b63d',
    borderColor: '#ffe7a3',
    shadowColor: '#f4b63d',
  },
  shieldPowerup: {
    backgroundColor: '#2f8fd3',
    borderColor: '#a8dfff',
    shadowColor: '#2f8fd3',
  },
  powerupText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '900',
  },
  explosion: {
    position: 'absolute',
    width: EXPLOSION_SIZE,
    height: EXPLOSION_SIZE,
    zIndex: 8,
  },
  explosionFrame: {
    width: '100%',
    height: '100%',
  },
  explosionFallback: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  explosionCore: {
    position: 'absolute',
    width: EXPLOSION_SIZE * 0.38,
    height: EXPLOSION_SIZE * 0.38,
    borderRadius: EXPLOSION_SIZE,
    backgroundColor: '#fff1a8',
  },
  explosionRing: {
    width: EXPLOSION_SIZE * 0.76,
    height: EXPLOSION_SIZE * 0.76,
    borderRadius: EXPLOSION_SIZE,
    borderWidth: 8,
    borderColor: '#ff7043',
    backgroundColor: 'rgba(255, 183, 77, 0.22)',
  },
  shieldExplosionRing: {
    borderColor: '#86d9ff',
    backgroundColor: 'rgba(92, 188, 255, 0.2)',
  },
  player: {
    position: 'absolute',
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    zIndex: 10,
    overflow: 'visible',
  },
  playerFrame: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  playerAsset: {
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
  },
  playerSpreadAsset: {
    width: PLAYER_SPREAD_WIDTH,
    height: PLAYER_SPREAD_HEIGHT,
  },
  playerShieldAsset: {
    width: PLAYER_SHIELD_WIDTH,
    height: PLAYER_SHIELD_HEIGHT,
  },
  playerPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerNose: {
    width: PLAYER_WIDTH * 0.32,
    height: PLAYER_HEIGHT * 0.26,
    borderTopLeftRadius: PLAYER_WIDTH,
    borderTopRightRadius: PLAYER_WIDTH,
    backgroundColor: '#f5f7fb',
    borderWidth: 1,
    borderColor: '#8fc7ff',
    marginBottom: -4,
    zIndex: 3,
  },
  playerBody: {
    width: PLAYER_WIDTH * 0.44,
    height: PLAYER_HEIGHT * 0.46,
    borderRadius: 12,
    backgroundColor: '#2f8fd3',
    borderWidth: 2,
    borderColor: '#b8ebff',
    zIndex: 2,
  },
  playerWingRow: {
    position: 'absolute',
    bottom: PLAYER_HEIGHT * 0.14,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT * 0.34,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  playerWingLeft: {
    width: PLAYER_WIDTH * 0.28,
    height: PLAYER_HEIGHT * 0.28,
    borderRadius: 8,
    backgroundColor: '#ec6f66',
    transform: [{ rotate: '-18deg' }],
  },
  playerWingRight: {
    width: PLAYER_WIDTH * 0.28,
    height: PLAYER_HEIGHT * 0.28,
    borderRadius: 8,
    backgroundColor: '#ec6f66',
    transform: [{ rotate: '18deg' }],
  },
  playerEngine: {
    width: PLAYER_WIDTH * 0.2,
    height: PLAYER_HEIGHT * 0.18,
    borderRadius: 8,
    backgroundColor: '#ffc857',
  },
  engineGlow: {
    width: PLAYER_WIDTH * 0.22,
    height: PLAYER_HEIGHT * 0.12,
    borderRadius: 12,
    backgroundColor: '#ffd166',
    marginTop: -2,
  },
  shieldBubble: {
    position: 'absolute',
    width: PLAYER_WIDTH * 1.42,
    height: PLAYER_WIDTH * 1.42,
    borderRadius: PLAYER_WIDTH,
    borderWidth: 2,
    borderColor: 'rgba(137, 220, 255, 0.92)',
    backgroundColor: 'rgba(74, 180, 255, 0.16)',
  },
  startWrap: {
    position: 'absolute',
    top: '25%',
    left: 24,
    right: 24,
    alignItems: 'center',
    gap: 9,
    zIndex: 30,
  },
  startTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#f8fbff',
  },
  startDesc: {
    fontSize: 14,
    color: '#c7d8e8',
    fontWeight: '700',
    textAlign: 'center',
  },
  startBtn: {
    marginTop: 8,
    minWidth: 128,
    textAlign: 'center',
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: '#ff6f61',
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
    paddingHorizontal: 28,
    paddingVertical: 11,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,10,18,0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    padding: 28,
    alignItems: 'center',
    minWidth: 260,
    marginHorizontal: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: {
    fontSize: 13,
    color: '#ff6f61',
    fontWeight: '900',
    marginBottom: 7,
  },
  overlayTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#162033',
    marginBottom: 8,
  },
  overlayScore: {
    fontSize: 18,
    color: '#e14e45',
    fontWeight: '800',
    marginBottom: 8,
  },
  bestText: {
    fontSize: 14,
    color: '#2f8fd3',
    fontWeight: '800',
    marginBottom: 16,
  },
  overlayBtn: {
    backgroundColor: '#2f8fd3',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  overlayBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  overlayBackBtn: {
    paddingVertical: 8,
  },
  overlayBackText: {
    color: '#637083',
    fontSize: 14,
    fontWeight: '700',
  },
  helpOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.56)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 22,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  helpScroll: {
    maxHeight: height * 0.6,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#162033',
    textAlign: 'center',
    marginBottom: 12,
  },
  helpText: {
    fontSize: 15,
    color: '#4d5a68',
    lineHeight: 24,
  },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: '#2f8fd3',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  helpCloseText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
});
