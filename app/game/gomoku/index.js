import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useOnline } from "../../../contexts/OnlineContext";
import { getAIMove } from "./gomoku-ai";

const BOARD_SIZE = 15;
const { width } = Dimensions.get("window");
const BOARD_WIDTH = width;
const BOARD_PX = BOARD_WIDTH;
const GRID_LEFT = BOARD_PX * 0.09;
const GRID_RIGHT = BOARD_PX * 0.91;
const GRID_TOP = BOARD_PX * 0.095;
const GRID_BOTTOM = BOARD_PX * 0.88;
const GRID_GAP_X = (GRID_RIGHT - GRID_LEFT) / (BOARD_SIZE - 1);
const GRID_GAP_Y = (GRID_BOTTOM - GRID_TOP) / (BOARD_SIZE - 1);
const GRID_GAP = Math.min(GRID_GAP_X, GRID_GAP_Y);
const PIECE_SIZE = GRID_GAP * 0.9;
const PIECE_GLOW_SIZE = PIECE_SIZE * 1.55;
const PIECE_HIGHLIGHT_SIZE = PIECE_SIZE * 0.28;
const TOUCH_SIZE = GRID_GAP * 1.2;

const SOUND_PLACE = require("../../../assets/audio/yinxiao.mp3");
const SOUND_KUAIDIAN = require("../../../assets/audio/kuaidian.mp3");
const SOUND_NIHAO = require("../../../assets/audio/nihao.mp3");
const GAME_ICON = require("../../../assets/images/icon.png");
const VS_ICON = require("../../../assets/images/nexplay/ui-icons/vs-ring.png");
const FRAME_IMAGE = require("../../../assets/images/gomoku/neon-frame.png");

const COLUMN_LABELS = "ABCDEFGHIJKLMNO".split("");
const STAR_POINTS = [
  [3, 3],
  [3, 11],
  [7, 7],
  [11, 3],
  [11, 11],
];

const PHRASES = [
  { label: "快点", audio: SOUND_KUAIDIAN, key: "kuaidian" },
  { label: "你好", audio: SOUND_NIHAO, key: "nihao" },
];

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const MODE = { SELECT: "select", LOCAL: "local", AI: "ai", ONLINE: "online" };

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function createBoard() {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array(BOARD_SIZE).fill(EMPTY),
  );
}

function checkWin(board, row, col, player) {
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1;
    for (let i = 1; i < 5; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      if (
        r >= 0 &&
        r < BOARD_SIZE &&
        c >= 0 &&
        c < BOARD_SIZE &&
        board[r][c] === player
      )
        count++;
      else break;
    }
    for (let i = 1; i < 5; i++) {
      const r = row - dr * i;
      const c = col - dc * i;
      if (
        r >= 0 &&
        r < BOARD_SIZE &&
        c >= 0 &&
        c < BOARD_SIZE &&
        board[r][c] === player
      )
        count++;
      else break;
    }
    if (count >= 5) return true;
  }
  return false;
}

function findWinLine(board, row, col, player) {
  for (const [dr, dc] of DIRECTIONS) {
    const line = [[row, col]];
    for (let i = 1; i < 5; i++) {
      const r = row + dr * i;
      const c = col + dc * i;
      if (
        r >= 0 &&
        r < BOARD_SIZE &&
        c >= 0 &&
        c < BOARD_SIZE &&
        board[r][c] === player
      )
        line.push([r, c]);
      else break;
    }
    for (let i = 1; i < 5; i++) {
      const r = row - dr * i;
      const c = col - dc * i;
      if (
        r >= 0 &&
        r < BOARD_SIZE &&
        c >= 0 &&
        c < BOARD_SIZE &&
        board[r][c] === player
      )
        line.unshift([r, c]);
      else break;
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function Piece({ row, col, color, isNew }) {
  const scale = useSharedValue(isNew ? 0 : 1);
  const opacity = useSharedValue(isNew ? 0 : 1);
  const lift = useSharedValue(isNew ? -GRID_GAP * 0.65 : 0);

  useEffect(() => {
    if (!isNew) return;

    scale.value = withSpring(1, { damping: 11, stiffness: 180 });
    opacity.value = withTiming(1, {
      duration: 140,
      easing: Easing.out(Easing.quad),
    });
    lift.value = withSpring(0, { damping: 10, stiffness: 160 });
  }, [isNew, lift, opacity, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: lift.value }, { scale: scale.value }],
  }));
  const isBlack = color === BLACK;

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: GRID_LEFT + col * GRID_GAP_X - PIECE_SIZE / 2,
          top: GRID_TOP + row * GRID_GAP_Y - PIECE_SIZE / 2,
        },
        animStyle,
      ]}
    >
      <View
        style={[
          styles.pieceGlow,
          {
            backgroundColor: isBlack
              ? "rgba(67, 174, 255, 0.28)"
              : "rgba(205, 125, 255, 0.36)",
          },
        ]}
      />
      <View
        style={[
          styles.pieceCore,
          isBlack ? styles.blackPiece : styles.whitePiece,
        ]}
      >
        <View
          style={[
            styles.pieceShade,
            isBlack ? styles.blackPieceShade : styles.whitePieceShade,
          ]}
        />
        <View
          style={[
            styles.pieceHighlight,
            isBlack ? styles.blackPieceHighlight : styles.whitePieceHighlight,
          ]}
        />
        <View
          style={[
            styles.pieceRim,
            {
              borderColor: isBlack
                ? "rgba(98, 206, 255, 0.72)"
                : "rgba(255, 255, 255, 0.86)",
            },
          ]}
        />
      </View>
    </Animated.View>
  );
}

