import { FontAwesome, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { palette } from "../../../constants/appleTheme";
import AppleSheet from "../../ui/AppleSheet";
import { PressableScale, PrimaryButton } from "../components";
import { art } from "../constants";
import styles from "../styles";
import {
  getLocalConsent,
  getPlayerProfile,
  savePlayerProfile,
  setLocalConsent,
} from "../../../utils/storage";

const legalSections = [
  [
    "数据保存",
    "昵称、头像、收藏、游戏进度和成绩只保存在当前设备。账号、云端同步、好友系统、全球排行榜和付费会员入口当前为预留界面，尚未接入实际服务。",
  ],
  [
    "设备权限",
    "相册权限仅用于选择头像或拼图图片；相机权限仅用于扫描局域网房间二维码。拒绝权限不会影响其他游戏。",
  ],
  [
    "局域网对战",
    "仅在你主动创建或加入房间时使用局域网。房间名称、昵称和本机局域网地址会在同一 Wi‑Fi 内用于发现和连接；请勿在公共或不可信网络中使用此功能。",
  ],
  ["清除数据", "可在“我的 - 设置”中清除本机资料与存档。清除后无法恢复。"],
];

function AuthScreen({ onEnter }) {
  const { height } = useWindowDimensions();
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
      Animated.timing(shakeAnim, {
        toValue: 10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 8,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: -8,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnim, {
        toValue: 0,
        duration: 50,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleEnter = async () => {
    if (!nickname.trim()) {
      setError("请输入昵称");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {},
      );
      doShake();
      return;
    }
    if (!accepted) {
      setError("请先阅读并同意本地版数据说明");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {},
      );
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
    <View style={styles.authBackground}>
      <SafeAreaView style={styles.authSafe} edges={["top", "bottom"]}>
        <ScrollView
          contentContainerStyle={styles.authScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.authBrand}>
            <Image
              source={art.brandLogo}
              style={styles.authLogo}
              contentFit="contain"
            />
            <Text style={styles.authHeadline}>开始你的游戏之旅</Text>
            <Text style={styles.authSubline}>
              一个昵称，就能进入所有单机小游戏
            </Text>
          </View>

          <View style={styles.authForm}>
            <Text style={styles.authFieldLabel}>昵称</Text>
            <Animated.View
              style={{ transform: [{ translateX: shakeAnim }] }}
            >
              <TextInput
                ref={inputRef}
                value={nickname}
                onChangeText={(value) => {
                  setNickname(value.slice(0, 6));
                  if (error) setError("");
                }}
                maxLength={6}
                style={[
                  styles.authInput,
                  Boolean(error) && styles.authInputError,
                ]}
                placeholder="输入你的昵称"
                placeholderTextColor={
                  error ? palette.danger : palette.text3
                }
                returnKeyType="done"
                onSubmitEditing={handleEnter}
                accessibilityLabel="昵称"
              />
            </Animated.View>
            {error ? (
              <View style={styles.authErrorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={palette.danger}
                />
                <Text style={styles.authErrorText}>{error}</Text>
              </View>
            ) : null}
            <PrimaryButton onPress={handleEnter} style={styles.authPrimary}>
              进入游戏大厅
            </PrimaryButton>

            <View style={styles.authDividerRow}>
              <View style={styles.authDividerLine} />
              <Text style={styles.authDividerText}>其他登录方式</Text>
              <View style={styles.authDividerLine} />
            </View>

            <View style={styles.authSocialRow}>
              {[
                ["apple", "苹果账号登录"],
                ["weixin", "微信登录"],
                ["qq", "QQ 登录"],
              ].map(([icon, label]) => (
                <PressableScale
                  key={icon}
                  style={styles.authSocial}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={() =>
                    Alert.alert("功能准备中", `${label}将在后续版本接入。`)
                  }
                >
                  <FontAwesome name={icon} size={20} color={palette.text} />
                </PressableScale>
              ))}
            </View>

            <View style={styles.authConsentRow}>
              <PressableScale
                onPress={() => {
                  setAccepted((value) => !value);
                  if (error) setError("");
                }}
                haptic="selection"
                style={styles.authConsentToggle}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accepted }}
              >
                <View
                  style={[
                    styles.authCheck,
                    accepted && styles.authCheckOn,
                  ]}
                >
                  {accepted ? (
                    <Ionicons name="checkmark" size={13} color="#ffffff" />
                  ) : null}
                </View>
                <Text style={styles.authConsentText}>我已阅读并同意</Text>
              </PressableScale>
              <PressableScale
                onPress={() => setLegalOpen(true)}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={styles.authLink}>本地版数据说明与使用须知</Text>
              </PressableScale>
            </View>

            <Text style={styles.authHint}>
              本机离线可正常游玩。进入后可在「我的 - 云端账号」登录，多端同步进度与收藏。
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>

      <AppleSheet
        visible={legalOpen}
        onClose={() => setLegalOpen(false)}
        maxHeightRatio={0.92}
      >
        <Text style={styles.sheetTitle}>本地版数据说明与使用须知</Text>
        <ScrollView
          style={{ maxHeight: height * 0.58 }}
          contentContainerStyle={styles.legalContent}
          showsVerticalScrollIndicator={false}
        >
          {legalSections.map(([title, body]) => (
            <View key={title} style={styles.legalBlock}>
              <Text style={styles.legalSection}>{title}</Text>
              <Text style={styles.legalText}>{body}</Text>
            </View>
          ))}
        </ScrollView>
        <PrimaryButton
          onPress={() => setLegalOpen(false)}
          style={styles.sheetDoneBtn}
        >
          我知道了
        </PrimaryButton>
      </AppleSheet>
    </View>
  );
}

export default AuthScreen;
