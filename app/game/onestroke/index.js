import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import GameHeader from "../../../components/game/GameHeader";
import { COLORS, sharedStyles } from "../../../constants/gameStyles";
import { addGameReward } from "../../../utils/storage";

const { width, height } = Dimensions.get("window");
const isTablet = width >= 768;
const BTN = width >= 768 ? 72 : 56;

function getDegrees(nodes, edges) {
  const deg = Array(nodes.length).fill(0);
  for (const [a, b] of edges) {
    deg[a]++;
    deg[b]++;
  }
  return deg;
}

// 所有关卡均通过 BFS 连通性 + 欧拉奇点验证
const LEVELS = [
  {
    // 0奇点 欧拉回路
    name: "三角形",
    nodes: [
      { x: 0.5, y: 0.15 },
      { x: 0.2, y: 0.8 },
      { x: 0.8, y: 0.8 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
    ],
  },
  {
    // 2奇点(B,D)
    name: "正方形",
    nodes: [
      { x: 0.25, y: 0.2 },
      { x: 0.75, y: 0.2 },
      { x: 0.75, y: 0.8 },
      { x: 0.25, y: 0.8 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [1, 3],
    ],
  },
  {
    // 2奇点(B,C)
    name: "信封",
    nodes: [
      { x: 0.25, y: 0.15 },
      { x: 0.75, y: 0.15 },
      { x: 0.75, y: 0.8 },
      { x: 0.25, y: 0.8 },
      { x: 0.5, y: 0.48 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
    ],
  },
  {
    // 2奇点(A,B)
    name: "房子",
    nodes: [
      { x: 0.25, y: 0.4 },
      { x: 0.75, y: 0.4 },
      { x: 0.75, y: 0.85 },
      { x: 0.25, y: 0.85 },
      { x: 0.5, y: 0.1 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4],
      [1, 4],
    ],
  },
  {
    // 0奇点 欧拉回路
    name: "五角星",
    nodes: [
      { x: 0.5, y: 0.08 },
      { x: 0.8, y: 0.35 },
      { x: 0.7, y: 0.8 },
      { x: 0.3, y: 0.8 },
      { x: 0.2, y: 0.35 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [0, 2],
      [0, 3],
      [1, 3],
      [1, 4],
      [2, 4],
    ],
  },
  {
    // 2奇点(B,C)
    name: "双三角",
    nodes: [
      { x: 0.5, y: 0.1 },
      { x: 0.2, y: 0.55 },
      { x: 0.8, y: 0.55 },
      { x: 0.5, y: 0.9 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [1, 3],
      [2, 3],
    ],
  },
  {
    // 2奇点(A,C)
    name: "菱形网",
    nodes: [
      { x: 0.5, y: 0.1 },
      { x: 0.8, y: 0.35 },
      { x: 0.7, y: 0.7 },
      { x: 0.3, y: 0.7 },
      { x: 0.2, y: 0.35 },
      { x: 0.5, y: 0.5 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [0, 5],
      [2, 5],
    ],
  },
];

// 自动为关卡生成标签
const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
LEVELS.forEach((lvl) => {
  lvl.nodes.forEach((n, i) => {
    n.label = LABELS[i];
  });
});

export default function Game() {
  const [levelIdx, setLevelIdx] = useState(0);
  const level = LEVELS[levelIdx];
  const boardW = width - 32;
  const boardH = Math.min(boardW, height * 0.55);

  const [visitedEdges, setVisitedEdges] = useState(new Set());
  const [path, setPath] = useState([]);
  const [currentNode, setCurrentNode] = useState(null);
  const [won, setWon] = useState(false);
  const [error, setError] = useState("");

  const handleNodePress = useCallback(
    (nodeIdx) => {
      if (won) return;
      setError("");

      if (currentNode === null) {
        setCurrentNode(nodeIdx);
        setPath([nodeIdx]);
        return;
      }

      if (nodeIdx === currentNode) {
        setCurrentNode(null);
        setPath([]);
        return;
      }

      const edgeIdx = level.edges.findIndex(
        ([a, b]) =>
          (a === currentNode && b === nodeIdx) ||
          (a === nodeIdx && b === currentNode),
      );

      if (edgeIdx === -1) {
        setError("没有连接这两个点的边");
        return;
      }
      if (visitedEdges.has(edgeIdx)) {
        setError("这条边已经走过");
        return;
      }

      const newVisited = new Set(visitedEdges);
      newVisited.add(edgeIdx);
      setVisitedEdges(newVisited);
      setCurrentNode(nodeIdx);
      setPath((prev) => [...prev, nodeIdx]);

      if (newVisited.size === level.edges.length) setWon(true);
    },
    [currentNode, visitedEdges, won, level],
  );

  const undo = useCallback(() => {
    if (path.length <= 1) {
      setCurrentNode(null);
      setPath([]);
      setVisitedEdges(new Set());
      return;
    }
    const lastFrom = path[path.length - 2];
    const lastTo = path[path.length - 1];
    const edgeIdx = level.edges.findIndex(
      ([a, b]) =>
        (a === lastFrom && b === lastTo) || (a === lastTo && b === lastFrom),
    );
    const newVisited = new Set(visitedEdges);
    newVisited.delete(edgeIdx);
    setVisitedEdges(newVisited);
    setCurrentNode(lastFrom);
    setPath((prev) => prev.slice(0, -1));
  }, [path, visitedEdges, level]);

  const restart = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setVisitedEdges(new Set());
    setPath([]);
    setCurrentNode(null);
    setWon(false);
    setError("");
  };

  const nextLevel = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (levelIdx < LEVELS.length - 1) {
      setLevelIdx(levelIdx + 1);
      restart();
    }
  };

  // 奇点提示
  const deg = getDegrees(level.nodes, level.edges);
  const oddLabels = deg.reduce(
    (acc, d, i) => (d % 2 === 1 ? [...acc, level.nodes[i].label] : acc),
    [],
  );

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader
        title={`一笔画 · ${level.name}`}
        onBack={() => router.back()}
        rightContent={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity style={st.restartBtn} onPress={restart}>
              <Text style={st.restartText}>↻</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <View style={st.infoRow}>
        <Text style={st.infoText}>
          已走：{visitedEdges.size}/{level.edges.length} 边
        </Text>
        {oddLabels.length > 0 && (
          <Text style={st.oddHint}>💡 从 {oddLabels.join(" 或 ")} 开始</Text>
        )}
        {error ? <Text style={st.errorText}>{error}</Text> : null}
        {path.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              undo();
            }}
            style={st.undoBtn}
          >
            <Text style={st.undoText}>↩ 撤销</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={[st.board, { width: boardW, height: boardH }]}>
        {level.edges.map(([a, b], idx) => {
          const na = level.nodes[a];
          const nb = level.nodes[b];
          const visited = visitedEdges.has(idx);
          const inPath =
            path.length > 1 &&
            (() => {
              for (let i = 0; i < path.length - 1; i++) {
                if (
                  (path[i] === a && path[i + 1] === b) ||
                  (path[i] === b && path[i + 1] === a)
                )
                  return true;
              }
              return false;
            })();
          const x1 = na.x * boardW;
          const y1 = na.y * boardH;
          const x2 = nb.x * boardW;
          const y2 = nb.y * boardH;
          const angle = Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI);
          const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
          return (
            <View
              key={`edge-${idx}`}
              style={[
                st.edge,
                {
                  left: (x1 + x2) / 2 - length / 2,
                  top: (y1 + y2) / 2 - 2.5,
                  width: length,
                  transform: [{ rotate: `${angle}deg` }],
                  backgroundColor: visited ? "#4caf50" : "#bbb",
                  height: visited || inPath ? 4 : 2.5,
                },
              ]}
            />
          );
        })}
        {level.nodes.map((node, idx) => (
          <TouchableOpacity
            key={`node-${idx}`}
            style={[
              st.node,
              {
                left: node.x * boardW - BTN / 2,
                top: node.y * boardH - BTN / 2,
                width: BTN,
                height: BTN,
                borderRadius: BTN / 2,
                backgroundColor: currentNode === idx ? "#42a5f5" : "#fff",
                borderColor: currentNode === idx ? "#1565c0" : "#42a5f5",
                borderWidth: currentNode === idx ? 3 : 2,
              },
            ]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              handleNodePress(idx);
            }}
            activeOpacity={0.7}
          >
            <Text
              style={[
                st.nodeText,
                { color: currentNode === idx ? "#fff" : "#333" },
              ]}
            >
              {node.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={st.instructions}>
        {currentNode === null
          ? "点击任意节点开始画线，每条边只能走一次"
          : "点击相邻节点继续画线"}
      </Text>

      <GameResultOverlay
        visible={won}
        onClose={() => setWon(false)}
        result="win"
        title="一笔画完成！"
        reward={{ coins: 10, exp: 10 }}
        subtitle={level.name}
        primaryLabel={levelIdx < LEVELS.length - 1 ? "下一关" : "再来一局"}
        onPrimaryPress={levelIdx < LEVELS.length - 1 ? nextLevel : restart}
        secondaryLabel="返回首页"
        onSecondaryPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  infoRow: { alignItems: "center", paddingVertical: 6, gap: 4 },
  infoText: sharedStyles.infoText,
  oddHint: { fontSize: 13, color: "#facc15", fontWeight: "600" },
  errorText: { fontSize: 14, color: "#ff647a", fontWeight: "600" },
  undoBtn: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    backgroundColor: "rgba(139, 154, 190, 0.2)",
    borderRadius: 12,
  },
  undoText: { fontSize: 14, color: "#d7def6", fontWeight: "600" },
  board: {
    alignSelf: "center",
    backgroundColor: "rgba(13, 15, 33, 0.92)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.86)",
    marginTop: 8,
  },
  edge: { position: "absolute", borderRadius: 2 },
  node: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  nodeText: { fontSize: 16, fontWeight: "bold" },
  instructions: {
    textAlign: "center",
    color: "#d7def6",
    fontSize: 13,
    marginTop: 12,
  },
});
