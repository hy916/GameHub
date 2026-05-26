import { Audio } from 'expo-av';
import { router, useLocalSearchParams } from 'expo-router';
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
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

const SOUND_SELECT = require('../../../assets/audio/select.mp3');
const SOUND_SWOOSH = require('../../../assets/audio/sou.mp3');
const SOUND_CLEAR = require('../../../assets/audio/clear.mp3');

const { width, height } = Dimensions.get('window');
const COLS = 10;
const ROWS = 20;
const isTablet = width >= 768;
const SIDE_W = isTablet ? 90 : 68;
const MAX_BOARD_H = height * 0.6;
const CELL_SIZE = Math.min(
  Math.floor((width - SIDE_W - 6) / COLS),
  Math.floor(MAX_BOARD_H / ROWS),
);
const BOARD_WIDTH = CELL_SIZE * COLS;
const BOARD_HEIGHT = CELL_SIZE * ROWS;
const BTN = Math.min(60, Math.floor((width - 16) / 5.5));

const DIFFICULTY = {
  easy: { label: "简单", desc: "下落较慢，适合新手", baseDrop: 1000, speedDecrement: 50, minDrop: 200 },
  medium: { label: "中等", desc: "速度适中，有一定挑战", baseDrop: 800, speedDecrement: 70, minDrop: 80 },
  hard: { label: "困难", desc: "速度很快，高手来战", baseDrop: 600, speedDecrement: 90, minDrop: 40 },
};

const CONTROL_MODE = [
  { key: "swipe", label: "滑动控制", desc: "滑动屏幕控制方块" },
  { key: "buttons", label: "按键控制", desc: "使用底部按钮控制" },
];

const COLORS = [
  '#00f0f0', // I - cyan
  '#f0f000', // O - yellow
  '#a000f0', // T - purple
  '#00f000', // S - green
  '#f00000', // Z - red
  '#0000f0', // J - blue
  '#f0a000', // L - orange
];

const TETROMINOES = [
  // I
  { shape: [[1, 1, 1, 1]], color: 0 },
  // O
  { shape: [[1, 1], [1, 1]], color: 1 },
  // T
  { shape: [[0, 1, 0], [1, 1, 1]], color: 2 },
  // S
  { shape: [[0, 1, 1], [1, 1, 0]], color: 3 },
  // Z
  { shape: [[1, 1, 0], [0, 1, 1]], color: 4 },
  // J
  { shape: [[1, 0, 0], [1, 1, 1]], color: 5 },
  // L
  { shape: [[0, 0, 1], [1, 1, 1]], color: 6 },
];

function rotateShape(shape) {
  const rows = shape.length;
  const cols = shape[0].length;
  const rotated = [];
  for (let c = 0; c < cols; c++) {
    const row = [];
    for (let r = rows - 1; r >= 0; r--) {
      row.push(shape[r][c]);
    }
    rotated.push(row);
  }
  return rotated;
}

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomPiece() {
  const idx = Math.floor(Math.random() * TETROMINOES.length);
  return { ...TETROMINOES[idx], shape: TETROMINOES[idx].shape.map(r => [...r]) };
}

