import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Alert,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  Easing,
  runOnJS,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import GameResultOverlay from '../../../components/game/GameResultOverlay';
import GameHeader from "../../../components/game/GameHeader";
import { sharedStyles } from "../../../constants/gameStyles";
import Svg, { Path, Text as SvgText, G } from 'react-native-svg';

const { width: SW, height: SH } = Dimensions.get('window');
const WHEEL_SIZE = SW - 64;
const CENTER = WHEEL_SIZE / 2;
const RADIUS = CENTER - 6;

const COLOR_PRESETS = [
  '#e53935', '#fdd835', '#8e24aa', '#e91e63', '#1e88e5',
  '#ff9800', '#ffc107', '#4caf50', '#00bcd4', '#795548',
  '#607d8b', '#ff5722', '#009688', '#3f51b5', '#cddc39',
];

const DEFAULT_SEGMENTS = [
  { id: '1', label: '🍎', prize: '苹果', color: '#e53935', weight: 10 },
  { id: '2', label: '🍋', prize: '柠檬', color: '#fdd835', weight: 20 },
  { id: '3', label: '🍇', prize: '葡萄', color: '#8e24aa', weight: 10 },
  { id: '4', label: '🍒', prize: '樱桃', color: '#e91e63', weight: 10 },
  { id: '5', label: '💎', prize: '钻石', color: '#1e88e5', weight: 10 },
  { id: '6', label: '7️⃣', prize: '777', color: '#ff9800', weight: 10 },
  { id: '7', label: '⭐', prize: '星星', color: '#ffc107', weight: 10 },
  { id: '8', label: '🎁', prize: '礼物', color: '#4caf50', weight: 10 },
];

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArcPath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x} ${start.y}`,
    `A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x} ${end.y}`,
    'Z',
  ].join(' ');
}

function SegmentEditor({ seg, onChange, onDelete, canDelete }) {
  const [showColors, setShowColors] = useState(false);

  return (
    <View style={styles.segCard}>
      <View style={styles.segRow}>
        <TouchableOpacity
          style={[styles.colorDot, { backgroundColor: seg.color }]}
          onPress={() => setShowColors(!showColors)}
        />
        <TextInput
          style={styles.emojiInput}
          value={seg.label}
          onChangeText={(t) => onChange({ ...seg, label: t.slice(0, 4) })}
          maxLength={4}
          placeholder="😀"
        />
        <TextInput
          style={styles.nameInput}
          value={seg.prize}
          onChangeText={(t) => onChange({ ...seg, prize: t })}
          placeholder="名称"
          maxLength={10}
        />
        <View style={styles.weightBox}>
          <TouchableOpacity
            style={styles.weightBtn}
            onPress={() =>
              onChange({ ...seg, weight: Math.max(1, seg.weight - 1) })
            }
          >
            <Text style={styles.weightBtnText}>−</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.weightInput}
            value={String(seg.weight)}
            onChangeText={(t) => {
              const v = parseInt(t, 10);
              if (!isNaN(v) && v >= 1) onChange({ ...seg, weight: v });
              else if (t === '') onChange({ ...seg, weight: 1 });
            }}
            keyboardType="number-pad"
            selectTextOnFocus
          />
          <TouchableOpacity
            style={styles.weightBtn}
            onPress={() =>
              onChange({ ...seg, weight: Math.min(999, seg.weight + 1) })
            }
          >
            <Text style={styles.weightBtnText}>+</Text>
          </TouchableOpacity>
        </View>
        {canDelete && (
          <TouchableOpacity style={styles.delBtn} onPress={onDelete}>
            <Text style={styles.delText}>✕</Text>
          </TouchableOpacity>
        )}
        {!canDelete && <View style={styles.delPlaceholder} />}
      </View>
      {showColors && (
        <View style={styles.colorRow}>
          {COLOR_PRESETS.map((c) => (
            <TouchableOpacity
              key={c}
              style={[
                styles.colorOption,
                { backgroundColor: c },
                seg.color === c && styles.colorSelected,
              ]}
              onPress={() => {
                onChange({ ...seg, color: c });
                setShowColors(false);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export default function LuckyWheel() {
  const rotation = useSharedValue(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [showOverlay, setShowOverlay] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [segments, setSegments] = useState(DEFAULT_SEGMENTS);
  const MIN_BTN = SW >= 768 ? 64 : 48;

  const totalWeight = segments.reduce((s, seg) => s + seg.weight, 0);

  // Build segment angles from weights
  let cumAngle = 0;
  const segAngles = segments.map((seg) => {
    const angle = (seg.weight / totalWeight) * 360;
    const entry = { start: cumAngle, angle };
    cumAngle += angle;
    return entry;
  });

  const spin = useCallback(() => {
    if (spinning || segments.length < 2) return;
    setSpinning(true);
    setResult(null);
    setShowOverlay(false);

    const rand = Math.random() * totalWeight;
    let cumWeight = 0;
    let selectedIdx = 0;
    for (let i = 0; i < segments.length; i++) {
      cumWeight += segments[i].weight;
      if (rand <= cumWeight) {
        selectedIdx = i;
        break;
      }
    }

    // Recalculate angles with current state
    const tw = segments.reduce((s, seg) => s + seg.weight, 0);
    let ca = 0;
    const angles = segments.map((seg) => {
      const angle = (seg.weight / tw) * 360;
      const entry = { start: ca, angle };
      ca += angle;
      return entry;
    });

    const winner = angles[selectedIdx];
    const midAngle = winner.start + winner.angle / 2;
    const targetAngle = 360 * 5 + midAngle;

    rotation.value = withTiming(
      targetAngle,
      { duration: 4000, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(setSpinning)(false);
          runOnJS(setResult)(
            segments[selectedIdx].prize + ' ' + segments[selectedIdx].label
          );
          runOnJS(setHistory)((h) =>
            [
              {
                prize: segments[selectedIdx].prize,
                emoji: segments[selectedIdx].label,
                id: Date.now(),
              },
              ...h,
            ].slice(0, 10)
          );
          runOnJS(setShowOverlay)(true);
        }
      }
    );
  }, [spinning, rotation, segments, totalWeight]);

  const wheelStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const reset = useCallback(() => {
    setResult(null);
    setShowOverlay(false);
    setHistory([]);
    rotation.value = 0;
  }, [rotation]);

  const addSegment = () => {
    if (segments.length >= 12) return;
    const newId = String(Date.now());
    const idx = segments.length % COLOR_PRESETS.length;
    setSegments([
      ...segments,
      {
        id: newId,
        label: '🎯',
        prize: '新奖品',
        color: COLOR_PRESETS[idx],
        weight: 10,
      },
    ]);
  };

  const updateSegment = (id, updated) => {
    setSegments((prev) => prev.map((s) => (s.id === id ? updated : s)));
  };

  const deleteSegment = (id) => {
    if (segments.length <= 2) {
      Alert.alert('至少保留2个区域');
      return;
    }
    setSegments((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      {/* Top bar */}
      <GameHeader
        title="幸运转盘"
        onBack={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
        rightContent={
          <View style={styles.topActions}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowEditor(true);
              }}
            >
              <Text style={styles.editBtnText}>✎</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.restartBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                reset();
              }}
            >
              <Text style={styles.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* Wheel */}
      <View style={styles.wheelWrap}>
        <View style={styles.wheelOuter}>
          <Animated.View style={[styles.wheel, wheelStyle]}>
            <Svg width={WHEEL_SIZE} height={WHEEL_SIZE}>
              {segments.map((seg, idx) => {
                const pathData = describeArcPath(
                  CENTER,
                  CENTER,
                  RADIUS,
                  segAngles[idx].start,
                  segAngles[idx].start + segAngles[idx].angle
                );
                const midAngle =
                  segAngles[idx].start + segAngles[idx].angle / 2;
                const labelR = RADIUS * 0.62;
                const labelPos = polarToCartesian(
                  CENTER,
                  CENTER,
                  labelR,
                  midAngle
                );
                const fontSize = Math.max(
                  10,
                  Math.min(22, segAngles[idx].angle * 0.28)
                );

                return (
                  <G key={seg.id}>
                    <Path
                      d={pathData}
                      fill={seg.color}
                      stroke="#fff"
                      strokeWidth={1.5}
                    />
                    <SvgText
                      x={labelPos.x}
                      y={labelPos.y}
                      fill="#fff"
                      fontSize={fontSize}
                      fontWeight="bold"
                      textAnchor="middle"
                      alignmentBaseline="central"
                    >
                      {seg.label}
                    </SvgText>
                  </G>
                );
              })}
              {/* Center circle */}
              <Path
                d={`M ${CENTER} ${CENTER} m -${RADIUS * 0.12} 0 a ${RADIUS * 0.12} ${RADIUS * 0.12} 0 1 0 ${RADIUS * 0.24} 0 a ${RADIUS * 0.12} ${RADIUS * 0.12} 0 1 0 -${RADIUS * 0.24} 0`}
                fill="#fff"
              />
            </Svg>
          </Animated.View>
          <View style={styles.pointer}>
            <Text style={styles.pointerText}>▼</Text>
          </View>
        </View>
      </View>

      {/* Probability summary */}
      <View style={styles.probWrap}>
        {segments.map((seg, idx) => {
          const pct = ((seg.weight / totalWeight) * 100).toFixed(1);
          return (
            <View key={seg.id} style={styles.probItem}>
              <View
                style={[styles.probDot, { backgroundColor: seg.color }]}
              />
              <Text style={styles.probText}>
                {seg.label} {pct}%
              </Text>
            </View>
          );
        })}
      </View>

      {/* Spin button */}
      <TouchableOpacity
        style={[
          styles.spinBtn,
          { minHeight: MIN_BTN },
          (spinning || segments.length < 2) && styles.spinBtnDisabled,
        ]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          spin();
        }}
        disabled={spinning || segments.length < 2}
        activeOpacity={0.7}
      >
        <Text style={styles.spinBtnText}>
          {spinning ? '转动中...' : '🎯 开始抽奖'}
        </Text>
      </TouchableOpacity>

      {/* History */}
      {history.length > 0 && (
        <View style={styles.historyWrap}>
          <Text style={styles.historyTitle}>抽奖记录</Text>
          {history.map((h) => (
            <View key={h.id} style={styles.historyItem}>
              <Text style={styles.historyEmoji}>{h.emoji}</Text>
              <Text style={styles.historyPrize}>{h.prize}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Result overlay */}
      {showOverlay && result && (
        <GameResultOverlay
          result="win"
          title="恭喜获得"
          onClose={() => { setShowOverlay(false); setResult(null); }}
          reward={{ coins: 10, exp: 10 }}
          subtitle={result}
          primaryLabel="再来一次"
          onPrimaryPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowOverlay(false);
            setResult(null);
          }}
          secondaryLabel="返回首页"
          onSecondaryPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        />
      )}

      {/* Editor modal */}
      <Modal visible={showEditor} animationType="slide" transparent>
        <View style={styles.editorOverlay}>
          <View style={styles.editorCard}>
            <View style={styles.editorHeader}>
              <Text style={styles.editorTitle}>编辑转盘区域</Text>
              <TouchableOpacity
                onPress={() => setShowEditor(false)}
              >
                <Text style={styles.editorCloseText}>完成</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.editorList}
              contentContainerStyle={styles.editorListContent}
            >
              {segments.map((seg) => (
                <SegmentEditor
                  key={seg.id}
                  seg={seg}
                  onChange={(updated) => updateSegment(seg.id, updated)}
                  onDelete={() => deleteSegment(seg.id)}
                  canDelete={segments.length > 2}
                />
              ))}
              {segments.length < 12 && (
                <TouchableOpacity
                  style={styles.addBtn}
                  onPress={addSegment}
                >
                  <Text style={styles.addBtnText}>+ 添加区域</Text>
                </TouchableOpacity>
              )}
              <Text style={styles.editorHint}>
                权重越大，区域面积越大，中奖概率越高
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { ...sharedStyles.container, alignItems: 'center' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  editBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#39e7ff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtnText: { fontSize: 14, fontWeight: '800', color: '#050611' },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  wheelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  wheelOuter: {
    width: WHEEL_SIZE + 20,
    height: WHEEL_SIZE + 20,
    borderRadius: (WHEEL_SIZE + 20) / 2,
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  wheel: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    borderRadius: WHEEL_SIZE / 2,
    overflow: 'hidden',
  },
  pointer: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    zIndex: 10,
  },
  pointerText: {
    fontSize: 30,
    color: '#ffd700',
  },
  probWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  probItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(13, 15, 33, 0.92)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.3)',
  },
  probDot: { width: 8, height: 8, borderRadius: 4 },
  probText: { fontSize: 11, color: '#d7def6' },
  spinBtn: {
    marginTop: 16,
    backgroundColor: '#ff647a',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 30,
  },
  spinBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.1)' },
  spinBtnText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  historyWrap: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 24,
    marginTop: 16,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#d7def6',
    marginBottom: 8,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(139, 154, 190, 0.2)',
  },
  historyEmoji: { fontSize: 20 },
  historyPrize: { fontSize: 15, fontWeight: '500', color: '#fff' },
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
  overlayTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  overlayPrize: {
    fontSize: 22,
    fontWeight: '700',
    color: '#e53935',
    marginBottom: 16,
  },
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

  /* Editor */
  editorOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  editorCard: {
    backgroundColor: 'rgba(13, 15, 33, 0.98)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: SH * 0.75,
    paddingBottom: 34,
  },
  editorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(139, 154, 190, 0.3)',
  },
  editorTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  editorCloseText: { fontSize: 16, fontWeight: '600', color: '#39e7ff' },
  editorList: { paddingHorizontal: 16 },
  editorListContent: { paddingTop: 12 },
  segCard: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.3)',
  },
  segRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#ddd',
  },
  emojiInput: {
    width: 48,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 18,
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.5)',
    color: '#fff',
  },
  nameInput: {
    flex: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    paddingHorizontal: 8,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.5)',
    color: '#fff',
  },
  weightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(139, 154, 190, 0.5)',
  },
  weightBtn: {
    width: 28,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  weightBtnText: { fontSize: 16, fontWeight: '600', color: '#d7def6' },
  weightInput: {
    width: 44,
    height: 36,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  delBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,100,122,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  delText: { fontSize: 14, color: '#ff647a', fontWeight: '700' },
  delPlaceholder: { width: 28 },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  colorOption: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSelected: { borderColor: '#333', borderWidth: 3 },
  addBtn: {
    backgroundColor: 'rgba(57,231,255,0.08)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    borderWidth: 1.5,
    borderColor: '#39e7ff',
    borderStyle: 'dashed',
  },
  addBtnText: { fontSize: 15, fontWeight: '600', color: '#39e7ff' },
  editorHint: {
    fontSize: 12,
    color: '#d7def6',
    textAlign: 'center',
    marginTop: 12,
  },
});
