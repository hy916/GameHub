import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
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
const MARBLE_SIZE = 22;
const COLORS = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff922b'];
const COLOR_COUNT = COLORS.length;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

const PATH_POINTS = [
  [0.95, 0.15], [0.85, 0.15], [0.75, 0.15], [0.65, 0.15],
  [0.55, 0.15], [0.45, 0.15], [0.35, 0.15], [0.25, 0.15], [0.15, 0.15],
  [0.15, 0.22], [0.25, 0.22], [0.35, 0.22], [0.45, 0.22],
  [0.55, 0.22], [0.65, 0.22], [0.75, 0.22], [0.85, 0.22],
  [0.85, 0.29], [0.75, 0.29], [0.65, 0.29],
  [0.55, 0.29], [0.45, 0.29], [0.35, 0.29], [0.25, 0.29], [0.15, 0.29],
  [0.15, 0.36], [0.25, 0.36], [0.35, 0.36], [0.45, 0.36],
  [0.55, 0.36], [0.65, 0.36], [0.75, 0.36], [0.85, 0.36],
  [0.85, 0.43], [0.75, 0.43], [0.65, 0.43],
  [0.55, 0.43], [0.45, 0.43], [0.35, 0.43], [0.25, 0.43], [0.15, 0.43],
];

const DEAD_ZONE = 0.85;
const END_X = width * 0.15;
const END_Y = height * 0.15;

function createMarbles(count) {
  const marbles = [];
  for (let i = 0; i < count; i++) {
    marbles.push(Math.floor(Math.random() * COLOR_COUNT));
  }
  return marbles;
}

