import { ActivityIndicator, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import {
  BLACK,
  BOARD_SIZE,
  DRAW,
  EMPTY,
  MODE,
  PLAYER_DISC,
  PLAYER_LABEL,
  WHITE,
  height,
} from './constants';
import { isValidMove } from './gameLogic';
import { styles } from './styles';

export function TopBar({ onBack, onHelp, onRestart }) {
  return (
    <View style={styles.topBar}>
      <TouchableOpacity style={styles.backBtn} onPress={onBack}>
        <Text style={styles.backText}>← 返回</Text>
      </TouchableOpacity>
      <Text style={styles.title}>黑白棋</Text>
      <View style={styles.topActions}>
        <TouchableOpacity style={styles.helpBtn} onPress={onHelp}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.restartBtn} onPress={onRestart}>
          <Text style={styles.restartText}>↻</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function ModeSelect({ onSelect }) {
  return (
    <ScrollView style={styles.modeContainer} contentContainerStyle={styles.modeContent}>
      <Text style={styles.modeTitle}>选择模式</Text>

      <TouchableOpacity style={[styles.modeCard, styles.localCard]} onPress={() => onSelect(MODE.LOCAL)} activeOpacity={0.75}>
        <Text style={styles.modeEmoji}>👥</Text>
        <View style={styles.modeCopy}>
          <Text style={styles.modeName}>本地双人</Text>
          <Text style={styles.modeDesc}>两位玩家同机轮流对弈</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.modeCard, styles.aiCard]} onPress={() => onSelect(MODE.AI)} activeOpacity={0.75}>
        <Text style={styles.modeEmoji}>🤖</Text>
        <View style={styles.modeCopy}>
          <Text style={styles.modeName}>AI 对战</Text>
          <Text style={styles.modeDesc}>你执黑先手，AI 执白自动应棋</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.modeCard, styles.onlineCard]} onPress={() => onSelect(MODE.ONLINE)} activeOpacity={0.75}>
        <Text style={styles.modeEmoji}>🌐</Text>
        <View style={styles.modeCopy}>
          <Text style={styles.modeName}>联机对战</Text>
          <Text style={styles.modeDesc}>匹配同一局域网内的玩家</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.lanGuide}>
        <Text style={styles.lanGuideTitle}>联机提示</Text>
        <Text style={styles.lanGuideText}>
          先在游戏列表右上角连接联机服务器，再进入本模式匹配。服务器可使用：cd server && node gomoku-server.js
        </Text>
      </View>
    </ScrollView>
  );
}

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

export function StatusPanel({ winner, turn, skippedPlayer, counts, mode, myOnlineColor, isMyOnlineTurn }) {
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
      <Text style={styles.scoreText}>⚫ {counts.black}  -  ⚪ {counts.white}</Text>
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
                {cell !== EMPTY && <Disc color={cell} isLastMove={isLastMove} />}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function GameOverlay({ winner, counts, onRestart, onBack, restartLabel = '再来一局' }) {
  if (!winner) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.overlayCard}>
        <Text style={styles.overlayEmoji}>{winner === DRAW ? '🤝' : '🎉'}</Text>
        <Text style={styles.overlayTitle}>{getWinnerText(winner)}</Text>
        <Text style={styles.overlaySub}>⚫ {counts.black} - ⚪ {counts.white}</Text>
        <TouchableOpacity style={styles.overlayBtn} onPress={onRestart}>
          <Text style={styles.overlayBtnText}>{restartLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.overlayBackBtn} onPress={onBack}>
          <Text style={styles.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function HelpModal({ visible, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.helpOverlay}>
        <View style={styles.helpCard}>
          <ScrollView style={{ maxHeight: height * 0.6 }}>
            <Text style={styles.helpTitle}>玩法介绍</Text>
            <Text style={styles.helpText}>
              黑白棋在 8x8 棋盘上进行，黑棋先行。落子必须在横、竖或斜线方向夹住至少一颗连续的对方棋子，不能隔空夹子。落子后，被夹住的所有对方棋子会翻转为己方颜色。当前玩家没有合法落点时自动跳过，双方都无法落子或棋盘下满时游戏结束，棋子数量多的一方获胜，数量相同为平局。AI 对战中你执黑先手；联机对战中服务器会分配黑白。
            </Text>
          </ScrollView>
          <TouchableOpacity style={styles.helpCloseBtn} onPress={onClose}>
            <Text style={styles.helpCloseText}>知道了</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Disc({ color, isLastMove }) {
  const isBlack = color === BLACK;
  return (
    <View style={[styles.disc, isBlack ? styles.blackDisc : styles.whiteDisc]}>
      {isLastMove && <View style={[styles.lastMark, isBlack ? styles.lastMarkOnBlack : styles.lastMarkOnWhite]} />}
    </View>
  );
}

function getWinnerText(winner) {
  if (winner === DRAW) return '平局！';
  if (winner === BLACK) return '黑棋获胜！';
  if (winner === WHITE) return '白棋获胜！';
  return '';
}

function getTurnText({ turn, mode, myOnlineColor, isMyOnlineTurn }) {
  if (mode === MODE.AI && turn === WHITE) return 'AI 思考中...';
  if (mode === MODE.ONLINE) {
    const colorLabel = myOnlineColor ? PLAYER_LABEL[myOnlineColor] : '未知';
    return `${isMyOnlineTurn ? '轮到你' : '等待对手'}（你执${colorLabel}）`;
  }
  return `当前：${PLAYER_DISC[turn]} ${PLAYER_LABEL[turn]}`;
}
