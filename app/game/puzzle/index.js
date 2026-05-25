import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { ClipPath, Defs, Path, Image as SvgImage } from "react-native-svg";

const SOUND_POP = require("../../../assets/audio/pop.mp3");
const SOUND_WRONG = require("../../../assets/audio/weidazhong.mp3");

const { width: SW, height: SH } = Dimensions.get("window");
const DEFAULT_IMAGE = require("../../../assets/images/puzzle.jpg");
const BOARD_SIZE = Math.floor(
  Math.max(288, Math.min(SW - 24, SH * 0.46, SW >= 768 ? 430 : 382)),
);
const HELP_MAX_HEIGHT = SH * 0.62;
const TRAY_GAP = 4;
const TRAY_PADDING = 6;
const TRAY_BG = "#f5efe0";

const PUZZLE_TYPES = {
  irregular: {
    label: "凹凸卡扣",
    desc: "带凹凸拼图线的图片拼接",
  },
  square: {
    label: "方形拼图",
    desc: "经典方格图片拼接",
  },
};

const DIFFICULTY = {
  easy: {
    label: "简单",
    desc: "4 × 4，共 16 块",
    size: 4,
  },
  medium: {
    label: "适中",
    desc: "8 × 8，共 64 块",
    size: 8,
  },
  hard: {
    label: "困难",
    desc: "12 × 12，共 144 块",
    size: 12,
  },
};

const DIFFICULTY_KEYS = ["easy", "medium", "hard"];
const EDGE_FLAT = 0;
const EDGE_OUT = 1;
const EDGE_IN = -1;

function createSolvedPieces(size) {
  return Array.from({ length: size * size }, (_, idx) => idx);
}

function isSolved(pieces) {
  return pieces.every((piece, idx) => piece === idx);
}

function shufflePieces(size) {
  const pieces = createSolvedPieces(size);

  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }

  if (isSolved(pieces) && pieces.length > 1) {
    [pieces[0], pieces[1]] = [pieces[1], pieces[0]];
  }

  return pieces;
}

function randomEdge() {
  return Math.random() > 0.5 ? EDGE_OUT : EDGE_IN;
}

function createJigsawPieces(size) {
  const pieces = [];

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const idx = row * size + col;
      const top =
        row === 0 ? EDGE_FLAT : -pieces[(row - 1) * size + col].bottom;
      const left = col === 0 ? EDGE_FLAT : -pieces[idx - 1].right;
      const right = col === size - 1 ? EDGE_FLAT : randomEdge();
      const bottom = row === size - 1 ? EDGE_FLAT : randomEdge();

      pieces.push({
        id: idx,
        row,
        col,
        top,
        right,
        bottom,
        left,
      });
    }
  }

  return pieces;
}

function getTrayPieceSize(size) {
  const columns = size <= 4 ? 4 : size <= 8 ? 6 : 8;
  const panelWidth = Math.min(SW - 24, 560);
  const available =
    panelWidth - TRAY_PADDING * 2 - TRAY_GAP * (columns - 1);
  let pieceSize = Math.floor(available / columns);

  for (let i = 0; i < 3; i++) {
    pieceSize = Math.floor(
      available / columns - getPiecePadding(pieceSize) * 2,
    );
  }

  return Math.max(24, pieceSize);
}

function getKnobMetrics(size, tab) {
  const start = size * 0.31;
  const end = size * 0.69;
  const wide = end - start;
  const depth = tab * 1.32;
  const radius = Math.min(wide / 2, depth);

  return { depth, end, radius, start, wide };
}

function getPiecePadding(pieceSize) {
  const tab = getTabSize(pieceSize);
  const { depth } = getKnobMetrics(pieceSize, tab);

  return Math.ceil(Math.max(tab, depth) + 1);
}

function topEdgePath(x, y, size, tab, edge) {
  if (edge === EDGE_FLAT) return `L ${x + size} ${y}`;
  const { depth, end, radius, start } = getKnobMetrics(size, tab);
  const dir = edge === EDGE_OUT ? -1 : 1;
  const outerY = y + dir * depth;

  return [
    `L ${x + start} ${y}`,
    `L ${x + start} ${outerY - dir * radius}`,
    `Q ${x + start} ${outerY} ${x + start + radius} ${outerY}`,
    `L ${x + end - radius} ${outerY}`,
    `Q ${x + end} ${outerY} ${x + end} ${outerY - dir * radius}`,
    `L ${x + end} ${y}`,
    `L ${x + size} ${y}`,
  ].join(" ");
}

function rightEdgePath(x, y, size, tab, edge) {
  if (edge === EDGE_FLAT) return `L ${x + size} ${y + size}`;
  const { depth, end, radius, start } = getKnobMetrics(size, tab);
  const dir = edge === EDGE_OUT ? 1 : -1;
  const baseX = x + size;
  const outerX = baseX + dir * depth;

  return [
    `L ${baseX} ${y + start}`,
    `L ${outerX - dir * radius} ${y + start}`,
    `Q ${outerX} ${y + start} ${outerX} ${y + start + radius}`,
    `L ${outerX} ${y + end - radius}`,
    `Q ${outerX} ${y + end} ${outerX - dir * radius} ${y + end}`,
    `L ${baseX} ${y + end}`,
    `L ${baseX} ${y + size}`,
  ].join(" ");
}