export default function TetrisGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const [screen, setScreen] = useState("game");
  const [difficulty, setDifficulty] = useState(
    DIFFICULTY[requestedDifficulty] ? requestedDifficulty : "easy",
  );
  const [controlMode, setControlMode] = useState("swipe");
  const [board, setBoard] = useState(createBoard);
  const [piece, setPiece] = useState(null);
  const [piecePos, setPiecePos] = useState({ row: 0, col: 3 });
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lines, setLines] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [nextPiece, setNextPiece] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  const boardRef = useRef(board);
  boardRef.current = board;
  const pieceRef = useRef(piece);
  pieceRef.current = piece;
  const piecePosRef = useRef(piecePos);
  piecePosRef.current = piecePos;
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const levelRef = useRef(level);
  levelRef.current = level;
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const nextPieceRef = useRef(nextPiece);
  nextPieceRef.current = nextPiece;
  const difficultyRef = useRef(difficulty);
  difficultyRef.current = difficulty;
  const controlModeRef = useRef(controlMode);
  controlModeRef.current = controlMode;
  const launchHandledRef = useRef(false);

  const selectSoundRef = useRef(null);
  const swooshSoundRef = useRef(null);
  const clearSoundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_SELECT, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) selectSoundRef.current = sound;
    });
    return () => { cancelled = true; if (selectSoundRef.current) selectSoundRef.current.unloadAsync(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_SWOOSH, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) swooshSoundRef.current = sound;
    });
    return () => { cancelled = true; if (swooshSoundRef.current) swooshSoundRef.current.unloadAsync(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_CLEAR, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) clearSoundRef.current = sound;
    });
    return () => { cancelled = true; if (clearSoundRef.current) clearSoundRef.current.unloadAsync(); };
  }, []);

  const playRotateSound = useCallback(async () => {
    if (selectSoundRef.current) {
      try { await selectSoundRef.current.setPositionAsync(0); await selectSoundRef.current.playAsync(); } catch {}
    }
  }, []);
  const playSwooshSound = useCallback(async () => {
    if (swooshSoundRef.current) {
      try { await swooshSoundRef.current.setPositionAsync(0); await swooshSoundRef.current.playAsync(); } catch {}
    }
  }, []);
  const playClearSound = useCallback(async () => {
    if (clearSoundRef.current) {
      try { await clearSoundRef.current.setPositionAsync(0); await clearSoundRef.current.playAsync(); } catch {}
    }
  }, []);

  const rowClearAnim = useSharedValue(0);
  const overlayOpacity = useSharedValue(0);
  const cfg = DIFFICULTY[difficulty];
  const dropSpeed = Math.max(cfg.minDrop, cfg.baseDrop - (level - 1) * cfg.speedDecrement);

  useEffect(() => {
    if (gameOver) overlayOpacity.value = withTiming(1, { duration: 300 });
  }, [gameOver, overlayOpacity]);

  const collides = useCallback((board, shape, posRow, posCol) => {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = posRow + r;
        const bc = posCol + c;
        if (bc < 0 || bc >= COLS || br >= ROWS) return true;
        if (br < 0) continue;
        if (board[br][bc] !== null) return true;
      }
    }
    return false;
  }, []);

  const spawnPiece = useCallback(() => {
    const p = nextPieceRef.current || randomPiece();
    setNextPiece(randomPiece());
    const col = Math.floor((COLS - p.shape[0].length) / 2);
    const curBoard = boardRef.current;
    if (collides(curBoard, p.shape, 0, col)) {
      setGameOver(true);
      setPiece(null);
      return null;
    }
    setPiece(p);
    setPiecePos({ row: 0, col });
    return p;
  }, [collides]);

  const placePiece = useCallback(() => {
    const curBoard = boardRef.current.map(r => [...r]);
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    if (!curPiece) return;

    for (let r = 0; r < curPiece.shape.length; r++) {
      for (let c = 0; c < curPiece.shape[r].length; c++) {
        if (!curPiece.shape[r][c]) continue;
        const br = pos.row + r;
        const bc = pos.col + c;
        if (br < 0) {
          setGameOver(true);
          return;
        }
        if (br < ROWS) curBoard[br][bc] = curPiece.color;
      }
    }

    // Clear full rows
    let cleared = 0;
    const newBoard = [];
    for (let r = 0; r < ROWS; r++) {
      if (curBoard[r].every(c => c !== null)) {
        cleared++;
      } else {
        newBoard.push(curBoard[r]);
      }
    }
    while (newBoard.length < ROWS) {
      newBoard.unshift(Array(COLS).fill(null));
    }

    if (cleared > 0) {
      playClearSound();
      rowClearAnim.value = withSpring(1, { damping: 10 }, () => {
        rowClearAnim.value = 0;
      });
    }

    const newLines = linesRef.current + cleared;
    const newLevel = Math.floor(newLines / 10) + 1;
    const points = [0, 100, 300, 500, 800][cleared] * (newLevel);
    const newScore = scoreRef.current + points;

    setBoard(newBoard);
    setLines(newLines);
    setLevel(newLevel);
    setScore(newScore);

    spawnPiece();
  }, [spawnPiece, rowClearAnim, playClearSound]);

  const moveDown = useCallback(() => {
    if (gameOverRef.current || pausedRef.current) return;
    const curBoard = boardRef.current;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    if (!curPiece) return;

    if (!collides(curBoard, curPiece.shape, pos.row + 1, pos.col)) {
      setPiecePos(p => ({ ...p, row: p.row + 1 }));
    } else {
      placePiece();
    }
  }, [collides, placePiece]);

  const moveLeft = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const pos = piecePosRef.current;
    if (!collides(boardRef.current, pieceRef.current.shape, pos.row, pos.col - 1)) {
      setPiecePos(p => ({ ...p, col: p.col - 1 }));
    }
  }, [collides]);

  const moveRight = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const pos = piecePosRef.current;
    if (!collides(boardRef.current, pieceRef.current.shape, pos.row, pos.col + 1)) {
      setPiecePos(p => ({ ...p, col: p.col + 1 }));
    }
  }, [collides]);

  const rotate = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    const rotated = rotateShape(curPiece.shape);
    if (!collides(boardRef.current, rotated, pos.row, pos.col)) {
      setPiece(p => ({ ...p, shape: rotated }));
      playRotateSound();
    } else if (!collides(boardRef.current, rotated, pos.row, pos.col - 1)) {
      setPiece(p => ({ ...p, shape: rotated }));
      setPiecePos(p => ({ ...p, col: p.col - 1 }));
      playRotateSound();
    } else if (!collides(boardRef.current, rotated, pos.row, pos.col + 1)) {
      setPiece(p => ({ ...p, shape: rotated }));
      setPiecePos(p => ({ ...p, col: p.col + 1 }));
      playRotateSound();
    }
  }, [collides, playRotateSound]);

  const hardDrop = useCallback(() => {
    if (gameOverRef.current || pausedRef.current || !pieceRef.current) return;
    playSwooshSound();
    const curBoard = boardRef.current;
    const curPiece = pieceRef.current;
    const pos = piecePosRef.current;
    let row = pos.row;
    while (!collides(curBoard, curPiece.shape, row + 1, pos.col)) {
      row++;
    }
    setPiecePos(p => ({ ...p, row }));
    // Use a ref-based approach for immediate placement
    const prevBoard = boardRef.current;
    const shape = curPiece.shape;
    const color = curPiece.color;
    const newBoard = prevBoard.map(r => [...r]);
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const br = row + r;
        const bc = pos.col + c;
        if (br >= 0 && br < ROWS) newBoard[br][bc] = color;
      }
    }
    let cleared = 0;
    const cleaned = [];
    for (let r = 0; r < ROWS; r++) {
      if (newBoard[r].every(c => c !== null)) cleared++;
      else cleaned.push(newBoard[r]);
    }
    while (cleaned.length < ROWS) cleaned.unshift(Array(COLS).fill(null));
    if (cleared > 0) playClearSound();
    setBoard(cleaned);
    const newLines = linesRef.current + cleared;
    const newLevel = Math.floor(newLines / 10) + 1;
    const points = [0, 100, 300, 500, 800][cleared] * newLevel;
    setScore(s => s + points);
    setLines(newLines);
    setLevel(newLevel);
    spawnPiece();
  }, [collides, spawnPiece, playSwooshSound, playClearSound]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 15 || Math.abs(g.dy) > 15,
      onPanResponderRelease: (_, g) => {
        const { dx, dy } = g;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          rotate();
        } else if (Math.abs(dy) > Math.abs(dx) && dy > 40) {
          hardDrop();
        } else if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) moveRight();
          else moveLeft();
        }
      },
    }),
  ).current;

  useEffect(() => {
    if (gameOver || paused) return;
    const interval = setInterval(moveDown, dropSpeed);
    return () => clearInterval(interval);
  }, [moveDown, dropSpeed, gameOver, paused]);

  // Initialize
  useEffect(() => {
    spawnPiece();
  }, [spawnPiece]);

  const startGame = useCallback((diff, ctrl) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDifficulty(diff);
    setControlMode(ctrl);
    setScreen("game");
    setBoard(createBoard());
    setScore(0);
    setLevel(1);
    setLines(0);
    setGameOver(false);
    setPaused(false);
    overlayOpacity.value = 0;
    setNextPiece(randomPiece());
    const p = randomPiece();
    const col = Math.floor((COLS - p.shape[0].length) / 2);
    setPiece(p);
    setPiecePos({ row: 0, col });
    difficultyRef.current = diff;
    controlModeRef.current = ctrl;
  }, [overlayOpacity]);

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !DIFFICULTY[requestedDifficulty || "easy"]
    ) {
      return;
    }
    launchHandledRef.current = true;
    startGame(requestedDifficulty || "easy", controlModeRef.current);
  }, [requestedDifficulty, startGame]);

  const restartGame = useCallback(() => {
    setBoard(createBoard());
    setScore(0);
    setLevel(1);
    setLines(0);
    setGameOver(false);
    setPaused(false);
    overlayOpacity.value = 0;
    setNextPiece(randomPiece());
    const p = randomPiece();
    const col = Math.floor((COLS - p.shape[0].length) / 2);
    setPiece(p);
    setPiecePos({ row: 0, col });
  }, [overlayOpacity]);

  const rowAnimStyle = useAnimatedStyle(() => ({
    opacity: rowClearAnim.value * 0.5 + 0.5,
  }));

  // Render board with placed blocks
  const renderBoard = () => {
    const cells = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        cells.push(
          <View
            key={`${r}-${c}`}
            style={[
              styles.cell,
              board[r][c] !== null && { backgroundColor: COLORS[board[r][c]] },
            ]}
          />,
        );
      }
    }
    // Overlay current piece
    if (piece && !gameOver) {
      for (let r = 0; r < piece.shape.length; r++) {
        for (let c = 0; c < piece.shape[r].length; c++) {
          if (!piece.shape[r][c]) continue;
          const br = piecePos.row + r;
          const bc = piecePos.col + c;
          if (br < 0 || br >= ROWS || bc < 0 || bc >= COLS) continue;
          const idx = br * COLS + bc;
          cells[idx] = (
            <View
              key={`${br}-${bc}`}
              style={[styles.cell, { backgroundColor: COLORS[piece.color] }]}
            />
          );
        }
      }
    }
    return cells;
  };

  // Render next piece preview
  const renderNextPiece = () => {
    if (!nextPiece) return null;
    const size = 14;
    return (
      <View style={styles.nextWrap}>
        {nextPiece.shape.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {row.map((cell, c) => (
              <View
                key={c}
                style={{
                  width: size,
                  height: size,
                  backgroundColor: cell ? COLORS[nextPiece.color] : 'transparent',
                  borderRadius: 2,
                  margin: 1,
                }}
              />
            ))}
          </View>
        ))}
      </View>
    );
  };

  // Selection screen
  if (screen === "select") {
    const diffBadgeColors = {
      easy: { bg: "#e8f5e9", text: "#2e7d32" },
      medium: { bg: "#fff8e1", text: "#e65100" },
      hard: { bg: "#fce4ec", text: "#c62828" },
    };
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
            <Text style={styles.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={styles.title}>俄罗斯方块</Text>
          <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={s.helpBtnText}>?</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={st.selectScroll} contentContainerStyle={st.selectContent}>
          <Text style={st.selectSectionTitle}>选择操控</Text>
          <View style={st.modeToggleRow}>
            {CONTROL_MODE.map((m) => (
              <TouchableOpacity
                key={m.key}
                style={[st.modeToggleBtn, controlMode === m.key && st.modeToggleBtnActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setControlMode(m.key); }}
                activeOpacity={0.7}
              >
                <Text style={[st.modeToggleText, controlMode === m.key && st.modeToggleTextActive]}>
                  {m.key === "swipe" ? "👆 滑动控制" : "🔘 按键控制"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={st.selectSectionTitle}>选择难度</Text>
          {Object.entries(DIFFICULTY).map(([key, val]) => {
            const badge = diffBadgeColors[key];
            return (
              <TouchableOpacity
                key={key}
                style={[st.selectCard, difficulty === key && st.selectCardActive]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setDifficulty(key); }}
                activeOpacity={0.7}
              >
                <View style={{ flex: 1 }}>
                  <Text style={st.selectCardTitle}>{val.label}</Text>
                  <Text style={st.selectCardDesc}>{val.desc}</Text>
                </View>
                <View style={[st.diffBadge, { backgroundColor: badge.bg }]}>
                  <Text style={[st.diffBadgeText, { color: badge.text }]}>{val.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity style={st.startGameBtn} onPress={() => startGame(difficulty, controlMode)} activeOpacity={0.7}>
            <Text style={st.startGameBtnText}>确认选择</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>俄罗斯方块</Text>
        <TouchableOpacity style={s.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={s.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      {/* Info Row */}
      <View style={styles.infoRow}>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>分数</Text>
          <Text style={styles.infoChipValue}>{score}</Text>
        </View>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>等级</Text>
          <Text style={styles.infoChipValue}>{level}</Text>
        </View>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>行数</Text>
          <Text style={styles.infoChipValue}>{lines}</Text>
        </View>
        <View style={styles.infoChip}>
          <Text style={styles.infoChipLabel}>下一个</Text>
          {renderNextPiece()}
        </View>
      </View>

      {/* Board */}
      <View style={styles.boardArea}>
        <View style={styles.boardWrap} {...(controlMode === "swipe" ? panResponder.panHandlers : {})}>
          <Animated.View style={[styles.board, rowAnimStyle]}>
            {renderBoard()}
          </Animated.View>
        </View>
      </View>

      {controlMode === "buttons" && (
        <View style={styles.controls}>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); moveLeft(); }}>
            <Text style={styles.ctrlText}>◀</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); rotate(); }}>
            <Text style={styles.ctrlText}>↻</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); moveDown(); }}>
            <Text style={styles.ctrlText}>▼</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ctrlBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); moveRight(); }}>
            <Text style={styles.ctrlText}>▶</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.ctrlBtn, styles.dropBtn]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); hardDrop(); }}>
            <Text style={[styles.ctrlText, { color: '#fff' }]}>▼▼</Text>
          </TouchableOpacity>
        </View>
      )}

      {gameOver && (
        <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>💥</Text>
            <Text style={styles.overlayTitle}>游戏结束</Text>
            <Text style={styles.overlayScore}>最终得分：{score}</Text>
            <TouchableOpacity style={styles.overlayBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restartGame(); }}>
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.overlayBtn2} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={styles.overlayBtn2Text}>返回列表</Text>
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
              <Text style={s.helpText}>点击左右键移动方块，旋转键改变形状，下键加速下落。填满一整行即可消除并得分，消除行数越多等级越高。方块堆到顶部游戏结束。按下快速下落键可让方块直接落底。</Text>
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
    paddingHorizontal: 12,
    marginTop: 6,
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
  gameRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 8,
    paddingHorizontal: 2,
    gap: 4,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    minHeight: 56,
  },
  infoChip: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0d8c8',
    flexDirection: 'row',
    gap: 4,
    minHeight: 40,
  },
  infoChipLabel: { fontSize: 10, color: '#888', fontWeight: '600' },
  infoChipValue: { fontSize: 14, fontWeight: 'bold', color: '#333' },
  boardArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  boardWrap: {
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#333',
  },
  board: {
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    backgroundColor: '#1a1a2e',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  sidePanel: {
    gap: 6,
    width: SIDE_W,
  },
  infoBox: {
    backgroundColor: '#fff',
    borderRadius: 6,
    padding: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0d8c8',
  },
  infoLabel: { fontSize: 10, color: '#888', fontWeight: '600' },
  infoValue: { fontSize: 16, fontWeight: 'bold', color: '#333', marginTop: 1 },
  nextWrap: {
    marginTop: 2,
    alignItems: 'center',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Math.floor(BTN * 0.18),
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  ctrlBtn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    backgroundColor: '#e8e0cc',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d5cda8',
  },
  ctrlText: { fontSize: Math.floor(BTN * 0.42), color: '#666', fontWeight: 'bold' },
  dropBtn: { backgroundColor: '#ff4578' },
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
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 24 },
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
  overlayBtn2: {
    backgroundColor: "#fff", paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10, borderWidth: 1.5, borderColor: "#42a5f5",
  },
  overlayBtn2Text: { color: "#42a5f5", fontSize: 16, fontWeight: "600" },
});

