import { Audio } from 'expo-av';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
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
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const BALL_SIZE = 36;
const BALL_MARGIN = 1;
const ROW_COUNT = 10;
const COL_COUNT = 7;
const GRID_ITEM = BALL_SIZE + BALL_MARGIN * 2;
const GRID_HEX_WIDTH = COL_COUNT * GRID_ITEM + GRID_ITEM / 2;
const GRID_LEFT = (width - GRID_HEX_WIDTH) / 2;
const GAME_TOP = 60;
const GRID_BOTTOM = GAME_TOP + ROW_COUNT * GRID_ITEM;
const CANNON_Y = Math.max(height - 80, GRID_BOTTOM + 80);
const CANNON_X = width / 2;
const SHOTS_BEFORE_DESCENT = 5;

const BALL_SOURCES = [
  require('../../../assets/balls/ball_red.png'),
  require('../../../assets/balls/ball_blue.png'),
  require('../../../assets/balls/ball_green.png'),
  require('../../../assets/balls/ball_yellow.png'),
];
const COLOR_COUNT = BALL_SOURCES.length;

const SOUND_BGM = require('../../../assets/audio/bgm.mp3');
const SOUND_POP = require('../../../assets/audio/pop.mp3');

const GAME_STATE = { PLAYING: 'playing', OVER: 'over', WIN: 'win' };

const getRandomColor = () => Math.floor(Math.random() * COLOR_COUNT);

// 六角网格邻居方向（奇偶行通用）
const hexDirs = [
  [-1, -1], [-1, 0],
  [0, -1],  [0, 1],
  [1, -1],  [1, 0],
];

// 获取格子中心坐标
function getCellCenter(r, c) {
  const cx = GRID_LEFT + BALL_MARGIN + BALL_SIZE / 2 + c * GRID_ITEM + (r % 2) * (GRID_ITEM / 2);
  const cy = GAME_TOP + BALL_MARGIN + BALL_SIZE / 2 + r * GRID_ITEM;
  return { x: cx, y: cy };
}

// 根据触摸方向计算目标列
function getTargetColumn(tx, ty) {
  const dx = tx - CANNON_X;
  const dy = ty - CANNON_Y;
  if (dy >= 0) return Math.floor(COL_COUNT / 2);
  const t = (GRID_BOTTOM - CANNON_Y) / dy;
  return Math.max(0, Math.min(COL_COUNT - 1, Math.floor((CANNON_X + dx * t - GRID_LEFT) / GRID_ITEM)));
}

// 检查格子是否有邻居
function hasNeighbor(grid, r, c) {
  for (const [dr, dc] of hexDirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < ROW_COUNT && nc >= 0 && nc < COL_COUNT && grid[nr][nc].exist) return true;
  }
  return false;
}

// 从底部向上搜索，找到球应该吸附的位置
function findPlacementCell(grid, hitX, hitY) {
  // 从网格底部向上逐行检查，第一个有效空格就是吸附位置
  for (let r = ROW_COUNT - 1; r >= 0; r--) {
    const colOffset = (r % 2) * GRID_ITEM / 2;
    const col = Math.round(
      (hitX - (GRID_LEFT + BALL_MARGIN + BALL_SIZE / 2 + colOffset)) / GRID_ITEM,
    );
    const c = Math.max(0, Math.min(COL_COUNT - 1, col));
    if (!grid[r][c].exist && (r === 0 || hasNeighbor(grid, r, c))) {
      return { row: r, col: c };
    }
  }

  // 该列无有效位置，搜索相邻列（同样从底部向上）
  for (let dc = 1; dc <= COL_COUNT; dc++) {
    for (const sign of [-1, 1]) {
      const tryC = Math.max(0, Math.min(COL_COUNT - 1,
        Math.round((hitX - (GRID_LEFT + BALL_MARGIN + BALL_SIZE / 2)) / GRID_ITEM) + sign * dc,
      ));
      for (let r = ROW_COUNT - 1; r >= 0; r--) {
        if (!grid[r][tryC].exist && (r === 0 || hasNeighbor(grid, r, tryC))) {
          return { row: r, col: tryC };
        }
      }
    }
  }

  // 兜底：任意空格
  for (let r = ROW_COUNT - 1; r >= 0; r--) {
    for (let c = 0; c < COL_COUNT; c++) {
      if (!grid[r][c].exist) return { row: r, col: c };
    }
  }
  return null;
}

