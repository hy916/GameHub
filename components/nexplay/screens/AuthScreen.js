import { FontAwesome } from "@expo/vector-icons";
import { ImageBackground, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PrimaryButton } from "../components";
import { art } from "../constants";
import styles from "../styles";

function AuthScreen({ onEnter }) {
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
          <PrimaryButton onPress={onEnter} style={styles.authPrimary}>
            立即登录
          </PrimaryButton>
          <TouchableOpacity style={styles.guestButton} onPress={onEnter}>
            <Text style={styles.guestText}>游客模式</Text>
          </TouchableOpacity>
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