function Overlay({ score, onRestart, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>💥</Text>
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

export default function MarblePopGame() {
  const [marbles, setMarbles] = useState([]);
  const [shooterColor, setShooterColor] = useState(() => Math.floor(Math.random() * COLOR_COUNT));
  const [nextColor, setNextColor] = useState(() => Math.floor(Math.random() * COLOR_COUNT));
  const [flying, setFlying] = useState(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [aimAngle, setAimAngle] = useState(-Math.PI / 2);
  const [showHelp, setShowHelp] = useState(false);
  const soundRef = useRef(null);

  const ballX = useSharedValue(width / 2);
  const ballY = useSharedValue(height * 0.8);

  useEffect(() => {
    setMarbles(createMarbles(15));
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.4 });
        soundRef.current = sound;
      } catch {}
    })();
    return () => { if (soundRef.current) soundRef.current.unloadAsync(); };
  }, []);

  const playSound = useCallback(async () => {
    if (soundRef.current) {
      try { await soundRef.current.replayAsync(); } catch {}
    }
  }, []);

  const shooterX = width / 2;
  const shooterY = height * 0.82;

  const processMatches = useCallback((newMarbles, matchIndex) => {
    let m = [...newMarbles];
    let idx = matchIndex;
    let color = m[idx];
    let count = 0;

    // find left boundary
    while (idx + count < m.length && m[idx + count] === color) count++;
    // find right boundary
    while (idx >= 0 && m[idx] === color) { idx--; }
    idx++;
    // recount
    count = 0;
    let i = idx;
    while (i < m.length && m[i] === color) { count++; i++; }

    if (count >= 3) {
      const matchStart = idx;
      m.splice(matchStart, count);
      return { marbles: m, cleared: count };
    }
    return { marbles: m, cleared: 0 };
  }, []);

  const handleShoot = useCallback((angle) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (flying || gameOver) return;

    setFlying({ x: shooterX, y: shooterY, color: shooterColor, angle });
    setNextColor(Math.floor(Math.random() * COLOR_COUNT));
    setShooterColor(nextColor);

    const startTime = Date.now();
    const speed = 5;
    const dx = Math.cos(angle) * speed;
    const dy = Math.sin(angle) * speed;

    const fly = () => {
      setFlying(prev => {
        if (!prev) return null;
        const nx = prev.x + dx;
        const ny = prev.y + dy;

        ballX.value = nx;
        ballY.value = ny;

        // Hit top or out of bounds
        if (ny < MARBLE_SIZE || nx < MARBLE_SIZE || nx > width - MARBLE_SIZE) {
          // Insert at approximate path position
          insertMarble(nx, ny, prev.color);
          return null;
        }

        // Check collision with existing marbles
        if (marbles.length > 0 && ny <= height * 0.5) {
          insertMarble(nx, ny, prev.color);
          return null;
        }

        return { ...prev, x: nx, y: ny };
      });
    };

    const insertMarble = (nx, ny, color) => {
      const targetIndex = Math.max(0, Math.min(marbles.length,
        Math.floor(((ny - height * 0.15) / (height * 0.35)) * PATH_POINTS.length)
      ));
      const idx = Math.floor(targetIndex / 5) * 5;
      let newMarbles = [...marbles];
      newMarbles.splice(idx, 0, color);
      playSound();

      // Check for matches
      let hasMatch = true;
      let clearedTotal = 0;
      while (hasMatch) {
        hasMatch = false;
        for (let i = 0; i < newMarbles.length; i++) {
          const result = processMatches(newMarbles, i);
          if (result.cleared >= 3) {
            newMarbles = result.marbles;
            clearedTotal += result.cleared;
            hasMatch = true;
            break;
          }
        }
      }
      setScore(prev => prev + clearedTotal * 10);
      setMarbles(newMarbles);

      // Check game over
      if (newMarbles.length > 35) {
        setGameOver(true);
      }
    };

    const timer = setInterval(fly, 16);
    setTimeout(() => clearInterval(timer), 3000);
  }, [flying, gameOver, shooterColor, nextColor, marbles, playSound, processMatches]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e) => {
        const dx = e.nativeEvent.pageX - shooterX;
        const dy = e.nativeEvent.pageY - shooterY;
        if (dy < 0) {
          setAimAngle(Math.atan2(dy, dx));
        }
      },
      onPanResponderRelease: () => {
        handleShoot(aimAngle);
      },
    })
  ).current;

  const restart = useCallback(() => {
    setMarbles(createMarbles(15));
    setShooterColor(Math.floor(Math.random() * COLOR_COUNT));
    setNextColor(Math.floor(Math.random() * COLOR_COUNT));
    setFlying(null);
    setScore(0);
    setGameOver(false);
    setAimAngle(-Math.PI / 2);
  }, []);

  const ballAnim = useAnimatedStyle(() => ({
    position: 'absolute',
    left: ballX.value - MARBLE_SIZE / 2,
    top: ballY.value - MARBLE_SIZE / 2,
    width: MARBLE_SIZE,
    height: MARBLE_SIZE,
    borderRadius: MARBLE_SIZE / 2,
    backgroundColor: COLORS[flying ? flying.color : 0],
  }));

  const aimEndX = shooterX + Math.cos(aimAngle) * 80;
  const aimEndY = shooterY + Math.sin(aimAngle) * 80;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.scoreText}>得分：{score}</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
          <Text style={styles.restartIcon}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* Marble path */}
        <View style={styles.pathArea}>
          {marbles.map((color, i) => {
            const pt = PATH_POINTS[Math.min(i, PATH_POINTS.length - 1)];
            const x = width * pt[0] - i * 0.5;
            const y = height * pt[1];
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: x - MARBLE_SIZE / 2,
                  top: y - MARBLE_SIZE / 2,
                  width: MARBLE_SIZE,
                  height: MARBLE_SIZE,
                  borderRadius: MARBLE_SIZE / 2,
                  backgroundColor: COLORS[color],
                }}
              />
            );
          })}
        </View>

        {/* Dead zone marker */}
        <View style={[styles.deadZone, { top: height * DEAD_ZONE }]}>
          <Text style={styles.deadZoneText}>⚠ 警戒线</Text>
        </View>

        {/* Aim line */}
        <View style={styles.aimLineWrap} pointerEvents="none">
          <View
            style={[styles.aimLine, {
              left: shooterX - 1, top: shooterY,
              height: Math.sqrt((aimEndX - shooterX) ** 2 + (aimEndY - shooterY) ** 2),
              transform: [{ rotate: `${aimAngle + Math.PI / 2}rad` }],
              transformOrigin: '0 0',
            }]}
          />
          <View style={[styles.aimDot, { left: aimEndX - 4, top: aimEndY - 4 }]} />
        </View>

        {/* Flying ball */}
        {flying && (
          <Animated.View style={ballAnim} />
        )}

        {/* Shooter */}
        <View style={[styles.shooter, { left: shooterX - 20, top: shooterY - 20 }]}>
          <View style={[styles.shooterBall, { backgroundColor: COLORS[shooterColor] }]} />
          <View style={styles.nextBallWrap}>
            <Text style={styles.nextLabel}>下一发</Text>
            <View style={[styles.nextBall, { backgroundColor: COLORS[nextColor] }]} />
          </View>
        </View>
      </View>

      {gameOver && (
        <Overlay score={score} onRestart={restart} onBack={() => router.back()} />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>用手指滑动瞄准，松开发射弹珠。三个或以上相同颜色弹珠相连即可消除。不要让弹珠堆到警戒线，否则游戏结束！</Text>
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
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  scoreText: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartIcon: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  gameArea: { flex: 1 },
  pathArea: { flex: 1, position: 'relative' },
  deadZone: {
    position: 'absolute', left: 0, right: 0,
    height: 2, backgroundColor: '#ff4578',
    justifyContent: 'center', alignItems: 'center',
  },
  deadZoneText: {
    fontSize: 11, color: '#ff4578', fontWeight: '600',
    backgroundColor: '#fdf6e3', paddingHorizontal: 6,
  },
  aimLineWrap: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  aimLine: {
    position: 'absolute', width: 2, backgroundColor: 'rgba(66,165,245,0.5)',
  },
  aimDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#42a5f5' },
  shooter: { position: 'absolute', alignItems: 'center' },
  shooterBall: { width: MARBLE_SIZE, height: MARBLE_SIZE, borderRadius: MARBLE_SIZE / 2 },
  nextBallWrap: { alignItems: 'center', marginTop: 8 },
  nextLabel: { fontSize: 10, color: '#888' },
  nextBall: { width: 16, height: 16, borderRadius: 8, marginTop: 4 },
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
