import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import { Text, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import GameResultOverlay from "../../game/GameResultOverlay";
import { addGameReward } from "../../../utils/storage";
import { Background } from "../components";
import styles from "../styles";

function ResultScreen({ setScreen, victory = true, onProfileChange }) {
  const rewardedRef = useRef(false);

  useEffect(() => {
    if (!victory || rewardedRef.current) return;
    rewardedRef.current = true;
    addGameReward({ coins: 10, exp: 10 })
      .then((nextProfile) => onProfileChange?.(nextProfile))
      .catch(() => {});
  }, [onProfileChange, victory]);

  const actions = victory
    ? [
        { label: "再来一局", onPress: () => setScreen("battle") },
        {
          label: "分享战绩",
          onPress: () => setScreen("match"),
          variant: "secondary",
        },
        {
          label: "返回大厅",
          onPress: () => setScreen("home"),
          variant: "ghost",
        },
      ]
    : [
        { label: "复盘分析", onPress: () => setScreen("battle") },
        {
          label: "再战一局",
          onPress: () => setScreen("match"),
          variant: "secondary",
        },
        {
          label: "返回大厅",
          onPress: () => setScreen("home"),
          variant: "ghost",
        },
      ];

  return (
    <Background>
      <GameResultOverlay
        mode="screen"
        result={victory ? "win" : "lose"}
        subtitle={victory ? "+10 经验" : "本局表现"}
        stats={
          victory
            ? []
            : [
                { label: "最佳操作", value: "3 次" },
                { label: "失误决策", value: "2 次" },
              ]
        }
        message={
          victory
            ? undefined
            : "你在第 8 步选择了防守，更优解能控制左上角。"
        }
        actions={actions}
      >
        {victory ? (
          <View style={styles.rewardRow}>
            <View style={styles.rewardItem}>
              <Ionicons name="star" size={13} color={palette.text3} />
              <Text style={styles.rewardText}>金币 +10</Text>
            </View>
            <View style={styles.rewardItem}>
              <Ionicons name="flash" size={13} color={palette.text3} />
              <Text style={styles.rewardText}>经验 +10</Text>
            </View>
          </View>
        ) : null}
      </GameResultOverlay>
    </Background>
  );
}

export default ResultScreen;
