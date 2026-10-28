import { Alert, Text, TouchableOpacity, View } from "react-native";

import { Background, PrimaryButton } from "../components";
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
          onPress={() => Alert.alert("功能准备中", "支付功能将在后续版本接入。")}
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
