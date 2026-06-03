import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  InteractionManager,
  Modal,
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
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import LanRoomModal from "../../../components/game/LanRoomModal";
import ScaledGameBoard, {
  useGameBoardScale,
} from "../../../components/game/ScaledGameBoard";
import { sharedStyles } from "../../../constants/gameStyles";
import { useLan } from "../../../contexts/LanContext";
import { backWithoutExitConfirm } from "../../../hooks/useExitConfirm";
import { addGameReward } from "../../../utils/storage";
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
const PIECE_GLOW_SIZE = PIECE_SIZE * 1.06;
const PIECE_HIGHLIGHT_SIZE = PIECE_SIZE * 0.28;
const TOUCH_SIZE = GRID_GAP * 1.28;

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

const MODE = { LOCAL: "local", AI: "ai", ONLINE: "online" };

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

const Piece = memo(function Piece({ row, col, color, isNew }) {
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
});

const StaticBoardLayer = memo(function StaticBoardLayer() {
  return (
    <>
      <View pointerEvents="none" style={styles.boardWash} />
      <Image
        pointerEvents="none"
        source={FRAME_IMAGE}
        style={styles.boardFrameImage}
      />

      {COLUMN_LABELS.map((label, index) => (
        <Text
          pointerEvents="none"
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
          pointerEvents="none"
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
          pointerEvents="none"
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
          pointerEvents="none"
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
        <View pointerEvents="none" key={`h-glow-${index}`}>
          <View
            pointerEvents="none"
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
            pointerEvents="none"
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
        <View pointerEvents="none" key={`v-glow-${index}`}>
          <View
            pointerEvents="none"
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
            pointerEvents="none"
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
          pointerEvents="none"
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
    </>
  );
});

const TouchLayer = memo(function TouchLayer({ canPlace, onCellPress }) {
  return (
    <>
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
            onPress={canPlace ? () => onCellPress(r, c) : undefined}
            activeOpacity={0.5}
          />
        )),
      )}
    </>
  );
});

const PiecesLayer = memo(function PiecesLayer({ board, lastMove }) {
  return (
    <>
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
    </>
  );
});

