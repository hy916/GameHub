import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Text, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import {
  Background,
  GomokuBoard,
  PressableScale,
  ScreenNav,
  getAvatarSource,
} from "../components";
import styles from "../styles";

function BattleScreen({ profile, setScreen }) {
  const playerName = profile?.nickname || "玩家";
  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="五子棋对局" onBack={() => setScreen("room")} />
      <View style={styles.battleContent}>
        <View style={styles.battleHeader}>
          <View style={styles.battlePlayer}>
            <Image
              source={getAvatarSource(profile)}
              style={styles.battleAvatar}
              contentFit="cover"
            />
            <View style={styles.battlePlayerCopy}>
              <Text style={styles.battleName} numberOfLines={1}>
                {playerName}
              </Text>
              <Text style={styles.battleScore}>{profile?.exp ?? 0}</Text>
            </View>
          </View>
          <View style={styles.vsBlock}>
            <Text style={styles.vsText}>VS</Text>
            <Text style={styles.battleTime}>09:45</Text>
          </View>
          <View style={[styles.battlePlayer, styles.battlePlayerRight]}>
            <View style={[styles.battlePlayerCopy, styles.battlePlayerCopyRight]}>
              <Text style={styles.battleName} numberOfLines={1}>
                Tom
              </Text>
              <Text style={styles.battleScore}>980</Text>
            </View>
            <Image
              source={getAvatarSource(null)}
              style={styles.battleAvatar}
              contentFit="cover"
            />
          </View>
        </View>

        <View style={styles.boardPanel}>
          <GomokuBoard />
        </View>

        <View style={styles.actionRow}>
          {["悔棋", "提示", "表情", "投降"].map((label, i) => (
            <PressableScale
              key={label}
              style={[styles.battleAction, i === 3 && styles.dangerAction]}
              haptic={i === 3 ? "medium" : "selection"}
              onPress={() => i === 3 && setScreen("defeat")}
              accessibilityRole="button"
              accessibilityLabel={label}
            >
              <Text
                style={[styles.battleActionText, i === 3 && styles.dangerText]}
              >
                {label}
              </Text>
            </PressableScale>
          ))}
        </View>

        <View style={styles.turnBar}>
          <Text style={styles.turnText}>Tom 落于：H6</Text>
          <Ionicons name="ellipse" size={8} color={palette.text3} />
        </View>

        <PressableScale
          style={styles.winShortcut}
          onPress={() => setScreen("victory")}
          accessibilityRole="button"
        >
          <Text style={styles.winShortcutText}>模拟胜利</Text>
        </PressableScale>
      </View>
    </Background>
  );
}

export default BattleScreen;
