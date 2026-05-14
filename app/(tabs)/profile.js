import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  getAvatar,
  getFavorites,
  getNickname,
  getPlayCounts,
  saveAvatar,
  saveNickname,
} from "../../utils/storage";

export default function Profile() {
  const [avatar, setAvatar] = useState(null);
  const [nickname, setNickname] = useState("游戏玩家");
  const [gameCount, setGameCount] = useState(0);
  const [favCount, setFavCount] = useState(0);
  const [editVisible, setEditVisible] = useState(false);
  const [editName, setEditName] = useState("");

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [a, n, counts, favs] = await Promise.all([
          getAvatar(),
          getNickname(),
          getPlayCounts(),
          getFavorites(),
        ]);
        setAvatar(a);
        setNickname(n);
        setFavCount(favs.length);
        const total = Object.values(counts).reduce(
          (sum, c) => sum + c,
          0,
        );
        setGameCount(total);
      })();
    }, []),
  );

  const handleAvatarPress = () => {
    Alert.alert("设置头像", "选择头像来源", [
      {
        text: "拍照",
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            Alert.alert("需要相机权限");
            return;
          }
          const result = await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          });
          if (!result.canceled && result.assets?.length > 0) {
            const uri = result.assets[0].uri;
            setAvatar(uri);
            await saveAvatar(uri);
          }
        },
      },
      {
        text: "从相册选择",
        onPress: async () => {
          const perm =
            await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            Alert.alert("需要相册权限");
            return;
          }
          const result = await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
          });
          if (!result.canceled && result.assets?.length > 0) {
            const uri = result.assets[0].uri;
            setAvatar(uri);
            await saveAvatar(uri);
          }
        },
      },
      { text: "取消", style: "cancel" },
    ]);
  };

  const handleNicknamePress = () => {
    setEditName(nickname);
    setEditVisible(true);
  };

  const handleSaveNickname = async () => {
    const name = editName.trim() || "游戏玩家";
    setNickname(name);
    await saveNickname(name);
    setEditVisible(false);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.avatarSection}>
        <TouchableOpacity
          onPress={handleAvatarPress}
          activeOpacity={0.8}
        >
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={40} color="#fff" />
            </View>
          )}
          <View style={styles.cameraBadge}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleNicknamePress}
          activeOpacity={0.7}
          style={styles.nicknameRow}
        >
          <Text style={styles.nickname}>{nickname}</Text>
          <Ionicons
            name="create-outline"
            size={16}
            color="#999"
            style={{ marginLeft: 6 }}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{gameCount}</Text>
          <Text style={styles.statLabel}>游戏次数</Text>
        </View>
        <View style={[styles.statItem, styles.statBorder]}>
          <Text style={styles.statValue}>{favCount}</Text>
          <Text style={styles.statLabel}>收藏游戏</Text>
        </View>
      </View>

      <Modal visible={editVisible} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.editCard}>
            <Text style={styles.editTitle}>编辑昵称</Text>
            <TextInput
              style={styles.editInput}
              value={editName}
              onChangeText={setEditName}
              placeholder="输入昵称"
              placeholderTextColor="#bbb"
              maxLength={12}
              autoFocus
              selectTextOnFocus
            />
            <View style={styles.editBtns}>
              <TouchableOpacity
                style={styles.editCancel}
                onPress={() => setEditVisible(false)}
              >
                <Text style={styles.editCancelText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.editSave}
                onPress={handleSaveNickname}
              >
                <Text style={styles.editSaveText}>保存</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fc",
  },
  avatarSection: {
    alignItems: "center",
    paddingVertical: 32,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#ff4578",
    alignItems: "center",
    justifyContent: "center",
  },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#5B9DFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  nicknameRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
  },
  nickname: {
    fontSize: 20,
    fontWeight: "700",
    color: "#333",
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
  },
  statBorder: {
    borderLeftWidth: 1,
    borderLeftColor: "#f0f0f0",
  },
  statValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#ff4578",
  },
  statLabel: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  editCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: 280,
    alignItems: "center",
  },
  editTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#333",
    marginBottom: 16,
  },
  editInput: {
    width: "100%",
    backgroundColor: "#f5f5f5",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: "#333",
    textAlign: "center",
  },
  editBtns: {
    flexDirection: "row",
    marginTop: 20,
    gap: 12,
  },
  editCancel: {
    paddingVertical: 10,
    paddingHorizontal: 28,
    borderRadius: 20,
    backgroundColor: "#f0f0f0",
  },
  editCancelText: {
    fontSize: 14,
    color: "#666",
    fontWeight: "600",
  },
  editSave: {
    paddingVertical: 10,
    paddingHorizontal: 28,
    borderRadius: 20,
    backgroundColor: "#ff4578",
  },
  editSaveText: {
    fontSize: 14,
    color: "#fff",
    fontWeight: "600",
  },
});
