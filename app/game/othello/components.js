import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import GameResultOverlay from "../../../components/game/GameResultOverlay";
import {
  BLACK,
  BOARD_SIZE,
  DRAW,
  EMPTY,
  MODE,
  PLAYER_DISC,
  PLAYER_LABEL,
  WHITE,
} from "./constants";
import { isValidMove } from "./gameLogic";
import { styles } from "./styles";

export function OnlineWaiting({ onCancel }) {
  return (
    <View style={styles.waitingContainer}>
      <ActivityIndicator size="large" color="#2f80ed" />
      <Text style={styles.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
        <Text style={styles.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
}

export function StatusPanel({
  winner,
  turn,
  skippedPlayer,
  counts,
  mode,
  myOnlineColor,
  isMyOnlineTurn,
}) {
  return (
    <View style={styles.statusBar}>
      {winner ? (
        <Text style={styles.winText}>{getWinnerText(winner)}</Text>
      ) : (
        <>
          <Text style={styles.turnText}>
            {getTurnText({ turn, mode, myOnlineColor, isMyOnlineTurn })}
          </Text>
          {skippedPlayer && (
            <Text style={styles.passNotice}>
              {PLAYER_LABEL[skippedPlayer]}无合法落点，自动跳过
            </Text>
          )}
        </>
      )}
      <Text style={styles.scoreText}>
        ⚫ {counts.black} - ⚪ {counts.white}
      </Text>
    </View>
  );
}

export function OthelloBoard({ board, validMoves, lastMove, onCellPress }) {
  return (
    <View style={styles.board}>
      {Array.from({ length: BOARD_SIZE }, (_, row) => (
        <View key={`row-${row}`} style={styles.boardRow}>
          {Array.from({ length: BOARD_SIZE }, (_, col) => {
            const cell = board[row][col];
            const canMove = isValidMove(validMoves, row, col);
            const isLastMove = lastMove?.row === row && lastMove?.col === col;

            return (
              <TouchableOpacity
                key={`cell-${row}-${col}`}
                style={styles.cell}
                onPress={() => onCellPress(row, col)}
                activeOpacity={canMove ? 0.7 : 1}
              >
                {canMove && cell === EMPTY && <View style={styles.validDot} />}
                {cell !== EMPTY && (
                  <Disc color={cell} isLastMove={isLastMove} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function GameOverlay({
  winner,
  counts,
  result,
  onRestart,
  onBack,
  restartLabel = "再来一局",
  onClose,
}) {
  if (!winner) return null;

  return (
    <GameResultOverlay
      result={result || (winner === DRAW ? "draw" : "win")}
      title={getWinnerText(winner)}
      onClose={onClose}
      stats={[
        { label: "比分", value: `黑 ${counts.black} - 白 ${counts.white}` },
      ]}
      reward={{
        coins: result === "win" ? 10 : 5,
        exp: result === "win" ? 10 : 5,
      }}
      persistReward
      primaryLabel={restartLabel}
      onPrimaryPress={onRestart}
      secondaryLabel="返回首页"
      onSecondaryPress={onBack}
    />
  );
}

function Disc({ color, isLastMove }) {
  const isBlack = color === BLACK;
  return (
    <View style={[styles.disc, isBlack ? styles.blackDisc : styles.whiteDisc]}>
      {isLastMove && (
        <View
          style={[
            styles.lastMark,
            isBlack ? styles.lastMarkOnBlack : styles.lastMarkOnWhite,
          ]}
        />
      )}
    </View>
  );
}

function getWinnerText(winner) {
  if (winner === DRAW) return "平局！";
  if (winner === BLACK) return "黑棋获胜！";
  if (winner === WHITE) return "白棋获胜！";
  return "";
}

function getTurnText({ turn, mode, myOnlineColor, isMyOnlineTurn }) {
  if (mode === MODE.AI && turn === WHITE) return "AI 思考中...";
  if (mode === MODE.ONLINE) {
    const colorLabel = myOnlineColor ? PLAYER_LABEL[myOnlineColor] : "未知";
    return `${isMyOnlineTurn ? "轮到你" : "等待对手"}（你执${colorLabel}）`;
  }
  return `当前：${PLAYER_DISC[turn]} ${PLAYER_LABEL[turn]}`;
}
