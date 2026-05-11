import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Dimensions,
  Modal,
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
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');
const isTablet = width >= 768;
const scale = Math.min(width / 390, height / 844, isTablet ? 1.3 : 1.15);
const PAD = 16;
const TRACK_W = width - PAD * 2;
const TRACK_CELL = Math.floor(TRACK_W / 14);

const COLORS = ['#e53935', '#fdd835', '#1e88e5', '#43a047'];
const COLORS_HEX = ['🔴', '🟡', '🔵', '🟢'];
const NAMES = ['红', '黄', '蓝', '绿'];

// Simplified track: loop with 52 cells + home stretch for each color
// Start cells for each color (on the track)
const START = [0, 13, 26, 39]; // Starting positions on the 52-cell track
const TRACK_LEN = 52;

// Home entry: each color has a 6-cell path before home. Home entry is at specific track positions.
const HOME_ENTRY = {
  0: 50, // Red enters home when at track cell 50, then walks 6 more
  1: 11, // Yellow at track cell 11
  2: 24, // Blue at track cell 24
  3: 37, // Green at track cell 37
};

// Pieces: each player has 4 pieces. Positions: -1 = base, 0..51 = track, 100..105 = home path, 106 = finished
function initState() {
  const pieces = [[], [], [], []];
  for (let p = 0; p < 4; p++) {
    for (let i = 0; i < 4; i++) {
      pieces[p].push({ pos: -1 }); // -1 = in base
    }
  }
  return pieces;
}

function posOnTrack(trackPos, color) {
  return (trackPos + START[color]) % TRACK_LEN;
}

function trackDistance(trackPos, color) {
  // Distance from start to home entry
  const start = START[color];
  const entry = HOME_ENTRY[color];
  let dist = entry - start;
  if (dist < 0) dist += TRACK_LEN;
  return dist;
}

function isAtHomeEntry(pos, color) {
  // Check if piece is on the track at the home entry cell
  if (pos < 0 || pos >= TRACK_LEN) return false;
  return pos === HOME_ENTRY[color];
}

function getColorAtTrack(trackIdx) {
  // Check if any color's start is at this track index
  for (let c = 0; c < 4; c++) {
    if (START[c] === trackIdx) return c;
  }
  return -1;
}

function getTrackDisplay(trackIdx) {
  // Map track index to a (color, position) for rendering
  for (let c = 0; c < 4; c++) {
    if (START[c] === trackIdx) return { type: 'start', color: c };
  }
  const homeC = getColorAtTrack(trackIdx);
  return { type: 'normal', color: homeC >= 0 ? homeC : null };
}

// Check if two pieces collide on the track
function checkCollision(pieces, movingColor, movingIdx, newPos) {
  for (let c = 0; c < 4; c++) {
    if (c === movingColor) continue;
    for (let i = 0; i < 4; i++) {
      if (pieces[c][i].pos === newPos && newPos >= 0 && newPos < TRACK_LEN) {
        // Also check if it's on a start cell (safe)
        const isStart = START.some(s => s === newPos);
        if (!isStart) {
          return { color: c, index: i };
        }
      }
    }
  }
  return null;
}

