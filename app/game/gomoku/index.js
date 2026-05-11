import { Audio } from "expo-av";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { getAIMove } from "./gomoku-ai";

const BOARD_SIZE = 15;
const { width, height } = Dimensions.get("window");
const PADDING = 16;
const BOARD_WIDTH = width - PADDING * 2;
const CELL_SCALE = 1.35;
const CELL_SIZE = Math.floor((BOARD_WIDTH * CELL_SCALE) / (BOARD_SIZE + 1));
const PIECE_SIZE = CELL_SIZE * 0.85;
const TOUCH_SIZE = CELL_SIZE * 0.7;
const BOARD_PX = CELL_SIZE * (BOARD_SIZE + 1);

const SOUND_PLACE = require("../../../assets/audio/yinxiao.mp3");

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

  if (isNew) {
    scale.value = withSpring(1, { damping: 12, stiffness: 150 });
  }

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: (col + 1) * CELL_SIZE - PIECE_SIZE / 2,
          top: (row + 1) * CELL_SIZE - PIECE_SIZE / 2,
          backgroundColor: color === BLACK ? "#333" : "#fff",
          borderColor: color === BLACK ? "#111" : "#ddd",
        },
        animStyle,
      ]}
    />
  );
}

function Board({
  board,
  winLine,
  lastMove,
  myColor,
  myTurn,
  canPlace,
  onCellPress,
}) {
  return (
    <View style={styles.board}>
      {/* 网格线 */}
      {Array.from({ length: BOARD_SIZE }, (_, i) => (
        <View
          key={`h-${i}`}
          style={[
            styles.gridLineH,
            { top: (i + 1) * CELL_SIZE, width: BOARD_PX - CELL_SIZE * 2 },
          ]}
        />
      ))}
      {Array.from({ length: BOARD_SIZE }, (_, i) => (
        <View
          key={`v-${i}`}
          style={[
            styles.gridLineV,
            { left: (i + 1) * CELL_SIZE, height: BOARD_PX - CELL_SIZE * 2 },
          ]}
        />
      ))}

      {/* 星位点 */}
      {[3, 7, 11].map((r) =>
        [3, 7, 11].map((c) => (
          <View
            key={`star-${r}-${c}`}
            style={[
              styles.starPoint,
              {
                left: (c + 1) * CELL_SIZE - 3,
                top: (r + 1) * CELL_SIZE - 3,
              },
            ]}
          />
        )),
      )}

      {/* 可点击格子 */}
      {Array.from({ length: BOARD_SIZE }, (_, r) =>
        Array.from({ length: BOARD_SIZE }, (_, c) => (
          <TouchableOpacity
            key={`cell-${r}-${c}`}
            style={[
              styles.cell,
              {
                left: (c + 1) * CELL_SIZE - TOUCH_SIZE / 2,
                top: (r + 1) * CELL_SIZE - TOUCH_SIZE / 2,
              },
            ]}
            onPress={() => canPlace && onCellPress(r, c)}
            activeOpacity={0.6}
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
                left: (c + 1) * CELL_SIZE - 4,
                top: (r + 1) * CELL_SIZE - 4,
              },
            ]}
          />
        ))}
    </View>
  );
}

