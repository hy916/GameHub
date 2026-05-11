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
const GAME_DURATION = 60;
const FRUIT_INTERVAL = 600;
const BOMB_CHANCE = 0.15;

const FRUITS = [
  { emoji: '🍎', name: 'apple', points: 1 },
  { emoji: '🍊', name: 'orange', points: 1 },
  { emoji: '🍋', name: 'lemon', points: 1 },
  { emoji: '🍉', name: 'watermelon', points: 3 },
  { emoji: '🍇', name: 'grape', points: 2 },
  { emoji: '🍓', name: 'strawberry', points: 2 },
  { emoji: '🥝', name: 'kiwi', points: 2 },
  { emoji: '🍑', name: 'peach', points: 1 },
];

const BOMB_EMOJI = '💣';

export default function FruitNinjaGame() {
  const [objects, setObjects] = useState([]);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const gameStartedRef = useRef(gameStarted);
  gameStartedRef.current = gameStarted;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const comboRef = useRef(combo);
  comboRef.current = combo;
  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const spawnTimerRef = useRef(null);
  const gameLoopRef = useRef(null);
  const timerRef = useRef(null);
  const comboTimeoutRef = useRef(null);
  const slashTrail = useRef([]);

  const overlayOpacity = useSharedValue(0);
  const scoreScale = useSharedValue(1);
  const comboScale = useSharedValue(0);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver]);

  const spawnObject = useCallback(() => {
    if (gameOverRef.current || !gameStartedRef.current) return;
    const isBomb = Math.random() < BOMB_CHANCE;
    const id = Date.now() + Math.random();
    const fromLeft = Math.random() > 0.5;
    const startX = fromLeft ? -40 : width + 40;
    const vx = (Math.random() * 2 + 1) * (fromLeft ? 1 : -1);
    const vy = -(Math.random() * 8 + 8);
    const fruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];

    setObjects(p => [
      ...p,
      {
        id,
        x: startX,
        y: height * 0.85,
        vx,
        vy,
        gravity: 0.25,
        rotation: Math.random() * 360,
        rotSpeed: (Math.random() - 0.5) * 10,
        isBomb,
        emoji: isBomb ? BOMB_EMOJI : fruit.emoji,
        points: isBomb ? 0 : fruit.points,
        sliced: false,
      },
    ]);
  }, []);

  const startGame = useCallback(() => {
    setGameStarted(true);
    setScore(0);
    setCombo(0);
    setObjects([]);
    setTimeLeft(GAME_DURATION);

    timerRef.current = setInterval(() => {
      const t = timeLeftRef.current - 1;
      setTimeLeft(t);
      if (t <= 0) {
        endGame();
      }
    }, 1000);

    spawnObject();
    spawnTimerRef.current = setInterval(spawnObject, FRUIT_INTERVAL);

    gameLoopRef.current = requestAnimationFrame(physicsLoop);
  }, [spawnObject]);

  const endGame = useCallback(() => {
    setGameOver(true);
    gameStartedRef.current = false;
    if (spawnTimerRef.current) {
      clearInterval(spawnTimerRef.current);
      spawnTimerRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
      gameLoopRef.current = null;
    }
    if (scoreRef.current > bestScoreRef.current) {
      setBestScore(scoreRef.current);
    }
  }, []);

  const physicsLoop = useCallback(() => {
    if (gameOverRef.current) return;

    setObjects(p => {
      const updated = [];
      for (const obj of p) {
        if (obj.sliced) continue;
        const newVy = obj.vy + obj.gravity;
        const newY = obj.y + newVy;
        const newX = obj.x + obj.vx;

        // Remove if fallen off screen
        if (newY > height + 100 || newX < -100 || newX > width + 100) {
          continue;
        }

        updated.push({
          ...obj,
          x: newX,
          y: newY,
          vy: newVy,
          rotation: obj.rotation + obj.rotSpeed,
        });
      }
      // Keep sliced objects for animation, but remove after a bit
      for (const obj of p) {
        if (obj.sliced && Date.now() - obj.slicedAt > 500) {
          continue;
        }
        if (obj.sliced) {
          updated.push(obj);
        }
      }
      return updated;
    });

    gameLoopRef.current = requestAnimationFrame(physicsLoop);
  }, []);

  const handleSwipe = useCallback(
    (x, y) => {
      if (!gameStartedRef.current || gameOverRef.current) return;

      let hitAny = false;
      setObjects(p => {
        const updated = p.map(obj => {
          if (obj.sliced) return obj;
          const dx = x - obj.x;
          const dy = y - obj.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 45) {
            hitAny = true;
            if (obj.isBomb) {
              endGame();
            }
            return { ...obj, sliced: true, slicedAt: Date.now() };
          }
          return obj;
        });
        return updated;
      });

      if (hitAny) {
        const newCombo = comboRef.current + 1;
        setCombo(newCombo);
        comboScale.value = withSpring(1.2, { damping: 10 }, () => {
          comboScale.value = withTiming(0);
        });
        setScore(s => s + Math.max(1, newCombo));

        if (comboTimeoutRef.current) clearTimeout(comboTimeoutRef.current);
        comboTimeoutRef.current = setTimeout(() => {
          setCombo(0);
        }, 1000);

        scoreScale.value = withSpring(1.3, { damping: 10 }, () => {
          scoreScale.value = withSpring(1);
        });
      }
    },
    [endGame],
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !gameOverRef.current,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderMove: (e) => {
        handleSwipe(e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
    }),
  ).current;

  const restartGame = useCallback(() => {
    if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    if (comboTimeoutRef.current) clearTimeout(comboTimeoutRef.current);
    setGameOver(false);
    overlayOpacity.value = 0;
    startGame();
  }, [startGame]);

  useEffect(() => {
    return () => {
      if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
      if (comboTimeoutRef.current) clearTimeout(comboTimeoutRef.current);
    };
  }, []);

  const scoreAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scoreScale.value }],
  }));

  const comboAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: comboScale.value }],
    opacity: comboScale.value,
  }));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>切水果</Text>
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
        {combo > 1 && (
          <Animated.Text style={[styles.comboText, comboAnimStyle]}>
            {combo}连击！
          </Animated.Text>
        )}
        <View style={styles.timerWrap}>
          <Text style={styles.timerText}>
            {Math.ceil(timeLeft)}s
          </Text>
        </View>
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {objects.map(obj => (
          <View
            key={obj.id}
            style={[
              styles.obj,
              {
                left: obj.x - 22,
                top: obj.y - 22,
                transform: [{ rotate: `${obj.rotation}deg` }],
                opacity: obj.sliced ? 0.5 : 1,
              },
            ]}
          >
            <Text style={[styles.objEmoji, obj.sliced && styles.slicedEmoji]}>
              {obj.isBomb ? BOMB_EMOJI : obj.sliced ? '💥' : obj.emoji}
            </Text>
          </View>
        ))}

        {!gameStarted && (
          <TouchableOpacity
            style={styles.startWrap}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); startGame(); }}
            activeOpacity={0.7}
          >
            <Text style={styles.startTitle}>🔪 切水果</Text>
            <Text style={styles.startDesc}>滑动屏幕切水果，避开炸弹！</Text>
            <Text style={styles.startBtn}>点击开始</Text>
          </TouchableOpacity>
        )}
      </View>

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>时间到！</Text>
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
              <Text style={s.helpText}>在屏幕上滑动切割飞起的水果得分。连续切割触发连击加成，连击越高得分越多。避开炸弹，切到炸弹游戏立即结束。每局游戏60秒，争取得分最高！</Text>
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
  comboText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#ff9f43',
  },
  timerWrap: {
    backgroundColor: '#333',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 3,
  },
  timerText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  gameArea: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  obj: {
    position: 'absolute',
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  objEmoji: { fontSize: 36 },
  slicedEmoji: { fontSize: 28 },
  startWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  startTitle: { fontSize: 32, fontWeight: 'bold', color: '#fff' },
  startDesc: { fontSize: 16, color: '#aaa' },
  startBtn: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    backgroundColor: '#e74c3c',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    overflow: 'hidden',
    marginTop: 10,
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
