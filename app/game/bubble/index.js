import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ActiveBubble,
  AimDots,
  BubbleGrid,
  Cannon,
  Explosion,
  GameOverlay,
  NextBubble,
  ScorePopup,
  TrailDots,
} from './components';
import {
  BALL_SIZE,
  CANNON_X,
  CANNON_Y,
  GAME_STATE,
  SOUND_BGM,
  SOUND_POP,
  SHOTS_BEFORE_DESCENT,
  height,
} from './constants';
import {
  AIM_THROTTLE_MS,
  areAllBubblesCleared,
  advanceShot,
  createAimDots,
  createInitialAimLine,
  createInitialGrid,
  createShotTrajectory,
  descendCeiling,
  getAimLine,
  getRandomColor,
  getShotCollision,
  hasReachedWarningLine,
  hasShotExpired,
  settleShot,
} from './gameLogic';
import { styles } from './styles';

export default function BubbleGame() {
  const [grid, setGrid] = useState(createInitialGrid);
  const [score, setScore] = useState(0);
  const [canShoot, setCanShoot] = useState(true);
  const [gameState, setGameState] = useState(GAME_STATE.PLAYING);
  const [aimLine, setAimLine] = useState(createInitialAimLine);
  const [explosions, setExplosions] = useState([]);
  const [scorePopups, setScorePopups] = useState([]);
  const [isMuted, setIsMuted] = useState(false);
  const [trailDots, setTrailDots] = useState([]);
  const [ceilingHint, setCeilingHint] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const ballX = useSharedValue(CANNON_X);
  const ballY = useSharedValue(CANNON_Y);
  const shootColor = useRef(getRandomColor());
  const nextColor = useRef(getRandomColor());
  const bgmRef = useRef(null);
  const popRef = useRef(null);
  const gridRef = useRef(grid);
  const gameStateRef = useRef(gameState);
  const isMutedRef = useRef(isMuted);
  const shotCountRef = useRef(0);
  const idCounter = useRef(0);
  const shotFrameRef = useRef(null);
  const ceilingHintTimerRef = useRef(null);
  const lastAimTime = useRef(0);

  gridRef.current = grid;
  gameStateRef.current = gameState;
  isMutedRef.current = isMuted;

  const cancelShotAnimation = useCallback(() => {
    if (shotFrameRef.current) {
      cancelAnimationFrame(shotFrameRef.current);
      shotFrameRef.current = null;
    }
  }, []);

  const clearCeilingHintTimer = useCallback(() => {
    if (ceilingHintTimerRef.current) {
      clearTimeout(ceilingHintTimerRef.current);
      ceilingHintTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadSounds() {
      try {
        const { sound: bgm } = await Audio.Sound.createAsync(SOUND_BGM, {
          isLooping: true,
          volume: 0.3,
        });
        const { sound: pop } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.4 });

        if (!isMounted) {
          await bgm.unloadAsync();
          await pop.unloadAsync();
          return;
        }

        bgmRef.current = bgm;
        popRef.current = pop;
        if (!isMutedRef.current) await bgm.playAsync();
      } catch (error) {
        console.warn('Failed to load bubble sounds', error);
      }
    }

    loadSounds();

    return () => {
      isMounted = false;
      cancelShotAnimation();
      clearCeilingHintTimer();
      if (bgmRef.current) bgmRef.current.unloadAsync();
      if (popRef.current) popRef.current.unloadAsync();
    };
  }, [cancelShotAnimation, clearCeilingHintTimer]);

  const playPopSound = useCallback(async () => {
    if (isMutedRef.current || !popRef.current) return;

    try {
      await popRef.current.replayAsync();
    } catch (error) {
      console.warn('Failed to play bubble pop sound', error);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (bgmRef.current) {
        if (next) bgmRef.current.pauseAsync();
        else bgmRef.current.playAsync();
      }
      return next;
    });
  }, []);

  const resetBall = useCallback(() => {
    shootColor.current = nextColor.current;
    nextColor.current = getRandomColor();
    ballX.value = CANNON_X;
    ballY.value = CANNON_Y;
    setAimLine(createInitialAimLine());
    setTrailDots([]);
    setCanShoot(true);
  }, [ballX, ballY]);

  const addExplosion = useCallback((x, y) => {
    const id = ++idCounter.current;
    setExplosions((prev) => [...prev, { id, x, y }]);
    return id;
  }, []);

  const addScorePopup = useCallback((scoreGain, x, y) => {
    if (scoreGain <= 0) return;
    const id = ++idCounter.current;
    setScorePopups((prev) => [...prev, { id, score: scoreGain, x, y }]);
  }, []);

  const showCeilingDropHint = useCallback(() => {
    clearCeilingHintTimer();
    setCeilingHint('天花板下降了！');
    ceilingHintTimerRef.current = setTimeout(() => {
      setCeilingHint('');
      ceilingHintTimerRef.current = null;
    }, 1500);
  }, [clearCeilingHintTimer]);

  const finishRound = useCallback((nextGrid) => {
    if (areAllBubblesCleared(nextGrid)) {
      setGrid(nextGrid);
      setGameState(GAME_STATE.WIN);
      resetBall();
      return;
    }

    if (hasReachedWarningLine(nextGrid)) {
      setGrid(nextGrid);
      setGameState(GAME_STATE.OVER);
      resetBall();
      return;
    }

    setGrid(nextGrid);
    resetBall();
  }, [resetBall]);

  const applyCeilingDescentIfNeeded = useCallback((currentGrid) => {
    shotCountRef.current += 1;
    if (shotCountRef.current < SHOTS_BEFORE_DESCENT) return currentGrid;

    shotCountRef.current = 0;
    const descendedGrid = descendCeiling(currentGrid);
    showCeilingDropHint();
    return descendedGrid;
  }, [showCeilingDropHint]);

  const handleCollision = useCallback((color, collision) => {
    if (gameStateRef.current !== GAME_STATE.PLAYING) return;

    const result = settleShot(gridRef.current, color, collision);

    if (!result.placement) {
      setGameState(GAME_STATE.OVER);
      resetBall();
      return;
    }

    const effectX = result.placementCenter.x;
    const effectY = result.placementCenter.y;
    addExplosion(effectX, effectY);

    if (result.matched.length > 0) {
      addExplosion(effectX, effectY);
      addScorePopup(result.matched.length * 10, effectX, effectY);
      playPopSound();
    }

    if (result.floating.length > 0) {
      addScorePopup(result.floating.length * 10, effectX, effectY - 20);
    }

    if (result.scoreGain > 0) {
      setScore((prev) => prev + result.scoreGain);
    }

    if (areAllBubblesCleared(result.grid)) {
      finishRound(result.grid);
      return;
    }

    if (hasReachedWarningLine(result.grid)) {
      finishRound(result.grid);
      return;
    }

    const nextGrid = applyCeilingDescentIfNeeded(result.grid);
    if (!nextGrid) return;

    finishRound(nextGrid);
  }, [
    addExplosion,
    addScorePopup,
    applyCeilingDescentIfNeeded,
    finishRound,
    playPopSound,
    resetBall,
  ]);

  const handleShoot = useCallback((touchX, touchY) => {
    if (gameStateRef.current !== GAME_STATE.PLAYING) return;

    cancelShotAnimation();
    setCanShoot(false);

    let trajectory = createShotTrajectory(touchX, touchY);
    if (!trajectory) {
      setCanShoot(true);
      return;
    }

    const ballColor = shootColor.current;

    const fly = () => {
      trajectory = advanceShot(trajectory);
      ballX.value = trajectory.x;
      ballY.value = trajectory.y;
      setTrailDots(trajectory.trail);

      const collision = getShotCollision(gridRef.current, trajectory);
      if (collision) {
        shotFrameRef.current = null;
        setTrailDots([]);
        handleCollision(ballColor, collision);
        return;
      }

      if (hasShotExpired(trajectory)) {
        shotFrameRef.current = null;
        resetBall();
        return;
      }

      shotFrameRef.current = requestAnimationFrame(fly);
    };

    fly();
  }, [ballX, ballY, cancelShotAnimation, handleCollision, resetBall]);

  const updateAimLine = useCallback((tx, ty) => {
    const now = Date.now();
    if (now - lastAimTime.current < AIM_THROTTLE_MS) return;
    lastAimTime.current = now;

    const nextAimLine = getAimLine(tx, ty);
    if (nextAimLine) setAimLine(nextAimLine);
  }, []);

  const panResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (event) => {
        if (!canShoot || gameStateRef.current !== GAME_STATE.PLAYING) return;
        updateAimLine(event.nativeEvent.pageX, event.nativeEvent.pageY);
      },
      onPanResponderRelease: (event) => {
        if (!canShoot || gameStateRef.current !== GAME_STATE.PLAYING) return;
        handleShoot(event.nativeEvent.pageX, event.nativeEvent.pageY);
      },
    }),
    [canShoot, handleShoot, updateAimLine],
  );

  const restartGame = useCallback(() => {
    cancelShotAnimation();
    clearCeilingHintTimer();
    setGrid(createInitialGrid());
    setScore(0);
    setGameState(GAME_STATE.PLAYING);
    setExplosions([]);
    setScorePopups([]);
    setTrailDots([]);
    setCeilingHint('');
    shotCountRef.current = 0;
    shootColor.current = getRandomColor();
    nextColor.current = getRandomColor();
    ballX.value = CANNON_X;
    ballY.value = CANNON_Y;
    setAimLine(createInitialAimLine());
    setCanShoot(true);
  }, [ballX, ballY, cancelShotAnimation, clearCeilingHintTimer]);

  const ballAnim = useAnimatedStyle(() => ({
    position: 'absolute',
    width: BALL_SIZE,
    height: BALL_SIZE,
    left: ballX.value - BALL_SIZE / 2,
    top: ballY.value - BALL_SIZE / 2,
  }));

  const aimDots = useMemo(() => createAimDots(aimLine), [aimLine]);
  const isPlaying = gameState === GAME_STATE.PLAYING;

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
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.score}>得分：{score}</Text>
        <View style={styles.topActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleMute}>
            <Text style={styles.iconText}>{isMuted ? '🔇' : '🔊'}</Text>
          </TouchableOpacity>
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

      {ceilingHint !== '' && (
        <View style={styles.ceilingHint}>
          <Text style={styles.ceilingHintText}>{ceilingHint}</Text>
        </View>
      )}

      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {canShoot && <AimDots dots={aimDots} />}
        <TrailDots dots={trailDots} />
        <View style={styles.warningLine} pointerEvents="none">
          <Text style={styles.warningLineText}>警戒线</Text>
        </View>
        <BubbleGrid grid={grid} />

        {isPlaying && <ActiveBubble color={shootColor.current} animatedStyle={ballAnim} />}
        {isPlaying && <NextBubble color={nextColor.current} />}
        {isPlaying && <Cannon />}

        {explosions.map((exp) => (
          <Explosion
            key={exp.id}
            x={exp.x}
            y={exp.y}
            onFinish={() => setExplosions((prev) => prev.filter((item) => item.id !== exp.id))}
          />
        ))}
        {scorePopups.map((popup) => (
          <ScorePopup
            key={popup.id}
            score={popup.score}
            x={popup.x}
            y={popup.y}
            onFinish={() => setScorePopups((prev) => prev.filter((item) => item.id !== popup.id))}
          />
        ))}
      </View>

      <GameOverlay state={gameState} score={score} onRestart={restartGame} onBack={() => router.back()} />

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                拖动屏幕瞄准，松开发射泡泡。匹配3个或更多同色泡泡即可消除。{'\n\n'}
                泡泡碰到左右墙壁会反弹，碰到顶部或其他泡泡后会吸附。{'\n'}
                消除泡泡后，悬浮的泡泡会掉落并计入额外得分。{'\n'}
                每发射10次，泡泡整体下降一行。泡泡到达警戒线则失败。{'\n'}
                清除全部泡泡即可获胜！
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