function Board({ board, winLine, lastMove, canPlace, onCellPress }) {
  return (
    <View style={styles.board}>
      <View style={styles.boardWash} />
      <Image source={FRAME_IMAGE} style={styles.boardFrameImage} />

      {COLUMN_LABELS.map((label, index) => (
        <Text
          key={`top-label-${label}`}
          style={[
            styles.coordLabel,
            styles.colLabel,
            {
              left: GRID_LEFT + index * GRID_GAP_X - GRID_GAP_X / 2,
              top: GRID_TOP - GRID_GAP_Y * 1.08,
              width: GRID_GAP_X,
            },
          ]}
        >
          {label}
        </Text>
      ))}
      {COLUMN_LABELS.map((label, index) => (
        <Text
          key={`bottom-label-${label}`}
          style={[
            styles.coordLabel,
            styles.colLabel,
            {
              left: GRID_LEFT + index * GRID_GAP_X - GRID_GAP_X / 2,
              top: GRID_BOTTOM + GRID_GAP_Y * 0.42,
              width: GRID_GAP_X,
            },
          ]}
        >
          {label}
        </Text>
      ))}
      {Array.from({ length: BOARD_SIZE }, (_, index) => (
        <Text
          key={`left-label-${index}`}
          style={[
            styles.coordLabel,
            styles.rowLabel,
            {
              left: GRID_LEFT - GRID_GAP_X * 1.18,
              top: GRID_TOP + index * GRID_GAP_Y - GRID_GAP_Y / 2,
              height: GRID_GAP_Y,
            },
          ]}
        >
          {index + 1}
        </Text>
      ))}
      {Array.from({ length: BOARD_SIZE }, (_, index) => (
        <Text
          key={`right-label-${index}`}
          style={[
            styles.coordLabel,
            styles.rowLabel,
            {
              left: GRID_RIGHT + GRID_GAP_X * 0.54,
              top: GRID_TOP + index * GRID_GAP_Y - GRID_GAP_Y / 2,
              height: GRID_GAP_Y,
            },
          ]}
        >
          {index + 1}
        </Text>
      ))}

      {Array.from({ length: BOARD_SIZE }, (_, index) => (
        <View key={`h-glow-${index}`}>
          <View
            style={[
              styles.gridLineGlowH,
              {
                left: GRID_LEFT,
                top: GRID_TOP + index * GRID_GAP_Y - 1,
                width: GRID_RIGHT - GRID_LEFT,
              },
            ]}
          />
          <View
            style={[
              styles.gridLineH,
              {
                left: GRID_LEFT,
                top: GRID_TOP + index * GRID_GAP_Y,
                width: GRID_RIGHT - GRID_LEFT,
              },
            ]}
          />
        </View>
      ))}
      {Array.from({ length: BOARD_SIZE }, (_, index) => (
        <View key={`v-glow-${index}`}>
          <View
            style={[
              styles.gridLineGlowV,
              {
                left: GRID_LEFT + index * GRID_GAP_X - 1,
                top: GRID_TOP,
                height: GRID_BOTTOM - GRID_TOP,
              },
            ]}
          />
          <View
            style={[
              styles.gridLineV,
              {
                left: GRID_LEFT + index * GRID_GAP_X,
                top: GRID_TOP,
                height: GRID_BOTTOM - GRID_TOP,
              },
            ]}
          />
        </View>
      ))}

      {STAR_POINTS.map(([r, c]) => (
        <View
          key={`star-${r}-${c}`}
          style={[
            styles.starPoint,
            {
              left: GRID_LEFT + c * GRID_GAP_X - 6,
              top: GRID_TOP + r * GRID_GAP_Y - 6,
            },
          ]}
        />
      ))}

      {/* 可点击格子 */}
      {Array.from({ length: BOARD_SIZE }, (_, r) =>
        Array.from({ length: BOARD_SIZE }, (_, c) => (
          <TouchableOpacity
            key={`cell-${r}-${c}`}
            style={[
              styles.cell,
              {
                left: GRID_LEFT + c * GRID_GAP_X - TOUCH_SIZE / 2,
                top: GRID_TOP + r * GRID_GAP_Y - TOUCH_SIZE / 2,
              },
            ]}
            onPress={() =>
              canPlace && board[r][c] === EMPTY && onCellPress(r, c)
            }
            activeOpacity={0.5}
          />
        )),
      )}

      {/* 已落棋子 */}
      {board.map((row, rIdx) =>
        row.map((cell, cIdx) =>
          cell !== EMPTY ? (
            <Piece
              key={`piece-${rIdx}-${cIdx}`}
              row={rIdx}
              col={cIdx}
              color={cell}
              isNew={lastMove && lastMove.row === rIdx && lastMove.col === cIdx}
            />
          ) : null,
        ),
      )}

      {/* 获胜连线高亮 */}
      {winLine &&
        winLine.map(([r, c], i) => (
          <View
            key={`win-${i}`}
            style={[
              styles.winDot,
              {
                left: GRID_LEFT + c * GRID_GAP_X - 4,
                top: GRID_TOP + r * GRID_GAP_Y - 4,
              },
            ]}
          />
        ))}
    </View>
  );
}