const st = StyleSheet.create({
  selectScroll: { flex: 1 },
  selectContent: { padding: 20, paddingBottom: 40 },
  selectSectionTitle: {
    fontSize: 18, fontWeight: "700", color: "#333",
    textAlign: "center", marginBottom: 14, marginTop: 4,
  },
  modeToggleRow: {
    flexDirection: "row", marginBottom: 28,
    backgroundColor: "#eee", borderRadius: 14, padding: 4,
    marginHorizontal: 20,
  },
  modeToggleBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 11, alignItems: "center",
  },
  modeToggleBtnActive: {
    backgroundColor: "#fff",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  modeToggleText: { fontSize: 15, fontWeight: "600", color: "#888" },
  modeToggleTextActive: { color: "#333" },
  selectCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#fff", borderRadius: 16, padding: 18, marginBottom: 12,
    borderWidth: 1, borderColor: "#e0d8c8",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  selectCardActive: { borderColor: "#42a5f5", backgroundColor: "#e3f2fd" },
  selectCardTitle: { fontSize: 18, fontWeight: "700", color: "#333" },
  selectCardDesc: { fontSize: 13, color: "#888", marginTop: 4 },
  diffBadge: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 },
  diffBadgeText: { fontSize: 12, fontWeight: "700" },
  startGameBtn: {
    backgroundColor: "#ff4578", marginHorizontal: 20,
    paddingVertical: 16, borderRadius: 24, alignItems: "center", marginTop: 20,
    shadowColor: "#ff4578", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  startGameBtnText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
});
