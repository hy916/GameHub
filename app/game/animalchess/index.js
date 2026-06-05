import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { createGameSoundAsync } from "../../../utils/gameAudio";
import {
  Alert,
  Dimensions,
  Image,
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
import ScaledGameBoard, {
  useGameBoardScale,
} from "../../../components/game/ScaledGameBoard";
import { sharedStyles } from "../../../constants/gameStyles";
import { useLan } from "../../../contexts/LanContext";
import { backWithoutExitConfirm } from "../../../hooks/useExitConfirm";
import { addGameReward } from "../../../utils/storage";
import { getAIMove } from "./animalchess-ai";
import { ANIMAL_IMG, CELL_IMG } from "./constants";

const { width } = Dimensions.get("window");
const COLS = 7;
const ROWS = 9;
const BOARD_W = width;
const CELL = Math.floor(BOARD_W / COLS);
const PIECE_R = CELL * 0.43;
const TRAP_PIECE_R = CELL * 0.25;
const BOARD_PX_W = CELL * COLS;
const BOARD_PX_H = CELL * ROWS;

const RED = 1;
const BLUE = 2;
const MODE = { LOCAL: "local", AI: "ai", ONLINE: "online" };

const RANK = { 鼠: 0, 猫: 1, 狗: 2, 狼: 3, 豹: 4, 虎: 5, 狮: 6, 象: 7 };

function canBeat(atk, def) {
  if (atk === "鼠" && def === "象") return true;
  if (atk === "象" && def === "鼠") return false;
  return RANK[atk] >= RANK[def];
}

const RED_TRAPS = [
  [8, 2],
  [8, 4],
  [7, 3],
];
const BLUE_TRAPS = [
  [0, 2],
  [0, 4],
  [1, 3],
];
const RED_DEN = [8, 3];
const BLUE_DEN = [0, 3];

const WATER = new Set();
for (let r = 3; r <= 5; r++) {
  for (let c = 1; c <= 5; c++) {
    if (c !== 3) WATER.add(`${r},${c}`);
  }
}
function isWater(r, c) {
  return WATER.has(`${r},${c}`);
}
function isOwnDen(r, c, side) {
  const d = side === RED ? RED_DEN : BLUE_DEN;
  return d[0] === r && d[1] === c;
}
function isEnemyDen(r, c, side) {
  const d = side === RED ? BLUE_DEN : RED_DEN;
  return d[0] === r && d[1] === c;
}
function isTrap(r, c, side) {
  const traps = side === RED ? RED_TRAPS : BLUE_TRAPS;
  return traps.some(([tr, tc]) => tr === r && tc === c);
}
function isTrapCell(r, c) {
  return isTrap(r, c, RED) || isTrap(r, c, BLUE);
}
function inBounds(r, c) {
  return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function hasMove(moves, r, c) {
  return moves.some(([mr, mc]) => mr === r && mc === c);
}

function addMoveOnce(moves, r, c) {
  if (!hasMove(moves, r, c)) moves.push([r, c]);
}

function sideFromColor(color) {
  return color === "black" ? RED : color === "white" ? BLUE : null;
}

function getOpponentSide(color) {
  const mySide = sideFromColor(color);
  if (!mySide) return null;
  return mySide === RED ? BLUE : RED;
}

function isLegalMove(board, fromR, fromC, toR, toC, side) {
  if (![fromR, fromC, toR, toC].every(Number.isInteger)) return false;
  if (!inBounds(fromR, fromC) || !inBounds(toR, toC)) return false;
  const piece = board[fromR][fromC];
  if (!piece || piece.side !== side) return false;
  return hasMove(getMoves(board, fromR, fromC), toR, toC);
}

function getWinnerAfterMove(toR, toC, side) {
  return isEnemyDen(toR, toC, side) ? side : null;
}

function initBoard() {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  b[8][0] = { side: RED, animal: "狮" };
  b[8][6] = { side: RED, animal: "虎" };
  b[7][0] = { side: RED, animal: "狗" };
  b[7][6] = { side: RED, animal: "猫" };
  b[6][6] = { side: RED, animal: "鼠" };
  b[7][2] = { side: RED, animal: "豹" };
  b[7][4] = { side: RED, animal: "狼" };
  b[8][3] = { side: RED, animal: "象" };
  b[0][6] = { side: BLUE, animal: "狮" };
  b[0][0] = { side: BLUE, animal: "虎" };
  b[1][6] = { side: BLUE, animal: "狗" };
  b[1][0] = { side: BLUE, animal: "猫" };
  b[2][0] = { side: BLUE, animal: "鼠" };
  b[1][4] = { side: BLUE, animal: "豹" };
  b[1][2] = { side: BLUE, animal: "狼" };
  b[0][3] = { side: BLUE, animal: "象" };
  return b;
}

function getMoves(board, r, c) {
  if (!inBounds(r, c)) return [];
  const piece = board[r][c];
  if (!piece) return [];
  const { side, animal } = piece;
  const moves = [];
  const dirs = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  for (const [dr, dc] of dirs) {
    const tr = r + dr;
    const tc = c + dc;
    if (!inBounds(tr, tc)) continue;
    if (isOwnDen(tr, tc, side)) continue;

    // 只有鼠可以进入水域；非鼠不能移动到水里，也不能吃水里的鼠。
    if (isWater(tr, tc) && animal !== "鼠") continue;

    const target = board[tr][tc];
    if (target) {
      if (target.side === side) continue;
      // 目标棋子在攻击方陷阱中时无防，不应按目标方陷阱判断。
      if (isTrap(tr, tc, side) || canBeat(animal, target.animal)) {
        addMoveOnce(moves, tr, tc);
      }
      continue;
    }

    addMoveOnce(moves, tr, tc);
  }

  if (animal === "虎" || animal === "狮") {
    for (const hDir of [
      [0, -1],
      [0, 1],
    ]) {
      if (c === 0 || c === 3 || c === 6) {
        const targetC = c === 0 ? 3 : c === 3 ? (hDir[1] > 0 ? 6 : 0) : 3;
        if (targetC !== c) {
          const minC = Math.min(c, targetC);
          const maxC = Math.max(c, targetC);
          let blocked = false;
          for (let mc = minC + 1; mc < maxC; mc++) {
            // 跳河路径必须全是水，且不能有鼠挡路。
            if (!isWater(r, mc) || board[r][mc]) {
              blocked = true;
              break;
            }
          }
          if (!blocked && !isOwnDen(r, targetC, side)) {
            const tgt = board[r][targetC];
            if (!tgt) addMoveOnce(moves, r, targetC);
            else if (
              tgt.side !== side &&
              (isTrap(r, targetC, side) || canBeat(animal, tgt.animal))
            ) {
              addMoveOnce(moves, r, targetC);
            }
          }
        }
      }
    }

    for (const vDir of [
      [-1, 0],
      [1, 0],
    ]) {
      if (c === 1 || c === 2 || c === 4 || c === 5) {
        const targetR = vDir[0] < 0 ? 2 : 6;
        if (targetR >= 0 && targetR < ROWS && !isOwnDen(targetR, c, side)) {
          let blocked = false;
          const minR = Math.min(r, targetR);
          const maxR = Math.max(r, targetR);
          for (let mr = minR + 1; mr < maxR; mr++) {
            // 跳河路径必须全是水，且不能有鼠挡路。
            if (!isWater(mr, c) || board[mr][c]) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            const tgt = board[targetR][c];
            if (!tgt) addMoveOnce(moves, targetR, c);
            else if (
              tgt.side !== side &&
              (isTrap(targetR, c, side) || canBeat(animal, tgt.animal))
            ) {
              addMoveOnce(moves, targetR, c);
            }
          }
        }
      }
    }
  }
  return moves;
}

// ==== 游戏组件 ====
export default function AnimalChessGame() {
  const boardScale = useGameBoardScale(BOARD_PX_W, BOARD_PX_H, {
    reservedHeight: 230,
    horizontalPadding: 24,
    minScale: 0.3,
  });
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL ||
    requestedMode === MODE.AI ||
    requestedMode === MODE.ONLINE
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(RED);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const rewardGivenRef = useRef(false);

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
  const launchHandledRef = useRef(false);
  boardRef.current = board;
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;

  const caicaoSoundRef = useRef(null);
  const caishuiSoundRef = useRef(null);

  // 加载移动音效
  useEffect(() => {
    const loadSounds = async () => {
      try {
        const { sound: s1 } = await createGameSoundAsync(
          require("../../../assets/audio/caicao.mp3"),
          { shouldPlay: false, volume: 0.5 },
        );
        caicaoSoundRef.current = s1;
      } catch (error) {
        if (__DEV__) console.warn("Failed to load land move sound", error);
      }
      try {
        const { sound: s2 } = await createGameSoundAsync(
          require("../../../assets/audio/caishui.mp3"),
          { shouldPlay: false, volume: 0.5 },
        );
        caishuiSoundRef.current = s2;
      } catch (error) {
        if (__DEV__) console.warn("Failed to load water move sound", error);
      }
    };
    loadSounds();
    return () => {
      if (caicaoSoundRef.current) caicaoSoundRef.current.unloadAsync();
      if (caishuiSoundRef.current) caishuiSoundRef.current.unloadAsync();
    };
  }, []);

  const playMoveSound = async (toR, toC) => {
    const soundRef = isWater(toR, toC) ? caishuiSoundRef : caicaoSoundRef;
    try {
      if (soundRef.current) {
        await soundRef.current.setPositionAsync(0);
        await soundRef.current.playAsync();
      }
    } catch (error) {
      if (__DEV__) console.warn("Failed to play move sound", error);
    }
  };

  const isMyTurn =
    gameMode === MODE.ONLINE
      ? (myColor === "black" && turn === RED) ||
        (myColor === "white" && turn === BLUE)
      : gameMode === MODE.AI
        ? turn === RED
        : true;

  // 发放奖励
  useEffect(() => {
    if (!winner || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const lose =
      (gameModeRef.current === MODE.AI && winner === BLUE) ||
      (gameModeRef.current === MODE.ONLINE &&
        myColorRef.current &&
        winner !== (myColorRef.current === "black" ? RED : BLUE));
    const coins = lose ? 5 : 10;
    const exp = lose ? 5 : 10;
    addGameReward({ coins, exp }).catch(() => {});
  }, [winner]);

  const restart = useCallback(() => {
    rewardGivenRef.current = false;
    setBoard(initBoard());
    setTurn(RED);
    setSelected(null);
    setMoves([]);
    setWinner(null);
  }, []);

  // 对手离开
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
  }, [gameMode, opponentLeft, restart, leaveGame]);

  // AI 回合
  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== BLUE) return;
    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((row) => [...row]);
      const result = getAIMove(curBoard);
      if (!result) {
        setWinner(RED);
        return;
      }
      const [fromR, fromC, toR, toC] = result;
      if (!isLegalMove(curBoard, fromR, fromC, toR, toC, BLUE)) {
        if (__DEV__) console.warn("AI returned an illegal move", result);
        setWinner(RED);
        return;
      }
      curBoard[toR][toC] = curBoard[fromR][fromC];
      curBoard[fromR][fromC] = null;
      setBoard(curBoard);
      setSelected(null);
      setMoves([]);
      const moveWinner = getWinnerAfterMove(toR, toC, BLUE);
      if (moveWinner) {
        setWinner(moveWinner);
        return;
      }
      setTurn(RED);
    }, 300);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner]);

  const doMove = useCallback(
    (fromR, fromC, toR, toC) => {
      const movingSide = turnRef.current;
      if (!isLegalMove(boardRef.current, fromR, fromC, toR, toC, movingSide)) {
        if (__DEV__)
          console.warn("Blocked illegal move", { fromR, fromC, toR, toC });
        return;
      }

      playMoveSound(toR, toC);
      const nb = boardRef.current.map((row) => [...row]);
      nb[toR][toC] = nb[fromR][fromC];
      nb[fromR][fromC] = null;
      setBoard(nb);
      setSelected(null);
      setMoves([]);

      // 检查获胜
      const moveWinner = getWinnerAfterMove(toR, toC, movingSide);
      if (moveWinner) {
        setWinner(moveWinner);
        if (gameModeRef.current === MODE.ONLINE) {
          sendMsg({
            type: "move",
            fromRow: fromR,
            fromCol: fromC,
            toRow: toR,
            toCol: toC,
            win: true,
          });
        }
        return;
      }
      if (gameModeRef.current === MODE.ONLINE) {
        sendMsg({
          type: "move",
          fromRow: fromR,
          fromCol: fromC,
          toRow: toR,
          toCol: toC,
        });
      }
      setTurn(movingSide === RED ? BLUE : RED);
    },
    [sendMsg],
  );

  const selectPiece = useCallback(
    (r, c) => {
      if (winner) return;
      if ((gameMode === MODE.ONLINE || gameMode === MODE.AI) && !isMyTurn)
        return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const p = board[r][c];

      if (selected) {
        if (hasMove(moves, r, c)) {
          doMove(selected[0], selected[1], r, c);
          return;
        }
        if (p && p.side === turn) {
          setSelected([r, c]);
          setMoves(getMoves(board, r, c));
          return;
        }
        setSelected(null);
        setMoves([]);
      } else if (p && p.side === turn) {
        setSelected([r, c]);
        setMoves(getMoves(board, r, c));
      }
    },
    [board, turn, selected, moves, winner, gameMode, isMyTurn, doMove],
  );

  const handleOnlineRestart = useCallback(() => {
    if (gameMode !== MODE.ONLINE) return;
    if (oppRestart) {
      acceptRestart();
      restart();
    } else if (!restartSent) offerRestart();
  }, [gameMode, oppRestart, restartSent, acceptRestart, offerRestart, restart]);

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
    joinGame("animalchess", {
      onMove: (data) => {
        // 对手的移动: { fromRow, fromCol, toRow, toCol }
        const opponentSide = getOpponentSide(myColorRef.current);
        if (!opponentSide || turnRef.current !== opponentSide) {
          if (__DEV__) console.warn("Ignored out-of-turn online move", data);
          return;
        }

        const curBoard = boardRef.current;
        if (
          !isLegalMove(
            curBoard,
            data.fromRow,
            data.fromCol,
            data.toRow,
            data.toCol,
            opponentSide,
          )
        ) {
          if (__DEV__) console.warn("Ignored illegal online move", data);
          return;
        }

        const nb = curBoard.map((row) => [...row]);
        nb[data.toRow][data.toCol] = nb[data.fromRow][data.fromCol];
        nb[data.fromRow][data.fromCol] = null;
        setBoard(nb);
        setSelected(null);
        setMoves([]);

        const moveWinner = getWinnerAfterMove(
          data.toRow,
          data.toCol,
          opponentSide,
        );
        if (moveWinner) {
          setWinner(moveWinner);
          return;
        }
        setTurn(opponentSide === RED ? BLUE : RED);
      },
      onGameStart: () => restart(),
      onGameOver: (data) => setWinner(data.winner === "black" ? RED : BLUE),
    });
  }, [onlineStatus, joinGame, restart]);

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
  const sideName = (s) => (s === RED ? "红方" : "蓝方");
  const isMove = (r, c) => hasMove(moves, r, c);

  // Auto-start with LOCAL mode when no params (detail page handles mode selection)
  useEffect(() => {
    if (!gameMode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setGameMode(MODE.LOCAL);
      restart();
    }
  }, [gameMode, restart]);

  // 局域网等待
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={ss.container} edges={["bottom"]}>
        <GameHeader
          title="斗兽棋"
          onBack={() => router.back()}
        />
        <View style={ss.waitWrap}>
          <Text style={ss.waitText}>正在匹配对手...</Text>
        </View>
        <LanRoomModal
          visible={showLanModal}
          onClose={(reason) => {
            setShowLanModal(false);
            if (reason === "cancel") setGameMode(MODE.LOCAL);
          }}
          onConnected={() => enterOnline()}
        />
      </SafeAreaView>
    );
  }

  const isLose =
    (gameMode === MODE.AI && winner === BLUE) ||
    (gameMode === MODE.ONLINE &&
      myColor &&
      winner !== (myColor === "black" ? RED : BLUE));

  return (
    <SafeAreaView style={ss.container} edges={["bottom"]}>
      <GameHeader
        title="斗兽棋"
        onBack={handleBack}
        onRestart={() =>
          gameMode === MODE.ONLINE ? handleOnlineRestart() : restart()
        }
        restartDisabled={gameMode === MODE.ONLINE && restartSent && !oppRestart}
      />

      <View style={ss.status}>
        {winner ? (
          <Text style={ss.winText}>{sideName(winner)} 获胜！</Text>
        ) : (
          <Text style={ss.turnText}>
            {gameMode === MODE.ONLINE
              ? (isMyTurn ? "轮到你" : "等待对手") +
                `（你执${myColor === "black" ? "红方" : "蓝方"}）`
              : gameMode === MODE.AI
                ? turn === RED
                  ? "当前：红方（你）"
                  : "AI 思考中..."
                : `当前：${sideName(turn)}`}
          </Text>
        )}
      </View>

      <ScrollView
        contentContainerStyle={ss.scrollV}
        showsVerticalScrollIndicator={false}
      >
        <ScaledGameBoard
          width={BOARD_PX_W}
          height={BOARD_PX_H}
          scale={boardScale}
        >
          <View style={ss.board}>
            {Array.from({ length: ROWS }, (_, r) =>
              Array.from({ length: COLS }, (_, c) => {
                const isW = isWater(r, c);
                const isRT = isTrap(r, c, RED);
                const isBT = isTrap(r, c, BLUE);
                const isRD = RED_DEN[0] === r && RED_DEN[1] === c;
                const isBD = BLUE_DEN[0] === r && BLUE_DEN[1] === c;

                const baseImgSrc = isW ? CELL_IMG.water : CELL_IMG.land;
                let overlayImgSrc = null;
                if (isRT || isBT) {
                  overlayImgSrc = board[r][c]
                    ? CELL_IMG.trapOpen
                    : CELL_IMG.trapClosed;
                } else if (isRD) {
                  overlayImgSrc = CELL_IMG.denRed;
                } else if (isBD) {
                  overlayImgSrc = CELL_IMG.denBlue;
                }

                return (
                  <TouchableOpacity
                    key={`cell-${r}-${c}`}
                    style={[
                      ss.cell,
                      {
                        left: c * CELL,
                        top: r * CELL,
                        width: CELL,
                        height: CELL,
                        borderColor: "#c8a86a",
                        zIndex: 0,
                      },
                    ]}
                    onPress={() => selectPiece(r, c)}
                    activeOpacity={0.7}
                  >
                    <Image
                      source={baseImgSrc}
                      style={[
                        ss.boardTileImg,
                        {
                          left: -c * CELL,
                          top: -r * CELL,
                        },
                      ]}
                      resizeMode="stretch"
                    />
                    {overlayImgSrc && (
                      <Image
                        source={overlayImgSrc}
                        style={ss.cellOverlayImg}
                        resizeMode="contain"
                      />
                    )}
                    {isMove(r, c) && <View style={ss.moveOverlay} />}
                  </TouchableOpacity>
                );
              }),
            )}
            {board.map((row, ri) =>
              row.map((piece, ci) => {
                if (!piece) return null;
                const isSel =
                  selected && selected[0] === ri && selected[1] === ci;
                const pieceR = isTrapCell(ri, ci) ? TRAP_PIECE_R : PIECE_R;
                return (
                  <View
                    key={`p-${ri}-${ci}`}
                    style={[
                      ss.piece,
                      {
                        left: ci * CELL + CELL / 2 - pieceR,
                        top: ri * CELL + CELL / 2 - pieceR,
                        width: pieceR * 2,
                        height: pieceR * 2,
                        borderRadius: pieceR,
                        backgroundColor: isSel ? "#fff9c4" : "#fff",
                        borderColor: piece.side === RED ? "#c62828" : "#1565c0",
                        borderWidth: isSel ? 3 : 2,
                      },
                    ]}
                    pointerEvents="none"
                  >
                    <Image
                      source={ANIMAL_IMG[piece.animal]}
                      style={ss.pieceImg}
                      resizeMode="cover"
                    />
                  </View>
                );
              }),
            )}
          </View>
        </ScaledGameBoard>
      </ScrollView>

      <View style={ss.legend}>
        <Text style={ss.legText}>
          象&gt;狮&gt;虎&gt;豹&gt;狼&gt;狗&gt;猫&gt;鼠（鼠克象）
        </Text>
        <Text style={ss.legText}>虎狮跳河 | 陷阱无防 | 进兽穴胜</Text>
      </View>

      <GameResultOverlay
        visible={!!winner}
        onClose={() => setWinner(null)}
        result={isLose ? "lose" : "win"}
        reward={{ coins: isLose ? 5 : 10, exp: isLose ? 5 : 10 }}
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
  rstBtn: sharedStyles.refreshBtn,
  rstText: sharedStyles.refreshBtnText,
  status: { alignItems: "center", paddingVertical: 4 },
  winText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  turnText: { fontSize: 16, fontWeight: "600", color: "#d7def6" },
  waitWrap: sharedStyles.waitingContainer,
  waitText: sharedStyles.waitingText,
  scrollV: { alignItems: "center", paddingBottom: 4 },
  board: {
    width: BOARD_PX_W,
    height: BOARD_PX_H,
    backgroundColor: "#deb472",
    position: "relative",
  },
  cell: {
    position: "absolute",
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 0,
    overflow: "hidden",
  },
  cellOverlayImg: {
    position: "absolute",
    left: 0,
    top: 0,
    width: "100%",
    height: "100%",
  },
  boardTileImg: {
    position: "absolute",
    width: BOARD_PX_W,
    height: BOARD_PX_H,
  },
  moveOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(66,165,245,0.45)",
    zIndex: 1,
  },
  piece: {
    position: "absolute",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
    zIndex: 2,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 1, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  pieceImg: {
    width: "100%",
    height: "100%",
  },
  legend: { alignItems: "center", paddingVertical: 4 },
  legText: { fontSize: 11, color: "#d7def6", fontWeight: "600" },
});