function PlayerCard({ name, score, side, active }) {
  return (
    <View
      style={[
        styles.playerCard,
        side === "left" ? styles.playerCardLeft : styles.playerCardRight,
        active && styles.playerCardActive,
      ]}
    >
      <Image source={GAME_ICON} style={styles.playerAvatar} />
      <View style={styles.playerCopy}>
        <Text style={styles.playerName} numberOfLines={1}>
          {name}
        </Text>
        <Text
          style={[styles.playerScore, side === "right" && styles.rivalScore]}
        >
          {score}
        </Text>
      </View>
    </View>
  );
}

function ModeSelect({ onSelect }) {
  return (
    <ScrollView
      style={styles.modeContainer}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <Text style={styles.modeTitle}>选择模式</Text>

      <TouchableOpacity
        style={[styles.modeCard, { backgroundColor: "#FFF8ED" }]}
        onPress={() => onSelect(MODE.LOCAL)}
        activeOpacity={0.7}
      >
        <Text style={styles.modeEmoji}>👥</Text>
        <View>
          <Text style={styles.modeName}>本地双人</Text>
          <Text style={styles.modeDesc}>两位玩家同机对弈</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.modeCard, { backgroundColor: "#EEF4FF" }]}
        onPress={() => onSelect(MODE.AI)}
        activeOpacity={0.7}
      >
        <Text style={styles.modeEmoji}>🤖</Text>
        <View>
          <Text style={styles.modeName}>人机对战</Text>
          <Text style={styles.modeDesc}>与 AI 机器人对弈</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.modeCard, { backgroundColor: "#F3F0FF" }]}
        onPress={() => onSelect(MODE.ONLINE)}
        activeOpacity={0.7}
      >
        <Text style={styles.modeEmoji}>🌐</Text>
        <View>
          <Text style={styles.modeName}>联机对战</Text>
          <Text style={styles.modeDesc}>在线匹配其他玩家</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.lanGuide}>
        <Text style={styles.lanGuideTitle}>📡 两台真机如何联机？</Text>
        <Text style={styles.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{"\n"}
          2. 电脑启动服务器：cd server && node gomoku-server.js{"\n"}
          3. 游戏列表右上角「联机」按钮配置服务器 IP{"\n"}
          4. 两台手机都连接后，进入游戏选「联机对战」{"\n"}
          5. 自动匹配对手，黑方先行！
        </Text>
        <Text style={styles.lanNote}>
          联机连接入口在游戏列表页面右上角，一次连接所有联机游戏共用。
        </Text>
      </View>
    </ScrollView>
  );
}