// BFS 检查同色连通
function findConnected(grid, startR, startC, color) {
  const visited = Array.from({ length: ROW_COUNT }, () => Array(COL_COUNT).fill(false));
  const queue = [[startR, startC]];
  visited[startR][startC] = true;
  const list = [[startR, startC]];

  while (queue.length) {
    const [cr, cc] = queue.shift();
    for (const [dr, dc] of hexDirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < ROW_COUNT && nc >= 0 && nc < COL_COUNT &&
          !visited[nr][nc] && grid[nr][nc].exist && grid[nr][nc].color === color) {
        visited[nr][nc] = true;
        queue.push([nr, nc]);
        list.push([nr, nc]);
      }
    }
  }
  return list;
}

// BFS 查找悬浮泡泡（不与顶行连通的）
function findFloating(grid) {
  const connected = Array.from({ length: ROW_COUNT }, () => Array(COL_COUNT).fill(false));
  const queue = [];

  // 从顶行所有存在泡泡开始BFS
  for (let c = 0; c < COL_COUNT; c++) {
    if (grid[0][c].exist) {
      queue.push([0, c]);
      connected[0][c] = true;
    }
  }

  while (queue.length) {
    const [cr, cc] = queue.shift();
    for (const [dr, dc] of hexDirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < ROW_COUNT && nc >= 0 && nc < COL_COUNT &&
          !connected[nr][nc] && grid[nr][nc].exist) {
        connected[nr][nc] = true;
        queue.push([nr, nc]);
      }
    }
  }

  // 所有存在但未连通的泡泡即为悬浮
  const floating = [];
  for (let r = 0; r < ROW_COUNT; r++) {
    for (let c = 0; c < COL_COUNT; c++) {
      if (grid[r][c].exist && !connected[r][c]) {
        floating.push([r, c]);
      }
    }
  }
  return floating;
}

// 初始化网格（无三连）
function wouldMatchThree(grid, rowCells, r, c, color) {
  if (c >= 2 && rowCells[c - 1].color === color && rowCells[c - 2].color === color) return true;
  if (r >= 2 && grid[r - 1][c].color === color && grid[r - 2][c].color === color) return true;
  if (r >= 2 && c >= 2 && grid[r - 1][c - 1].color === color && grid[r - 2][c - 2].color === color) return true;
  if (r >= 2 && c <= COL_COUNT - 3 && grid[r - 1][c + 1].color === color && grid[r - 2][c + 2].color === color) return true;
  return false;
}

const initGrid = () => {
  const grid = [];
  for (let r = 0; r < ROW_COUNT; r++) {
    const row = [];
    for (let c = 0; c < COL_COUNT; c++) {
      if (r < 5) {
        let color;
        let tries = 0;
        do { color = getRandomColor(); tries++; }
        while (tries < 50 && wouldMatchThree(grid, row, r, c, color));
        row.push({ color, exist: true });
      } else {
        row.push({ color: 0, exist: false });
      }
    }
    grid.push(row);
  }
  return grid;
};

// 爆炸动画
function Explosion({ x, y, onFinish }) {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    scale.value = withSequence(
      withTiming(2, { duration: 180, easing: Easing.out(Easing.ease) }),
      withTiming(0, { duration: 220 }, () => {
        if (typeof onFinishRef.current === 'function') onFinishRef.current();
      }),
    );
    opacity.value = withTiming(0, { duration: 350 });
  }, []);

  const ringStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x - 18, top: y - 18,
    width: 36, height: 36,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#ff6b9d',
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={ringStyle} />
    </View>
  );
}