function bottomEdgePath(x, y, size, tab, edge) {
  if (edge === EDGE_FLAT) return `L ${x} ${y + size}`;
  const { depth, end, radius, start } = getKnobMetrics(size, tab);
  const dir = edge === EDGE_OUT ? 1 : -1;
  const baseY = y + size;
  const outerY = baseY + dir * depth;

  return [
    `L ${x + end} ${baseY}`,
    `L ${x + end} ${outerY - dir * radius}`,
    `Q ${x + end} ${outerY} ${x + end - radius} ${outerY}`,
    `L ${x + start + radius} ${outerY}`,
    `Q ${x + start} ${outerY} ${x + start} ${outerY - dir * radius}`,
    `L ${x + start} ${baseY}`,
    `L ${x} ${baseY}`,
  ].join(" ");
}

function leftEdgePath(x, y, size, tab, edge) {
  if (edge === EDGE_FLAT) return `L ${x} ${y}`;
  const { depth, end, radius, start } = getKnobMetrics(size, tab);
  const dir = edge === EDGE_OUT ? -1 : 1;
  const outerX = x + dir * depth;

  return [
    `L ${x} ${y + end}`,
    `L ${outerX - dir * radius} ${y + end}`,
    `Q ${outerX} ${y + end} ${outerX} ${y + end - radius}`,
    `L ${outerX} ${y + start + radius}`,
    `Q ${outerX} ${y + start} ${outerX - dir * radius} ${y + start}`,
    `L ${x} ${y + start}`,
    `L ${x} ${y}`,
  ].join(" ");
}

function buildPiecePath(
  piece,
  pieceSize,
  tab,
  padding = getPiecePadding(pieceSize),
) {
  const x = padding;
  const y = padding;

  return [
    `M ${x} ${y}`,
    topEdgePath(x, y, pieceSize, tab, piece.top),
    rightEdgePath(x, y, pieceSize, tab, piece.right),
    bottomEdgePath(x, y, pieceSize, tab, piece.bottom),
    leftEdgePath(x, y, pieceSize, tab, piece.left),
    "Z",
  ].join(" ");
}

function buildCutoutPaths(
  piece,
  pieceSize,
  tab,
  padding = getPiecePadding(pieceSize),
) {
  const x = padding;
  const y = padding;
  const s = pieceSize;
  const paths = [];

  if (piece.top === EDGE_IN) {
    paths.push(
      [
        `M ${x + s * 0.32} ${y}`,
        `C ${x + s * 0.32} ${y + tab} ${x + s * 0.42} ${y + tab} ${x + s * 0.44} ${y + tab}`,
        `C ${x + s * 0.5} ${y + tab * 1.26} ${x + s * 0.56} ${y + tab * 1.26} ${x + s * 0.58} ${y + tab}`,
        `C ${x + s * 0.68} ${y + tab} ${x + s * 0.68} ${y} ${x + s * 0.66} ${y}`,
        `L ${x + s * 0.32} ${y}`,
        "Z",
      ].join(" "),
    );
  }

  if (piece.right === EDGE_IN) {
    paths.push(
      [
        `M ${x + s} ${y + s * 0.32}`,
        `C ${x + s - tab} ${y + s * 0.32} ${x + s - tab} ${y + s * 0.42} ${x + s - tab} ${y + s * 0.44}`,
        `C ${x + s - tab * 1.26} ${y + s * 0.5} ${x + s - tab * 1.26} ${y + s * 0.56} ${x + s - tab} ${y + s * 0.58}`,
        `C ${x + s - tab} ${y + s * 0.68} ${x + s} ${y + s * 0.68} ${x + s} ${y + s * 0.66}`,
        `L ${x + s} ${y + s * 0.32}`,
        "Z",
      ].join(" "),
    );
  }

  if (piece.bottom === EDGE_IN) {
    paths.push(
      [
        `M ${x + s * 0.68} ${y + s}`,
        `C ${x + s * 0.68} ${y + s - tab} ${x + s * 0.58} ${y + s - tab} ${x + s * 0.56} ${y + s - tab}`,
        `C ${x + s * 0.5} ${y + s - tab * 1.26} ${x + s * 0.44} ${y + s - tab * 1.26} ${x + s * 0.42} ${y + s - tab}`,
        `C ${x + s * 0.32} ${y + s - tab} ${x + s * 0.32} ${y + s} ${x + s * 0.34} ${y + s}`,
        `L ${x + s * 0.68} ${y + s}`,
        "Z",
      ].join(" "),
    );
  }

  if (piece.left === EDGE_IN) {
    paths.push(
      [
        `M ${x} ${y + s * 0.68}`,
        `C ${x + tab} ${y + s * 0.68} ${x + tab} ${y + s * 0.58} ${x + tab} ${y + s * 0.56}`,
        `C ${x + tab * 1.26} ${y + s * 0.5} ${x + tab * 1.26} ${y + s * 0.44} ${x + tab} ${y + s * 0.42}`,
        `C ${x + tab} ${y + s * 0.32} ${x} ${y + s * 0.32} ${x} ${y + s * 0.34}`,
        `L ${x} ${y + s * 0.68}`,
        "Z",
      ].join(" "),
    );
  }

  return paths;
}

function verticalJigsawPath(x, y, cell, tab, sign) {
  const p1 = y + cell * 0.3;
  const p2 = y + cell * 0.45;
  const p3 = y + cell * 0.6;
  const dx = tab * sign;

  return [
    `M ${x} ${y}`,
    `L ${x} ${p1}`,
    `C ${x + dx} ${p1} ${x + dx} ${p2} ${x} ${p2}`,
    `C ${x - dx} ${p2} ${x - dx} ${p3} ${x} ${p3}`,
    `L ${x} ${y + cell}`,
  ].join(" ");
}

function horizontalJigsawPath(x, y, cell, tab, sign) {
  const p1 = x + cell * 0.3;
  const p2 = x + cell * 0.45;
  const p3 = x + cell * 0.6;
  const dy = tab * sign;

  return [
    `M ${x} ${y}`,
    `L ${p1} ${y}`,
    `C ${p1} ${y + dy} ${p2} ${y + dy} ${p2} ${y}`,
    `C ${p2} ${y - dy} ${p3} ${y - dy} ${p3} ${y}`,
    `L ${x + cell} ${y}`,
  ].join(" ");
}

