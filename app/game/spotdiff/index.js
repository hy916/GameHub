import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width: SW, height: SH } = Dimensions.get("window");
const GRID_SIZE = 8;
const DIFF_COUNT = 5;
const CELL_SIZE = Math.floor((SW - 48 - 16) / (GRID_SIZE * 2 + 2));

function generateGrids() {
  const grid1 = [];
  const grid2 = [];
  const colors = [
    "#e53935",
    "#43a047",
    "#1e88e5",
    "#fdd835",
    "#8e24aa",
    "#ff9800",
    "#00bcd4",
    "#e91e63",
    "#795548",
    "#607d8b",
  ];

  for (let r = 0; r < GRID_SIZE; r++) {
    grid1[r] = [];
    grid2[r] = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      grid1[r][c] = color;
      grid2[r][c] = color;
    }
  }

  const diffs = [];
  const used = new Set();
  while (diffs.length < DIFF_COUNT) {
    const r = Math.floor(Math.random() * GRID_SIZE);
    const c = Math.floor(Math.random() * GRID_SIZE);
    const key = `${r},${c}`;
    if (used.has(key)) continue;
    used.add(key);
    let newColor = colors[Math.floor(Math.random() * colors.length)];
    while (newColor === grid1[r][c]) {
      newColor = colors[Math.floor(Math.random() * colors.length)];
    }
    grid2[r][c] = newColor;
    diffs.push({ r, c });
  }

  return { grid1, grid2, diffs };
}

export default function SpotDifference() {
  const [grids, setGrids] = useState(() => generateGrids());
  const [found, setFound] = useState([]);
  const [mistakes, setMistakes] = useState(0);
  const [timer, setTimer] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const MIN_BTN = SW >= 768 ? 64 : 48;
  const timerRef = useRef(null);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimer((t) => t + 1);
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, []);

  useEffect(() => {
    if (found.length === DIFF_COUNT && !gameOver) {
      clearInterval(timerRef.current);
      setWon(true);
      setGameOver(true);
    }
  }, [found, gameOver]);

  const handleTap = useCallback(
    (r, c, isLeft) => {
      if (gameOver) return;
      const isDiff = grids.diffs.some((d) => d.r === r && d.c === c);
      if (isDiff) {
        if (!found.some((f) => f.r === r && f.c === c)) {
          setFound((f) => [...f, { r, c }]);
        }
      } else {
        setMistakes((m) => m + 1);
      }
    },
    [grids, found, gameOver],
  );

  const restart = useCallback(() => {
    clearInterval(timerRef.current);
    setGrids(generateGrids());
    setFound([]);
    setMistakes(0);
    setTimer(0);
    setGameOver(false);
    setWon(false);
    timerRef.current = setInterval(() => {
      setTimer((t) => t + 1);
    }, 1000);
  }, []);

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const renderGrid = (grid, isLeft) => (
    <View style={styles.gridBox}>
      {grid.map((row, rIdx) => (
        <View key={rIdx} style={styles.gridRow}>
          {row.map((color, cIdx) => {
            const isFound = found.some((f) => f.r === rIdx && f.c === cIdx);
            return (
              <TouchableOpacity
                key={cIdx}
                style={[
                  styles.gridCell,
                  { backgroundColor: color },
                  isFound && styles.cellFound,
                ]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  handleTap(rIdx, cIdx, isLeft);
                }}
                activeOpacity={0.8}
              >
                {isFound && <Text style={styles.checkMark}>✅</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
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
        <Text style={styles.title}>找不同</Text>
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
          style={styles.restartBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            restart();
          }}
        >
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.infoRow}>
        <Text style={styles.infoText}>⏱ {formatTime(timer)}</Text>
        <Text style={styles.infoText}>
          ✅ {found.length}/{DIFF_COUNT}
        </Text>
        <Text style={[styles.infoText, mistakes > 0 && { color: "#e53935" }]}>
          ❌ {mistakes}
        </Text>
      </View>

      <ScrollView
        horizontal
        contentContainerStyle={styles.scrollContent}
        showsHorizontalScrollIndicator={false}
      >
        <View style={styles.sideBySide}>
          <View style={styles.gridWrap}>
            <Text style={styles.gridLabel}>左图</Text>
            {renderGrid(grids.grid1, true)}
          </View>
          <View style={styles.separator} />
          <View style={styles.gridWrap}>
            <Text style={styles.gridLabel}>右图</Text>
            {renderGrid(grids.grid2, false)}
          </View>
        </View>
      </ScrollView>

      <View style={styles.hintRow}>
        <Text style={styles.hintText}>
          找出左右两图中的 {DIFF_COUNT} 处不同，点击标记
        </Text>
      </View>

      {gameOver && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>{won ? "🎉" : "🔍"}</Text>
            <Text style={styles.overlayTitle}>
              {won ? "全部找到！" : "游戏结束"}
            </Text>
            <Text style={styles.overlaySubtitle}>
              用时 {formatTime(timer)} | 错误 {mistakes} 次
            </Text>
            <TouchableOpacity
              style={[styles.overlayBtn, { minHeight: MIN_BTN }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                restart();
              }}
            >
              <Text style={styles.overlayBtnText}>再来一局</Text>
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

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: SH * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                左右两图各有5处不同。仔细观察并点击不同之处进行标记。找对所有不同即可获胜，点错会记录错误次数。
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
  container: { flex: 1, backgroundColor: "#fdf6e3" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#333" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 8,
  },
  infoText: { fontSize: 16, fontWeight: "700", color: "#555" },
  scrollContent: { alignItems: "center", paddingTop: 8 },
  sideBySide: { flexDirection: "row", alignItems: "flex-start" },
  gridWrap: { alignItems: "center", paddingHorizontal: 8 },
  gridLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#999",
    marginBottom: 4,
  },
  gridBox: {},
  gridRow: { flexDirection: "row" },
  gridCell: {
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  cellFound: {
    borderWidth: 2,
    borderColor: "#43a047",
  },
  checkMark: { fontSize: CELL_SIZE * 0.6 },
  separator: { width: 8 },
  hintRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
  },
  hintText: { fontSize: 13, color: "#888" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 36,
    alignItems: "center",
    minWidth: 260,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 8,
  },
  overlaySubtitle: {
    fontSize: 16,
    color: "#ff4578",
    fontWeight: "600",
    marginBottom: 12,
  },
  overlayBtn: {
    backgroundColor: "#42a5f5",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  overlayBtnText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: "#888", fontSize: 14 },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  helpCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: SH * 0.7,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
