import * as Haptics from "expo-haptics";
import { Audio } from "expo-av";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
} from "react-native";
import { ANIMAL_IMG, CELL_IMG } from "./constants";
import { SafeAreaView } from "react-native-safe-area-context";
import { useOnline } from "../../../contexts/OnlineContext";
import { getAIMove } from "./animalchess-ai";

const { width, height } = Dimensions.get("window");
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
const MODE = { SELECT: "select", LOCAL: "local", AI: "ai", ONLINE: "online" };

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
    const tr = r + dr,
      tc = c + dc;
    if (!inBounds(tr, tc)) continue;
    if (isOwnDen(tr, tc, side)) continue;
    const target = board[tr][tc];
    if (target) {
      if (target.side === side) continue;
      if (isTrap(tr, tc, target.side)) {
        moves.push([tr, tc]);
        continue;
      }
      if (canBeat(animal, target.animal)) {
        moves.push([tr, tc]);
      }
      continue;
    }
    if (isWater(tr, tc)) {
      if (animal === "鼠") moves.push([tr, tc]);
      continue;
    }
    moves.push([tr, tc]);
  }

  if (animal === "虎" || animal === "狮") {
    for (const hDir of [
      [0, -1],
      [0, 1],
    ]) {
      if (c === 0 || c === 3 || c === 6) {
        const targetC = c === 0 ? 3 : c === 3 ? (hDir[1] > 0 ? 6 : 0) : 3;
        if (targetC !== c) {
          const minC = Math.min(c, targetC),
            maxC = Math.max(c, targetC);
          let blocked = false;
          for (let mc = minC + 1; mc < maxC; mc++) {
            if (!isWater(r, mc) || board[r][mc]) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            const tgt = board[r][targetC];
            if (!tgt) moves.push([r, targetC]);
            else if (
              tgt.side !== side &&
              (isTrap(r, targetC, tgt.side) || canBeat(animal, tgt.animal))
            )
              moves.push([r, targetC]);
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
        if (targetR >= 0 && targetR < ROWS) {
          let blocked = false;
          const minR = Math.min(r, targetR),
            maxR = Math.max(r, targetR);
          for (let mr = minR + 1; mr < maxR; mr++) {
            if (!isWater(mr, c) || board[mr][c]) {
              blocked = true;
              break;
            }
          }
          if (!blocked) {
            const tgt = board[targetR][c];
            if (!tgt) moves.push([targetR, c]);
            else if (
              tgt.side !== side &&
              (isTrap(targetR, c, tgt.side) || canBeat(animal, tgt.animal))
            )
              moves.push([targetR, c]);
          }
        }
      }
    }
  }
  return moves;
}

// ==== 游戏组件 ====
export default function AnimalChessGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [gameMode, setGameMode] = useState(initialMode);
  const [board, setBoard] = useState(initBoard);
  const [turn, setTurn] = useState(RED);
  const [selected, setSelected] = useState(null);
  const [moves, setMoves] = useState([]);
  const [winner, setWinner] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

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
  } = useOnline();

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
        const { sound: s1 } = await Audio.Sound.createAsync(
          require("../../../assets/audio/caicao.mp3"),
          { shouldPlay: false, volume: 0.5 },
        );
        caicaoSoundRef.current = s1;
      } catch {}
      try {
        const { sound: s2 } = await Audio.Sound.createAsync(
          require("../../../assets/audio/caishui.mp3"),
          { shouldPlay: false, volume: 0.5 },
        );
        caishuiSoundRef.current = s2;
      } catch {}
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
    } catch {}
  };

  const isMyTurn =
    gameMode === MODE.ONLINE
      ? (myColor === "black" && turn === RED) ||
        (myColor === "white" && turn === BLUE)
      : gameMode === MODE.AI
        ? turn === RED
        : true;

  const restart = useCallback(() => {
    setBoard(initBoard());
    setTurn(RED);
    setSelected(null);
    setMoves([]);
    setWinner(null);
  }, []);

  // 对手离开
  useEffect(() => {
    if (gameMode === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); restart(); router.back(); } },
      ]);
    }
  }, [gameMode, opponentLeft, restart, leaveGame]);

  // AI 回合
  useEffect(() => {
    if (gameMode !== MODE.AI || winner || turn !== BLUE) return;
    const timer = setTimeout(() => {
      const curBoard = boardRef.current.map((row) => [...row]);
      const result = getAIMove(curBoard);
      if (!result) return;
      const [fromR, fromC, toR, toC] = result;
      curBoard[toR][toC] = curBoard[fromR][fromC];
      curBoard[fromR][fromC] = null;
      setBoard(curBoard);
      setSelected(null);
      setMoves([]);
      if (isEnemyDen(toR, toC, BLUE)) {
        setWinner(BLUE);
        return;
      }
      setTurn(RED);
    }, 300);
    return () => clearTimeout(timer);
  }, [gameMode, turn, winner]);

  const doMove = useCallback(
    (fromR, fromC, toR, toC) => {
      playMoveSound(toR, toC);
      const nb = boardRef.current.map((row) => [...row]);
      nb[toR][toC] = nb[fromR][fromC];
      nb[fromR][fromC] = null;
      setBoard(nb);
      setSelected(null);
      setMoves([]);

      // 检查获胜
      if (isEnemyDen(toR, toC, turnRef.current)) {
        setWinner(turnRef.current);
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
      setTurn(turnRef.current === RED ? BLUE : RED);
    },
    [sendMsg],
  );

  const selectPiece = useCallback(
    (r, c) => {
      if (winner) return;
      if ((gameMode === MODE.ONLINE || gameMode === MODE.AI) && !isMyTurn) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const p = board[r][c];

      if (selected) {
        if (moves.some(([mr, mc]) => mr === r && mc === c)) {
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
      alert("请先在游戏列表右上角连接联机服务器");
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
        const nb = boardRef.current.map((row) => [...row]);
        nb[data.toRow][data.toCol] = nb[data.fromRow][data.fromCol];
        nb[data.fromRow][data.fromCol] = null;
        setBoard(nb);
        setSelected(null);
        setMoves([]);
        if (data.win) setWinner(turnRef.current === RED ? BLUE : RED);
        else setTurn(turnRef.current === RED ? BLUE : RED);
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
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  };
  const sideName = (s) => (s === RED ? "红方" : "蓝方");
  const isMove = (r, c) => moves.some(([mr, mc]) => mr === r && mc === c);

  // 模式选择
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={ss.container} edges={["top"]}>
        <View style={ss.topBar}>
          <TouchableOpacity onPress={handleBack}>
            <Text style={ss.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={ss.title}>斗兽棋</Text>
          <View style={{ width: 50 }} />
        </View>
        <View style={ss.modeWrap}>
          <Text style={ss.modeTitle}>选择模式</Text>
          <TouchableOpacity
            style={[ss.modeBtn, { backgroundColor: "#FFF8ED" }]}
            onPress={() => {
              restart();
              setGameMode(MODE.LOCAL);
            }}
          >
            <Text style={ss.modeEmoji}>👥</Text>
            <View>
              <Text style={ss.modeName}>本地双人</Text>
              <Text style={ss.modeDesc}>两位玩家同机对弈</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[ss.modeBtn, { backgroundColor: "#EEF4FF" }]}
            onPress={() => {
              restart();
              setGameMode(MODE.AI);
            }}
          >
            <Text style={ss.modeEmoji}>🤖</Text>
            <View>
              <Text style={ss.modeName}>人机对战</Text>
              <Text style={ss.modeDesc}>与 AI 机器人对弈</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[ss.modeBtn, { backgroundColor: "#F3F0FF" }]}
            onPress={enterOnline}
          >
            <Text style={ss.modeEmoji}>🌐</Text>
            <View>
              <Text style={ss.modeName}>联机对战</Text>
              <Text style={ss.modeDesc}>在线匹配其他玩家</Text>
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // 联机等待
  if (gameMode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={ss.container} edges={["top"]}>
        <View style={ss.topBar}>
          <TouchableOpacity
            onPress={() => {
              leaveGame();
              router.back();
            }}
          >
            <Text style={ss.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={ss.title}>斗兽棋</Text>
          <View style={{ width: 50 }} />
        </View>
        <View style={ss.waitWrap}>
          <Text style={ss.waitText}>正在匹配对手...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={ss.container} edges={["top"]}>
      <View style={ss.topBar}>
        <TouchableOpacity onPress={handleBack}>
          <Text style={ss.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={ss.title}>斗兽棋</Text>
        <View style={ss.topAct}>
          <TouchableOpacity
            style={ss.helpBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowHelp(true);
            }}
          >
            <Text style={ss.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              ss.rstBtn,
              gameMode === MODE.ONLINE &&
                oppRestart && { backgroundColor: "#4CAF50" },
            ]}
            onPress={() =>
              gameMode === MODE.ONLINE ? handleOnlineRestart() : restart()
            }
          >
            <Text style={ss.rstText}>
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
      </View>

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
      </ScrollView>

      <View style={ss.legend}>
        <Text style={ss.legText}>
          象&gt;狮&gt;虎&gt;豹&gt;狼&gt;狗&gt;猫&gt;鼠（鼠克象）
        </Text>
        <Text style={ss.legText}>虎狮跳河 | 陷阱无防 | 进兽穴胜</Text>
      </View>

      {winner && (
        <View style={ss.overlay}>
          <View style={ss.ovCard}>
            <Text style={ss.ovEmoji}>🎉</Text>
            <Text style={ss.ovTitle}>{sideName(winner)} 获胜！</Text>
            <TouchableOpacity
              style={ss.ovBtn}
              onPress={gameMode === MODE.ONLINE ? handleOnlineRestart : restart}
            >
              <Text style={ss.ovBtnT}>
                {gameMode === MODE.ONLINE
                  ? oppRestart
                    ? "同意重新开始"
                    : restartSent
                      ? "已发送"
                      : "重新开始"
                  : "再来一局"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={ss.ovBack} onPress={handleBack}>
              <Text style={ss.ovBackT}>返回首页</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={ss.hOverlay}>
          <View style={ss.hCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={ss.hTitle}>斗兽棋 · 国际规则</Text>
              <Text style={ss.hText}>
                双方各 8 只动物：象狮虎豹狼狗猫鼠。{"\n\n"}
                实力等级：象&gt;狮&gt;虎&gt;豹&gt;狼&gt;狗&gt;猫&gt;鼠{"\n"}
                特殊：鼠可吃象（象不能吃鼠）{"\n\n"}
                虎/狮可跳过河流 | 鼠是唯一能进河的动物{"\n"}
                陷阱中棋子可被任意棋子吃掉{"\n\n"}
                获胜：进入敌方兽穴
              </Text>
            </ScrollView>
            <TouchableOpacity
              style={ss.hClose}
              onPress={() => setShowHelp(false)}
            >
              <Text style={ss.hCloseT}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fdf6e3" },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  backText: { fontSize: 16, color: "#42a5f5", fontWeight: "600" },
  title: { fontSize: 20, fontWeight: "bold", color: "#333" },
  topAct: { flexDirection: "row", alignItems: "center", gap: 8 },
  rstBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#42a5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  rstText: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  status: { alignItems: "center", paddingVertical: 4 },
  winText: { fontSize: 18, fontWeight: "bold", color: "#ff4578" },
  turnText: { fontSize: 16, fontWeight: "600", color: "#555" },
  modeWrap: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  modeTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 32,
  },
  modeBtn: {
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
  waitWrap: { flex: 1, justifyContent: "center", alignItems: "center" },
  waitText: { fontSize: 18, color: "#666", fontWeight: "600" },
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
  legText: { fontSize: 11, color: "#888", fontWeight: "600" },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  ovCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 36,
    alignItems: "center",
    minWidth: 260,
  },
  ovEmoji: { fontSize: 48, marginBottom: 12 },
  ovTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 16,
  },
  ovBtn: {
    backgroundColor: "#42a5f5",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    marginBottom: 10,
  },
  ovBtnT: { color: "#fff", fontSize: 16, fontWeight: "600" },
  ovBack: { paddingVertical: 8 },
  ovBackT: { color: "#888", fontSize: 14 },
  helpBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#ddd",
    justifyContent: "center",
    alignItems: "center",
  },
  helpBtnText: { fontSize: 16, fontWeight: "800", color: "#666" },
  hOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  hCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    marginHorizontal: 24,
    maxHeight: height * 0.7,
  },
  hTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    textAlign: "center",
    marginBottom: 12,
  },
  hText: { fontSize: 15, color: "#555", lineHeight: 24 },
  hClose: {
    marginTop: 16,
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    alignItems: "center",
  },
  hCloseT: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
