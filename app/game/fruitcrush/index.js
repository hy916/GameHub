import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from "../../../components/game/GameHeader";
import { sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from '../../../utils/storage';

const { width, height } = Dimensions.get('window');
const ROWS = 8;
const COLS = 8;
const FRUITS = ['🍎', '🍊', '🍋', '🍇', '🍓', '🍑'];
const F_COUNT = FRUITS.length;
const CELL = Math.floor((width - 32) / COLS);
const BOARD_S = CELL * COLS;
const SOUND_POP = require('../../../assets/audio/pop.mp3');

function randomFruit() { return Math.floor(Math.random() * F_COUNT); }

function createBoard() {
  const b = [];
  for (let r = 0; r < ROWS; r++) {
    b.push([]);
    for (let c = 0; c < COLS; c++) {
      let f;
      do { f = randomFruit(); }
      while (
        (c >= 2 && b[r][c - 1] === f && b[r][c - 2] === f) ||
        (r >= 2 && b[r - 1][c] === f && b[r - 2][c] === f)
      );
      b[r].push(f);
    }
  }
  return b;
}

function findMatches(board) {
  const matched = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] === null) continue;
      const f = board[r][c];
      let len = 1;
      while (c + len < COLS && board[r][c + len] === f) len++;
      if (len >= 3) for (let i = 0; i < len; i++) matched.add(`${r},${c + i}`);
      len = 1;
      while (r + len < ROWS && board[r + len] && board[r + len][c] === f) len++;
      if (len >= 3) for (let i = 0; i < len; i++) matched.add(`${r + i},${c}`);
    }
  }
  return matched;
}

function applyGravity(board) {
  const b = board.map(r => [...r]);
  for (let c = 0; c < COLS; c++) {
    let w = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (b[r][c] !== null) b[w--][c] = b[r][c];
    }
    while (w >= 0) b[w--][c] = randomFruit();
  }
  return b;
}

function Overlay({ score, maxChain, onRestart, onBack, onClose }) {
  return (
    <GameResultOverlay
      result="lose"
      title="游戏结束"
      onClose={onClose}
      reward={{ coins: 5, exp: 5 }}
      stats={[
        { label: '得分', value: score },
        { label: '最长消除链', value: maxChain },
      ]}
      primaryLabel="再来一局"
      onPrimaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onRestart();
      }}
      secondaryLabel="返回首页"
      onSecondaryPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onBack();
      }}
    />
  );
}

export default function FruitCrushGame() {
  const [board, setBoard] = useState(() => createBoard());
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [targetScore, setTargetScore] = useState(500);
  const [maxChain, setMaxChain] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const rewardGivenRef = useRef(false);
  const soundRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 });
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

  const processBoard = useCallback((b) => {
    let board = b.map(r => [...r]);
    let chainLen = 0;
    let totalCleared = 0;

    while (true) {
      const matches = findMatches(board);
      if (matches.size === 0) break;
      chainLen++;
      totalCleared += matches.size;
      matches.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        board[r][c] = null;
      });
      board = applyGravity(board);
    }

    return { board, chainLen, totalCleared };
  }, []);

  const handlePress = useCallback((r, c) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (animating || gameOver) return;

    if (!selected) {
      setSelected({ r, c });
      return;
    }

    const { r: sr, c: sc } = selected;
    const dr = Math.abs(r - sr);
    const dc = Math.abs(c - sc);

    if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) {
      setSelected({ r, c });
      return;
    }

    setAnimating(true);
    const newBoard = board.map(row => [...row]);
    [newBoard[sr][sc], newBoard[r][c]] = [newBoard[r][c], newBoard[sr][sc]];

    const afterSwap = findMatches(newBoard);
    if (afterSwap.size === 0) {
      setTimeout(() => {
        setBoard(board.map(row => [...row]));
        setAnimating(false);
      }, 150);
      setSelected(null);
      return;
    }

    setSelected(null);
    setTimeout(() => {
      playSound();
      const result = processBoard(newBoard);
      setBoard(result.board);
      const newScore = score + result.totalCleared * 15;
      setScore(newScore);
      setMaxChain(prev => Math.max(prev, result.chainLen));

      if (newScore >= targetScore) {
        setGameOver(true);
      }
      setAnimating(false);
    }, 100);
  }, [board, selected, animating, gameOver, score, targetScore, playSound, processBoard]);

  // 发放奖励
  useEffect(() => {
    if (!gameOver || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    addGameReward({ coins: 5, exp: 5 }).catch(() => {});
  }, [gameOver]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    setBoard(createBoard());
    setSelected(null);
    setScore(0);
    setTargetScore(500 + Math.floor(Math.random() * 300));
    setMaxChain(0);
    setAnimating(false);
    setGameOver(false);
  }, []);

  const isSelected = (r, c) => selected && selected.r === r && selected.c === c;

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="水果大乱斗"
        onBack={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}
        rightContent={
          <View style={styles.topActions}>
            <TouchableOpacity style={styles.restartBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); restart(); }}>
              <Text style={styles.restartIcon}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />
      <View style={{ alignItems: 'center', paddingVertical: 4 }}>
        <Text style={styles.scoreText}>{score}/{targetScore}</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progress, { width: `${Math.min(100, score / targetScore * 100)}%` }]} />
        </View>
      </View>

      <View style={styles.boardWrap}>
        <View style={styles.board}>
          {board.map((row, r) =>
            row.map((fruit, c) =>
              fruit !== null ? (
                <TouchableOpacity
                  key={`${r}-${c}`}
                  onPress={() => handlePress(r, c)}
                  activeOpacity={0.7}
                  style={[
                    styles.cell,
                    { left: c * CELL + 3, top: r * CELL + 3 },
                    isSelected(r, c) && styles.cellSel,
                  ]}
                >
                  <Text style={styles.fruitText}>{FRUITS[fruit]}</Text>
                </TouchableOpacity>
              ) : null
            )
          )}
        </View>
      </View>

      {gameOver && (
        <Overlay score={score} maxChain={maxChain}
          onRestart={restart} onBack={() => router.back()}
          onClose={() => setGameOver(false)} />
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreText: { fontSize: 16, fontWeight: 'bold', color: '#39e7ff', textAlign: 'center' },
  progressBar: {
    width: 100, height: 6, backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 3, marginTop: 4, alignSelf: 'center',
  },
  progress: { height: '100%', backgroundColor: '#39e7ff', borderRadius: 3 },
  restartBtn: sharedStyles.refreshBtn,
  restartIcon: sharedStyles.refreshBtnText,
  boardWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  board: {
    width: BOARD_S, height: BOARD_S, borderRadius: 12,
    backgroundColor: 'rgba(13, 18, 43, 0.5)', position: 'relative',
    borderWidth: 1, borderColor: 'rgba(74, 91, 152, 0.3)',
  },
  cell: {
    position: 'absolute',
    width: CELL - 6, height: CELL - 6,
    borderRadius: 10, backgroundColor: 'rgba(13, 15, 33, 0.92)',
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(139, 154, 190, 0.2)',
  },
  cellSel: {
    backgroundColor: 'rgba(255,100,122,0.15)',
    borderWidth: 2, borderColor: '#ff647a',
  },
  fruitText: { fontSize: CELL * 0.5 },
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
  overlayScore: { fontSize: 18, color: '#ff4578', fontWeight: '600', marginBottom: 4 },
  overlayChain: { fontSize: 14, color: '#666', marginBottom: 20 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },
});
