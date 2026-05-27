import { Ionicons } from "@expo/vector-icons";
import { Alert, Text, TouchableOpacity, View } from "react-native";

import { AssetIcon, Background, PrimaryButton } from "../components";
import { neon, uiIcons } from "../constants";
import styles from "../styles";

function ProScreen({ setScreen }) {
  const plans = [
    ["月度会员", "18"],
    ["年度会员", "98"],
    ["永久会员", "198"],
  ];
  return (
    <Background>
      <View style={styles.proScreen}>
        <Text style={styles.proLogo}>NEXPLAY PRO</Text>
        <Text style={styles.proHeadline}>解锁完整竞技体验</Text>
        <View style={styles.proBenefits}>
          {[
            [uiIcons.feature.points, "解锁高级段位房"],
            [uiIcons.achievements[2], "专属游戏皮肤"],
            [uiIcons.feature.network, "无广告体验"],
            [uiIcons.profile.rank, "战绩复盘分析"],
            [uiIcons.achievements[3], "云端存档同步"],
          ].map(([iconSource, text]) => (
            <View key={text} style={styles.benefitRow}>
              <AssetIcon
                source={iconSource}
                size={34}
                style={styles.benefitAssetIcon}
              />
              <Text style={styles.benefitText}>{text}</Text>
              <Ionicons name="chevron-forward" size={16} color={neon.muted} />
            </View>
          ))}
        </View>
        <View style={styles.plans}>
          {plans.map(([name, price], i) => (
            <TouchableOpacity
              key={name}
              style={[styles.plan, i === 1 && styles.planActive]}
            >
              {i === 1 && <Text style={styles.hotBadge}>热门推荐</Text>}
              <Text style={styles.planName}>{name}</Text>
              <Text style={styles.planPrice}>¥ {price}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <PrimaryButton
          onPress={() => Alert.alert("已选择年度会员", "支付功能后续接入。")}
        >
          立即开通
        </PrimaryButton>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => setScreen("profile")}
        >
          <Text style={styles.secondaryText}>返回我的</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

export default ProScreen;