const WinLineLayer = memo(function WinLineLayer({ winLine }) {
  if (!winLine) return null;
  return (
    <>
      {winLine.map(([r, c], i) => (
        <View
          pointerEvents="none"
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
    </>
  );
});

const Board = memo(function Board({
  board,
  winLine,
  lastMove,
  canPlace,
  onCellPress,
}) {
  return (
    <View
      style={styles.board}
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
    >
      <StaticBoardLayer />
      <TouchLayer canPlace={canPlace} onCellPress={onCellPress} />
      <PiecesLayer board={board} lastMove={lastMove} />
      <WinLineLayer winLine={winLine} />
    </View>
  );
});

const PlayerCard = memo(function PlayerCard({ name, score, side, active }) {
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
});

const OnlineWaiting = memo(function OnlineWaiting({ onCancel }) {
  return (
    <View style={styles.waitingContainer}>
      <ActivityIndicator size="large" color="#42a5f5" />
      <Text style={styles.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
        <Text style={styles.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
});

const Overlay = memo(function Overlay({
  result,
  subtitle,
  onRestart,
  onRestartLabel,
  onBack,
  onClose,
}) {
  const rewardCoins = result === "win" ? 10 : 5;
  const rewardExp = result === "win" ? 10 : 5;

  return (
    <GameResultOverlay
      result={result}
      subtitle={subtitle}
      onClose={onClose}
      primaryLabel={onRestartLabel || "再来一局"}
      onPrimaryPress={onRestart}
      secondaryLabel="返回首页"
      onSecondaryPress={onBack}
      reward={{ coins: rewardCoins, exp: rewardExp }}
    />
  );
});

export default function GomokuGame() {
  const boardScale = useGameBoardScale(BOARD_PX, BOARD_PX, {
    reservedHeight: 260,
    horizontalPadding: 12,
  });
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(createBoard);
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  const [winLine, setWinLine] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [moveCount, setMoveCount] = useState(0);
  const [showPhraseModal, setShowPhraseModal] = useState(false);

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
  } = useLan();

  const historyRef = useRef([]);
  const launchHandledRef = useRef(false);
  const rewardGivenRef = useRef(false);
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
    if (!gameMode) return false;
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

  const finishGame = useCallback((result, line = null) => {
    setWinner(result);
    setWinLine(line);
    setShowResultOverlay(true);
  }, []);

  // AI 回合：等当前落子动画/触摸反馈完成后再算，减少主线程瞬间卡顿。
  useEffect(() => {
    if (
      gameMode !== MODE.AI ||
      winnerRef.current ||
      currentPlayerRef.current !== WHITE
    )
      return;

    const timer = setTimeout(() => {
      const task = InteractionManager.runAfterInteractions(() => {
        if (
          gameModeRef.current !== MODE.AI ||
          winnerRef.current ||
          currentPlayerRef.current !== WHITE
        )
          return;

        const curBoard = boardRef.current.map((r) => [...r]);
        const [aiRow, aiCol] = getAIMove(curBoard);

        if (curBoard[aiRow]?.[aiCol] !== EMPTY) return;

        curBoard[aiRow][aiCol] = WHITE;
        historyRef.current.push({ row: aiRow, col: aiCol });

        setBoard(curBoard);
        setLastMove({ row: aiRow, col: aiCol });
        const nextCount = moveCountRef.current + 1;
        setMoveCount(nextCount);
        playPlaceSound();

        if (checkWin(curBoard, aiRow, aiCol, WHITE)) {
          finishGame(WHITE, findWinLine(curBoard, aiRow, aiCol, WHITE));
          return;
        }

        if (nextCount >= BOARD_SIZE * BOARD_SIZE) {
          finishGame("draw");
          return;
        }

        setCurrentPlayer(BLACK);
      });

      return () => task.cancel?.();
    }, 220);

    return () => clearTimeout(timer);
  }, [gameMode, currentPlayer, winner, finishGame, playPlaceSound]);

  const handleMove = useCallback(
    (row, col) => {
      if (boardRef.current[row][col] !== EMPTY || winnerRef.current) return;

      const curPlayer = currentPlayerRef.current;
      const newBoard = boardRef.current.map((r) => [...r]);
      newBoard[row][col] = curPlayer;
      historyRef.current.push({ row, col });

      setBoard(newBoard);
      setLastMove({ row, col });
      const nextCount = moveCountRef.current + 1;
      setMoveCount(nextCount);
      playPlaceSound();

      if (checkWin(newBoard, row, col, curPlayer)) {
        finishGame(curPlayer, findWinLine(newBoard, row, col, curPlayer));
        if (gameModeRef.current === MODE.ONLINE) {
          ctxSendMove(row, col, true);
        }
        return;
      }

      if (nextCount >= BOARD_SIZE * BOARD_SIZE) {
        finishGame("draw");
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
    [ctxSendMove, finishGame, playPlaceSound],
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
    setShowResultOverlay(false);
    setWinLine(null);
    setLastMove(null);
    setMoveCount(0);
    historyRef.current = [];
    rewardGivenRef.current = false;
  }, []);

  useEffect(() => {
    if (winner && !rewardGivenRef.current) {
      rewardGivenRef.current = true;
      const isWin =
        winner !== "draw" &&
        (gameMode === MODE.AI
          ? winner === BLACK
          : gameMode === MODE.ONLINE
            ? (myColor === "black" && winner === BLACK) ||
              (myColor === "white" && winner === WHITE)
            : true);
      addGameReward({
        coins: isWin ? 10 : 5,
        exp: isWin ? 10 : 5,
      }).catch(() => {});
    }
  }, [winner, gameMode, myColor]);

  // 局域网重新开始：发送/接受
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

  // 进入局域网模式：直接加入 gomoku 队列
  const enterOnline = useCallback(() => {
    if (onlineStatus === "idle") {
      setShowLanModal(true);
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
        if (data.win) {
          finishGame(
            opponentColor,
            findWinLine(curBoard, data.row, data.col, opponentColor),
          );
          return;
        }
        if (newCount >= BOARD_SIZE * BOARD_SIZE) {
          finishGame("draw");
        }
      },
      onGameStart: () => {
        restartGame();
      },
      onGameOver: (data) => {
        finishGame(data.winner === "black" ? BLACK : WHITE);
      },
      onPhrase: (data) => {
        playPhrase(data.key);
      },
    });
  }, [
    onlineStatus,
    joinGame,
    restartGame,
    playPlaceSound,
    playPhrase,
    finishGame,
  ]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    router.back();
  }, []);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert("退出对战", "确定要退出当前对局吗？", [
        { text: "取消", style: "cancel" },
        {
          text: "确定退出",
          style: "destructive",
          onPress: () => {
            leaveGame();
            backWithoutExitConfirm();
          },
        },
      ]);
      return;
    }
    router.back();
  };

  // 局域网中对手离开
  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert("对手已退出", "对手已退出对战，你获胜了！", [
        {
          text: "确定",
          onPress: () => {
            leaveGame();
            backWithoutExitConfirm();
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
  const getOverlayResult = () => {
    if (winner === "draw") return "draw";

    if (gameMode === MODE.AI) {
      return winner === BLACK ? "win" : "lose";
    }

    if (gameMode === MODE.ONLINE) {
      return (myColor === "black" && winner === BLACK) ||
        (myColor === "white" && winner === WHITE)
        ? "win"
        : "lose";
    }

    return "win";
  };

  const openPhrasePicker = useCallback(() => {
    if (winnerRef.current) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    Alert.alert("选择语音", "请选择要发送的语音", [
      ...PHRASES.map((phrase) => ({
        text: phrase.label,
        onPress: () => {
          if (gameModeRef.current === MODE.ONLINE) {
            ctxSendPhrase(phrase.key);
          }

          playPhrase(phrase.key);
        },
      })),
      {
        text: "取消",
        style: "cancel",
      },
    ]);
  }, [ctxSendPhrase, playPhrase]);

  const resign = useCallback(() => {
    if (winnerRef.current) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    Alert.alert("确认投降", "投降后本局将直接判负，确定要投降吗？", [
      {
        text: "取消",
        style: "cancel",
      },
      {
        text: "确认投降",
        style: "destructive",
        onPress: () => {
          if (gameModeRef.current === MODE.ONLINE) {
            leaveGame();
            backWithoutExitConfirm();
            return;
          }

          finishGame(currentPlayerRef.current === BLACK ? WHITE : BLACK);
        },
      },
    ]);
  }, [leaveGame, finishGame]);

  // ==== 渲染 ====

  // Auto-start with LOCAL mode when no params (detail page handles mode selection)
  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
      restartGame();
    }
  }, [gameMode, restartGame]);

  // 局域网等待中
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader title="五子棋" onBack={cancelMatch} />
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  // 游戏进行中
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="五子棋"
        onBack={handleBack}
        onRestart={
          gameMode === MODE.ONLINE ? handleOnlineRestart : restartGame
        }
        restartDisabled={
          gameMode === MODE.ONLINE && restartSent && !opponentRestart
        }
      />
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
        <ScaledGameBoard width={BOARD_PX} height={BOARD_PX} scale={boardScale}>
          <Board
            board={board}
            winLine={winLine}
            lastMove={lastMove}
            canPlace={canPlace}
            onCellPress={handleMove}
          />
        </ScaledGameBoard>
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
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowPhraseModal(true);
            }}
          >
            <Text style={styles.actionText}>语音</Text>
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
      {winner && showResultOverlay && (
        <Overlay
          result={getOverlayResult()}
          subtitle={
            winner === "draw"
              ? "平局"
              : getOverlayResult() === "win"
                ? "你赢了！"
                : gameMode === MODE.AI
                  ? "AI获胜"
                  : "你输了"
          }
          onClose={() => setShowResultOverlay(false)}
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
      <LanRoomModal
        visible={showLanModal}
        onClose={() => setShowLanModal(false)}
        onConnected={() => enterOnline()}
      />
      <Modal
        visible={showPhraseModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPhraseModal(false)}
      >
        <TouchableOpacity
          style={styles.modalMask}
          activeOpacity={1}
          onPress={() => setShowPhraseModal(false)}
        >
          <View style={styles.phraseSheet}>
            <Text style={styles.sheetTitle}>选择语音</Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              {PHRASES.map((phrase) => (
                <TouchableOpacity
                  key={phrase.key}
                  style={styles.phraseItem}
                  onPress={() => {
                    setShowPhraseModal(false);

                    if (gameMode === MODE.ONLINE) {
                      ctxSendPhrase(phrase.key);
                    }

                    playPhrase(phrase.key);
                  }}
                >
                  <Text style={styles.phraseText}>{phrase.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.cancelSheetBtn}
              onPress={() => setShowPhraseModal(false)}
            >
              <Text style={styles.cancelSheetText}>取消</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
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
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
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
    shadowOpacity: 0.35,
    shadowRadius: 4,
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

  // 等待匹配
  waitingContainer: sharedStyles.waitingContainer,
  waitingText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,

  // 棋盘
  boardWrap: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomPanel: sharedStyles.bottomPanel,
  actionRow: sharedStyles.actionRow,
  actionButton: sharedStyles.actionButton,
  actionDisabled: sharedStyles.actionButtonDisabled,
  actionText: sharedStyles.actionText,
  resignButton: sharedStyles.dangerButton,
  resignText: sharedStyles.dangerText,
  moveLog: sharedStyles.infoPanel,
  moveLogText: sharedStyles.infoText,
  statusHint: sharedStyles.statusHint,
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
    textShadowRadius: 3,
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
    shadowOpacity: 0.25,
    shadowRadius: 1,
  },
  // 网格线主体：保持细线，避免棋盘过亮。
  gridLineH: {
    position: "absolute",
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(230, 218, 255, 0.74)",
    shadowColor: "#b451ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
  },
  gridLineGlowV: {
    position: "absolute",
    width: 2,
    backgroundColor: "rgba(162, 85, 255, 0.16)",
    shadowColor: "#a855ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 1,
  },
  // 网格线主体：纵线。
  gridLineV: {
    position: "absolute",
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(230, 218, 255, 0.74)",
    shadowColor: "#b451ff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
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
    shadowOpacity: 0.35,
    shadowRadius: 3,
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
    shadowOpacity: 0.28,
    shadowRadius: 3,
    elevation: 2,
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
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 4,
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
  modalMask: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },

  phraseSheet: {
    backgroundColor: "#1a1a1a",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "60%",
    paddingBottom: 20,
  },

  sheetTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 16,
  },

  phraseItem: {
    paddingVertical: 16,
    alignItems: "center",
  },

  phraseText: {
    color: "#fff",
    fontSize: 16,
  },

  cancelSheetBtn: {
    marginTop: 10,
    alignItems: "center",
    paddingVertical: 16,
  },

  cancelSheetText: {
    color: "#ff6666",
    fontSize: 16,
  },
});
