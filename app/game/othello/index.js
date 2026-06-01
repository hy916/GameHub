import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import GameHeader from "../../../components/game/GameHeader";
import LanRoomModal from "../../../components/game/LanRoomModal";
import { useLan } from "../../../contexts/LanContext";
import {
  GameOverlay,
  OnlineWaiting,
  OthelloBoard,
  StatusPanel,
} from "./components";
import { BLACK, DRAW, MODE, WHITE } from "./constants";
import {
  advanceTurn,
  applyMove,
  countPieces,
  createNewGame,
  getAIMove,
  getOpponent,
  playMove,
} from "./gameLogic";
import { styles } from "./styles";

const SOUND_PLACE = require("../../../assets/audio/yinxiao.mp3");
const ONLINE_GAME_TYPE = "othello";

function onlineColorToPlayer(color) {
  if (color === "black") return BLACK;
  if (color === "white") return WHITE;
  return null;
}

export default function OthelloGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode =
    requestedMode === MODE.LOCAL || requestedMode === MODE.AI
      ? requestedMode
      : MODE.LOCAL;
  const [mode, setMode] = useState(initialMode);
  const [showLanModal, setShowLanModal] = useState(false);
  const [game, setGame] = useState(createNewGame);

  const {
    status: onlineStatus,
    myColor,
    opponentLeft,
    restartOffered,
    restartSent,
    joinGame,
    cancelMatch: cancelOnlineMatch,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useLan();

  const gameRef = useRef(game);
  const modeRef = useRef(mode);
  const launchHandledRef = useRef(false);
  const soundRef = useRef(null);
  gameRef.current = game;
  modeRef.current = mode;

  useEffect(() => {
    let mounted = true;
    Audio.Sound.createAsync(SOUND_PLACE, { volume: 0.6 }).then(({ sound }) => {
      if (mounted) soundRef.current = sound;
    });
    return () => {
      mounted = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    };
  }, []);

  const counts = useMemo(() => countPieces(game.board), [game.board]);
  const myOnlinePlayer = onlineColorToPlayer(myColor);
  const isMyOnlineTurn =
    mode === MODE.ONLINE &&
    onlineStatus === "playing" &&
    myOnlinePlayer === game.turn &&
    !game.winner;

  const canPlace = useMemo(() => {
    if (game.winner) return false;
    if (mode === MODE.LOCAL) return true;
    if (mode === MODE.AI) return game.turn === BLACK;
    if (mode === MODE.ONLINE) return isMyOnlineTurn;
    return false;
  }, [game.turn, game.winner, isMyOnlineTurn, mode]);
  const restartLabel = useMemo(() => {
    if (mode !== MODE.ONLINE) return "再来一局";
    if (restartOffered) return "同意再来一局";
    if (restartSent) return "已发送邀请";
    return "邀请再来一局";
  }, [mode, restartOffered, restartSent]);

  const restartLocalGame = useCallback(() => {
    setGame(createNewGame());
  }, []);

  const restart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    restartLocalGame();
  }, [restartLocalGame]);

  const goBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (modeRef.current === MODE.ONLINE) {
      Alert.alert("退出对战", "确定要退出当前对局吗？", [
        { text: "取消", style: "cancel" },
        {
          text: "确定退出",
          style: "destructive",
          onPress: () => {
            leaveGame();
            setGame(createNewGame());
            router.back();
          },
        },
      ]);
      return;
    }
    router.back();
  }, [leaveGame]);

  const applyMoveToState = useCallback((row, col) => {
    const result = playMove(gameRef.current, row, col);
    if (!result.isValid) return null;
    setGame(result.game);
    return result;
  }, []);

  const applyRemoteMove = useCallback((data) => {
    const player = data.player || onlineColorToPlayer(data.color);
    if (!player) return;

    const current = gameRef.current;
    const move = applyMove(current.board, data.row, data.col, player);
    if (!move.isValid) return;

    const next = advanceTurn(move.board, getOpponent(player));
    setGame({
      ...next,
      winner: data.win ? player : next.winner,
      lastMove: {
        row: data.row,
        col: data.col,
        player,
        flipped: move.flips.length,
      },
    });
  }, []);

  const placeDisc = useCallback(
    (row, col) => {
      if (!canPlace) return;

      const result = applyMoveToState(row, col);
      if (!result) return;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      if (soundRef.current) {
        soundRef.current.replayAsync();
      }

      if (modeRef.current === MODE.ONLINE) {
        sendMsg({
          type: "move",
          row,
          col,
          player: result.game.lastMove.player,
          win: !!result.game.winner,
        });
      }
    },
    [applyMoveToState, canPlace, sendMsg],
  );

  useEffect(() => {
    if (mode !== MODE.AI || game.winner || game.turn !== WHITE) return;

    const timer = setTimeout(() => {
      const move = getAIMove(gameRef.current.board, WHITE);
      if (!move) {
        setGame((current) => ({
          ...advanceTurn(current.board, BLACK),
          lastMove: current.lastMove,
        }));
        return;
      }

      const result = playMove(gameRef.current, move.row, move.col);
      if (result.isValid) {
        setGame(result.game);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [game.turn, game.winner, mode]);

  useEffect(() => {
    if (modeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert("对手已退出", "对手已退出对战，你获胜了！", [
        {
          text: "确定",
          onPress: () => {
            leaveGame();
            setGame(createNewGame());
            router.back();
          },
        },
      ]);
    }
  }, [leaveGame, opponentLeft]);

  const enterOnline = useCallback(() => {
    if (onlineStatus === "idle") {
      setShowLanModal(true);
      return;
    }

    if (onlineStatus === "connecting") {
      Alert.alert("服务器连接中", "连接成功后再进入局域网对战。");
      return;
    }

    if (onlineStatus === "matching") {
      Alert.alert("正在匹配中", "请先取消当前匹配，再重新进入局域网对战。");
      return;
    }

    if (onlineStatus === "playing") {
      Alert.alert("已有局域网对局", "请先结束当前局域网对局。");
      return;
    }

    setMode(MODE.ONLINE);
    setGame(createNewGame());
    const joined = joinGame(ONLINE_GAME_TYPE, {
      onMove: applyRemoteMove,
      onGameStart: () => {
        setGame(createNewGame());
        setMode(MODE.ONLINE);
      },
    });
    if (!joined) {
      setMode(MODE.LOCAL);
      Alert.alert("进入局域网失败", "请确认服务器已连接后重试。");
    }
  }, [applyRemoteMove, joinGame, onlineStatus]);

  const selectMode = useCallback((nextMode) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (nextMode === MODE.ONLINE) {
      setShowLanModal(true);
      return;
    }

    setMode(nextMode);
    setGame(createNewGame());
  }, []);

  useEffect(() => {
    if (launchHandledRef.current || requestedMode !== MODE.ONLINE) return;
    launchHandledRef.current = true;
    enterOnline();
  }, [enterOnline, requestedMode]);

  const cancelOnlineMode = useCallback(() => {
    cancelOnlineMatch();
    setGame(createNewGame());
    router.back();
  }, [cancelOnlineMatch]);

  const handleRestart = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (mode === MODE.ONLINE) {
      if (restartOffered) {
        acceptRestart();
        restartLocalGame();
      } else if (!restartSent) {
        offerRestart();
      }
      return;
    }

    restartLocalGame();
  }, [
    acceptRestart,
    mode,
    offerRestart,
    restartLocalGame,
    restartOffered,
    restartSent,
  ]);

  // Auto-start with LOCAL mode when no params (detail page handles mode selection)
  useEffect(() => {
    if (!mode && !launchHandledRef.current) {
      launchHandledRef.current = true;
      setMode(MODE.LOCAL);
      setGame(createNewGame());
    }
  }, [mode]);

  if (mode === MODE.ONLINE && onlineStatus !== "playing") {
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <GameHeader title="黑白棋" onBack={cancelOnlineMode} />
        <OnlineWaiting onCancel={cancelOnlineMode} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader
        title="黑白棋"
        onBack={goBack}
        rightContent={
          <TouchableOpacity style={styles.restartBtn} onPress={handleRestart}>
            <Text style={styles.restartText}>↻</Text>
          </TouchableOpacity>
        }
      />
      <StatusPanel
        winner={game.winner}
        turn={game.turn || BLACK}
        skippedPlayer={game.skippedPlayer}
        counts={counts}
        mode={mode}
        myOnlineColor={myOnlinePlayer}
        isMyOnlineTurn={isMyOnlineTurn}
      />

      <ScrollView
        contentContainerStyle={styles.boardScroll}
        showsVerticalScrollIndicator={false}
      >
        <OthelloBoard
          board={game.board}
          validMoves={canPlace ? game.validMoves : []}
          lastMove={game.lastMove}
          onCellPress={placeDisc}
        />
      </ScrollView>

      <GameOverlay
        winner={game.winner}
        counts={counts}
        result={
          game.winner === DRAW
            ? "draw"
            : (mode === MODE.AI && game.winner === WHITE) ||
                (mode === MODE.ONLINE &&
                  myOnlinePlayer &&
                  game.winner !== myOnlinePlayer)
              ? "lose"
              : "win"
        }
        onRestart={handleRestart}
        onBack={goBack}
        restartLabel={restartLabel}
        onClose={handleRestart}
      />

      <LanRoomModal
        visible={showLanModal}
        onClose={() => setShowLanModal(false)}
        onConnected={() => enterOnline()}
      />
    </SafeAreaView>
  );
}
