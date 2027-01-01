import { FontAwesome } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "../components";
import { art, neon } from "../constants";
import styles from "../styles";
import {
  getLocalConsent,
  getPlayerProfile,
  savePlayerProfile,
  setLocalConsent,
} from "../../../../utils/storage";

function AuthScreen({ onEnter }) {
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const inputRef = useRef(null);

  useEffect(() => {
    Promise.all([getPlayerProfile(), getLocalConsent()])
      .then(([profile, consent]) => {
        if (profile?.nickname && profile.nickname !== "玩家") {
          setNickname(profile.nickname);
        }
        setAccepted(consent);
      })
      .catch(() => {});
  }, []);

  const doShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleEnter = async () => {
    if (!nickname.trim()) {
      setError("请输入昵称");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      doShake();
      return;
    }
    if (!accepted) {
      setError("请先阅读并同意本地版数据说明");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      doShake();
      return;
    }
    try {
      setError("");
      await Promise.all([
        savePlayerProfile({ nickname: nickname.trim() }),
        setLocalConsent(true),
      ]);
      onEnter?.();
    } catch {
      setError("本机数据保存失败，请重试");
    }
  };

  return (
    <ImageBackground
      source={art.login}
      style={styles.authBackground}
      imageStyle={styles.authBackgroundImage}
    >
      <View style={styles.authShade} />
      <SafeAreaView style={styles.authSafe} edges={["top", "bottom"]}>
        <View style={styles.authSpacer} />
        <View style={styles.authControls}>
          <Animated.View style={{ width: "100%", transform: [{ translateX: shakeAnim }] }}>
            <TextInput
              ref={inputRef}
              value={nickname}
              onChangeText={(value) => {
                setNickname(value.slice(0, 6));
                if (error) setError("");
              }}
              maxLength={6}
              style={[
                styles.authNicknameInput,
                Boolean(error) && styles.authNicknameInputError,
              ]}
              placeholder="输入你的昵称"
              placeholderTextColor={error ? "#ff647a" : neon.muted}
            />
          </Animated.View>
          {error ? <Text style={localStyles.errorText}>{error}</Text> : null}
          <PrimaryButton onPress={handleEnter} style={styles.authPrimary}>
            进入游戏大厅
          </PrimaryButton>
          <View style={styles.otherLoginRow}>
            <View style={styles.otherLine} />
            <Text style={styles.otherLoginText}>其他登录方式</Text>
            <View style={styles.otherLine} />
          </View>
          <View style={styles.socialRow}>
            {[
              ["apple", "苹果账号登录"],
              ["weixin", "微信登录"],
              ["qq", "QQ 登录"],
            ].map(([icon, label]) => (
              <TouchableOpacity
                key={icon}
                style={styles.social}
                accessibilityLabel={label}
                onPress={() => Alert.alert("功能准备中", `${label}将在后续版本接入。`)}
              >
                <FontAwesome name={icon} size={22} color="#fff" />
              </TouchableOpacity>
            ))}
          </View>
          <View style={localStyles.consentRow}>
            <TouchableOpacity
              style={localStyles.consentToggle}
              onPress={() => {
                setAccepted((value) => !value);
                if (error) setError("");
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: accepted }}
            >
              <View style={[localStyles.check, accepted && localStyles.checkOn]}>
                {accepted ? <Text style={localStyles.checkMark}>✓</Text> : null}
              </View>
              <Text style={localStyles.consentText}>我已阅读并同意</Text>
            </TouchableOpacity>
            <Pressable onPress={() => setLegalOpen(true)} hitSlop={8}>
              <Text style={localStyles.linkText}>本地版数据说明与使用须知</Text>
            </Pressable>
          </View>
          <Text style={localStyles.localHint}>
            本机离线可正常游玩。进入后可在「我的 - 云端账号」登录，多端同步进度与收藏。
          </Text>
        </View>
      </SafeAreaView>
      <Modal visible={legalOpen} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={localStyles.legalPage}>
          <View style={localStyles.legalHeader}>
            <Text style={localStyles.legalTitle}>本地版数据说明与使用须知</Text>
            <TouchableOpacity onPress={() => setLegalOpen(false)} hitSlop={10}>
              <Text style={localStyles.closeText}>关闭</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={localStyles.legalContent}>
            <Text style={localStyles.legalSection}>数据保存</Text>
            <Text style={localStyles.legalText}>
              昵称、头像、收藏、游戏进度和成绩只保存在当前设备。账号、云端同步、好友系统、全球排行榜和付费会员入口当前为预留界面，尚未接入实际服务。
            </Text>
            <Text style={localStyles.legalSection}>设备权限</Text>
            <Text style={localStyles.legalText}>
              相册权限仅用于选择头像或拼图图片；相机权限仅用于扫描局域网房间二维码。拒绝权限不会影响其他游戏。
            </Text>
            <Text style={localStyles.legalSection}>局域网对战</Text>
            <Text style={localStyles.legalText}>
              仅在你主动创建或加入房间时使用局域网。房间名称、昵称和本机局域网地址会在同一 Wi‑Fi 内用于发现和连接；请勿在公共或不可信网络中使用此功能。
            </Text>
            <Text style={localStyles.legalSection}>清除数据</Text>
            <Text style={localStyles.legalText}>
              可在“我的 - 设置”中清除本机资料与存档。清除后无法恢复。
            </Text>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </ImageBackground>
  );
}

export default AuthScreen;

const localStyles = StyleSheet.create({
  errorText: { color: "#ff9cab", fontSize: 13, fontWeight: "700", marginBottom: 10 },
  consentRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "center", gap: 5, marginTop: 18 },
  consentToggle: { alignItems: "center", flexDirection: "row", gap: 5 },
  check: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.65)", alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: "#3f8cff", borderColor: "#3f8cff" },
  checkMark: { color: "#fff", fontSize: 13, fontWeight: "900" },
  consentText: { color: "#d9e1fa", fontSize: 12 },
  linkText: { color: "#71cfff", fontSize: 12, textDecorationLine: "underline" },
  localHint: { color: "#aab5d5", fontSize: 12, lineHeight: 18, marginTop: 8, textAlign: "center" },
  legalPage: { flex: 1, backgroundColor: "#081021" },
  legalHeader: { alignItems: "center", borderBottomColor: "rgba(255,255,255,0.12)", borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", justifyContent: "space-between", padding: 18 },
  legalTitle: { color: "#f8fbff", fontSize: 17, fontWeight: "800" },
  closeText: { color: "#71cfff", fontSize: 15, fontWeight: "700" },
  legalContent: { padding: 20, paddingBottom: 40 },
  legalSection: { color: "#fff", fontSize: 16, fontWeight: "800", marginBottom: 8, marginTop: 14 },
  legalText: { color: "#c4cce3", fontSize: 14, lineHeight: 23 },
});