function OnlineWaiting({ onCancel }) {
  return (
    <View style={styles.waitingContainer}>
      <ActivityIndicator size="large" color="#42a5f5" />
      <Text style={styles.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
        <Text style={styles.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
}

function Overlay({ title, subtitle, onRestart, onRestartLabel, onBack }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>
          {title.includes("获胜") ? "🎉" : title.includes("平局") ? "🤝" : "💥"}
        </Text>
        <Text style={styles.overlayTitle}>{title}</Text>
        {subtitle && <Text style={styles.overlaySubtitle}>{subtitle}</Text>}
        {onRestart && (
          <TouchableOpacity style={styles.overlayBtn} onPress={onRestart}>
            <Text style={styles.overlayBtnText}>
              {onRestartLabel || "再来一局"}
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.overlayBackBtn} onPress={onBack}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function GomokuGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [board, setBoard] = useState(createBoard);
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [winLine, setWinLine] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [moveCount, setMoveCount] = useState(0);

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: opponentRestart,
    restartSent,
    joinGame,
    sendMove: ctxSendMove,
    sendPhrase: ctxSendPhrase,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useOnline();

  const historyRef = useRef([]);
  const launchHandledRef = useRef(false);
  const soundRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;
  const currentPlayerRef = useRef(currentPlayer);
  currentPlayerRef.current = currentPlayer;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;
  const moveCountRef = useRef(moveCount);
  moveCountRef.current = moveCount;

  const canUndo = gameMode === MODE.LOCAL && !winner;
  const isMyOnlineTurn =
    (myColor === "black" && currentPlayer === BLACK) ||
    (myColor === "white" && currentPlayer === WHITE);

  const canPlace = useMemo(() => {
    if (winner) return false;
    if (gameMode === MODE.SELECT) return false;
    if (gameMode === MODE.ONLINE)
      return isMyOnlineTurn && onlineStatus === "playing";
    if (gameMode === MODE.AI) return currentPlayer === BLACK;
    return true;
  }, [winner, gameMode, currentPlayer, isMyOnlineTurn, onlineStatus]);

  // 加载落子音效
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_PLACE, {
          volume: 0.5,
        });
        if (mounted) soundRef.current = sound;
      } catch {}
    })();
    return () => {
      mounted = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    };
  }, []);

  const playPlaceSound = useCallback(async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.replayAsync();
      } catch {}
    }
  }, []);

  const phraseSoundRef = useRef(null);

  const playPhrase = useCallback(async (key) => {
    const phrase = PHRASES.find((p) => p.key === key);
    if (!phrase) return;
    try {
      const { sound } = await Audio.Sound.createAsync(phrase.audio, {
        volume: 0.7,
      });
      phraseSoundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.didJustFinish) {
          try {
            sound.unloadAsync();
          } catch {}
          phraseSoundRef.current = null;
        }
      });
      await sound.playAsync();
    } catch {}
  }, []);

  // AI 回合
  useEffect(() => {
    if (
      gameMode !== MODE.AI ||
      winnerRef.current ||
      currentPlayerRef.current !== WHITE
    )
      return;

    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((r) => [...r]);
      const [aiRow, aiCol] = getAIMove(curBoard);
      curBoard[aiRow][aiCol] = WHITE;
      historyRef.current.push({ row: aiRow, col: aiCol });

      setBoard(curBoard);
      setLastMove({ row: aiRow, col: aiCol });
      setMoveCount((c) => c + 1);
      playPlaceSound();

      if (checkWin(curBoard, aiRow, aiCol, WHITE)) {
        setWinner(WHITE);
        setWinLine(findWinLine(curBoard, aiRow, aiCol, WHITE));
        return;
      }

      if (moveCount + 1 >= BOARD_SIZE * BOARD_SIZE) {
        setWinner("draw");
        return;
      }

      setCurrentPlayer(BLACK);
    }, 300);

    return () => clearTimeout(timer);
  }, [gameMode, currentPlayer, winner, moveCount, playPlaceSound]);

  const handleMove = useCallback(
    (row, col) => {
      if (boardRef.current[row][col] !== EMPTY || winnerRef.current) return;

      const curPlayer = currentPlayerRef.current;
      const newBoard = boardRef.current.map((r) => [...r]);
      newBoard[row][col] = curPlayer;
      historyRef.current.push({ row, col });

      setBoard(newBoard);
      setLastMove({ row, col });
      setMoveCount((c) => c + 1);
      playPlaceSound();

      if (checkWin(newBoard, row, col, curPlayer)) {
        setWinner(curPlayer);
        setWinLine(findWinLine(newBoard, row, col, curPlayer));
        if (gameModeRef.current === MODE.ONLINE) {
          ctxSendMove(row, col, true);
        }
        return;
      }

      if (moveCount + 1 >= BOARD_SIZE * BOARD_SIZE) {
        setWinner("draw");
        if (gameModeRef.current === MODE.ONLINE) {
          ctxSendMove(row, col, false);
        }
        return;
      }

      if (gameModeRef.current === MODE.ONLINE) {
        ctxSendMove(row, col, false);
      }

      setCurrentPlayer(curPlayer === BLACK ? WHITE : BLACK);
    },
    [moveCount, ctxSendMove, playPlaceSound],
  );

  const undo = useCallback(() => {
    if (!canUndo || historyRef.current.length === 0) return;
    const last = historyRef.current.pop();
    const newBoard = board.map((r) => [...r]);
    newBoard[last.row][last.col] = EMPTY;
    setBoard(newBoard);
    setLastMove(null);
    setMoveCount((c) => c - 1);
    setCurrentPlayer((p) => (p === BLACK ? WHITE : BLACK));
  }, [canUndo, board]);

  const restartGame = useCallback(() => {
    setBoard(createBoard());
    setCurrentPlayer(BLACK);
    setWinner(null);
    setWinLine(null);
    setLastMove(null);
    setMoveCount(0);
    historyRef.current = [];
  }, []);

  // 联机重新开始：发送/接受
  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (opponentRestart) {
      acceptRestart();
      restartGame();
    } else if (!restartSent) {
      offerRestart();
    }
  }, [
    gameMode,
    opponentRestart,
    restartSent,
    restartGame,
    acceptRestart,
    offerRestart,
  ]);

  // 进入联机模式：直接加入 gomoku 队列
  const enterOnline = useCallback(() => {
    if (onlineStatus === "idle") {
      alert("请先在游戏列表右上角连接联机服务器");
      return;
    }
    if (onlineStatus === "playing") {
      alert("当前已有对局进行中");
      return;
    }
    setGameMode(MODE.ONLINE);
    joinGame("gomoku", {
      onMove: (data) => {
        const curBoard = boardRef.current.map((r) => [...r]);
        const opponentColor = myColorRef.current === "black" ? WHITE : BLACK;
        curBoard[data.row][data.col] = opponentColor;
        setBoard(curBoard);
        setLastMove({ row: data.row, col: data.col });
        const newCount = moveCountRef.current + 1;
        setMoveCount(newCount);
        setCurrentPlayer(myColorRef.current === "black" ? BLACK : WHITE);
        try {
          playPlaceSound();
        } catch {}
        // 检测平局：棋盘下满且无胜负
        if (newCount >= BOARD_SIZE * BOARD_SIZE) {
          setWinner("draw");
        }
      },
      onGameStart: () => {
        restartGame();
      },
      onGameOver: (data) => {
        // 服务器发来的是 "black"/"white" 字符串，转为数字常量
        setWinner(data.winner === "black" ? BLACK : WHITE);
      },
      onPhrase: (data) => {
        playPhrase(data.key);
      },
    });
  }, [onlineStatus, joinGame, restartGame, playPlaceSound, playPhrase]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    router.back();
  }, [leaveGame]);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert("退出对战", "确定要退出当前对局吗？", [
        { text: "取消", style: "cancel" },
        {
          text: "确定退出",
          style: "destructive",
          onPress: () => {
            leaveGame();
            router.back();
          },
        },
      ]);
      return;
    }
    router.back();
  };

  // 联机中对手离开
  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert("对手已退出", "对手已退出对战，你获胜了！", [
        {
          text: "确定",
          onPress: () => {
            leaveGame();
            router.back();
          },
        },
      ]);
    }
  }, [opponentLeft, leaveGame]);

  const colorLabel = (c) => (c === BLACK ? "黑棋" : "白棋");
  const lastMoveColor = lastMove ? board[lastMove.row][lastMove.col] : null;
  const lastMoveText = lastMove
    ? `${colorLabel(lastMoveColor)} 落子：${COLUMN_LABELS[lastMove.col]}${lastMove.row + 1}`
    : "点击棋盘交点直接落子";
  const statusText = winner
    ? winner === "draw"
      ? "平局"
      : `${colorLabel(winner)}获胜`
    : gameMode === MODE.ONLINE
      ? isMyOnlineTurn
        ? "轮到你"
        : "等待对手"
      : `当前：${colorLabel(currentPlayer)}${gameMode === MODE.AI && currentPlayer === WHITE ? " AI 思考中" : ""}`;
  const opponentName =
    gameMode === MODE.AI ? "AI" : gameMode === MODE.ONLINE ? "对手" : "玩家2";
  const opponentScore = gameMode === MODE.AI ? "980" : "0";
  const playerScore = moveCount.toString();

  const resign = useCallback(() => {
    if (winnerRef.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (gameModeRef.current === MODE.ONLINE) {
      leaveGame();
      router.back();
      return;
    }
    setWinner(currentPlayerRef.current === BLACK ? WHITE : BLACK);
  }, [leaveGame]);

  // ==== 渲染 ====

  // 模式选择
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={handleBack}>
            <Text style={styles.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={styles.title}>五子棋</Text>
          <View style={{ width: 50 }} />
        </View>
        <ModeSelect
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              enterOnline();
            } else {
              restartGame();
              setGameMode(mode);
            }
          }}
        />
      </SafeAreaView>
    );
  }

  // 联机等待中
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={cancelMatch}>
            <Text style={styles.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={styles.title}>五子棋</Text>
          <View style={{ width: 50 }} />
        </View>
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  // 游戏进行中
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.matchHeader}>
        <PlayerCard
          name="玩家"
          score={playerScore}
          side="left"
          active={!winner && currentPlayer === BLACK}
        />
        <View style={styles.vsStack}>
          <Image source={VS_ICON} style={styles.vsImage} />
          <Text style={styles.matchClock}>09:45</Text>
        </View>
        <PlayerCard
          name={opponentName}
          score={opponentScore}
          side="right"
          active={!winner && currentPlayer === WHITE}
        />
      </View>

      <View style={styles.boardWrap}>
        <Board
          board={board}
          winLine={winLine}
          lastMove={lastMove}
          canPlace={canPlace}
          onCellPress={handleMove}
        />
      </View>

      <View style={styles.bottomPanel}>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionButton, !canUndo && styles.actionDisabled]}
            onPress={undo}
            disabled={!canUndo}
          >
            <Text style={styles.actionText}>悔棋</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={() => {}}>
            <Text style={styles.actionText}>提示</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (gameMode === MODE.ONLINE) {
                ctxSendPhrase(PHRASES[1].key);
              }
              playPhrase(PHRASES[1].key);
            }}
          >
            <Text style={styles.actionText}>表情</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.resignButton]}
            onPress={resign}
          >
            <Text style={[styles.actionText, styles.resignText]}>投降</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.moveLog}>
          <Text style={styles.moveLogText}>{lastMoveText}</Text>
          <Text style={styles.statusHint}>{statusText}</Text>
        </View>
      </View>

      {winner && (
        <Overlay
          title={winner === "draw" ? "平局！" : `${colorLabel(winner)} 获胜！`}
          subtitle={
            gameMode === MODE.ONLINE
              ? (myColor === "black" && winner === BLACK) ||
                (myColor === "white" && winner === WHITE)
                ? "你赢了！"
                : "你输了"
              : null
          }
          onRestart={
            gameMode === MODE.ONLINE ? handleOnlineRestart : restartGame
          }
          onRestartLabel={
            gameMode === MODE.ONLINE
              ? opponentRestart
                ? "同意重新开始"
                : restartSent
                  ? "已发送重新开始请求"
                  : "重新开始"
              : "再来一局"
          }
          onBack={handleBack}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#050611" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: "#39e7ff", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#fff" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  undoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#e8e0cc",
  },
  undoText: { fontSize: 14, color: "#666", fontWeight: "600" },
  restartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  restartText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  matchHeader: {
    height: 132,
    paddingTop: 16,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  playerCard: {
    width: "34%",
    minWidth: 120,
    height: 88,
    borderRadius: 22,
    borderWidth: 1.5,
    backgroundColor: "rgba(17, 18, 42, 0.94)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 10,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
  },
  playerCardLeft: {
    borderColor: "#24ecff",
    shadowColor: "#24ecff",
  },
  playerCardRight: {
    borderColor: "#ff4f82",
    shadowColor: "#ff4f82",
  },
  playerCardActive: {
    backgroundColor: "rgba(29, 35, 72, 0.98)",
  },
  playerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  playerCopy: {
    flex: 1,
    minWidth: 0,
  },
  playerName: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "900",
  },
  playerScore: {
    color: "#1ee7ff",
    fontSize: 16,
    fontWeight: "900",
    marginTop: 5,
  },
  rivalScore: {
    color: "#ff4f82",
  },
  vsStack: {
    width: "25%",
    alignItems: "center",
    marginTop: -2,
  },
  vsImage: {
    width: 108,
    height: 78,
    resizeMode: "contain",
  },
  matchClock: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "500",
    marginTop: -8,
  },

  // 模式选择
  modeContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  modeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    gap: 16,
  },
  modeEmoji: { fontSize: 36 },
  modeName: { fontSize: 18, fontWeight: "700", color: "#333" },
  modeDesc: { fontSize: 13, color: "#888", marginTop: 4 },

  // 联机配置
  onlineSection: {
    marginTop: 8,
  },
  onlineCard: {
    marginTop: 12,
  },
  serverLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
    marginBottom: 8,
  },
  serverRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  serverPrefix: {
    fontSize: 15,
    fontWeight: "600",
    color: "#888",
    marginRight: 2,
  },
  serverInput: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
    borderWidth: 1,
    borderColor: "#e0d8c8",
    minWidth: 60,
  },
  serverSuffix: {
    fontSize: 15,
    fontWeight: "600",
    color: "#888",
    marginLeft: 2,
  },
  serverHint: {
    fontSize: 12,
    color: "#aaa",
    marginTop: 6,
    marginBottom: 4,
  },
  lanGuide: {
    marginTop: 28,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e0e0e0",
  },
  lanGuideTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#333",
    marginBottom: 10,
  },
  lanGuideText: {
    fontSize: 13,
    color: "#555",
    lineHeight: 22,
  },
  lanCode: {
    fontFamily: "monospace",
    backgroundColor: "#f5f5f5",
    color: "#e04040",
  },
  lanNote: {
    fontSize: 12,
    color: "#999",
    marginTop: 10,
    lineHeight: 18,
  },

  // 等待匹配
  waitingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
  },
  waitingText: { fontSize: 18, color: "#666", fontWeight: "600" },
  cancelBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: "#e0e0e0",
  },
  cancelBtnText: { fontSize: 16, color: "#666", fontWeight: "600" },

  // 棋盘
  scrollH: { alignItems: "center", justifyContent: "center" },
  scrollV: { alignItems: "center", justifyContent: "center" },
  boardWrap: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomPanel: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    gap: 14,
  },
  actionRow: {
    flexDirection: "row",
    gap: 14,
  },
  actionButton: {
    flex: 1,
    height: 76,
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: "rgba(139, 154, 190, 0.86)",
    backgroundColor: "rgba(13, 15, 33, 0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  actionDisabled: {
    opacity: 0.45,
  },
  actionText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "900",
  },
  resignButton: {
    borderColor: "rgba(255, 82, 108, 0.82)",
  },
  resignText: {
    color: "#ff647a",
  },
  moveLog: {
    minHeight: 66,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(74, 91, 152, 0.86)",
    backgroundColor: "rgba(13, 18, 43, 0.94)",
    paddingHorizontal: 20,
    paddingVertical: 12,
    justifyContent: "center",
  },
  moveLogText: {
    color: "#d7def6",
    fontSize: 17,
    fontWeight: "600",
  },
  statusHint: {
    color: "#22e7ff",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 8,
  },
  board: {
    width: BOARD_PX,
    height: BOARD_PX,
    backgroundColor: "#070214",
    borderRadius: 0,
    overflow: "hidden",
  },
  // 棋盘底色：承托发光线和透明边框图。
  boardWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(30, 9, 68, 0.55)",
  },
  // 棋盘边框：透明 PNG，只负责四周赛博发光装饰。
  boardFrameImage: {
    position: "absolute",
    left: 0,
    top: 0,
    width: BOARD_PX,
    height: BOARD_PX,
    resizeMode: "stretch",
  },
  // 棋盘坐标：顶部/底部 A-O，左右 1-15。
  coordLabel: {
    position: "absolute",
    color: "#f4ddff",
    fontWeight: "800",
    fontSize: Math.max(11, GRID_GAP * 0.5),
    textShadowColor: "#8b35ff",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  colLabel: {
    textAlign: "center",
  },
  rowLabel: {
    width: GRID_GAP_X * 0.9,
    textAlign: "center",
    textAlignVertical: "center",
  },
  // 网格线光晕：比实际线条略粗，用来制造霓虹扩散感。
  gridLineGlowH: {
    position: "absolute",
    height: 2,
    backgroundColor: "rgba(162, 85, 255, 0.16)",
    shadowColor: "#a855ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 3,
  },
  // 网格线主体：保持细线，避免棋盘过亮。
  gridLineH: {
    position: "absolute",
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(230, 218, 255, 0.74)",
    shadowColor: "#b451ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
  },
  gridLineGlowV: {
    position: "absolute",
    width: 2,
    backgroundColor: "rgba(162, 85, 255, 0.16)",
    shadowColor: "#a855ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 3,
  },
  // 网格线主体：纵线。
  gridLineV: {
    position: "absolute",
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(230, 218, 255, 0.74)",
    shadowColor: "#b451ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
  },
  // 星位点：只保留五子棋关键定位点，不显示每个交点小点。
  starPoint: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#080415",
    borderWidth: 1.5,
    borderColor: "#f6e6ff",
    shadowColor: "#b451ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
  },
  // 点击热区：透明触摸层，覆盖每个交点用于单击落子。
  cell: {
    position: "absolute",
    width: TOUCH_SIZE,
    height: TOUCH_SIZE,
  },
  // 棋子外层：负责定位、尺寸和落子动画容器。
  piece: {
    position: "absolute",
    width: PIECE_SIZE,
    height: PIECE_SIZE,
    borderRadius: PIECE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  // 棋子光晕：独立于棋子主体，营造悬浮发光效果。
  pieceGlow: {
    position: "absolute",
    width: PIECE_GLOW_SIZE,
    height: PIECE_GLOW_SIZE,
    borderRadius: PIECE_GLOW_SIZE / 2,
    shadowColor: "#9b5cff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
    elevation: 8,
  },
  // 棋子主体：圆形 3D 基底，承载阴影、反光和描边。
  pieceCore: {
    width: PIECE_SIZE,
    height: PIECE_SIZE,
    borderRadius: PIECE_SIZE / 2,
    borderWidth: 1.5,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 10,
  },
  blackPiece: {
    backgroundColor: "#101521",
    borderColor: "rgba(93, 210, 255, 0.78)",
  },
  whitePiece: {
    backgroundColor: "#f7f4ff",
    borderColor: "rgba(185, 128, 255, 0.9)",
  },
  // 棋子暗面：偏移的内层圆，模拟球面体积。
  pieceShade: {
    position: "absolute",
    left: "7%",
    top: "8%",
    width: "88%",
    height: "88%",
    borderRadius: PIECE_SIZE / 2,
  },
  blackPieceShade: {
    backgroundColor: "rgba(43, 60, 94, 0.72)",
  },
  whitePieceShade: {
    backgroundColor: "rgba(203, 188, 255, 0.72)",
  },
  // 棋子高光：左上小光斑，增强 3D 质感。
  pieceHighlight: {
    position: "absolute",
    left: "22%",
    top: "15%",
    width: PIECE_HIGHLIGHT_SIZE,
    height: PIECE_HIGHLIGHT_SIZE,
    borderRadius: PIECE_HIGHLIGHT_SIZE / 2,
  },
  blackPieceHighlight: {
    backgroundColor: "rgba(148, 230, 255, 0.78)",
  },
  whitePieceHighlight: {
    backgroundColor: "rgba(255, 255, 255, 0.95)",
  },
  // 棋子边缘线：内圈细描边，让黑白棋在发光棋盘上更清晰。
  pieceRim: {
    position: "absolute",
    left: 2,
    top: 2,
    right: 2,
    bottom: 2,
    borderRadius: PIECE_SIZE / 2,
    borderWidth: 1,
  },
  winDot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ff4578",
    zIndex: 10,
  },

  // 覆盖层
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  overlayCard: {
    backgroundColor: "rgba(255,255,255,0.92)",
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
});
