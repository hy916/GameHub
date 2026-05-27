import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { Background } from "../components";
import styles from "../styles";

function MatchScreen({ setScreen }) {
  const [seconds, setSeconds] = useState(7);
  useEffect(() => {
    const timer = setInterval(
      () => setSeconds((s) => (s >= 58 ? 7 : s + 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <Background>
      <View style={styles.centerScreen}>
        <Text style={styles.matchTitle}>正在匹配对手</Text>
        <Text style={styles.matchSub}>预计等待时间 05s</Text>
        <View style={styles.radar}>
          <Svg width="100%" height="100%" viewBox="0 0 250 250">
            <Circle
              cx="125"
              cy="125"
              r="104"
              stroke="#124aff"
              strokeWidth="2"
              fill="none"
              opacity="0.7"
            />
            <Circle
              cx="125"
              cy="125"
              r="76"
              stroke="#24d8ff"
              strokeWidth="2"
              fill="none"
              opacity="0.45"
            />
            <Circle
              cx="125"
              cy="125"
              r="47"
              stroke="#843cff"
              strokeWidth="2"
              fill="none"
              opacity="0.45"
            />
            <Path
              d="M125 125 L226 100 A104 104 0 0 1 200 196 Z"
              fill="#663dff"
              opacity="0.65"
            />
            <Circle cx="125" cy="125" r="22" fill="#081124" stroke="#21dfff" />
          </Svg>
          <Text style={styles.matchTimer}>
            00:{String(seconds).padStart(2, "0")}
          </Text>
        </View>
        <Text style={styles.waitingText}>正在寻找实力相近的对手...</Text>
        <TouchableOpacity
          style={styles.cancelMatch}
          onPress={() => setScreen("home")}
        >
          <Text style={styles.cancelText}>取消匹配</Text>
        </TouchableOpacity>
      </View>
    </Background>
  );
}

export default MatchScreen;
