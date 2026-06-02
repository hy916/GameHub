import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { sharedStyles } from "../../../constants/gameStyles";
import { useLan } from "../../../contexts/LanContext";
import { backWithoutExitConfirm } from "../../../hooks/useExitConfirm";
import { getAIMove } from "./go-ai";

const { width } = Dimensions.get("window");
const SIZE = 19;
const CELL = Math.min(48, Math.floor((width * 1.75) / SIZE)); // 格子加大，棋盘超出屏幕可滚动；限制最大值避免平板过大
const STONE_R = CELL * 0.42; // 棋子直径 = 84% 格子，交叉点清晰可见
const BOARD_PX = CELL * SIZE; // 19 格等宽，四周边距对称

const SOUND_PLACE = require("../../../assets/audio/yinxiao.mp3");

const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const MODE = { LOCAL: "local", AI: "ai", ONLINE: "online" };
const DIRS = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

// 19×19 标准星位
const STAR_POINTS = [
  [3, 3],
  [3, 9],
  [3, 15],
  [9, 3],
  [9, 9],
  [9, 15],
  [15, 3],
  [15, 9],
  [15, 15],
];

function createBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
}
function cloneBoard(b) {
  return b.map((r) => [...r]);
}
function inBounds(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function getGroup(board, r, c) {
  const color = board[r][c];
  if (!color) return [];
  const group = [],
    visited = new Set(),
    stack = [[r, c]];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    const key = `${cr},${cc}`;
    if (visited.has(key)) continue;
    visited.add(key);
    group.push([cr, cc]);
    for (const [dr, dc] of DIRS) {
      const nr = cr + dr,
        nc = cc + dc;
      if (inBounds(nr, nc) && board[nr][nc] === color) stack.push([nr, nc]);
    }
  }
  return group;
}

function getLiberties(board, group) {
  const liberties = new Set();
  for (const [r, c] of group)
    for (const [dr, dc] of DIRS) {
      const nr = r + dr,
        nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc] === EMPTY)
        liberties.add(`${nr},${nc}`);
    }
  return liberties.size;
}

function getOpponent(color) {
  return color === BLACK ? WHITE : BLACK;
}

function boardsEqual(a, b) {
  if (!a || !b) return false;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) if (a[r][c] !== b[r][c]) return false;
  return true;
}

function getAdjacentOpponentGroups(board, r, c, color) {
  const opponent = getOpponent(color);
  const seen = new Set();
  const groups = [];

  for (const [dr, dc] of DIRS) {
    const nr = r + dr,
      nc = c + dc;
    if (!inBounds(nr, nc) || board[nr][nc] !== opponent) continue;

    const key = `${nr},${nc}`;
    if (seen.has(key)) continue;

    const group = getGroup(board, nr, nc);
    group.forEach(([gr, gc]) => seen.add(`${gr},${gc}`));
    groups.push(group);
  }

  return groups;
}

function applyMove(board, r, c, color, prevBoard = null) {
  if (!inBounds(r, c)) return { ok: false, reason: "out-of-bounds" };
  if (board[r][c] !== EMPTY) return { ok: false, reason: "occupied" };

  const nextBoard = cloneBoard(board);
  nextBoard[r][c] = color;

  const captured = [];
  const opponentGroups = getAdjacentOpponentGroups(nextBoard, r, c, color);
  for (const group of opponentGroups) {
    if (getLiberties(nextBoard, group) === 0) captured.push(...group);
  }

  for (const [cr, cc] of captured) nextBoard[cr][cc] = EMPTY;

  const ownGroup = getGroup(nextBoard, r, c);
  if (getLiberties(nextBoard, ownGroup) === 0) {
    return { ok: false, reason: "suicide" };
  }

  // 劫：必须在提子之后比较棋盘，而不是提子之前。
  if (prevBoard && boardsEqual(prevBoard, nextBoard)) {
    return { ok: false, reason: "ko" };
  }

  return {
    ok: true,
    board: nextBoard,
    capturedCount: captured.length,
  };
}

