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
import Svg, { Path, Text as SvgText, G } from 'react-native-svg';

const { width: SW, height: SH } = Dimensions.get('window');
const WHEEL_SIZE = SW - 64;
const CENTER = WHEEL_SIZE / 2;
const RADIUS = CENTER - 6;
const isTablet = SW >= 768;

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
  const [showHelp, setShowHelp] = useState(false);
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
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Top bar */}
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
        <Text style={styles.title}>幸运转盘</Text>
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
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
      </View>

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
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>恭喜获得</Text>
            <Text style={styles.overlayPrize}>{result}</Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { minHeight: MIN_BTN }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowOverlay(false);
                setResult(null);
              }}
            >
              <Text style={styles.overlayBtnText}>再来一次</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.back();
              }}
            >
              <Text style={styles.overlayBackText}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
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

      {/* Help modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: SH * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                点击转盘按钮开始抽奖，转盘旋转后随机停下。指针所指即为奖品，记录会保存在下方列表中。{'\n\n'}
                编辑转盘：{'\n'}
                {'  '}点击顶部 ✎ 按钮进入编辑模式{'\n'}
                {'  '}拖拽或点击调整每个区域的权重{'\n'}
                {'  '}权重越大 → 区域面积越大 → 中奖概率越高{'\n'}
                {'  '}可以修改图标、名称和颜色{'\n\n'}
                底部概率条实时显示每个区域的概率百分比。
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={[styles.helpCloseBtn, { minHeight: MIN_BTN }]}
              onPress={() => setShowHelp(false)}
            >
              <Text style={styles.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3', alignItems: 'center' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 10,
    width: '100%',
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ddd',
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  editBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#42a5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#42a5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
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
    backgroundColor: '#fff',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  probDot: { width: 8, height: 8, borderRadius: 4 },
  probText: { fontSize: 11, color: '#555' },
  spinBtn: {
    marginTop: 16,
    backgroundColor: '#e53935',
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  spinBtnDisabled: { backgroundColor: '#ccc' },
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
    color: '#555',
    marginBottom: 8,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#e8dcc8',
  },
  historyEmoji: { fontSize: 20 },
  historyPrize: { fontSize: 15, fontWeight: '500', color: '#333' },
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
  helpOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: SH * 0.7,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 12,
  },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: '#42a5f5',
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  /* Editor */
  editorOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  editorCard: {
    backgroundColor: '#fff',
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
    borderBottomColor: '#f0f0f0',
  },
  editorTitle: { fontSize: 18, fontWeight: '700', color: '#333' },
  editorCloseText: { fontSize: 16, fontWeight: '600', color: '#42a5f5' },
  editorList: { paddingHorizontal: 16 },
  editorListContent: { paddingTop: 12 },
  segCard: {
    backgroundColor: '#f8f9fc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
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
    backgroundColor: '#fff',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 18,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  nameInput: {
    flex: 1,
    height: 36,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 8,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    color: '#333',
  },
  weightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  weightBtn: {
    width: 28,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#eee',
  },
  weightBtnText: { fontSize: 16, fontWeight: '600', color: '#555' },
  weightInput: {
    width: 44,
    height: 36,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  delBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  delText: { fontSize: 14, color: '#e53935', fontWeight: '700' },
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
    backgroundColor: '#e8f0fe',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    borderWidth: 1.5,
    borderColor: '#42a5f5',
    borderStyle: 'dashed',
  },
  addBtnText: { fontSize: 15, fontWeight: '600', color: '#42a5f5' },
  editorHint: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
    marginTop: 12,
  },
});