// 得分飘字
function ScorePopup({ score, x, y, onFinish }) {
  const top = useSharedValue(y);
  const opacity = useSharedValue(1);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    top.value = withTiming(y - 30, { duration: 600, easing: Easing.out(Easing.ease) });
    opacity.value = withTiming(0, { duration: 500 }, () => {
      if (typeof onFinishRef.current === 'function') onFinishRef.current();
    });
  }, []);

  return (
    <Animated.View style={useAnimatedStyle(() => ({
      position: 'absolute', left: x - 20, top: top.value, opacity: opacity.value,
    }))}>
      <Text style={styles.popupText}>+{score}</Text>
    </Animated.View>
  );
}

// 结束面板
function GameOverlay({ state, score, onRestart, onBack }) {
  const isWin = state === GAME_STATE.WIN;
  const visible = state !== GAME_STATE.PLAYING;
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 400 });
    } else {
      opacity.value = 0;
    }
  }, [visible]);

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayAnimatedStyle]}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{isWin ? '🎉' : '💥'}</Text>
        <Text style={styles.overlayTitle}>{isWin ? '恭喜过关！' : '游戏结束'}</Text>
        <Text style={styles.overlayScore}>最终得分：{score}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={onRestart}>
          <Text style={styles.overlayBtnText}>重新开始</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={onBack}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

