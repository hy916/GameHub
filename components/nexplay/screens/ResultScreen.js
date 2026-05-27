import { useEffect, useRef } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

import { addGameReward } from "../../../utils/storage";
import { Background, PrimaryButton, Reward } from "../components";
import { profileArt, uiIcons } from "../constants";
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

  return (
    <Background>
      <View style={styles.resultScreen}>
        <Image
          source={victory ? uiIcons.result.victory : uiIcons.result.defeat}
          style={styles.resultBadgeImage}
        />
        <Text
          style={[
            styles.resultTitle,
            victory ? styles.victoryText : styles.defeatText,
          ]}
        >
          {victory ? "VICTORY" : "DEFEAT"}
        </Text>
        {victory ? (
          <>
            <Text style={styles.xp}>+10 经验</Text>
            <View style={styles.rewardRow}>
              <Reward icon={profileArt.coin} text="金币 +10" />
              <Reward icon={profileArt.exp} text="经验 +10" />
            </View>
          </>
        ) : (
          <View style={styles.defeatPanel}>
            <Text style={styles.defeatPanelTitle}>本局表现</Text>
            <View style={styles.performanceRow}>
              <Text style={styles.performance}>最佳操作{"\n"}3 次</Text>
              <Text style={styles.performance}>失误决策{"\n"}2 次</Text>
            </View>
            <Text style={styles.aiAdvice}>
              你在第 8 步选择了防守，更优解能控制左上角。
            </Text>
          </View>
        )}
        <PrimaryButton
          onPress={() => setScreen("battle")}
          style={styles.resultButton}
        >
          {victory ? "再来一局" : "复盘分析"}
        </PrimaryButton>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("match")}
        >
          <Text style={styles.secondaryText}>
            {victory ? "分享战绩" : "再战一局"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("home")}
        >
          <Text style={styles.secondaryText}>返回大厅</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

export default ResultScreen;

