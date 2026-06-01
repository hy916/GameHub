import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { sharedStyles } from "../../../constants/gameStyles";
import { useLan } from "../../../contexts/LanContext";

const { width } = Dimensions.get("window");
const CELL = Math.floor((width - 60) / 3);
const MARK_SIZE = CELL * 0.55;

const MODE = { LOCAL: "local", AI: "ai", ONLINE: "online" };

function createBoard() {
  return Array(3)
    .fill(null)
    .map(() => Array(3).fill(null));
}

function checkWin(board, player) {
  const lines = [
    [
      [0, 0],
      [0, 1],
      [0, 2],
    ],
    [
      [1, 0],
      [1, 1],
      [1, 2],
    ],
    [
      [2, 0],
      [2, 1],
      [2, 2],
    ],
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    [
      [0, 2],
      [1, 2],
      [2, 2],
    ],
    [
      [0, 0],
      [1, 1],
      [2, 2],
    ],
    [
      [0, 2],
      [1, 1],
      [2, 0],
    ],
  ];
  for (const line of lines) {
    if (line.every(([r, c]) => board[r][c] === player)) return line;
  }
  return null;
}

function isBoardFull(board) {
  return board.every((row) => row.every((cell) => cell !== null));
}

// Minimax AI
function minimax(board, isMaximizing, depth) {
  const winner = checkWin(board, "O");
  if (winner) return 10 - depth;
  if (checkWin(board, "X")) return depth - 10;
  if (isBoardFull(board)) return 0;

  if (isMaximizing) {
    let best = -Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!board[r][c]) {
          board[r][c] = "O";
          best = Math.max(best, minimax(board, false, depth + 1));
          board[r][c] = null;
        }
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!board[r][c]) {
          board[r][c] = "X";
          best = Math.min(best, minimax(board, true, depth + 1));
          board[r][c] = null;
        }
      }
    }
    return best;
  }
}

function getBestMove(board) {
  let bestScore = -Infinity;
  let bestMove = null;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (!board[r][c]) {
        board[r][c] = "O";
        const score = minimax(board, false, 0);
        board[r][c] = null;
        if (score > bestScore) {
          bestScore = score;
          bestMove = [r, c];
        }
      }
    }
  }
  return bestMove;
}

function Mark({ player, index, animate }) {
  const scale = useSharedValue(animate ? 0 : 1);
  const opacity = useSharedValue(animate ? 0 : 1);

  if (animate) {
    scale.value = withSpring(1, { damping: 10, stiffness: 150 });
    opacity.value = withTiming(1, { duration: 200 });
  }

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.Text
      style={[
        st.mark,
        { color: player === "X" ? "#e53935" : "#1e88e5" },
        animStyle,
      ]}
    >
      {player}
    </Animated.Text>
  );
}