function scoreTerritory(board) {
  const visited = new Set();
  let black = 0,
    white = 0;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== EMPTY || visited.has(`${r},${c}`)) continue;
      const region = [],
        borders = new Set(),
        stack = [[r, c]],
        rv = new Set();
      while (stack.length) {
        const [cr, cc] = stack.pop();
        const key = `${cr},${cc}`;
        if (rv.has(key)) continue;
        rv.add(key);
        if (board[cr][cc] === EMPTY) {
          region.push([cr, cc]);
          visited.add(key);
          for (const [dr, dc] of DIRS) {
            const nr = cr + dr,
              nc = cc + dc;
            if (inBounds(nr, nc)) {
              if (board[nr][nc] === EMPTY && !rv.has(`${nr},${nc}`))
                stack.push([nr, nc]);
              else if (board[nr][nc] !== EMPTY) borders.add(board[nr][nc]);
            }
          }
        }
      }
      if (borders.size === 1) {
        const owner = borders.values().next().value;
        if (owner === BLACK) black += region.length;
        else white += region.length;
      }
    }
  return { black, white };
}

// ==== 游戏 ====
export default function GoGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(createBoard);
  const [turn, setTurn] = useState(BLACK);
  const [passCount, setPassCount] = useState(0);
  const [winner, setWinner] = useState(null);
  const [capturedBlack, setCapturedBlack] = useState(0);
  const [capturedWhite, setCapturedWhite] = useState(0);
  const [prevBoard, setPrevBoard] = useState(null);
  const [lastMove, setLastMove] = useState(null);

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered: oppRestart,
    restartSent,
    joinGame,
    sendMove: ctxSendMove,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useLan();

  const boardRef = useRef(board);
  boardRef.current = board;
  const launchHandledRef = useRef(false);
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;
  const passCountRef = useRef(passCount);
  passCountRef.current = passCount;
  const prevBoardRef = useRef(prevBoard);
  prevBoardRef.current = prevBoard;
  const capturedWhiteRef = useRef(capturedWhite);
  capturedWhiteRef.current = capturedWhite;
  const capturedBlackRef = useRef(capturedBlack);
  capturedBlackRef.current = capturedBlack;

  const isMyOnlineTurn =
    (myColor === "black" && turn === BLACK) ||
    (myColor === "white" && turn === WHITE);
  const soundRef = useRef(null);

  // 加载落子音效
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync(SOUND_PLACE, {
          volume: 0.5,
        });
        if (mounted) soundRef.current = sound;
      } catch (error) {
        console.warn("Failed to load go stone sound", error);
      }
    })();
    return () => {
      mounted = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    };
  }, []);

  const playSound = useCallback(() => {
    if (soundRef.current) {
      try {
        soundRef.current.replayAsync();
      } catch (error) {
        console.warn("Failed to play go stone sound", error);
      }
    }
  }, []);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBoard(createBoard());
    setTurn(BLACK);
    setPassCount(0);
    setWinner(null);
    setCapturedBlack(0);
    setCapturedWhite(0);
    setPrevBoard(null);
    setLastMove(null);
  }, []);

  const placeStone = useCallback(
    (r, c) => {
      if (winner || boardRef.current[r][c] !== EMPTY) return;
      if (gameModeRef.current === MODE.ONLINE) {
        const myStone = myColorRef.current === "black" ? BLACK : WHITE;
        if (turnRef.current !== myStone || onlineStatus !== "playing") return;
      }
      if (gameModeRef.current === MODE.AI && turnRef.current !== BLACK) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const curTurn = turnRef.current;
      const curBoard = boardRef.current;
      const move = applyMove(curBoard, r, c, curTurn, prevBoard);
      if (!move.ok) return;

      setPrevBoard(cloneBoard(curBoard));
      setBoard(move.board);
      setLastMove([r, c]);
      setPassCount(0);
      if (curTurn === BLACK) setCapturedWhite((c) => c + move.capturedCount);
      else setCapturedBlack((c) => c + move.capturedCount);

      // Online: send move
      if (gameModeRef.current === MODE.ONLINE) {
        ctxSendMove(r, c, false);
      }

      playSound();
      setTurn(curTurn === BLACK ? WHITE : BLACK);
    },
    [winner, prevBoard, onlineStatus, ctxSendMove, playSound],
  );

  const pass = useCallback(() => {
    if (winner) return;
    if (gameModeRef.current === MODE.ONLINE && !isMyOnlineTurn) return;
    if (gameModeRef.current === MODE.AI && turnRef.current !== BLACK) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const pc = passCountRef.current + 1;
    setPassCount(pc);
    setLastMove(null);
    if (pc >= 2) {
      const territory = scoreTerritory(boardRef.current);
      const blackScore = territory.black + capturedWhiteRef.current;
      const whiteScore = territory.white + capturedBlackRef.current + 6.5;
      if (blackScore > whiteScore) setWinner(BLACK);
      else if (whiteScore > blackScore) setWinner(WHITE);
      else setWinner("draw");
    } else {
      setTurn(turnRef.current === BLACK ? WHITE : BLACK);
    }
    // 局域网模式：通知对手 pass
    if (gameModeRef.current === MODE.ONLINE) {
      sendMsg({ type: "move", pass: true, win: pc >= 2 });
    }
  }, [winner, isMyOnlineTurn, sendMsg]);

  // Online opponent left
  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
      Alert.alert("对手已退出", "对手已退出对战，你获胜了！", [
        {
          text: "确定",
          onPress: () => {
            leaveGame();
            restart();
            backWithoutExitConfirm();
          },
        },
      ]);
    }
  }, [gameMode, leaveGame, opponentLeft, restart]);

  // AI 回合
  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== WHITE) return;
    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((row) => [...row]);
      const result = getAIMove(curBoard, prevBoard);
      if (!result) {
        // AI passes
        const pc = passCountRef.current + 1;
        setPassCount(pc);
        setLastMove(null);
        if (pc >= 2) {
          const territory = scoreTerritory(curBoard);
          const blackScore = territory.black + capturedWhiteRef.current;
          const whiteScore = territory.white + capturedBlackRef.current + 6.5;
          if (blackScore > whiteScore) setWinner(BLACK);
          else if (whiteScore > blackScore) setWinner(WHITE);
          else setWinner("draw");
        } else {
          setTurn(BLACK);
        }
        return;
      }
      const [r, c] = result;
      const move = applyMove(curBoard, r, c, WHITE, prevBoard);
      if (!move.ok) {
        setTurn(BLACK);
        return;
      }

      setPrevBoard(curBoard);
      setBoard(move.board);
      setLastMove([r, c]);
      setPassCount(0);
      setCapturedBlack((c) => c + move.capturedCount);
      playSound();
      setTurn(BLACK);
    }, 300);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner, prevBoard, playSound]);

  // Online restart
  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (oppRestart) {
      acceptRestart();
      restart();
    } else if (!restartSent) offerRestart();
  }, [gameMode, oppRestart, restartSent, acceptRestart, offerRestart, restart]);

  // Enter online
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
    joinGame("go", {
      onMove: (data) => {
        // 对手获胜
        if (data.win) {
          setWinner(myColorRef.current === "black" ? WHITE : BLACK);
          return;
        }

        const nb = cloneBoard(boardRef.current);
        const opp = myColorRef.current === "black" ? WHITE : BLACK;

        // 对手 Pass
        if (data.pass) {
          const pc = passCountRef.current + 1;
          setPassCount(pc);
          setLastMove(null);
          if (pc >= 2) {
            const territory = scoreTerritory(nb);
            const blackScore = territory.black + capturedWhiteRef.current;
            const whiteScore = territory.white + capturedBlackRef.current + 6.5;
            if (blackScore > whiteScore) setWinner(BLACK);
            else if (whiteScore > blackScore) setWinner(WHITE);
            else setWinner("draw");
          } else {
            setTurn(myColorRef.current === "black" ? BLACK : WHITE);
          }
          return;
        }

        const move = applyMove(
          nb,
          data.row,
          data.col,
          opp,
          prevBoardRef.current,
        );
        if (!move.ok) {
          console.warn("Ignored invalid online go move", data, move.reason);
          return;
        }

        if (opp === BLACK) {
          setCapturedWhite((c) => c + move.capturedCount);
        } else {
          setCapturedBlack((c) => c + move.capturedCount);
        }

        setPrevBoard(cloneBoard(nb));
        setBoard(move.board);
        setLastMove([data.row, data.col]);
        setPassCount(0);
        setTurn(myColorRef.current === "black" ? BLACK : WHITE);
        playSound();
      },
      onGameStart: () => restart(),
      onGameOver: (data) => setWinner(data.winner === "black" ? BLACK : WHITE),
    });
  }, [onlineStatus, joinGame, restart, playSound]);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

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

  // ---- Render ----

  // Auto-start with LOCAL mode when no params (detail page handles mode selection)
  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
      restart();
    }
  }, [gameMode, restart]);

  // Online connecting
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={ss.container} edges={["bottom"]}>
        <GameHeader
          title="围棋"
          onBack={() => router.back()}
        />
        <View style={ss.waitWrap}>
          <Text style={ss.waitText}>正在匹配对手...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ss.container} edges={["bottom"]}>
      <GameHeader
        title="围棋"
        onBack={handleBack}
        rightContent={
          <TouchableOpacity
            style={[
              ss.restartBtn,
              gameMode === MODE.ONLINE &&
                oppRestart && { backgroundColor: "#4CAF50" },
            ]}
            onPress={() =>
              gameMode === MODE.ONLINE ? handleOnlineRestart() : restart()
            }
          >
            <Text style={ss.restartText}>
              {gameMode === MODE.ONLINE
                ? oppRestart
                  ? "✓"
                  : restartSent
                    ? "⏳"
                    : "↻"
                : "↻"}
            </Text>
          </TouchableOpacity>
        }
      />

      <View style={ss.statusBar}>
        {winner ? (
          <Text style={ss.winText}>
            {winner === "draw"
              ? "平局！"
              : winner === BLACK
                ? "黑棋获胜！"
                : "白棋获胜！"}
          </Text>
        ) : (
          <View style={ss.turnRow}>
            <View
              style={[
                ss.turnDot,
                {
                  backgroundColor: turn === BLACK ? "#222" : "#fff",
                  borderWidth: 1,
                  borderColor: "#ccc",
                },
              ]}
            />
            <Text style={ss.turnText}>
              {gameMode === MODE.ONLINE
                ? (isMyOnlineTurn ? "轮到你" : "等待对手落子") +
                  `（你执${myColor === "black" ? "黑棋" : "白棋"}）`
                : gameMode === MODE.AI
                  ? turn === BLACK
                    ? "当前：黑棋（你）"
                    : "AI 思考中..."
                  : `当前：${turn === BLACK ? "黑棋" : "白棋"}`}
            </Text>
          </View>
        )}
        <Text style={ss.capText}>
          提子 - 黑: {capturedBlack} 白: {capturedWhite}
        </Text>
      </View>

      <ScrollView
        horizontal
        contentContainerStyle={ss.scrollH}
        showsHorizontalScrollIndicator={true}
      >
        <ScrollView
          contentContainerStyle={ss.scrollV}
          showsVerticalScrollIndicator={true}
          nestedScrollEnabled
        >
          <View style={ss.boardWrap}>
            <View style={ss.board}>
              {Array.from({ length: SIZE }, (_, i) => (
                <View
                  key={`h-${i}`}
                  style={[
                    ss.lineH,
                    {
                      top: CELL / 2 + i * CELL,
                      left: CELL / 2,
                      width: (SIZE - 1) * CELL,
                    },
                  ]}
                />
              ))}
              {Array.from({ length: SIZE }, (_, i) => (
                <View
                  key={`v-${i}`}
                  style={[
                    ss.lineV,
                    {
                      left: CELL / 2 + i * CELL,
                      top: CELL / 2,
                      height: (SIZE - 1) * CELL,
                    },
                  ]}
                />
              ))}
              {STAR_POINTS.map(([r, c]) => {
                const sx = CELL / 2 + c * CELL;
                const sy = CELL / 2 + r * CELL;
                return (
                  <View
                    key={`star-${r}-${c}`}
                    style={[ss.star, { left: sx - 3, top: sy - 3 }]}
                  />
                );
              })}
              {Array.from({ length: SIZE }, (_, r) =>
                Array.from({ length: SIZE }, (_, c) => {
                  const cx = CELL / 2 + c * CELL;
                  const cy = CELL / 2 + r * CELL;
                  const halfTouch = CELL * 0.44;
                  return (
                    <TouchableOpacity
                      key={`cell-${r}-${c}`}
                      style={[
                        ss.cell,
                        {
                          left: cx - halfTouch,
                          top: cy - halfTouch,
                          width: CELL * 0.88,
                          height: CELL * 0.88,
                        },
                      ]}
                      onPress={() => placeStone(r, c)}
                      activeOpacity={0.5}
                    />
                  );
                }),
              )}
              {board.map((row, ri) =>
                row.map((cell, ci) => {
                  if (cell === EMPTY) return null;
                  const sx = CELL / 2 + ci * CELL;
                  const sy = CELL / 2 + ri * CELL;
                  return (
                    <View
                      key={`stone-${ri}-${ci}`}
                      style={[
                        ss.stone,
                        {
                          left: sx - STONE_R,
                          top: sy - STONE_R,
                          backgroundColor: cell === BLACK ? "#222" : "#fff",
                          borderColor: cell === BLACK ? "#111" : "#ccc",
                        },
                      ]}
                    />
                  );
                }),
              )}
              {lastMove &&
                (() => {
                  const mx = CELL / 2 + lastMove[1] * CELL;
                  const my = CELL / 2 + lastMove[0] * CELL;
                  return (
                    <View
                      style={[ss.lastMark, { left: mx - 4, top: my - 4 }]}
                    />
                  );
                })()}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {!winner && (
        <View style={ss.actionBar}>
          <TouchableOpacity style={ss.passBtn} onPress={pass}>
            <Text style={ss.passText}>虚手 (Pass)</Text>
          </TouchableOpacity>
        </View>
      )}

      <GameResultOverlay
        visible={!!winner}
        onClose={() => setWinner(null)}
        result={
          winner === "draw"
            ? "draw"
            : (gameMode === MODE.AI && winner === WHITE) ||
                (gameMode === MODE.ONLINE &&
                  myColor &&
                  winner !== (myColor === "black" ? BLACK : WHITE))
              ? "lose"
              : "win"
        }
        title={
          winner === "draw"
            ? "平局！"
            : winner === BLACK
              ? "黑棋获胜！"
              : "白棋获胜！"
        }
        reward={{
          coins:
            winner === "draw"
              ? 5
              : (gameMode === MODE.AI && winner === WHITE) ||
                  (gameMode === MODE.ONLINE &&
                    myColor &&
                    winner !== (myColor === "black" ? BLACK : WHITE))
                ? 5
                : 10,
          exp:
            winner === "draw"
              ? 5
              : (gameMode === MODE.AI && winner === WHITE) ||
                  (gameMode === MODE.ONLINE &&
                    myColor &&
                    winner !== (myColor === "black" ? BLACK : WHITE))
                ? 5
                : 10,
        }}
        primaryLabel={
          gameMode === MODE.ONLINE
            ? oppRestart
              ? "同意重新开始"
              : restartSent
                ? "已发送"
                : "重新开始"
            : "再来一局"
        }
        onPrimaryPress={
          gameMode === MODE.ONLINE ? handleOnlineRestart : restart
        }
        secondaryLabel="返回首页"
        onSecondaryPress={handleBack}
      />

      <LanRoomModal
        visible={showLanModal}
        onClose={() => setShowLanModal(false)}
        onConnected={() => enterOnline()}
      />
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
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
  statusBar: { alignItems: "center", paddingVertical: 6 },
  winText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  turnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  turnDot: { width: 18, height: 18, borderRadius: 9 },
  turnText: { fontSize: 15, fontWeight: "600", color: "#d7def6" },
  capText: { fontSize: 12, color: "#d7def6", marginTop: 2 },
  scrollH: { alignItems: "center" },
  scrollV: { alignItems: "center" },
  boardWrap: { padding: CELL * 0.5 },
  board: {
    width: BOARD_PX,
    height: BOARD_PX,
    backgroundColor: "#deb472",
    borderRadius: 4,
  },
  lineH: {
    position: "absolute",
    left: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  lineV: {
    position: "absolute",
    top: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  star: {
    position: "absolute",
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  cell: { position: "absolute" },
  stone: {
    position: "absolute",
    width: STONE_R * 2,
    height: STONE_R * 2,
    borderRadius: STONE_R,
    borderWidth: 1.5,
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
    zIndex: 10,
  },
  lastMark: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ff4578",
    zIndex: 3,
  },
  actionBar: { alignItems: "center", paddingVertical: 10 },
  passBtn: sharedStyles.cancelBtn,
  passText: sharedStyles.cancelBtnText,
  waitWrap: sharedStyles.waitingContainer,
  waitText: sharedStyles.waitingText,
});