function buildGridPaths(type, size, boardSize, edges) {
  const cell = boardSize / size;

  if (type === "square") {
    const paths = [];
    for (let i = 1; i < size; i++) {
      const pos = i * cell;
      paths.push(`M ${pos} 0 L ${pos} ${boardSize}`);
      paths.push(`M 0 ${pos} L ${boardSize} ${pos}`);
    }
    return paths;
  }

  const tab = Math.max(3, Math.min(12, cell * 0.22));
  const paths = [];

  for (let row = 0; row < size; row++) {
    for (let col = 1; col < size; col++) {
      const x = col * cell;
      const y = row * cell;
      paths.push(
        verticalJigsawPath(x, y, cell, tab, edges.vertical[row][col - 1]),
      );
    }
  }

  for (let row = 1; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = col * cell;
      const y = row * cell;
      paths.push(
        horizontalJigsawPath(x, y, cell, tab, edges.horizontal[row - 1][col]),
      );
    }
  }

  return paths;
}

function formatTime(seconds) {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function getTabSize(pieceSize) {
  return Math.max(4, Math.min(13, pieceSize * 0.22));
}

function PuzzleGridOverlay({ type, size, boardSize, edges }) {
  const paths = useMemo(
    () => buildGridPaths(type, size, boardSize, edges),
    [boardSize, edges, size, type],
  );
  const strokeWidth = Math.max(1, Math.min(2.1, (boardSize / size) * 0.06));
  const underlayStroke = type === "irregular" ? "#ffffff" : "#2f3742";
  const overlayStroke = type === "irregular" ? "#9aa3ad" : "#ffffff";
  const underlayOpacity = type === "irregular" ? 0.95 : 0.14;
  const overlayOpacity = type === "irregular" ? 0.9 : 0.72;

  return (
    <Svg width={boardSize} height={boardSize} style={styles.gridOverlay}>
      <Path
        d={`M 0 0 H ${boardSize} V ${boardSize} H 0 Z`}
        fill="none"
        stroke="#ffffff"
        strokeWidth={strokeWidth * 1.4}
      />
      {paths.map((path, idx) => (
        <Path
          key={`${type}-underlay-${idx}`}
          d={path}
          fill="none"
          stroke={underlayStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={underlayOpacity}
          strokeWidth={strokeWidth * 2.2}
        />
      ))}
      {paths.map((path, idx) => (
        <Path
          key={`${type}-${idx}`}
          d={path}
          fill="none"
          stroke={overlayStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={overlayOpacity}
          strokeWidth={strokeWidth}
        />
      ))}
    </Svg>
  );
}

function JigsawPieceVisual({
  clipId,
  cutoutFill,
  gridSize,
  imageSource,
  piece,
  pieceSize,
  showImage,
  variant = "piece",
}) {
  const tab = getTabSize(pieceSize);
  const padding = getPiecePadding(pieceSize);
  const totalSize = pieceSize + padding * 2;
  const path = useMemo(
    () => buildPiecePath(piece, pieceSize, tab, padding),
    [padding, piece, pieceSize, tab],
  );
  const cutoutPaths = useMemo(
    () => buildCutoutPaths(piece, pieceSize, tab, padding),
    [padding, piece, pieceSize, tab],
  );
  const imageSize = pieceSize * gridSize;
  const stroke = variant === "slot" ? "#b9c0c9" : "#f8fafc";

  return (
    <Svg
      width={totalSize}
      height={totalSize}
      viewBox={`0 0 ${totalSize} ${totalSize}`}
    >
      <Defs>
        <ClipPath id={clipId}>
          <Path d={path} />
        </ClipPath>
      </Defs>

      {showImage ? (
        <SvgImage
          href={imageSource}
          x={padding - piece.col * pieceSize}
          y={padding - piece.row * pieceSize}
          width={imageSize}
          height={imageSize}
          clipPath={`url(#${clipId})`}
          preserveAspectRatio="xMidYMid slice"
        />
      ) : (
        <Path d={path} fill="none" />
      )}

      {showImage &&
        cutoutFill &&
        cutoutPaths.map((cutoutPath, idx) => (
          <Path key={`cutout-${idx}`} d={cutoutPath} fill={cutoutFill} />
        ))}

      <Path
        d={path}
        fill="none"
        stroke={stroke}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth={variant === "slot" ? 1.4 : 1.8}
      />
      <Path
        d={path}
        fill="none"
        stroke={variant === "slot" ? "#d4d9df" : "rgba(44,52,64,0.42)"}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth={variant === "slot" ? 0.7 : 0.8}
      />
    </Svg>
  );
}

function PieceImagePatch({
  gridSize,
  imageSource,
  patchStyle,
  piece,
  pieceSize,
}) {
  const padding = getPiecePadding(pieceSize);
  const imageSize = pieceSize * gridSize;
  const left = patchStyle.left ?? 0;
  const top = patchStyle.top ?? 0;

  return (
    <View style={[styles.pieceImagePatch, patchStyle]}>
      <Image
        source={imageSource}
        resizeMode="cover"
        style={[
          styles.piecePatchImage,
          {
            width: imageSize,
            height: imageSize,
            transform: [
              { translateX: padding - piece.col * pieceSize - left },
              { translateY: padding - piece.row * pieceSize - top },
            ],
          },
        ]}
      />
    </View>
  );
}

function TrayJigsawPieceVisual({ gridSize, imageSource, piece, pieceSize }) {
  const tab = getTabSize(pieceSize);
  const padding = getPiecePadding(pieceSize);
  const totalSize = pieceSize + padding * 2;
  const path = useMemo(
    () => buildPiecePath(piece, pieceSize, tab, padding),
    [padding, piece, pieceSize, tab],
  );
  const { depth, radius, start, wide } = getKnobMetrics(pieceSize, tab);
  const cutoutFill = TRAY_BG;

  const topPatch = {
    left: padding + start,
    top: padding - depth,
    width: wide,
    height: depth + 1,
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
  };
  const rightPatch = {
    left: padding + pieceSize - 1,
    top: padding + start,
    width: depth + 1,
    height: wide,
    borderTopRightRadius: radius,
    borderBottomRightRadius: radius,
  };
  const bottomPatch = {
    left: padding + start,
    top: padding + pieceSize - 1,
    width: wide,
    height: depth + 1,
    borderBottomLeftRadius: radius,
    borderBottomRightRadius: radius,
  };
  const leftPatch = {
    left: padding - depth,
    top: padding + start,
    width: depth + 1,
    height: wide,
    borderTopLeftRadius: radius,
    borderBottomLeftRadius: radius,
  };

  const topCutout = {
    left: topPatch.left,
    top: padding - 1,
    width: topPatch.width,
    height: depth + 2,
    borderBottomLeftRadius: radius,
    borderBottomRightRadius: radius,
  };
  const rightCutout = {
    left: padding + pieceSize - depth - 1,
    top: rightPatch.top,
    width: depth + 2,
    height: rightPatch.height,
    borderTopLeftRadius: radius,
    borderBottomLeftRadius: radius,
  };
  const bottomCutout = {
    left: bottomPatch.left,
    top: padding + pieceSize - depth - 1,
    width: bottomPatch.width,
    height: depth + 2,
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
  };
  const leftCutout = {
    left: padding - 1,
    top: leftPatch.top,
    width: depth + 2,
    height: leftPatch.height,
    borderTopRightRadius: radius,
    borderBottomRightRadius: radius,
  };

  return (
    <View style={{ width: totalSize, height: totalSize }}>
      <PieceImagePatch
        gridSize={gridSize}
        imageSource={imageSource}
        patchStyle={{
          left: padding,
          top: padding,
          width: pieceSize,
          height: pieceSize,
        }}
        piece={piece}
        pieceSize={pieceSize}
      />

      {piece.top === EDGE_OUT && (
        <PieceImagePatch
          gridSize={gridSize}
          imageSource={imageSource}
          patchStyle={topPatch}
          piece={piece}
          pieceSize={pieceSize}
        />
      )}
      {piece.right === EDGE_OUT && (
        <PieceImagePatch
          gridSize={gridSize}
          imageSource={imageSource}
          patchStyle={rightPatch}
          piece={piece}
          pieceSize={pieceSize}
        />
      )}
      {piece.bottom === EDGE_OUT && (
        <PieceImagePatch
          gridSize={gridSize}
          imageSource={imageSource}
          patchStyle={bottomPatch}
          piece={piece}
          pieceSize={pieceSize}
        />
      )}
      {piece.left === EDGE_OUT && (
        <PieceImagePatch
          gridSize={gridSize}
          imageSource={imageSource}
          patchStyle={leftPatch}
          piece={piece}
          pieceSize={pieceSize}
        />
      )}

      {piece.top === EDGE_IN && (
        <View
          style={[
            styles.pieceCutoutPatch,
            topCutout,
            { backgroundColor: cutoutFill },
          ]}
        />
      )}
      {piece.right === EDGE_IN && (
        <View
          style={[
            styles.pieceCutoutPatch,
            rightCutout,
            { backgroundColor: cutoutFill },
          ]}
        />
      )}
      {piece.bottom === EDGE_IN && (
        <View
          style={[
            styles.pieceCutoutPatch,
            bottomCutout,
            { backgroundColor: cutoutFill },
          ]}
        />
      )}
      {piece.left === EDGE_IN && (
        <View
          style={[
            styles.pieceCutoutPatch,
            leftCutout,
            { backgroundColor: cutoutFill },
          ]}
        />
      )}

      <Svg
        width={totalSize}
        height={totalSize}
        viewBox={`0 0 ${totalSize} ${totalSize}`}
        style={styles.trayPieceOutline}
      >
        <Path
          d={path}
          fill="none"
          stroke="#f8fafc"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.8}
        />
        <Path
          d={path}
          fill="none"
          stroke="rgba(44,52,64,0.42)"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={0.8}
        />
      </Svg>
    </View>
  );
}

function DraggableTrayPiece({
  dragging,
  gridSize,
  imageSource,
  onDragEnd,
  onDragMove,
  onDragStart,
  piece,
  pieceSize,
}) {
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          const { pageX, pageY } = event.nativeEvent;
          onDragStart(piece.id, pageX, pageY, pieceSize);
        },
        onPanResponderMove: (event) => {
          const { pageX, pageY } = event.nativeEvent;
          onDragMove(pageX, pageY);
        },
        onPanResponderRelease: (event) => {
          const { pageX, pageY } = event.nativeEvent;
          onDragEnd(piece.id, pageX, pageY);
        },
        onPanResponderTerminate: () => {
          onDragEnd(piece.id, null, null);
        },
      }),
    [onDragEnd, onDragMove, onDragStart, piece.id, pieceSize],
  );

  const padding = getPiecePadding(pieceSize);

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.trayPiece,
        {
          width: pieceSize + padding * 2,
          height: pieceSize + padding * 2,
        },
        dragging && styles.trayPieceDragging,
      ]}
    >
      <TrayJigsawPieceVisual
        gridSize={gridSize}
        imageSource={imageSource}
        piece={piece}
        pieceSize={pieceSize}
      />
    </View>
  );
}

