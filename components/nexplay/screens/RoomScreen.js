import { Ionicons } from "@expo/vector-icons";
import { Image, Text, TouchableOpacity, View } from "react-native";

import { Background, PrimaryButton, getAvatarSource } from "../components";
import { art } from "../constants";
import styles from "../styles";

function RoomScreen({ profile, setScreen }) {
  const playerName = profile?.nickname || "玩家";
  const slots = [
    [playerName, "房主", getAvatarSource(profile), true],
    ["等待中...", "", null, false],
    ["等待中...", "", null, false],
    ["对手", "已加入", art.avatar, true],
    ["队友", "已加入", art.avatar, true],
    ["等待中...", "", null, false],
  ];
  return (
    <Background>
      <View style={styles.roomHeader}>
        <TouchableOpacity
          onPress={() => setScreen("home")}
          style={styles.iconButton}
        >
          <Ionicons name="chevron-back" size={23} color="#fff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.roomTitle}>房间号 888888</Text>
          <Text style={styles.roomSub}>经典五子棋</Text>
        </View>
        <View style={styles.iconButton} />
      </View>
      <View style={styles.roomGrid}>
        {slots.map(([name, role, image, joined], i) => (
          <View key={`${name}-${i}`} style={styles.playerSlot}>
            <View style={[styles.playerAvatar, joined && styles.playerJoined]}>
              {image ? (
                <Image source={image} style={styles.playerImg} />
              ) : (
                <Ionicons
                  name={i % 2 ? "add" : "close"}
                  size={18}
                  color="#fff"
                />
              )}
            </View>
            <Text style={styles.playerName}>{name}</Text>
            <Text style={[styles.playerRole, joined && styles.playerReady]}>
              {role || "等待中..."}
            </Text>
          </View>
        ))}
      </View>
      <PrimaryButton
        onPress={() => setScreen("battle")}
        style={styles.roomStart}
      >
        开始游戏
      </PrimaryButton>
      <View style={styles.chatBar}>
        <Text style={styles.chatText}>{playerName}：大家准备好了吗?</Text>
        <Ionicons name="chatbubble-ellipses-outline" size={18} color="#fff" />
      </View>
    </Background>
  );
}

export default RoomScreen;

