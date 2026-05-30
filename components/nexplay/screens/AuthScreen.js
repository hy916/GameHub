import { FontAwesome } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Animated, ImageBackground, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "../components";
import { art, neon } from "../constants";
import styles from "../styles";
import { getPlayerProfile, savePlayerProfile } from "../../../utils/storage";

function AuthScreen({ onEnter }) {
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const inputRef = useRef(null);

  useEffect(() => {
    getPlayerProfile().then((p) => {
      if (p?.nickname && p.nickname !== "玩家") {
        setNickname(p.nickname);
      }
    }).catch(() => {});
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
      setError(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      doShake();
      return;
    }
    setError(false);
    await savePlayerProfile({ nickname: nickname.trim() });
    onEnter?.();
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
                if (error) setError(false);
              }}
              maxLength={6}
              style={[
                styles.authNicknameInput,
                error && styles.authNicknameInputError,
              ]}
              placeholder="输入你的昵称"
              placeholderTextColor={error ? "#ff647a" : neon.muted}
            />
          </Animated.View>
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
              >
                <FontAwesome name={icon} size={22} color="#fff" />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.policy}>我已阅读并同意 用户协议 和 隐私政策</Text>
        </View>
      </SafeAreaView>
    </ImageBackground>
  );
}

export default AuthScreen;