function ModeSelect({ serverIp, onServerIpChange, onSelect }) {
  const fullUrl = `ws://192.168.${serverIp}:3001`;

  return (
    <ScrollView
      style={styles.modeContainer}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      <TouchableOpacity
        style={[styles.modeCard, { backgroundColor: "#EEF4FF" }]}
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

      {/* 联机区域 */}
      <View style={styles.onlineSection}>
        <Text style={styles.serverLabel}>服务器地址</Text>
        <View style={styles.serverRow}>
          <Text style={styles.serverPrefix}>ws://192.168.</Text>
          <TextInput
            style={styles.serverInput}
            value={serverIp}
            onChangeText={onServerIpChange}
            placeholder="1.100"
            placeholderTextColor="#bbb"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="decimal-pad"
          />
          <Text style={styles.serverSuffix}>:3001</Text>
        </View>
        <Text style={styles.serverHint}>当前地址：{fullUrl}</Text>
        <TouchableOpacity
          style={[
            styles.modeCard,
            styles.onlineCard,
            { backgroundColor: "#EEF4FF" },
          ]}
          onPress={() => onSelect(MODE.ONLINE)}
          activeOpacity={0.7}
        >
          <Text style={styles.modeEmoji}>🌐</Text>
          <View>
            <Text style={styles.modeName}>联机对战</Text>
            <Text style={styles.modeDesc}>在线匹配其他玩家</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.lanGuide}>
        <Text style={styles.lanGuideTitle}>📡 两台真机如何联机？</Text>
        <Text style={styles.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{"\n"}
          2. 在其中一台电脑上启动服务器：{"\n"}
          <Text style={styles.lanCode}>
            cd server && node gomoku-server.js{"\n"}
          </Text>
          3. 查看电脑的局域网 IP（如 192.168.1.100）{"\n"}
          4. 在两台手机上输入 IP 后半段即可（如 1.100）{"\n"}
          5. 各自点击「联机对战」，自动匹配！
        </Text>
        <Text style={styles.lanNote}>
          Port 默认 3001，如需修改启动时设置 PORT
          环境变量，再手动修改上方地址后缀。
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
  const [gameMode, setGameMode] = useState(MODE.SELECT);
  const [board, setBoard] = useState(createBoard);
  const [currentPlayer, setCurrentPlayer] = useState(BLACK);
  const [winner, setWinner] = useState(null);
  const [winLine, setWinLine] = useState(null);
  const [lastMove, setLastMove] = useState(null);
  const [moveCount, setMoveCount] = useState(0);
  const [onlineState, setOnlineState] = useState(null);
  const [myColor, setMyColor] = useState(null);
  const [opponentRestart, setOpponentRestart] = useState(false);
  const [restartSent, setRestartSent] = useState(false);
  const [serverIp, setServerIp] = useState("31.45");
  const [showHelp, setShowHelp] = useState(false);

  const historyRef = useRef([]);
  const wsRef = useRef(null);
  const soundRef = useRef(null);
  const boardRef = useRef(board);
  boardRef.current = board;
  const currentPlayerRef = useRef(currentPlayer);
  currentPlayerRef.current = currentPlayer;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const serverUrlRef = useRef(`ws://192.168.${serverIp}:3001`);
  serverUrlRef.current = `ws://192.168.${serverIp}:3001`;

  const canUndo = gameMode === MODE.LOCAL && !winner;
  const canPlace = useMemo(() => {
    if (winner) return false;
    if (gameMode === MODE.SELECT) return false;
    if (gameMode === MODE.ONLINE) return myColor === currentPlayer;
    if (gameMode === MODE.AI) return currentPlayer === BLACK;
    return true;
  }, [winner, gameMode, currentPlayer, myColor]);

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
  }, [gameMode, currentPlayer, winner, moveCount]);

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
        // 联机模式通知对手
        if (gameModeRef.current === MODE.ONLINE && wsRef.current) {
          try {
            wsRef.current.send(
              JSON.stringify({ type: "move", row, col, win: true }),
            );
          } catch {}
        }
        return;
      }

      if (moveCount + 1 >= BOARD_SIZE * BOARD_SIZE) {
        setWinner("draw");
        if (gameModeRef.current === MODE.ONLINE && wsRef.current) {
          try {
            wsRef.current.send(JSON.stringify({ type: "move", row, col }));
          } catch {}
        }
        return;
      }

      // 联机模式发送落子
      if (gameModeRef.current === MODE.ONLINE && wsRef.current) {
        try {
          wsRef.current.send(JSON.stringify({ type: "move", row, col }));
        } catch {}
      }

      setCurrentPlayer(curPlayer === BLACK ? WHITE : BLACK);
    },
    [moveCount],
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
      // 对手已发起，我方接受
      setRestartSent(false);
      setOpponentRestart(false);
      restartGame();
      try {
        wsRef.current.send(JSON.stringify({ type: "restart_accept" }));
      } catch {}
    } else if (!restartSent) {
      // 我方发起
      setRestartSent(true);
      try {
        wsRef.current.send(JSON.stringify({ type: "restart_offer" }));
      } catch {}
    }
  }, [gameMode, opponentRestart, restartSent, restartGame]);

  // 连接 WebSocket
  const connectOnline = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
    }

    setOnlineState("connecting");

    const ws = new WebSocket(serverUrlRef.current);
    wsRef.current = ws;

    ws.onopen = () => {
      setOnlineState("waiting");
      ws.send(JSON.stringify({ type: "find_match" }));
    };

    ws.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }

      switch (data.type) {
        case "waiting":
          setOnlineState("waiting");
          break;

        case "game_start": {
          setMyColor(data.color);
          setOnlineState("playing");
          restartGame();
          setGameMode(MODE.ONLINE);
          break;
        }

        case "move": {
          const curBoard = boardRef.current.map((r) => [...r]);
          curBoard[data.row][data.col] =
            currentPlayerRef.current === BLACK ? WHITE : BLACK;
          setBoard(curBoard);
          setLastMove({ row: data.row, col: data.col });
          setMoveCount((c) => c + 1);
          playPlaceSound();

          // 切换到本地回合
          setCurrentPlayer((p) => (p === BLACK ? WHITE : BLACK));
          break;
        }

        case "game_over": {
          setWinner(data.winner);
          break;
        }

        case "opponent_left": {
          setWinner(null);
          setOnlineState(null);
          setGameMode(MODE.SELECT);
          try {
            ws.close();
          } catch {}
          wsRef.current = null;
          alert("对手已离开");
          break;
        }

        case "restart_offer": {
          setOpponentRestart(true);
          break;
        }

        case "restart_accepted": {
          setRestartSent(false);
          setOpponentRestart(false);
          restartGame();
          break;
        }
      }
    };

    ws.onerror = () => {
      setOnlineState(null);
      setGameMode(MODE.SELECT);
      alert("连接服务器失败，请确认服务器已启动");
    };

    ws.onclose = () => {
      if (gameModeRef.current === MODE.ONLINE) {
        setOnlineState(null);
        setGameMode(MODE.SELECT);
      }
    };
  }, [restartGame]);

  const cancelMatch = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.send(JSON.stringify({ type: "cancel_match" }));
        wsRef.current.close();
      } catch {}
    }
    wsRef.current = null;
    setOnlineState(null);
    setGameMode(MODE.SELECT);
  }, []);

  const leaveOnline = useCallback(() => {
    if (wsRef.current) {
      try {
        wsRef.current.send(JSON.stringify({ type: "leave" }));
        wsRef.current.close();
      } catch {}
    }
    wsRef.current = null;
    setOnlineState(null);
    setMyColor(null);
    setOpponentRestart(false);
    setRestartSent(false);
    restartGame();
    setGameMode(MODE.SELECT);
  }, [restartGame]);

  // 清理 WebSocket
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
      }
    };
  }, []);

  const handleBack = () => {
    leaveOnline();
    router.back();
  };

  const colorLabel = (c) => (c === BLACK ? "黑棋" : "白棋");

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
          serverIp={serverIp}
          onServerIpChange={setServerIp}
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              connectOnline();
            } else {
              restartGame();
              setGameMode(mode);
            }
          }}
        />
      </SafeAreaView>
    );
  }

  // 联机等待
  if (gameMode === MODE.ONLINE && onlineState === "waiting") {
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

  // 联机 connecting
  if (gameMode === MODE.ONLINE && onlineState === "connecting") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={cancelMatch}>
            <Text style={styles.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={styles.title}>五子棋</Text>
          <View style={{ width: 50 }} />
        </View>
        <View style={styles.waitingContainer}>
          <ActivityIndicator size="large" color="#42a5f5" />
          <Text style={styles.waitingText}>正在连接服务器...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // 游戏进行中
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={handleBack}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>五子棋</Text>
        <View style={styles.topActions}>
          {canUndo && (
            <TouchableOpacity style={styles.undoBtn} onPress={undo}>
              <Text style={styles.undoText}>↩ 悔棋</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.helpBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}>
            <Text style={styles.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.restartBtn} onPress={restartGame}>
            <Text style={styles.restartText}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statusBar}>
        {winner ? (
          <View style={styles.turnRow}>
            <Text style={styles.statusText}>
              {winner === "draw" ? "平局！" : `${colorLabel(winner)} 获胜！`}
            </Text>
          </View>
        ) : gameMode === MODE.ONLINE ? (
          <View style={styles.turnRow}>
            <View
              style={[
                styles.turnDot,
                {
                  backgroundColor: currentPlayer === BLACK ? "#333" : "#fff",
                  borderWidth: 1,
                  borderColor: "#ddd",
                },
              ]}
            />
            <Text style={styles.turnText}>
              {myColor === currentPlayer ? "轮到你" : "等待对手落子"}
              （你执{colorLabel(myColor)}）
            </Text>
          </View>
        ) : (
          <View style={styles.turnRow}>
            <View
              style={[
                styles.turnDot,
                {
                  backgroundColor: currentPlayer === BLACK ? "#333" : "#fff",
                  borderWidth: 1,
                  borderColor: "#ddd",
                },
              ]}
            />
            <Text style={styles.turnText}>
              当前：{colorLabel(currentPlayer)}
              {gameMode === MODE.AI && currentPlayer === WHITE
                ? "（AI 思考中...）"
                : ""}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        horizontal
        contentContainerStyle={styles.scrollH}
        showsHorizontalScrollIndicator={false}
      >
        <ScrollView
          contentContainerStyle={styles.scrollV}
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
        >
          <View style={styles.boardWrap}>
            <Board
              board={board}
              winLine={winLine}
              lastMove={lastMove}
              canPlace={canPlace}
              onCellPress={handleMove}
            />
          </View>
        </ScrollView>
      </ScrollView>

      {winner && (
        <Overlay
          title={winner === "draw" ? "平局！" : `${colorLabel(winner)} 获胜！`}
          subtitle={
            gameMode === MODE.ONLINE
              ? myColor === winner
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

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpOverlay}>
          <View style={styles.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={styles.helpTitle}>玩法介绍</Text>
              <Text style={styles.helpText}>
                15×15棋盘，黑白双方轮流落子。先在横、竖、斜任一方向连成5子者获胜。{"\n\n"}
                本地双人：两位玩家同机对弈，支持悔棋。{"\n"}
                人机对战：玩家执黑先行，AI自动应棋，不可悔棋。{"\n"}
                联机对战：输入服务器地址，匹配对手后实时对战。
              </Text>
            </ScrollView>
            <TouchableOpacity style={styles.helpCloseBtn} onPress={() => setShowHelp(false)}>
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
  statusBar: { alignItems: "center", paddingVertical: 10 },
  statusText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  turnDot: { width: 20, height: 20, borderRadius: 10 },
  turnText: { fontSize: 16, fontWeight: "600", color: "#555" },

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
  boardWrap: { padding: CELL_SIZE },
  board: {
    width: BOARD_PX,
    height: BOARD_PX,
    backgroundColor: "#deb472",
    borderRadius: 8,
  },
  gridLineH: {
    position: "absolute",
    left: CELL_SIZE,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  gridLineV: {
    position: "absolute",
    top: CELL_SIZE,
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  starPoint: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  cell: {
    position: "absolute",
    width: TOUCH_SIZE,
    height: TOUCH_SIZE,
  },
  piece: {
    position: "absolute",
    width: PIECE_SIZE,
    height: PIECE_SIZE,
    borderRadius: PIECE_SIZE / 2,
    borderWidth: 2,
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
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
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#ddd", justifyContent: "center", alignItems: "center" },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  helpOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  helpCard: { backgroundColor: "#fff", borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: "bold", color: "#333", textAlign: "center", marginBottom: 12 },
  helpText: { fontSize: 15, color: "#555", lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: "#42a5f5", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  helpCloseText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
