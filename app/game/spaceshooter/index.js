import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  PanResponder,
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
const BTN = width >= 768 ? 72 : 56;
const PLAYER_WIDTH = Math.floor(40 * scale);
const PLAYER_HEIGHT = Math.floor(50 * scale);
const BULLET_W = 4;
const BULLET_H = 12;
const ENEMY_SIZE = Math.floor(35 * scale);
const FIRE_INTERVAL = 300;
const ENEMY_SPAWN_INTERVAL = 800;
const POWERUP_SPAWN_CHANCE = 0.1;

export default function SpaceShooterGame() {
  const [playerX, setPlayerX] = useState(width / 2 - PLAYER_WIDTH / 2);
  const [bullets, setBullets] = useState([]);
  const [enemies, setEnemies] = useState([]);
  const [powerups, setPowerups] = useState([]);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [powerMode, setPowerMode] = useState(null); // 'spread' | 'shield'
  const [powerTimer, setPowerTimer] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const playerXRef = useRef(playerX);
  playerXRef.current = playerX;
  const bulletsRef = useRef(bullets);
  bulletsRef.current = bullets;
  const enemiesRef = useRef(enemies);
  enemiesRef.current = enemies;
  const powerupsRef = useRef(powerups);
  powerupsRef.current = powerups;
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
  const powerModeRef = useRef(powerMode);
  powerModeRef.current = powerMode;
  const powerTimerRef = useRef(powerTimer);
  powerTimerRef.current = powerTimer;

  const gameLoopRef = useRef(null);
  const fireTimerRef = useRef(null);
  const spawnTimerRef = useRef(null);
  const overlayOpacity = useSharedValue(0);
  const playerShake = useSharedValue(0);
  const scoreScale = useSharedValue(1);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver]);

  const fireBullet = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const px = playerXRef.current + PLAYER_WIDTH / 2;
    const py = height - 110;

    const newBullets = [{ id: Date.now() + Math.random(), x: px, y: py }];

    if (powerModeRef.current === 'spread') {
      newBullets.push(
        { id: Date.now() + Math.random() + 1, x: px - 15, y: py },
        { id: Date.now() + Math.random() + 2, x: px + 15, y: py },
      );
    }

    setBullets(p => [...p, ...newBullets]);
  }, []);

  const spawnEnemy = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const type = Math.random();
    let enemyType = 'basic';
    let hp = 1;
    if (type > 0.8) {
      enemyType = 'tank';
      hp = 3;
    } else if (type > 0.6) {
      enemyType = 'fast';
    }

    setEnemies(p => [
      ...p,
      {
        id: Date.now() + Math.random(),
        x: Math.random() * (width - ENEMY_SIZE),
        y: -ENEMY_SIZE,
        hp,
        enemyType,
        speed: enemyType === 'fast' ? 5 : 3,
      },
    ]);

    // Maybe spawn powerup
    if (Math.random() < POWERUP_SPAWN_CHANCE) {
      const pType = Math.random() > 0.5 ? 'spread' : 'shield';
      setPowerups(p => [
        ...p,
        {
          id: Date.now() + Math.random() + 100,
          x: Math.random() * (width - 30),
          y: -30,
          type: pType,
        },
      ]);
    }
  }, []);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setBullets([]);
    setEnemies([]);
    setPowerups([]);
    setScore(0);
    setLives(3);
    setGameOver(false);
    setPowerMode(null);
    setPowerTimer(0);
    overlayOpacity.value = 0;

    fireTimerRef.current = setInterval(fireBullet, FIRE_INTERVAL);
    spawnTimerRef.current = setInterval(spawnEnemy, ENEMY_SPAWN_INTERVAL);
    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, [fireBullet, spawnEnemy]);

  const gameLoopFn = useCallback(() => {
    if (gameOverRef.current) return;

    // Move bullets
    setBullets(p => {
      const updated = [];
      for (const b of p) {
        const newY = b.y - 8;
        if (newY < -BULLET_H) continue;
        updated.push({ ...b, y: newY });
      }
      return updated;
    });

    // Move enemies
    setEnemies(p => {
      const updated = [];
      for (const e of p) {
        const newY = e.y + e.speed;
        if (newY > height) {
          loseLife();
          continue;
        }
        updated.push({ ...e, y: newY });
      }
      return updated;
    });

    // Move powerups
    setPowerups(p => {
      const updated = [];
      for (const pu of p) {
        const newY = pu.y + 2;
        if (newY > height + 30) continue;
        updated.push({ ...pu, y: newY });
      }
      return updated;
    });

    // Collision detection: bullets vs enemies
    const curBullets = bulletsRef.current;
    const curEnemies = enemiesRef.current;
    let bulletHits = new Set();
    let enemyHits = new Map();

    for (const b of curBullets) {
      for (const e of curEnemies) {
        const dx = b.x - (e.x + ENEMY_SIZE / 2);
        const dy = b.y - (e.y + ENEMY_SIZE / 2);
        if (Math.abs(dx) < ENEMY_SIZE / 2 + 4 && Math.abs(dy) < ENEMY_SIZE / 2 + 8) {
          bulletHits.add(b.id);
          const currentHp = enemyHits.get(e.id) || e.hp;
          enemyHits.set(e.id, currentHp - 1);
        }
      }
    }

    if (bulletHits.size > 0 || enemyHits.size > 0) {
      setBullets(p => p.filter(b => !bulletHits.has(b.id)));
      setEnemies(p => {
        const updated = [];
        for (const e of p) {
          const newHp = enemyHits.get(e.id);
          if (newHp === undefined) {
            updated.push(e);
          } else if (newHp <= 0) {
            const newScore = scoreRef.current + (e.enemyType === 'tank' ? 30 : 10);
            setScore(newScore);
            scoreScale.value = withSpring(1.2, { damping: 10 }, () => {
              scoreScale.value = withSpring(1);
            });
          } else {
            updated.push({ ...e, hp: newHp });
          }
        }
        return updated;
      });
    }

    // Player collision with enemies
    const curPlayerX = playerXRef.current;
    const playerCenterX = curPlayerX + PLAYER_WIDTH / 2;
    const playerY = height - 110;

    for (const e of curEnemies) {
      const dx = playerCenterX - (e.x + ENEMY_SIZE / 2);
      const dy = playerY - (e.y + ENEMY_SIZE / 2);
      if (Math.abs(dx) < (PLAYER_WIDTH + ENEMY_SIZE) / 2 - 5 &&
          Math.abs(dy) < (PLAYER_HEIGHT + ENEMY_SIZE) / 2 - 5) {
        if (powerModeRef.current === 'shield') {
          setPowerMode(null);
        } else {
          loseLife();
          // Remove enemy
          setEnemies(p => p.filter(en => en.id !== e.id));
          break;
        }
      }
    }

    // Player collects powerups
    const curPowerups = powerupsRef.current;
    for (const pu of curPowerups) {
      const dx = playerCenterX - (pu.x + 15);
      const dy = playerY - (pu.y + 15);
      if (Math.abs(dx) < 25 && Math.abs(dy) < 25) {
        setPowerups(p => p.filter(pp => pp.id !== pu.id));
        setPowerMode(pu.type);
        setPowerTimer(8);
        setTimeout(() => {
          if (powerModeRef.current === pu.type) {
            setPowerMode(null);
          }
        }, 8000);
        break;
      }
    }

    gameLoopRef.current = requestAnimationFrame(gameLoopFn);
  }, []);

  const loseLife = useCallback(() => {
    const newLives = livesRef.current - 1;
    setLives(newLives);
    playerShake.value = withSpring(10, { damping: 5 }, () => {
      playerShake.value = withSpring(0);
    });
    if (newLives <= 0) {
      endGame();
    }
  }, []);

  const endGame = useCallback(() => {
    setGameOver(true);
    gameStartedRef.current = false;
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (fireTimerRef.current) clearInterval(fireTimerRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !gameOverRef.current,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        const newX = Math.max(0, Math.min(width - PLAYER_WIDTH, g.moveX - PLAYER_WIDTH / 2));
        setPlayerX(newX);
      },
    }),
  ).current;

  const restartGame = useCallback(() => {
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (fireTimerRef.current) clearInterval(fireTimerRef.current);
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      if (fireTimerRef.current) clearInterval(fireTimerRef.current);
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    };
  }, []);

  const playerAnimStyle = useAnimatedStyle(() => ({
    left: playerX,
    transform: [{ translateX: playerShake.value }],
  }));

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>太空射击</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Animated.Text style={[styles.scoreText, scoreAnimStyle]}>
          得分：{score}
        </Animated.Text>
        <Text style={styles.livesText}>
          {'❤️'.repeat(Math.max(0, lives))}
        </Text>
        {powerMode && (
          <View style={[styles.powerBadge, powerMode === 'spread' && styles.spreadBadge, powerMode === 'shield' && styles.shieldBadge]}>
            <Text style={styles.powerText}>
              {powerMode === 'spread' ? '散弹' : '护盾'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* Stars background */}
        {Array.from({ length: 30 }, (_, i) => (
          <View
            key={`star-${i}`}
            style={[
              styles.star,
              {
                left: (i * 67 + 17) % width,
                top: ((i * 113 + score) % height),
                opacity: 0.3 + (i % 3) * 0.2,
              },
            ]}
          />
        ))}

        {/* Bullets */}
        {bullets.map(b => (
          <View
            key={b.id}
            style={[
              styles.bullet,
              { left: b.x - BULLET_W / 2, top: b.y },
            ]}
          />
        ))}

        {/* Enemies */}
        {enemies.map(e => (
          <View
            key={e.id}
            style={[
              styles.enemy,
              {
                left: e.x,
                top: e.y,
                backgroundColor:
                  e.enemyType === 'tank' ? '#c0392b' : e.enemyType === 'fast' ? '#e67e22' : '#e74c3c',
                borderColor:
                  e.enemyType === 'tank' ? '#922b21' : e.enemyType === 'fast' ? '#d35400' : '#c0392b',
              },
            ]}
          >
            <Text style={styles.enemyFace}>
              {e.enemyType === 'tank' ? '👾' : '👽'}
            </Text>
            {e.hp > 1 && (
              <View style={styles.hpBar}>
                <View style={[styles.hpFill, { width: `${(e.hp / 3) * 100}%` }]} />
              </View>
            )}
          </View>
        ))}

        {/* Powerups */}
        {powerups.map(pu => (
          <View
            key={pu.id}
            style={[
              styles.powerup,
              {
                left: pu.x,
                top: pu.y,
                backgroundColor: pu.type === 'spread' ? '#f1c40f' : '#3498db',
                borderColor: pu.type === 'spread' ? '#f39c12' : '#2980b9',
              },
            ]}
          >
            <Text style={styles.powerupText}>
              {pu.type === 'spread' ? 'S' : '🛡'}
            </Text>
          </View>
        ))}

        {/* Player */}
        <Animated.View style={[styles.player, playerAnimStyle]}>
          <Text style={styles.playerEmoji}>🚀</Text>
        </Animated.View>

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}
            activeOpacity={0.7}
          >
            <Text style={styles.startTitle}>🚀 太空射击</Text>
            <Text style={styles.startDesc}>拖动飞船，自动射击敌机！</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </TouchableOpacity>
        )}
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>最终得分：{score}</Text>
            {bestScore > 0 && (
              <Text style={styles.bestText}>最高分：{bestScore}</Text>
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
              <Text style={s.helpText}>拖拽飞船左右移动，自动发射子弹攻击敌机。击毁敌机可得分，红色敌机需要多次射击才能摧毁。收集S道具获得散弹攻击，收集盾牌道具获得临时护盾。被敌机撞到损失一条命，三条命耗尽游戏结束。</Text>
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
    gap: 12,
    paddingVertical: 6,
  },
  scoreText: { fontSize: 18, fontWeight: 'bold', color: '#ff4578' },
  livesText: { fontSize: 16 },
  powerBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  spreadBadge: { backgroundColor: '#f39c12' },
  shieldBadge: { backgroundColor: '#3498db' },
  powerText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  gameArea: {
    flex: 1,
    backgroundColor: '#0a0a1a',
  },
  star: {
    position: 'absolute',
    width: 2,
    height: 2,
    backgroundColor: '#fff',
    borderRadius: 1,
  },
  bullet: {
    position: 'absolute',
    width: BULLET_W,
    height: BULLET_H,
    backgroundColor: '#f1c40f',
    borderRadius: 2,
    zIndex: 3,
  },
  enemy: {
    position: 'absolute',
    width: ENEMY_SIZE,
    height: ENEMY_SIZE,
    borderRadius: ENEMY_SIZE / 2,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  enemyFace: { fontSize: 20 },
  hpBar: {
    position: 'absolute',
    bottom: -6,
    width: ENEMY_SIZE - 10,
    height: 3,
    backgroundColor: '#555',
    borderRadius: 2,
  },
  hpFill: {
    height: '100%',
    backgroundColor: '#2ecc71',
    borderRadius: 2,
  },
  powerup: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 4,
  },
  powerupText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
  },
  player: {
    position: 'absolute',
    bottom: 40,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  playerEmoji: { fontSize: 36 },
  startWrap: {
    position: 'absolute',
    top: '25%',
    alignSelf: 'center',
    alignItems: 'center',
    gap: 8,
  },
  startTitle: { fontSize: 28, fontWeight: 'bold', color: '#ecf0f1' },
  startDesc: { fontSize: 14, color: '#bdc3c7' },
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
