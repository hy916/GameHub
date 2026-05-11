import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const BTN = width >= 768 ? 72 : 56;
const CONTAINER_W = width - 32;
const CONTAINER_H = height * 0.55;
const CONTAINER_TOP = 80;
const DEAD_LINE_Y = 100;

const FRUIT_TYPES = [
  { name: '🫐', size: 20, score: 1 },   // blueberry
  { name: '🍒', size: 26, score: 2 },   // cherry
  { name: '🍇', size: 32, score: 4 },   // grape
  { name: '🍊', size: 38, score: 8 },   // tangerine
  { name: '🍎', size: 44, score: 16 },  // apple
  { name: '🍐', size: 50, score: 32 },  // pear
  { name: '🍑', size: 56, score: 64 },  // peach
  { name: '🍍', size: 62, score: 128 }, // pineapple
  { name: '🍈', size: 68, score: 256 }, // melon
  { name: '🍉', size: 76, score: 512 }, // watermelon
];
const MAX_LEVEL = FRUIT_TYPES.length - 1;

const SOUND_POP = require('../../../assets/audio/pop.mp3');

function Overlay({ score, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>🍉</Text>
        <Text style={styles.overlayTitle}>游戏结束</Text>
        <Text style={styles.overlayScore}>最终得分：{score}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onRestart(); }}>
          <Text style={styles.overlayBtnText}>再来一局</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onBack(); }}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Fruit({ fruit, onPress, isCurrent }) {
  const y = useSharedValue(fruit.y);

  useEffect(() => {
    y.value = fruit.y;
  }, [fruit.y]);

  const animStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: fruit.x - fruit.size / 2,
    top: y.value - fruit.size / 2,
    width: fruit.size,
    height: fruit.size,
    borderRadius: fruit.size / 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  }));

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={1}>
      <Animated.View style={animStyle}>
        <Text style={{ fontSize: fruit.size * 0.65 }}>
          {FRUIT_TYPES[fruit.level].name}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function WatermelonGame() {
  const [fruits, setFruits] = useState([]);
  const [currentFruit, setCurrentFruit] = useState(null);
  const [nextLevel, setNextLevel] = useState(() => Math.floor(Math.random() * 4));
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);
  const fruitsRef = useRef([]);
  fruitsRef.current = fruits;
  const gravityTimer = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 });
        soundRef.current = sound;
      } catch {}
    })();
    return () => {
      if (soundRef.current) soundRef.current.unloadAsync();
      if (gravityTimer.current) clearInterval(gravityTimer.current);
    };
  }, []);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try { await soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const randomLevel = useCallback(() => Math.floor(Math.random() * 4), []);

  const checkCollision = useCallback((f1, f2) => {
    const dx = f1.x - f2.x;
    const dy = f1.y - f2.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist < (f1.size + f2.size) / 2 - 2;
  }, []);

  const applyGravity = useCallback((allFruits) => {
    let changed = false;
    const newFruits = allFruits.map(f => ({ ...f }));

    for (let i = 0; i < newFruits.length; i++) {
      const f = newFruits[i];
      // Apply gravity
      const newY = f.y + 3;
      let canFall = true;

      // Bottom boundary
      if (newY + f.size / 2 > CONTAINER_TOP + CONTAINER_H) {
        canFall = false;
        f.y = CONTAINER_TOP + CONTAINER_H - f.size / 2;
      }

      // Check collision with other fruits
      if (canFall) {
        for (let j = 0; j < newFruits.length; j++) {
          if (i === j) continue;
          if (checkCollision({ ...f, y: newY }, newFruits[j])) {
            canFall = false;
            break;
          }
        }
      }

      if (canFall) {
        f.y = newY;
        changed = true;
      }
    }

    return { fruits: newFruits, changed };
  }, [checkCollision]);

  const checkMerges = useCallback((allFruits) => {
    const merged = new Set();
    let newFruits = allFruits.map(f => ({ ...f }));
    let mergeScore = 0;

    for (let i = 0; i < newFruits.length; i++) {
      if (merged.has(i)) continue;
      for (let j = i + 1; j < newFruits.length; j++) {
        if (merged.has(j)) continue;
        const f1 = newFruits[i];
        const f2 = newFruits[j];
        if (f1.level === f2.level && f1.level < MAX_LEVEL && checkCollision(f1, f2)) {
          merged.add(i);
          merged.add(j);
          const newLevel = f1.level + 1;
          const newX = (f1.x + f2.x) / 2;
          const newY = Math.min(f1.y, f2.y);
          const size = FRUIT_TYPES[newLevel].size;
          newFruits.push({
            id: Date.now() + Math.random(),
            level: newLevel,
            x: Math.max(size / 2, Math.min(CONTAINER_W - size / 2, newX)),
            y: Math.max(DEAD_LINE_Y + size / 2, newY),
            size,
          });
          mergeScore += FRUIT_TYPES[newLevel].score;
          playSound();
        }
      }
    }

    if (merged.size > 0) {
      newFruits = newFruits.filter((_, i) => !merged.has(i));
    }

    return { fruits: newFruits, mergeScore };
  }, [checkCollision, playSound]);

  const physicsStep = useCallback(() => {
    let fs = [...fruitsRef.current];
    let changed = true;
    let iterations = 0;

    while (changed && iterations < 50) {
      changed = false;
      const gravityResult = applyGravity(fs);
      if (gravityResult.changed) changed = true;
      fs = gravityResult.fruits;

      const mergeResult = checkMerges(fs);
      if (mergeResult.mergeScore > 0) {
        changed = true;
        setScore(prev => prev + mergeResult.mergeScore);
      }
      fs = mergeResult.fruits;
      iterations++;
    }

    // Check wall collisions
    fs = fs.map(f => ({
      ...f,
      x: Math.max(f.size / 2, Math.min(CONTAINER_W - f.size / 2, f.x)),
    }));

    setFruits(fs);
    fruitsRef.current = fs;

    // Check game over
    for (const f of fs) {
      if (f.y - f.size / 2 <= DEAD_LINE_Y) {
        setGameOver(true);
        if (gravityTimer.current) clearInterval(gravityTimer.current);
        break;
      }
    }
  }, [applyGravity, checkMerges]);

  useEffect(() => {
    gravityTimer.current = setInterval(physicsStep, 30);
    return () => {
      if (gravityTimer.current) clearInterval(gravityTimer.current);
    };
  }, [physicsStep]);

  const dropFruit = useCallback((x) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (gameOver || placing) return;

    const level = nextLevel;
    const size = FRUIT_TYPES[level].size;
    const clampedX = Math.max(size / 2, Math.min(CONTAINER_W - size / 2, x));

    const newFruit = {
      id: Date.now(),
      level,
      x: clampedX,
      y: DEAD_LINE_Y + size / 2,
      size,
    };

    setFruits(prev => {
      const fs = [...prev, newFruit];
      fruitsRef.current = fs;
      return fs;
    });
    setNextLevel(randomLevel());
    setPlacing(false);
  }, [nextLevel, gameOver, placing, randomLevel]);

  const handlePressIn = useCallback((evt) => {
    if (gameOver || placing) return;
    const x = evt.nativeEvent.locationX;
    const level = nextLevel;
    const size = FRUIT_TYPES[level].size;
    const clampedX = Math.max(size / 2, Math.min(CONTAINER_W - size / 2, x));

    setCurrentFruit({
      level,
      x: clampedX,
      y: DEAD_LINE_Y + size / 2,
      size,
    });
    setPlacing(true);
  }, [nextLevel, gameOver, placing]);

  const handleMove = useCallback((evt) => {
    if (!currentFruit || gameOver) return;
    const x = evt.nativeEvent.locationX;
    const clampedX = Math.max(currentFruit.size / 2, Math.min(CONTAINER_W - currentFruit.size / 2, x));
    setCurrentFruit(prev => ({ ...prev, x: clampedX }));
  }, [currentFruit, gameOver]);

  const handleRelease = useCallback((evt) => {
    if (!currentFruit || gameOver) return;
    dropFruit(currentFruit.x);
    setCurrentFruit(null);
  }, [currentFruit, gameOver, dropFruit]);

  const restart = useCallback(() => {
    setFruits([]);
    fruitsRef.current = [];
    setCurrentFruit(null);
    setNextLevel(Math.floor(Math.random() * 4));
    setScore(0);
    setGameOver(false);
    setPlacing(false);
    if (gravityTimer.current) clearInterval(gravityTimer.current);
    gravityTimer.current = setInterval(physicsStep, 30);
  }, [physicsStep]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <View style={styles.nextPreview}>
          <Text style={styles.nextLabel}>下一个：</Text>
          <Text style={styles.nextFruit}>
            {FRUIT_TYPES[nextLevel].name}
          </Text>
        </View>
        <View style={styles.topActions}>
          <Text style={styles.scoreText}>{score}</Text>
          <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
            <Text style={styles.restartIcon}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View
        style={styles.containerBox}
        onTouchStart={handlePressIn}
        onTouchMove={handleMove}
        onTouchEnd={handleRelease}
      >
        {/* Dead line */}
        <View style={[styles.deadLine, { top: DEAD_LINE_Y }]} />

        {/* Placed fruits */}
        {fruits.map(fruit => (
          <View
            key={fruit.id}
            style={{
              position: 'absolute',
              left: fruit.x - fruit.size / 2,
              top: fruit.y - fruit.size / 2,
              width: fruit.size,
              height: fruit.size,
              borderRadius: fruit.size / 2,
              backgroundColor: 'rgba(255,255,255,0.3)',
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.5)',
            }}
          >
            <Text style={{ fontSize: fruit.size * 0.65 }}>
              {FRUIT_TYPES[fruit.level].name}
            </Text>
          </View>
        ))}

        {/* Current dropping fruit */}
        {currentFruit && (
          <View
            style={{
              position: 'absolute',
              left: currentFruit.x - currentFruit.size / 2,
              top: currentFruit.y - currentFruit.size / 2,
              width: currentFruit.size,
              height: currentFruit.size,
              borderRadius: currentFruit.size / 2,
              backgroundColor: 'rgba(255,255,255,0.6)',
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 2,
              borderColor: '#ff4578',
              opacity: 0.8,
            }}
          >
            <Text style={{ fontSize: currentFruit.size * 0.65 }}>
              {FRUIT_TYPES[currentFruit.level].name}
            </Text>
          </View>
        )}
      </View>

      {gameOver && (
        <Overlay score={score} onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>点击容器放置水果，相同水果碰撞后会合成更高级水果。目标是合成大西瓜！水果堆到红线以上游戏结束。</Text>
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
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10, marginBottom: 4,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  nextPreview: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nextLabel: { fontSize: 14, color: '#888' },
  nextFruit: { fontSize: 24 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  containerBox: {
    marginHorizontal: 16,
    width: CONTAINER_W,
    height: CONTAINER_H,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#e0d8c8',
    position: 'relative',
    overflow: 'hidden',
  },
  deadLine: {
    position: 'absolute', left: 0, right: 0, height: 2,
    backgroundColor: '#ff4578', zIndex: 10,
  },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36, alignItems: 'center',
    minWidth: 260, shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 24 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