export default function BubbleGame() {
  const [grid, setGrid] = useState(initGrid);
  const [score, setScore] = useState(0);
  const [canShoot, setCanShoot] = useState(true);
  const [gameState, setGameState] = useState(GAME_STATE.PLAYING);
  const [aimLine, setAimLine] = useState({
    x1: CANNON_X, y1: CANNON_Y,
    x2: CANNON_X, y2: GRID_BOTTOM,
  });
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
  gridRef.current = grid;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const shotCountRef = useRef(0);
  const idCounter = useRef(0);
  const trailTimer = useRef(null);

  useEffect(() => {
    loadSounds();
    return () => {
      if (bgmRef.current) bgmRef.current.unloadAsync();
      if (popRef.current) popRef.current.unloadAsync();
      if (trailTimer.current) cancelAnimationFrame(trailTimer.current);
    };
  }, []);

  const loadSounds = async () => {
    try {
      const { sound: bgm } = await Audio.Sound.createAsync(SOUND_BGM, { isLooping: true, volume: 0.3 });
      bgmRef.current = bgm;
      const { sound: pop } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.4 });
      popRef.current = pop;
      if (!isMuted) bgm.playAsync();
    } catch {}
  };

  const playPopSound = useCallback(async () => {
    if (isMuted || !popRef.current) return;
    await popRef.current.replayAsync();
  }, [isMuted]);

  const toggleMute = useCallback(async () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (bgmRef.current) next ? bgmRef.current.pauseAsync() : bgmRef.current.playAsync();
      return next;
    });
  }, []);

  const resetBall = useCallback(() => {
    shootColor.current = nextColor.current;
    nextColor.current = getRandomColor();
    ballX.value = CANNON_X;
    ballY.value = CANNON_Y;
    setAimLine({
      x1: CANNON_X, y1: CANNON_Y,
      x2: CANNON_X, y2: GRID_BOTTOM,
    });
    setCanShoot(true);
  }, []);

  const handleCollision = useCallback(
    (color, fx, fy) => {
      if (gameStateRef.current !== GAME_STATE.PLAYING) return;

      const curGrid = JSON.parse(JSON.stringify(gridRef.current));

      // 寻找最佳落点
      const pos = findPlacementCell(curGrid, fx, fy);
      if (!pos || curGrid[pos.row][pos.col].exist) {
        if (!pos) setGameState(GAME_STATE.OVER);
        resetBall();
        return;
      }

      // 放置泡泡
      curGrid[pos.row][pos.col] = { color, exist: true };
      const placeId = ++idCounter.current;
      setExplosions((prev) => [...prev, { id: placeId, x: fx, y: fy }]);

      // 同色消除
      const connected = findConnected(curGrid, pos.row, pos.col, color);
      if (connected.length >= 3) {
        const popId = ++idCounter.current;
        setExplosions((prev) => [...prev, { id: popId, x: fx, y: fy }]);
        setScorePopups((prev) => [...prev, { id: popId, score: connected.length * 10, x: fx, y: fy }]);
        playPopSound();
        for (const [rr, cc] of connected) curGrid[rr][cc].exist = false;
        setScore((prev) => prev + connected.length * 10);

        // 消除悬浮泡泡
        const floating = findFloating(curGrid);
        if (floating.length > 0) {
          const fId = ++idCounter.current;
          setScorePopups((prev) => [...prev, { id: fId, score: floating.length * 10, x: fx, y: fy - 20 }]);
          for (const [rr, cc] of floating) curGrid[rr][cc].exist = false;
          setScore((prev) => prev + floating.length * 10);
        }
      }

      // 天花板下降
      shotCountRef.current += 1;
      if (shotCountRef.current >= SHOTS_BEFORE_DESCENT) {
        shotCountRef.current = 0;
        const emptyRow = Array.from({ length: COL_COUNT }, () => ({ color: 0, exist: false }));
        curGrid.pop();
        curGrid.unshift(emptyRow);

        // 下降后检查游戏结束
        const bottomRow = curGrid[ROW_COUNT - 1];
        if (bottomRow.some((cell) => cell.exist)) {
          setGrid(curGrid);
          setGameState(GAME_STATE.OVER);
          resetBall();
          return;
        }
        setCeilingHint('天花板下降了！');
        setTimeout(() => setCeilingHint(''), 1500);
      }

      // 检查胜利
      if (!curGrid.some((row) => row.some((cell) => cell.exist))) {
        setGrid(curGrid);
        setGameState(GAME_STATE.WIN);
        resetBall();
        return;
      }

      setGrid(curGrid);
      resetBall();
    },
    [playPopSound, resetBall],
  );

  const handleShoot = useCallback(
    (touchX, touchY) => {
      if (gameStateRef.current !== GAME_STATE.PLAYING) return;
      setCanShoot(false);

      const targetCol = getTargetColumn(touchX, touchY);
      const ballColor = shootColor.current;
      const targetX = getCellCenter(0, targetCol).x;
      const dyTotal = GRID_BOTTOM - CANNON_Y;
      const dxTotal = targetX - CANNON_X;
      const frames = Math.abs(dyTotal / 7);
      let vx = dxTotal / frames;
      const vy = dyTotal / frames;

      let x = CANNON_X;
      let y = CANNON_Y;
      let fc = 0;
      const trail = [];
      const MAX_FRAMES = 120; // 2 秒超时保护

      const fly = () => {
        x += vx;
        y += vy;
        ballX.value = x;
        ballY.value = y;
        fc++;

        if (fc % 2 === 0) {
          trail.push({ x, y, id: fc });
          if (trail.length > 6) trail.shift();
        }

        // 墙壁反弹
        if (x <= BALL_SIZE / 2) {
          x = BALL_SIZE / 2;
          vx = Math.abs(vx);
        }
        if (x >= width - BALL_SIZE / 2) {
          x = width - BALL_SIZE / 2;
          vx = -Math.abs(vx);
        }

        // 到达网格区域
        if (y <= GRID_BOTTOM) {
          setTrailDots([]);
          handleCollision(ballColor, x, y);
          return;
        }

        // 超时或飞出屏幕顶部，强制重置
        if (fc >= MAX_FRAMES || y < -BALL_SIZE) {
          setTrailDots([]);
          resetBall();
          return;
        }

        requestAnimationFrame(fly);
      };
      fly();

      const updateTrail = () => {
        setTrailDots([...trail]);
        trailTimer.current = requestAnimationFrame(updateTrail);
      };
      trailTimer.current = requestAnimationFrame(updateTrail);
    },
    [handleCollision, resetBall],
  );

  const lastAimTime = useRef(0);

  const updateAimLine = useCallback((tx, ty) => {
    const now = Date.now();
    if (now - lastAimTime.current < 25) return; // ~40fps 节流
    lastAimTime.current = now;
    const dx = tx - CANNON_X;
    const dy = ty - CANNON_Y;
    if (dy >= 0) return;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const t = (GRID_BOTTOM - CANNON_Y) / ny;
    setAimLine({
      x1: CANNON_X,
      y1: CANNON_Y,
      x2: CANNON_X + nx * t,
      y2: GRID_BOTTOM,
    });
  }, []);

  const panResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e) => {
        if (!canShoot || gameStateRef.current !== GAME_STATE.PLAYING) return;
        updateAimLine(e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
      onPanResponderRelease: (e) => {
        if (!canShoot || gameStateRef.current !== GAME_STATE.PLAYING) return;
        handleShoot(e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
    }),
    [canShoot, handleShoot, updateAimLine],
  );

  const restartGame = useCallback(() => {
    setGrid(initGrid());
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
    setAimLine({
      x1: CANNON_X, y1: CANNON_Y,
      x2: CANNON_X, y2: GRID_BOTTOM,
    });
    setCanShoot(true);
  }, []);

  const ballAnim = useAnimatedStyle(() => ({
    position: 'absolute',
    width: BALL_SIZE, height: BALL_SIZE,
    left: ballX.value - BALL_SIZE / 2,
    top: ballY.value - BALL_SIZE / 2,
  }));

  const aimDots = useMemo(() => {
    const dx = aimLine.x2 - aimLine.x1;
    const dy = aimLine.y2 - aimLine.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return [];
    const count = Math.floor(len / 10);
    const dots = [];
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      dots.push({
        x: aimLine.x1 + dx * t,
        y: aimLine.y1 + dy * t,
        size: 5 - t * 2.5,
        opacity: 0.9 - t * 0.7,
      });
    }
    return dots;
  }, [aimLine]);

  const isPlaying = gameState === GAME_STATE.PLAYING;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* 顶部栏（不受 PanResponder 控制） */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.score}>得分：{score}</Text>
        <View style={styles.topActions}>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleMute}>
            <Text style={styles.iconText}>{isMuted ? '🔇' : '🔊'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.restartBtn} onPress={restartGame}>
            <Text style={styles.restartText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 天花板下降提示 */}
      {ceilingHint !== '' && (
        <View style={styles.ceilingHint}>
          <Text style={styles.ceilingHintText}>{ceilingHint}</Text>
        </View>
      )}

      {/* 游戏区域（受 PanResponder 控制） */}
      <View style={styles.gameArea} {...panResponder.panHandlers}>
        {/* 瞄准线（飞行时隐藏） */}
        {canShoot && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {aimDots.map((dot, i) => (
              <View key={i} style={{
                position: 'absolute', left: dot.x - dot.size / 2, top: dot.y - dot.size / 2,
                width: dot.size, height: dot.size, borderRadius: dot.size / 2,
                backgroundColor: '#ff6b9d', opacity: dot.opacity,
              }} />
            ))}
          </View>
        )}

        {/* 拖尾 */}
        {trailDots.map((dot) => (
          <View key={dot.id} style={{
            position: 'absolute', left: dot.x - 2, top: dot.y - 2,
            width: 4, height: 4, borderRadius: 2, backgroundColor: '#ff6b9d',
            opacity: 0.5,
          }} />
        ))}

        {/* 六角网格 */}
        <View style={styles.grid} pointerEvents="none">
          {grid.map((row, rIdx) => (
            <View key={rIdx} style={[styles.row, rIdx % 2 === 1 && styles.rowOdd]}>
              {row.map((cell, cIdx) =>
                cell.exist ? (
                  <Image key={cIdx} source={BALL_SOURCES[cell.color]} style={styles.ball} />
                ) : (
                  <View key={cIdx} style={styles.ballPlaceholder} />
                ),
              )}
            </View>
          ))}
        </View>

        {/* 发射球 */}
        {isPlaying && <Animated.Image source={BALL_SOURCES[shootColor.current]} style={ballAnim} />}

        {/* 下一发预览 */}
        {isPlaying && (
          <View style={styles.nextBubble}>
            <Text style={styles.nextLabel}>下一发</Text>
            <Image source={BALL_SOURCES[nextColor.current]} style={styles.nextBall} />
          </View>
        )}

        {/* 炮台 */}
        {isPlaying && (
          <View style={styles.cannon} pointerEvents="none">
            <View style={styles.cannonDot} />
            <View style={styles.cannonRing} />
          </View>
        )}

        {explosions.map((exp) => (
          <Explosion key={exp.id} x={exp.x} y={exp.y}
            onFinish={() => setExplosions((prev) => prev.filter((e) => e.id !== exp.id))} />
        ))}
        {scorePopups.map((pop) => (
          <ScorePopup key={pop.id} score={pop.score} x={pop.x} y={pop.y}
            onFinish={() => setScorePopups((prev) => prev.filter((p) => p.id !== pop.id))} />
        ))}
      </View>

      {/* 游戏结束 / 胜利覆盖层（不受 PanResponder 控制） */}
      <GameOverlay state={gameState} score={score} onRestart={restartGame}
        onBack={() => router.back()} />

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                拖动屏幕瞄准，松开发射泡泡。匹配3个或更多同色泡泡即可消除。{"\n\n"}
                消除泡泡后，悬浮的泡泡会掉落并计入额外得分。{"\n"}
                每发射5次，天花板下降一行，防止泡泡堆到顶部。{"\n"}
                消除全部泡泡即可获胜！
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
  container: { flex: 1, backgroundColor: '#f0f8ff' },
  gameArea: { flex: 1 },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  score: { fontSize: 20, fontWeight: 'bold', color: '#ff4578' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#e8f4fd',
    justifyContent: 'center', alignItems: 'center',
  },
  iconText: { fontSize: 18 },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  ceilingHint: {
    position: 'absolute', top: 50, left: 0, right: 0, alignItems: 'center', zIndex: 10,
  },
  ceilingHintText: {
    backgroundColor: 'rgba(255,69,120,0.9)', color: '#fff',
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 14,
    fontSize: 13, fontWeight: 'bold', overflow: 'hidden',
  },
  grid: {
    marginTop: GAME_TOP,
    width: GRID_HEX_WIDTH,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row' },
  rowOdd: { paddingLeft: GRID_ITEM / 2 },
  ball: { width: BALL_SIZE, height: BALL_SIZE, margin: BALL_MARGIN },
  ballPlaceholder: { width: BALL_SIZE, height: BALL_SIZE, margin: BALL_MARGIN },
  popupText: {
    fontSize: 18, fontWeight: 'bold', color: '#ff4578',
    textShadowColor: 'rgba(0,0,0,0.2)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2,
  },
  nextBubble: {
    position: 'absolute', bottom: 100, right: 20, alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 16, padding: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  nextLabel: { fontSize: 11, color: '#888', marginBottom: 4 },
  nextBall: { width: 28, height: 28 },
  cannon: {
    position: 'absolute', left: CANNON_X - 20, top: CANNON_Y - 20,
    width: 40, height: 40, justifyContent: 'center', alignItems: 'center',
  },
  cannonDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#42a5f5', zIndex: 2 },
  cannonRing: {
    position: 'absolute', width: 30, height: 30, borderRadius: 15,
    borderWidth: 2, borderColor: 'rgba(66,165,245,0.4)',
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