export default function TicTacToeGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : null;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(createBoard);
  const [turn, setTurn] = useState("X");
  const [winner, setWinner] = useState(null);
  const [winLine, setWinLine] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const aiThinking = useRef(false);
  const clickSoundRef = useRef(null);

  useEffect(() => {
    const loadSound = async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(
          require("../../../assets/audio/jinziqi.mp3"),
        );
        clickSoundRef.current = sound;
      } catch {
        // ignore audio loading errors
      }
    };
    loadSound();
    return () => {
      if (clickSoundRef.current) clickSoundRef.current.unloadAsync();
    };
  }, []);

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: oppRestart,
    restartSent,
    joinGame,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useLan();

  const boardRef = useRef(board);
  boardRef.current = board;
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const launchHandledRef = useRef(false);

  const isMyOnlineTurn =
    gameMode === MODE.ONLINE &&
    onlineStatus === "playing" &&
    ((myColor === "white" && turn === "X") ||
      (myColor === "black" && turn === "O"));

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(createBoard());
    setTurn("X");
    setWinner(null);
    setWinLine(null);
    setLastMove(null);
    aiThinking.current = false;
  }, []);

  // Opponent left
  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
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
  }, [gameMode, leaveGame, opponentLeft]);

  const makeMove = useCallback(
    (r, c) => {
      if (winnerRef.current || boardRef.current[r][c] || aiThinking.current)
        return;
      if (gameModeRef.current === MODE.ONLINE && !isMyOnlineTurn) return;
      if (gameModeRef.current === MODE.AI && turnRef.current !== "X") return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      clickSoundRef.current?.replayAsync();
      const nb = boardRef.current.map((row) => [...row]);
      nb[r][c] = turnRef.current;
      setBoard(nb);
      setLastMove([r, c]);

      const wl = checkWin(nb, turnRef.current);
      if (wl) {
        setWinner(turnRef.current);
        setWinLine(wl);
        if (gameModeRef.current === MODE.ONLINE) {
          sendMsg({ type: "move", row: r, col: c, win: true });
        }
        return;
      }
      if (isBoardFull(nb)) {
        setWinner("draw");
        if (gameModeRef.current === MODE.ONLINE) {
          sendMsg({ type: "move", row: r, col: c, win: true });
        }
        return;
      }

      const next = turnRef.current === "X" ? "O" : "X";
      setTurn(next);

      // Online: send move
      if (gameModeRef.current === MODE.ONLINE) {
        sendMsg({ type: "move", row: r, col: c, win: false });
      }

      // AI move
      if (gameModeRef.current === MODE.AI && next === "O") {
        aiThinking.current = true;
        setTimeout(() => {
          const aiBoard = nb.map((row) => [...row]);
          const [ar, ac] = getBestMove(aiBoard);
          aiBoard[ar][ac] = "O";
          setBoard(aiBoard);
          setLastMove([ar, ac]);
          const aiWin = checkWin(aiBoard, "O");
          if (aiWin) {
            setWinner("O");
            setWinLine(aiWin);
          } else if (isBoardFull(aiBoard)) {
            setWinner("draw");
          } else {
            setTurn("X");
          }
          aiThinking.current = false;
        }, 300);
      }
    },
    [isMyOnlineTurn, sendMsg],
  );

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
    joinGame("tictactoe", {
      onMove: (data) => {
        const curBoard = boardRef.current.map((row) => [...row]);
        curBoard[data.row][data.col] = turnRef.current === "X" ? "O" : "X";
        setBoard(curBoard);
        setLastMove([data.row, data.col]);
        const wl = checkWin(curBoard, curBoard[data.row][data.col]);
        if (wl) {
          setWinner(curBoard[data.row][data.col]);
          setWinLine(wl);
        } else if (isBoardFull(curBoard)) {
          setWinner("draw");
        } else if (data.win) {
          // Opponent claims game over — receiver loses
          setWinner(myColor === "white" ? "O" : "X");
        } else {
          setTurn(turnRef.current === "X" ? "O" : "X");
        }
      },
      onGameStart: () => restart(),
      onGameOver: (data) => {
        setWinner(data.winner === "white" ? "X" : "O");
      },
    });
  }, [onlineStatus, joinGame, restart]);

  // 从详情页直接进入局域网模式
  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    router.back();
  }, [leaveGame]);

  const handleBack = useCallback(() => {
    if (gameModeRef.current === MODE.ONLINE) {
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
  }, [leaveGame]);

  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (oppRestart) {
      acceptRestart();
      restart();
    } else if (!restartSent) offerRestart();
  }, [gameMode, oppRestart, restartSent, acceptRestart, offerRestart, restart]);

  const isWinCell = (r, c) =>
    winLine && winLine.some(([wr, wc]) => wr === r && wc === c);

  // No inline mode selection — use detail page to select modes
  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
    }
  }, [gameMode]);

  // Online connecting screen
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={st.container} edges={["bottom"]}>
        <GameHeader
          title="井字棋"
          onBack={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            leaveGame();
            router.back();
          }}
        />
        <View style={st.waitWrap}>
          <ActivityIndicator size="large" color="#42a5f5" />
          <Text style={st.waitText}>正在匹配对手...</Text>
          <TouchableOpacity style={st.cancelBtn} onPress={cancelMatch}>
            <Text style={st.cancelBtnText}>取消匹配</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={st.container} edges={["bottom"]}>
      <GameHeader title="井字棋" onBack={handleBack} />
      <View style={st.actionRow}>
        <TouchableOpacity
          style={[
            st.restartBtn,
            gameMode === MODE.ONLINE &&
              oppRestart && { backgroundColor: "#4CAF50" },
          ]}
          onPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
        >
          <Text style={st.restartText}>
            {gameMode === MODE.ONLINE
              ? oppRestart
                ? "✓"
                : restartSent
                  ? "⏳"
                  : "↻"
              : "↻"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={st.status}>
        {winner ? (
          <Text style={st.winText}>
            {winner === "draw"
              ? "平局！"
              : `${winner === "X" ? "❌" : "⭕"} ${winner} 获胜！`}
          </Text>
        ) : (
          <Text style={st.turnText}>
            {gameMode === MODE.ONLINE
              ? (isMyOnlineTurn ? "轮到你" : "等待对手") +
                `（你执${myColor === "white" ? "❌" : "⭕"}）`
              : gameMode === MODE.AI && turn === "O"
                ? "AI 思考中..."
                : `当前：${turn === "X" ? "❌ X" : "⭕ O"}`}
          </Text>
        )}
        {gameMode === MODE.ONLINE && !winner && oppRestart && (
          <TouchableOpacity style={st.acceptBtn} onPress={handleOnlineRestart}>
            <Text style={st.acceptBtnText}>同意再来一局</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={st.boardWrap}>
        <View style={st.board}>
          {board.map((row, ri) =>
            row.map((cell, ci) => (
              <TouchableOpacity
                key={`${ri}-${ci}`}
                style={[
                  st.cell,
                  {
                    width: CELL,
                    height: CELL,
                    backgroundColor: isWinCell(ri, ci)
                      ? "rgba(255,228,100,0.25)"
                      : "rgba(13,15,33,0.92)",
                  },
                  ri < 2 && { borderBottomWidth: 2 },
                  ci < 2 && { borderRightWidth: 2 },
                ]}
                onPress={() => makeMove(ri, ci)}
                activeOpacity={0.7}
              >
                {cell && (
                  <Mark
                    player={cell}
                    index={ri * 3 + ci}
                    animate={
                      lastMove && lastMove[0] === ri && lastMove[1] === ci
                    }
                  />
                )}
              </TouchableOpacity>
            )),
          )}
        </View>
      </View>

      <GameResultOverlay
        visible={!!winner}
        onClose={() => setWinner(null)}
        result={
          winner === "draw"
            ? "draw"
            : (gameMode === MODE.AI && winner === "O") ||
                (gameMode === MODE.ONLINE &&
                  myColor &&
                  winner !== (myColor === "white" ? "X" : "O"))
              ? "lose"
              : "win"
        }
        title={winner === "draw" ? "平局！" : winner ? `${winner} 获胜！` : ""}
        reward={{
          coins:
            winner === "draw"
              ? 5
              : (gameMode === MODE.AI && winner !== "X") ||
                  (gameMode === MODE.ONLINE &&
                    myColor &&
                    winner !== (myColor === "white" ? "X" : "O"))
                ? 5
                : 10,
          exp:
            winner === "draw"
              ? 5
              : (gameMode === MODE.AI && winner !== "X") ||
                  (gameMode === MODE.ONLINE &&
                    myColor &&
                    winner !== (myColor === "white" ? "X" : "O"))
                ? 5
                : 10,
        }}
        message={
          gameMode === MODE.ONLINE && restartSent && !oppRestart
            ? "等待对手同意..."
            : undefined
        }
        primaryLabel={
          gameMode === MODE.ONLINE
            ? oppRestart
              ? "同意再来一局"
              : restartSent
                ? undefined
                : "再来一局"
            : "再来一局"
        }
        onPrimaryPress={
          gameMode === MODE.ONLINE
            ? restartSent && !oppRestart
              ? undefined
              : handleOnlineRestart
            : restart
        }
        secondaryLabel="返回首页"
        onSecondaryPress={handleBack}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: sharedStyles.container,
  actionRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  topActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  restartBtn: sharedStyles.refreshBtn,
  restartText: sharedStyles.refreshBtnText,
  status: { alignItems: "center", paddingVertical: 10, gap: 4 },
  winText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  turnText: { fontSize: 16, fontWeight: "600", color: "#d7def6" },
  acceptBtn: {
    backgroundColor: "#ff4f82",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
  },
  acceptBtnText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  waitingText: { fontSize: 14, color: "#d7def6", marginBottom: 16 },
  menu: { flex: 1, justifyContent: "center", alignItems: "center", gap: 24 },
  menuBtn: {
    backgroundColor: "rgba(13, 15, 33, 0.92)",
    paddingVertical: 24,
    paddingHorizontal: 48,
    borderRadius: 20,
    alignItems: "center",
    width: width * 0.6,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.5)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  menuEmoji: { fontSize: 40 },
  menuLabel: {
    fontSize: 18,
    fontWeight: "600",
    color: "#d7def6",
    marginTop: 8,
  },
  boardWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: CELL * 3,
    backgroundColor: "rgba(139,154,190,0.3)",
    borderRadius: 8,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  cell: {
    justifyContent: "center",
    alignItems: "center",
    borderColor: "rgba(139,154,190,0.4)",
  },
  mark: { fontSize: MARK_SIZE, fontWeight: "bold" },
  waitWrap: sharedStyles.waitingContainer,
  waitText: sharedStyles.waitingText,
  cancelBtn: sharedStyles.cancelBtn,
  cancelBtnText: sharedStyles.cancelBtnText,
});