function DiceRoll({ value, onPress, disabled }) {
  const scale = useSharedValue(1);
  const rotate = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { rotate: `${rotate.value}deg` }],
  }));

  const roll = () => {
    if (disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    scale.value = withSpring(1.3, { damping: 8 }, () => {
      scale.value = withSpring(1);
    });
    rotate.value = withSpring(rotate.value + 360, { damping: 12 });
    onPress();
  };

  const diceFaces = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

  return (
    <TouchableOpacity onPress={roll} activeOpacity={0.7} disabled={disabled}>
      <Animated.View style={[st.dice, animStyle]}>
        <Text style={st.diceText}>{value ? diceFaces[value] : '🎲'}</Text>
        <Text style={st.diceLabel}>{value || '点击掷骰'}</Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function AeroplaneGame() {
  const [pieces, setPieces] = useState(initState);
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState(0);
  const [rolled, setRolled] = useState(false);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [message, setMessage] = useState('红方回合，请掷骰');

  const rollDice = useCallback(() => {
    if (rolled || winner) return;
    const val = Math.floor(Math.random() * 6) + 1;
    setDice(val);

    // Check if any piece can move
    const myPieces = pieces[turn];
    let canMove = false;
    if (val === 6) {
      // Can move out of base or move existing piece
      canMove = myPieces.some(p => p.pos === -1) || myPieces.some(p => p.pos >= 0 && p.pos < 106);
    } else {
      canMove = myPieces.some(p => p.pos >= 0 && p.pos < 106);
    }

    if (!canMove) {
      setMessage(`${NAMES[turn]}方无法移动，换下一位`);
      setTimeout(() => {
        setTurn((turn + 1) % 4);
        setDice(0);
        setRolled(false);
        setMessage(`${NAMES[(turn + 1) % 4]}方回合，请掷骰`);
      }, 1000);
    } else {
      setRolled(true);
      setMessage(`${NAMES[turn]}方请选择棋子移动 ${val} 步`);
    }
  }, [rolled, winner, pieces, turn]);

  const movePiece = useCallback((pieceIdx) => {
    if (!rolled || winner) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const color = turn;
    const piece = pieces[color][pieceIdx];
    const val = dice;

    // Can't move if already home
    if (piece.pos === 106) return;

    if (piece.pos === -1) {
      // In base - need 6 to come out
      if (val !== 6) return;
      const newPieces = pieces.map(p => p.map(q => ({ ...q })));
      newPieces[color][pieceIdx].pos = START[color];
      // Check collision on start cell (safe, so no send back)
      setPieces(newPieces);
      setDice(0);
      setRolled(false);
      setMessage(`${NAMES[color]}方棋子出发！`);
      // Rolling 6 gives extra turn
      return; // Don't change turn yet
    }

    // Calculate new position
    let newPos;
    if (piece.pos >= 100) {
      // Already on home stretch
      const homeProgress = piece.pos - 100;
      const newProgress = homeProgress + val;
      if (newProgress > 6) {
        setMessage('步数超出，无法移动');
        return;
      }
      if (newProgress === 6) {
        newPos = 106; // Reached home
      } else {
        newPos = 100 + newProgress;
      }
    } else {
      // On track
      const entry = HOME_ENTRY[color];
      const distToEntry = (entry - piece.pos + TRACK_LEN) % TRACK_LEN;

      if (val <= distToEntry) {
        // Move on track
        newPos = (piece.pos + val) % TRACK_LEN;
        // Check if passing home entry
        if (newPos === entry && val > 0) {
          newPos = entry;
        }
      } else if (val === distToEntry) {
        // Exactly at entry - enter home
        newPos = 100; // First home cell
      } else if (val > distToEntry) {
        // Must enter home
        const excess = val - distToEntry;
        if (excess > 6) {
          setMessage('步数超出，无法进入');
          return;
        }
        if (excess === 6) {
          newPos = 106; // Home!
        } else {
          newPos = 100 + excess;
        }
      }
    }

    // Check collision
    const collision = checkCollision(pieces, color, pieceIdx, newPos);
    const newPieces = pieces.map(p => p.map(q => ({ ...q })));

    if (collision) {
      newPieces[collision.color][collision.index].pos = -1; // Send back to base
      setMessage(`撞到${NAMES[collision.color]}方棋子，送回基地！`);
    }

    newPieces[color][pieceIdx].pos = newPos;
    setPieces(newPieces);

    // Check win
    if (newPieces[color].every(p => p.pos === 106)) {
      setWinner(color);
      setRolled(false);
      setDice(0);
      return;
    }

    // Next turn (extra turn on 6)
    if (val === 6) {
      setDice(0);
      setRolled(false);
      setMessage(`${NAMES[color]}方掷出6点，再来一次！`);
    } else {
      const next = (color + 1) % 4;
      setTurn(next);
      setDice(0);
      setRolled(false);
      setMessage(`${NAMES[next]}方回合，请掷骰`);
    }
  }, [rolled, winner, pieces, turn, dice]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPieces(initState());
    setTurn(0);
    setDice(0);
    setRolled(false);
    setWinner(null);
    setMessage('红方回合，请掷骰');
  };

  // Render track
  const trackCells = [];
  for (let i = 0; i < TRACK_LEN; i++) {
    const info = getTrackDisplay(i);
    trackCells.push({ idx: i, ...info });
  }

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>飞行棋</Text>
        <TouchableOpacity style={st.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
          <Text style={st.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.restartBtn} onPress={restart}>
          <Text style={st.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <Text style={st.msg}>{message}</Text>

      {/* Dice area */}
      <View style={st.diceArea}>
        <DiceRoll value={dice} onPress={rollDice} disabled={rolled || !!winner} />
        <View style={[st.turnInd, { backgroundColor: COLORS[turn] }]}>
          <Text style={st.turnIndText}>{NAMES[turn]}方</Text>
        </View>
      </View>

      {/* Players' pieces */}
      {[0, 1, 2, 3].map(color => (
        <View key={`player-${color}`} style={st.playerRow}>
          <Text style={[st.playerLabel, { color: COLORS[color] }]}>{COLORS_HEX[color]} {NAMES[color]}:</Text>
          <View style={st.pieceRow}>
            {pieces[color].map((piece, idx) => (
              <TouchableOpacity
                key={idx}
                style={[
                  st.pieceBtn,
                  {
                    backgroundColor: piece.pos === 106 ? '#888' : piece.pos === -1 ? '#ddd' : COLORS[color],
                    borderColor: turn === color && rolled ? '#ffa726' : '#ccc',
                    borderWidth: turn === color && rolled ? 2.5 : 1,
                  },
                ]}
                onPress={() => movePiece(idx)}
                disabled={turn !== color || !rolled}
                activeOpacity={0.6}
              >
                <Text style={st.pieceEmoji}>
                  {piece.pos === 106 ? '🏠' : piece.pos === -1 ? '🏚️' : '✈️'}
                </Text>
                <Text style={st.piecePos}>
                  {piece.pos === -1 ? '基地' : piece.pos === 106 ? '到家' : piece.pos >= 100 ? `跑道${piece.pos - 100}` : piece.pos}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}

      {winner !== null && (
        <View style={st.overlay}>
          <View style={st.overlayCard}>
            <Text style={st.overlayEmoji}>🎉</Text>
            <Text style={st.overlayTitle}>{NAMES[winner]}方获胜！</Text>
            <TouchableOpacity style={st.overlayBtn} onPress={restart}>
              <Text style={st.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity style={st.overlayBackBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.back(); }}>
              <Text style={st.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>飞行棋支持2-4人游戏，每人控制4架飞机。掷到6点可将一架飞机从基地起飞，并获得额外一次掷骰机会。飞机沿跑道顺时针前进，踩到其他玩家的飞机可将其送回基地。所有飞机都到达终点即为获胜。</Text>
            </ScrollView>
            <TouchableOpacity style={st.helpCloseBtn} onPress={() => setShowHelp(false)}>
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#42a5f5',
    justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  msg: { textAlign: 'center', fontSize: 14, color: '#666', paddingVertical: 6, fontWeight: '600' },
  diceArea: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, paddingVertical: 8 },
  dice: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    alignItems: 'center', minWidth: 80,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  diceText: { fontSize: 36 },
  diceLabel: { fontSize: 12, color: '#888', marginTop: 4 },
  turnInd: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16,
  },
  turnIndText: { color: '#fff', fontWeight: 'bold', fontSize: 14, textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  playerRow: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16,
    paddingVertical: 4, gap: 8,
  },
  playerLabel: { fontSize: 14, fontWeight: '700', width: 60 },
  pieceRow: { flexDirection: 'row', gap: 6, flex: 1 },
  pieceBtn: {
    width: Math.max(56, isTablet ? 64 : 48), height: Math.max(48, isTablet ? 58 : 44), borderRadius: 8,
    justifyContent: 'center', alignItems: 'center',
  },
  pieceEmoji: { fontSize: 18 },
  piecePos: { fontSize: 9, color: '#555', fontWeight: '600' },
  overlay: {
    ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 16 },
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