function PuzzleTile({
  boardSize,
  imageSource,
  index,
  isSelected,
  onPress,
  piece,
  size,
}) {
  const cell = boardSize / size;
  const sourceRow = Math.floor(piece / size);
  const sourceCol = piece % size;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      style={[
        styles.tile,
        {
          width: cell,
          height: cell,
          zIndex: isSelected ? 8 : 1,
        },
      ]}
    >
      <View style={styles.tileImageClip}>
        <Image
          source={imageSource}
          resizeMode="cover"
          style={[
            styles.tileImage,
            {
              width: boardSize,
              height: boardSize,
              transform: [
                { translateX: -sourceCol * cell },
                { translateY: -sourceRow * cell },
              ],
            },
          ]}
        />
      </View>
      {isSelected && (
        <View style={[styles.selectedTileBorder, styles.noPointerEvents]}>
          <Text style={styles.selectedDot}>{index + 1}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function PuzzleGame() {
  const { difficulty: difficultyParam } = useLocalSearchParams();
  const requestedDifficulty = Array.isArray(difficultyParam)
    ? difficultyParam[0]
    : difficultyParam;
  const boardRef = useRef(null);
  const soundRef = useRef(null);
  const launchHandledRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_POP, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) soundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (soundRef.current) soundRef.current.unloadAsync();
    };
  }, []);

  const playPopSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const wrongSoundRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Audio.Sound.createAsync(SOUND_WRONG, { volume: 0.3 }).then(({ sound }) => {
      if (!cancelled) wrongSoundRef.current = sound;
    });
    return () => {
      cancelled = true;
      if (wrongSoundRef.current) wrongSoundRef.current.unloadAsync();
    };
  }, []);

  const playWrongSound = useCallback(async () => {
    const sound = wrongSoundRef.current;
    if (!sound) return;
    try {
      await sound.setPositionAsync(0);
      await sound.playAsync();
    } catch {}
  }, []);

  const [screen, setScreen] = useState("select");
  const [puzzleType, setPuzzleType] = useState("irregular");
  const [difficulty, setDifficulty] = useState("easy");
  const [pieces, setPieces] = useState(() =>
    shufflePieces(DIFFICULTY.easy.size),
  );
  const [jigsawPieces, setJigsawPieces] = useState(() =>
    createJigsawPieces(DIFFICULTY.easy.size),
  );
  const [trayOrder, setTrayOrder] = useState(() =>
    shufflePieces(DIFFICULTY.easy.size),
  );
  const [placedPieces, setPlacedPieces] = useState(() =>
    Array(DIFFICULTY.easy.size * DIFFICULTY.easy.size).fill(null),
  );
  const [dragState, setDragState] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showComplete, setShowComplete] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [imageUri, setImageUri] = useState(null);

  const gridSize = DIFFICULTY[difficulty].size;
  const imageSource = useMemo(
    () => (imageUri ? { uri: imageUri } : DEFAULT_IMAGE),
    [imageUri],
  );

  const resetGame = useCallback(
    (size = gridSize) => {
      setPieces(shufflePieces(size));
      setJigsawPieces(createJigsawPieces(size));
      setTrayOrder(shufflePieces(size));
      setPlacedPieces(Array(size * size).fill(null));
      setDragState(null);
      setSelectedIndex(null);
      setMoves(0);
      setSeconds(0);
      setSolved(false);
      setShowComplete(false);
    },
    [gridSize],
  );

  useEffect(() => {
    if (
      launchHandledRef.current ||
      !requestedDifficulty ||
      !DIFFICULTY[requestedDifficulty]
    ) {
      return;
    }
    const size = DIFFICULTY[requestedDifficulty].size;
    launchHandledRef.current = true;
    setDifficulty(requestedDifficulty);
    resetGame(size);
    setScreen("game");
  }, [requestedDifficulty, resetGame]);

  useEffect(() => {
    if (screen !== "game" || solved) return undefined;
    const timer = setInterval(() => {
      setSeconds((value) => value + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [screen, solved]);

  const startGame = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    resetGame(gridSize);
    setScreen("game");
  }, [gridSize, resetGame]);

  const chooseImage = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("需要相册权限", "允许访问相册后才能选择自己的拼图图片。");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });

    if (!result.canceled && result.assets?.length > 0) {
      setImageUri(result.assets[0].uri);
      resetGame(gridSize);
    }
  }, [gridSize, resetGame]);

  const handleTilePress = useCallback(
    (idx) => {
      if (solved) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (selectedIndex === null) {
        setSelectedIndex(idx);
        return;
      }

      if (selectedIndex === idx) {
        setSelectedIndex(null);
        return;
      }

      const nextPieces = [...pieces];
      [nextPieces[selectedIndex], nextPieces[idx]] = [
        nextPieces[idx],
        nextPieces[selectedIndex],
      ];

      setPieces(nextPieces);
      setMoves((value) => value + 1);
      setSelectedIndex(null);

      if (isSolved(nextPieces)) {
        setSolved(true);
        setShowComplete(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    },
    [pieces, selectedIndex, solved],
  );

  const trayPieceSize = useMemo(() => getTrayPieceSize(gridSize), [gridSize]);
  const placedIds = useMemo(
    () => new Set(placedPieces.filter((pieceId) => pieceId !== null)),
    [placedPieces],
  );
  const trayPieces = useMemo(
    () =>
      trayOrder
        .map((pieceId) => jigsawPieces[pieceId])
        .filter((piece) => piece && !placedIds.has(piece.id)),
    [jigsawPieces, placedIds, trayOrder],
  );

  const handleDragStart = useCallback((pieceId, pageX, pageY, pieceSize) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setDragState({ pieceId, x: pageX, y: pageY, pieceSize });
  }, []);

  const handleDragMove = useCallback((pageX, pageY) => {
    setDragState((current) =>
      current ? { ...current, x: pageX, y: pageY } : current,
    );
  }, []);

  const cancelDrag = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setDragState(null);
  }, []);

  const handleIrregularDrop = useCallback(
    (pieceId, pageX, pageY) => {
      if (pageX === null || pageY === null || !boardRef.current) {
        cancelDrag();
        return;
      }

      boardRef.current.measureInWindow((boardX, boardY, boardWidth) => {
        const cell = boardWidth / gridSize;
        const col = Math.floor((pageX - boardX) / cell);
        const row = Math.floor((pageY - boardY) / cell);
        const targetIndex = row * gridSize + col;
        const isInside =
          row >= 0 && row < gridSize && col >= 0 && col < gridSize;
        const canPlace =
          isInside &&
          targetIndex === pieceId &&
          placedPieces[targetIndex] === null;

        if (!canPlace) {
          playWrongSound();
          cancelDrag();
          return;
        }

        const nextPlaced = [...placedPieces];
        nextPlaced[targetIndex] = pieceId;
        setPlacedPieces(nextPlaced);
        setMoves((value) => value + 1);
        setDragState(null);
        playPopSound();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        if (nextPlaced.every((piece) => piece !== null)) {
          setSolved(true);
          setShowComplete(true);
        }
      });
    },
    [cancelDrag, gridSize, placedPieces, playPopSound, playWrongSound],
  );

  const renderSelectScreen = () => {
    const diffBadgeColors = {
      easy: { bg: "#e8f5e9", text: "#2e7d32" },
      medium: { bg: "#fff8e1", text: "#e65100" },
      hard: { bg: "#fce4ec", text: "#c62828" },
    };

    return (
      <ScrollView
        style={styles.selectScroll}
        contentContainerStyle={styles.selectContent}
      >
        <Text style={styles.selectSectionTitle}>选择拼图形状</Text>
        <View style={styles.modeToggleRow}>
          {Object.entries(PUZZLE_TYPES).map(([key, value]) => (
            <TouchableOpacity
              key={key}
              style={[
                styles.modeToggleBtn,
                puzzleType === key && styles.modeToggleBtnActive,
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setPuzzleType(key);
              }}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.modeToggleText,
                  puzzleType === key && styles.modeToggleTextActive,
                ]}
              >
                {value.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.selectSectionTitle}>选择难度</Text>
        {DIFFICULTY_KEYS.map((key) => {
          const value = DIFFICULTY[key];
          const badge = diffBadgeColors[key];

          return (
            <TouchableOpacity
              key={key}
              style={[
                styles.selectCard,
                difficulty === key && styles.selectCardActive,
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setDifficulty(key);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.selectCardTextBlock}>
                <Text style={styles.selectCardTitle}>{value.label}</Text>
                <Text style={styles.selectCardDesc}>{value.desc}</Text>
              </View>
              <View style={[styles.diffBadge, { backgroundColor: badge.bg }]}>
                <Text style={[styles.diffBadgeText, { color: badge.text }]}>
                  {value.size} × {value.size}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.startGameBtn}
          onPress={startGame}
          activeOpacity={0.7}
        >
          <Text style={styles.startGameBtnText}>确认选择</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  const renderStats = () => (
    <View style={styles.statRow}>
      <View style={styles.statPill}>
        <Text style={styles.statLabel}>步数</Text>
        <Text style={styles.statValue}>{moves}</Text>
      </View>
      <View style={styles.statPill}>
        <Text style={styles.statLabel}>时间</Text>
        <Text style={styles.statValue}>{formatTime(seconds)}</Text>
      </View>
      <View style={styles.statPill}>
        <Text style={styles.statLabel}>进度</Text>
        <Text style={styles.statValue}>
          {puzzleType === "irregular"
            ? `${placedIds.size}/${gridSize * gridSize}`
            : DIFFICULTY[difficulty].label}
        </Text>
      </View>
    </View>
  );

  const renderReference = () => (
    <View style={styles.infoPanel}>
      <View style={styles.referenceRow}>
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowPreview(true);
          }}
          style={styles.referenceImageButton}
        >
          <Image
            source={imageSource}
            resizeMode="cover"
            style={styles.referenceImage}
          />
          <View style={styles.previewBadge}>
            <Text style={styles.previewBadgeText}>查看</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.referenceActions}>
          <Text style={styles.referenceTitle}>完整预览原图</Text>
          <Text style={styles.referenceMeta}>
            {PUZZLE_TYPES[puzzleType].label} · {gridSize} × {gridSize}
          </Text>
          <TouchableOpacity
            style={styles.uploadBtn}
            onPress={chooseImage}
            activeOpacity={0.75}
          >
            <Text style={styles.uploadBtnText}>选择图片</Text>
          </TouchableOpacity>
        </View>
      </View>

      {renderStats()}
    </View>
  );

  const renderSquareBoard = () => (
    <>
      <View
        style={[
          styles.board,
          {
            width: BOARD_SIZE,
            height: BOARD_SIZE,
          },
        ]}
      >
        {pieces.map((piece, idx) => (
          <PuzzleTile
            key={`${idx}-${piece}`}
            boardSize={BOARD_SIZE}
            imageSource={imageSource}
            index={idx}
            isSelected={selectedIndex === idx}
            onPress={() => handleTilePress(idx)}
            piece={piece}
            size={gridSize}
          />
        ))}
        <PuzzleGridOverlay
          type="square"
          size={gridSize}
          boardSize={BOARD_SIZE}
        />
      </View>

      <Text style={styles.hintText}>
        {selectedIndex === null
          ? "点击一块拼图选中，再点击另一块交换位置。"
          : `已选中第 ${selectedIndex + 1} 块，再点另一块进行交换。`}
      </Text>
    </>
  );

  const renderIrregularBoard = () => {
    const cell = BOARD_SIZE / gridSize;
    const padding = getPiecePadding(cell);

    return (
      <>
        <Text style={styles.areaTitle}>拼图棋盘</Text>
        <View
          ref={boardRef}
          style={[
            styles.jigsawBoard,
            {
              width: BOARD_SIZE,
              height: BOARD_SIZE,
            },
          ]}
        >
          {jigsawPieces.map((slotPiece, idx) => {
            return (
              <View
                key={`slot-${slotPiece.id}`}
                style={[
                  styles.jigsawSlot,
                  {
                    width: cell,
                    height: cell,
                  },
                ]}
              >
                <View
                  style={[
                    styles.slotShapeWrap,
                    {
                      left: -padding,
                      top: -padding,
                    },
                  ]}
                >
                  <JigsawPieceVisual
                    clipId={`slot-${slotPiece.id}`}
                    gridSize={gridSize}
                    imageSource={imageSource}
                    piece={slotPiece}
                    pieceSize={cell}
                    showImage={false}
                    variant="slot"
                  />
                </View>
              </View>
            );
          })}
          <View style={[styles.placedLayer, styles.noPointerEvents]}>
            {placedPieces.map((placedId, idx) => {
              if (placedId === null) return null;

              const placedPiece = jigsawPieces[placedId];
              const row = Math.floor(idx / gridSize);
              const col = idx % gridSize;

              return (
                <View
                  key={`placed-${placedId}`}
                  style={[
                    styles.placedPiece,
                    {
                      left: col * cell - padding,
                      top: row * cell - padding,
                      width: cell + padding * 2,
                      height: cell + padding * 2,
                    },
                  ]}
                >
                  <JigsawPieceVisual
                    clipId={`placed-${placedId}`}
                    gridSize={gridSize}
                    imageSource={imageSource}
                    piece={placedPiece}
                    pieceSize={cell}
                    showImage
                  />
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.trayHeader}>
          <Text style={styles.areaTitle}>拼图碎片</Text>
          <Text style={styles.trayCount}>剩余 {trayPieces.length} 块</Text>
        </View>
        <View style={styles.trayPanel}>
          {trayPieces.map((piece) => (
            <DraggableTrayPiece
              key={`tray-${piece.id}`}
              dragging={dragState?.pieceId === piece.id}
              gridSize={gridSize}
              imageSource={imageSource}
              onDragEnd={handleIrregularDrop}
              onDragMove={handleDragMove}
              onDragStart={handleDragStart}
              piece={piece}
              pieceSize={trayPieceSize}
            />
          ))}
        </View>

        <Text style={styles.hintText}>
          拖动底部碎片到中间棋盘。只有拖到对应卡槽的位置，凹凸边匹配时才会吸附。
        </Text>
      </>
    );
  };

  const renderFloatingPiece = () => {
    if (!dragState) return null;

    const piece = jigsawPieces[dragState.pieceId];
    const padding = getPiecePadding(dragState.pieceSize);
    const totalSize = dragState.pieceSize + padding * 2;

    return (
      <View
        style={[
          styles.floatingPiece,
          styles.noPointerEvents,
          {
            width: totalSize,
            height: totalSize,
            left: dragState.x - totalSize / 2,
            top: dragState.y - totalSize / 2,
          },
        ]}
      >
        <TrayJigsawPieceVisual
          gridSize={gridSize}
          imageSource={imageSource}
          piece={piece}
          pieceSize={dragState.pieceSize}
        />
      </View>
    );
  };

  const renderGameScreen = () => (
    <ScrollView
      style={styles.gameScroll}
      contentContainerStyle={styles.gameContent}
      showsVerticalScrollIndicator={false}
    >
      {renderReference()}
      {puzzleType === "irregular"
        ? renderIrregularBoard()
        : renderSquareBoard()}
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            if (screen === "game") {
              setScreen("select");
            } else {
              router.back();
            }
          }}
        >
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>拼图</Text>
        <View style={styles.topRight}>
          <TouchableOpacity
            style={styles.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          {screen === "game" && (
            <TouchableOpacity
              style={styles.restartBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                resetGame(gridSize);
              }}
            >
              <Text style={styles.restartText}>↻</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {screen === "select" ? renderSelectScreen() : renderGameScreen()}
      {renderFloatingPiece()}

      {showComplete && (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <Text style={styles.overlayEmoji}>🎉</Text>
            <Text style={styles.overlayTitle}>拼图完成！</Text>
            <Text style={styles.overlaySubtitle}>
              用时 {formatTime(seconds)} · {moves} 步
            </Text>
            <TouchableOpacity
              style={styles.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowComplete(false);
              }}
            >
              <Text style={styles.overlayBtnText}>查看拼图</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                resetGame(gridSize);
              }}
            >
              <Text style={styles.overlayBtnText}>再来一局</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.overlayBackBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowComplete(false);
                setScreen("select");
              }}
            >
              <Text style={styles.overlayBackText}>返回选择</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showPreview} transparent animationType="fade">
        <View style={styles.previewOverlay}>
          <TouchableOpacity
            style={styles.previewBackdrop}
            activeOpacity={1}
            onPress={() => setShowPreview(false)}
          />
          <View style={styles.previewCard}>
            <Image
              source={imageSource}
              resizeMode="contain"
              style={styles.previewLargeImage}
            />
            <TouchableOpacity
              style={styles.previewCloseBtn}
              onPress={() => setShowPreview(false)}
            >
              <Text style={styles.previewCloseText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: HELP_MAX_HEIGHT }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                开始前先选择不规则拼图或方形拼图，再选择简单、适中、困难难度。
                {"\n\n"}
                游戏内默认使用内置图片，也可以点击参考图旁边的“选择图片”上传自己的正方形图片。
                {"\n\n"}
                点击一块拼图选中，再点击另一块交换位置。全部图片碎片回到正确位置后即可通关。
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={styles.helpCloseBtn}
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
  topRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  selectScroll: { flex: 1 },
  selectContent: { padding: 20, paddingBottom: 40 },
  selectSectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#333",
    textAlign: "center",
    marginBottom: 14,
    marginTop: 4,
  },
  modeToggleRow: {
    flexDirection: "row",
    marginBottom: 28,
    backgroundColor: "#eee",
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 20,
  },
  modeToggleBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 11,
    alignItems: "center",
  },
  modeToggleBtnActive: {
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  modeToggleText: { fontSize: 15, fontWeight: "600", color: "#888" },
  modeToggleTextActive: { color: "#333" },
  selectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e0d8c8",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  selectCardActive: {
    borderColor: "#42a5f5",
    backgroundColor: "#e3f2fd",
  },
  selectCardTextBlock: { flex: 1 },
  selectCardTitle: { fontSize: 18, fontWeight: "700", color: "#333" },
  selectCardDesc: { fontSize: 13, color: "#888", marginTop: 4 },
  diffBadge: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  diffBadgeText: { fontSize: 12, fontWeight: "700" },
  startGameBtn: {
    backgroundColor: "#ff4578",
    marginHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 24,
    alignItems: "center",
    marginTop: 20,
    shadowColor: "#ff4578",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  startGameBtnText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  gameScroll: { flex: 1 },
  gameContent: {
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
  },
  infoPanel: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: TRAY_BG,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#eadfcb",
    marginBottom: 14,
  },
  referenceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  referenceImageButton: {
    width: 86,
    height: 86,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  referenceImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#fff",
  },
  previewBadge: {
    position: "absolute",
    right: 4,
    bottom: 4,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  previewBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
  },
  referenceActions: {
    flex: 1,
    minHeight: 86,
    justifyContent: "center",
  },
  referenceTitle: { fontSize: 17, fontWeight: "800", color: "#333" },
  referenceMeta: {
    fontSize: 13,
    color: "#777",
    marginTop: 4,
    marginBottom: 10,
  },
  uploadBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#42a5f5",
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  uploadBtnText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  statRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  statPill: {
    flex: 1,
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  statLabel: { fontSize: 12, color: "#888", marginBottom: 2 },
  statValue: { fontSize: 16, color: "#ff4578", fontWeight: "800" },
  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#fff",
    borderRadius: 18,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 6,
  },
  jigsawBoard: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#eef1f5",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  jigsawSlot: {
    position: "relative",
    backgroundColor: "#f6f8fb",
  },
  slotShapeWrap: {
    position: "absolute",
  },
  placedLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  placedPiece: {
    position: "absolute",
  },
  areaTitle: {
    width: "100%",
    maxWidth: 560,
    color: "#333",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 8,
  },
  trayHeader: {
    width: "100%",
    maxWidth: 560,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    marginBottom: 4,
  },
  trayCount: {
    color: "#777",
    fontSize: 13,
    fontWeight: "700",
  },
  trayPanel: {
    width: "100%",
    maxWidth: 560,
    minHeight: 130,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
    gap: TRAY_GAP,
    backgroundColor: TRAY_BG,
    borderWidth: 1,
    borderColor: "#eadfcb",
    borderRadius: 14,
    padding: TRAY_PADDING,
  },
  trayPiece: {
    alignItems: "center",
    justifyContent: "center",
  },
  pieceImagePatch: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: TRAY_BG,
  },
  piecePatchImage: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  pieceCutoutPatch: {
    position: "absolute",
  },
  trayPieceOutline: {
    ...StyleSheet.absoluteFillObject,
    pointerEvents: "none",
  },
  trayPieceDragging: {
    opacity: 0.28,
  },
  floatingPiece: {
    position: "absolute",
    zIndex: 200,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 12,
  },
  tile: {
    backgroundColor: "#f3f4f6",
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    pointerEvents: "none",
    zIndex: 4,
  },
  noPointerEvents: {
    pointerEvents: "none",
  },
  tileImageClip: {
    width: "100%",
    height: "100%",
    overflow: "hidden",
  },
  tileImage: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  selectedTileBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderColor: "#ff4578",
    backgroundColor: "rgba(255,69,120,0.12)",
    alignItems: "flex-start",
    justifyContent: "flex-start",
  },
  selectedDot: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    overflow: "hidden",
    backgroundColor: "#ff4578",
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
    lineHeight: 18,
  },
  hintText: {
    textAlign: "center",
    color: "#777",
    fontSize: 13,
    marginTop: 14,
    paddingHorizontal: 18,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 34,
    alignItems: "center",
    minWidth: 270,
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
    marginBottom: 16,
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
  previewOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  previewBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  previewCard: {
    width: "100%",
    maxWidth: 620,
    alignItems: "center",
  },
  previewLargeImage: {
    width: Math.min(SW - 36, 620),
    height: Math.min(SW - 36, SH * 0.72, 620),
    borderRadius: 14,
    backgroundColor: "#fff",
  },
  previewCloseBtn: {
    marginTop: 14,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingHorizontal: 28,
    paddingVertical: 10,
  },
  previewCloseText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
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
    maxHeight: SH * 0.72,
    minWidth: 280,
  },
  helpTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 16,
  },
  helpText: { fontSize: 14, color: "#555", lineHeight: 23 },
  helpCloseBtn: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
