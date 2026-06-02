import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useReducer, useRef } from "react";
import { Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { GameBoard } from "../../../components/codeandcode/GameBoard";
import { LottieEffectLayer } from "../../../components/codeandcode/LottieEffectLayer";
import { ScoreBar } from "../../../components/codeandcode/ScoreBar";
import { SlotBar } from "../../../components/codeandcode/SlotBar";
import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import { GAME_MODES } from "../../../constants/codeandcode/config";
import {
  createInitialState,
  gameReducer,
} from "../../../constants/codeandcode/reducer";
import { sharedStyles } from "../../../constants/gameStyles";
import { codeAudio } from "../../../utils/codeandcode/audio";
import { codeHaptics } from "../../../utils/codeandcode/haptics";
import { addGameReward } from "../../../utils/storage";

export default function CodeAndCodeGame() {
  const { mode: launchMode } = useLocalSearchParams();
  const requestedMode = Array.isArray(launchMode) ? launchMode[0] : launchMode;
  const initialMode = Object.values(GAME_MODES).includes(requestedMode)
    ? requestedMode
    : GAME_MODES.BASIC;
  const [state, dispatch] = useReducer(gameReducer, initialMode, createInitialState);
  const previousStatus = useRef("playing");
  const rewardGivenRef = useRef(false);

  useEffect(() => {
    codeAudio.init();
    codeAudio.startBgm();

    return () => {
      codeAudio.dispose();
    };
  }, []);

  useEffect(() => {
    if (state.lastMatchedKind) {
      codeAudio.play("match");
      codeHaptics.match();
    }
  }, [state.lastMatchedKind]);

  useEffect(() => {
    if (previousStatus.current === state.status) return;
    previousStatus.current = state.status;

    if (state.status === "won") {
      codeAudio.play("win");
      codeHaptics.win();
    }

    if (state.status === "lost") {
      codeAudio.play("fail");
      codeHaptics.fail();
    }
  }, [state.status]);

  // 发放奖励
  useEffect(() => {
    if (state.status === "playing" || rewardGivenRef.current) return;
    rewardGivenRef.current = true;
    const isWin = state.status === "won";
    const coins = isWin ? 10 : 5;
    const exp = isWin ? 10 : 5;
    addGameReward({ coins, exp }).catch(() => {});
  }, [state.status]);

  const restartStatus = () => {
    rewardGivenRef.current = false;
    previousStatus.current = "playing";
  };

  const handlePick = (tile) => {
    codeAudio.play("tap");
    codeHaptics.tap();
    dispatch({ type: "pick", tile });
  };

  const handleLockedPress = () => {
    codeAudio.play("fail");
    codeHaptics.fail();
  };

  const handleReset = () => {
    restartStatus();
    dispatch({ type: "reset" });
  };

  const handleNext = () => {
    restartStatus();
    dispatch({ type: "next" });
  };

  const handleTool = (type) => {
    codeAudio.play("tap");
    codeHaptics.tap();
    dispatch({ type });
  };

  return (
    <View style={sharedStyles.container}>
      <SafeAreaView style={styles.safe}>
        <GameHeader
          title="喵了个喵"
          onBack={() => router.back()}
          rightContent={
            <Pressable onPress={handleReset} style={styles.resetButton}>
              <Ionicons name="refresh" size={17} color="#fff" />
            </Pressable>
          }
        />
        <Text style={styles.subtitle}>复刻三消槽位与遮挡核心玩法</Text>

        <ScoreBar
          score={state.score}
          combo={state.combo}
          moves={state.moveCount}
          level={state.level}
        />

        <GameBoard
          tiles={state.tiles}
          onPick={handlePick}
          onLockedPress={handleLockedPress}
        />

        <View style={styles.tipBox}>
          <Ionicons name="layers" size={15} color="#7DD3FC" />
          <Text style={styles.tipText}>
            被覆盖的牌不可点击。选牌进入 7 格槽位，同图案 3 张立即消除。
          </Text>
        </View>

        <View style={styles.toolRow}>
          <ToolButton
            icon="arrow-up-circle"
            label="弹出"
            onPress={() => handleTool("pop")}
            disabled={!state.slot.length || state.status !== "playing"}
          />
          <ToolButton
            icon="return-down-back"
            label="撤销"
            onPress={() => handleTool("undo")}
            disabled={!state.slot.length || state.status !== "playing"}
          />
          <ToolButton
            icon="shuffle"
            label="洗牌"
            onPress={() => handleTool("wash")}
            disabled={state.status !== "playing"}
          />
        </View>

        <View style={styles.footer}>
          <SlotBar slot={state.slot} />
        </View>

        <LottieEffectLayer
          status={state.status}
          matchedKind={state.lastMatchedKind}
        />

        <ResultModal
          status={state.status}
          score={state.score}
          moves={state.moveCount}
          level={state.level}
          message={state.message}
          onReset={handleReset}
          onNext={handleNext}
          onClose={handleReset}
        />
      </SafeAreaView>
    </View>
  );
}

function ToolButton({ icon, label, onPress, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.toolButton, disabled && styles.toolButtonDisabled]}
    >
      <Ionicons
        name={icon}
        size={17}
        color={disabled ? "#66708e" : "#7DD3FC"}
      />
      <Text style={[styles.toolText, disabled && styles.toolTextDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

function ResultModal({
  status,
  score,
  moves,
  level,
  message,
  onReset,
  onNext,
  onClose,
}) {
  const visible = status === "won" || status === "lost";
  const won = status === "won";

  return (
    <GameResultOverlay
      visible={visible}
      result={won ? "win" : "lose"}
      title={won ? "通关成功" : "游戏失败"}
      onClose={onClose}
      reward={{ coins: won ? 10 : 5, exp: won ? 10 : 5 }}
      subtitle={won ? "当前关卡所有卡牌已完成三消。" : message || "槽位已满。"}
      stats={[
        { label: "关卡", value: level },
        { label: "分数", value: score },
        { label: "步数", value: moves },
      ]}
      primaryLabel={won ? "下一关" : "再来一局"}
      onPrimaryPress={won ? onNext : onReset}
      secondaryLabel="返回游戏库"
      onSecondaryPress={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingTop: 0,
  },
  header: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(7, 13, 37, 0.64)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.2)",
  },
  titleBlock: {
    flex: 1,
    paddingHorizontal: 10,
  },
  title: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "900",
    textAlign: "center",
  },
  subtitle: {
    color: "rgba(255,255,255,0.62)",
    marginTop: 3,
    fontSize: 12,
    textAlign: "center",
  },
  resetButton: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(151, 71, 255, 0.26)",
    borderWidth: 1,
    borderColor: "rgba(151, 71, 255, 0.45)",
  },
  resetText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "800",
  },
  tipBox: {
    marginHorizontal: 18,
    marginTop: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(7, 13, 37, 0.72)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.16)",
  },
  tipText: {
    flex: 1,
    color: "rgba(255,255,255,0.68)",
    fontSize: 12,
    lineHeight: 18,
  },
  toolRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 18,
    marginTop: 10,
  },
  toolButton: {
    flex: 1,
    height: 40,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "rgba(13, 24, 54, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.24)",
  },
  toolButtonDisabled: {
    backgroundColor: "rgba(13, 19, 40, 0.48)",
    borderColor: "rgba(126, 161, 255, 0.08)",
  },
  toolText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
  },
  toolTextDisabled: {
    color: "#66708e",
  },
  footer: {
    marginTop: "auto",
    paddingBottom: 18,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(0,0,0,0.62)",
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    padding: 20,
    borderRadius: 24,
    backgroundColor: "rgba(7, 13, 37, 0.96)",
    borderWidth: 1,
    borderColor: "rgba(126, 161, 255, 0.28)",
  },
  modalTitle: {
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
  },
  winText: {
    color: "#FDE68A",
  },
  failText: {
    color: "#F87171",
  },
  modalSub: {
    color: "rgba(255,255,255,0.72)",
    textAlign: "center",
    marginTop: 8,
  },
  modalStats: {
    flexDirection: "row",
    gap: 10,
    marginVertical: 18,
  },
  modalStat: {
    flex: 1,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  modalCaption: {
    color: "rgba(255,255,255,0.58)",
    fontSize: 12,
  },
  modalValue: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "900",
    marginTop: 4,
  },
  modalButton: {
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#7C3AED",
  },
  modalButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "900",
  },
  modalGhost: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  modalGhostText: {
    color: "rgba(255,255,255,0.72)",
    fontWeight: "800",
  },
});
