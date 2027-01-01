import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Text, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import {
  Background,
  PressableScale,
  PrimaryButton,
  ScreenNav,
} from "../components";
import styles from "../styles";

function ProScreen({ setScreen }) {
  const [selectedPlan, setSelectedPlan] = useState(1);
  const plans = [
    ["月度会员", "18"],
    ["年度会员", "98"],
    ["永久会员", "198"],
  ];
  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="小忆 PRO" onBack={() => setScreen("profile")} />
      <View style={styles.proScreen}>
        <View style={styles.proHero}>
          <View style={styles.proHeroTitleRow}>
            <Ionicons name="sparkles" size={18} color={palette.accentDark} />
            <Text style={styles.proHeroTitle}>小忆 PRO</Text>
          </View>
          <Text style={styles.proHeroSub}>解锁完整竞技体验</Text>
        </View>

        <View style={styles.plans}>
          {plans.map(([name, price], i) => {
            const active = selectedPlan === i;
            return (
              <PressableScale
                key={name}
                haptic="selection"
                onPress={() => setSelectedPlan(i)}
                style={[styles.plan, active && styles.planActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${name} ${price}元`}
              >
                {i === 1 ? (
                  <View style={styles.hotBadge}>
                    <Text style={styles.hotBadgeText}>热门</Text>
                  </View>
                ) : null}
                <Text style={styles.planName}>{name}</Text>
                <Text style={styles.planPrice}>¥{price}</Text>
                {active ? (
                  <View style={styles.planCheck}>
                    <Ionicons name="checkmark" size={13} color="#ffffff" />
                  </View>
                ) : null}
              </PressableScale>
            );
          })}
        </View>

        <PrimaryButton
          style={styles.proScreenCta}
          onPress={() =>
            Alert.alert("功能准备中", "支付功能将在后续版本接入。")
          }
        >
          立即开通
        </PrimaryButton>

        <PressableScale
          style={styles.proBackBtn}
          onPress={() => setScreen("profile")}
          accessibilityRole="button"
        >
          <Text style={styles.proBackText}>返回我的</Text>
        </PressableScale>
      </View>
    </Background>
  );
}

export default ProScreen;
