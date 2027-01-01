import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Text, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import {
  Background,
  GlassSurface,
  PrimaryButton,
  ScreenNav,
  getAvatarSource,
} from "../components";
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
    <Background edges={["bottom"]}>
      <ScreenNav title="好友房间" onBack={() => setScreen("home")} />
      <View style={styles.roomContent}>
        <View style={styles.roomInfo}>
          <Text style={styles.roomCode}>房间号 888888</Text>
          <Text style={styles.roomGameName}>经典五子棋</Text>
        </View>

        <View style={styles.roomGrid}>
          {slots.map(([name, role, image, joined], i) => (
            <View key={`${name}-${i}`} style={styles.playerSlot}>
              <View
                style={[
                  styles.playerAvatar,
                  !joined && styles.playerAvatarEmpty,
                ]}
              >
                {image ? (
                  <Image
                    source={image}
                    style={styles.playerImg}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons
                    name="person-add-outline"
                    size={20}
                    color={palette.text3}
                  />
                )}
              </View>
              <Text style={styles.playerName} numberOfLines={1}>
                {name}
              </Text>
              <Text
                style={[
                  styles.playerRole,
                  joined && styles.playerReady,
                ]}
              >
                {role || "空位"}
              </Text>
            </View>
          ))}
        </View>

        <GlassSurface style={styles.chatBar}>
          <View style={styles.chatBarInner}>
            <Text style={styles.chatText} numberOfLines={1}>
              {playerName}：大家准备好了吗？
            </Text>
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={18}
              color={palette.text2}
            />
          </View>
        </GlassSurface>

        <View style={styles.roomFooter}>
          <PrimaryButton onPress={() => setScreen("battle")}>
            开始游戏
          </PrimaryButton>
        </View>
      </View>
    </Background>
  );
}

export default RoomScreen;
