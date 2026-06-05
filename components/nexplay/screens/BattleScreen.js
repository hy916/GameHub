import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View } from "react-native";

import { AssetIcon, Background, GomokuBoard, PlayerBadge } from "../components";
import { neon, profileArt } from "../constants";
import styles from "../styles";

function BattleScreen({ profile, setScreen }) {
  const playerName = profile?.nickname || "玩家";
  return (
    <Background tight>
      <View style={styles.battleHeader}>
        <PlayerBadge
          name={playerName}
          score={`${profile?.exp ?? 0}`}
          color={neon.cyan}
          profile={profile}
        />
        <View style={styles.vsBlock}>
          <AssetIcon source={profileArt.vs} size={78} style={styles.vsAsset} />
          <Text style={styles.battleTime}>09:45</Text>
        </View>
        <PlayerBadge name="Tom" score="980" color={neon.red} />
      </View>
      <View style={styles.boardPanel}>
        <GomokuBoard />
      </View>
      <View style={styles.actionRow}>
        {["悔棋", "提示", "表情", "投降"].map((label, i) => (
          <TouchableOpacity
            key={label}
            style={[styles.battleAction, i === 3 && styles.dangerAction]}
            onPress={() => i === 3 && setScreen("defeat")}
          >
            <Text
              style={[styles.battleActionText, i === 3 && styles.dangerText]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.turnBar}>
        <Text style={styles.turnText}>Tom 落于：H6</Text>
        <Ionicons name="leaf-outline" size={15} color={neon.green} />
      </View>
      <TouchableOpacity
        style={styles.winShortcut}
        onPress={() => setScreen("victory")}
      >
        <Text style={styles.winShortcutText}>模拟胜利</Text>
      </TouchableOpacity>
    </Background>
  );
}

export default BattleScreen;
