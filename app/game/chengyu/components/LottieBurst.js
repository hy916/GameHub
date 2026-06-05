import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { LOTTIE_SOURCES } from "../constants/lottieSources";

export function LottieBurst({
  type = "eliminate",
  visible,
  size = 160,
  loop = false,
  onFinish,
}) {
  const source = LOTTIE_SOURCES[type];
  useEffect(() => {
    if (!visible || source || loop) return undefined;
    const timer = setTimeout(() => onFinish?.(), 650);
    return () => clearTimeout(timer);
  }, [loop, onFinish, source, visible]);

  if (!visible) return null;

  if (source) {
    // Placeholder handoff: install lottie-react-native later and render source here.
    // Keeping this branch explicit makes the future asset swap tiny.
  }

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View
        style={[
          styles.placeholder,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      >
        <Text style={styles.symbol}>
          {type === "success" ? "✨" : type === "combo" ? "✦" : "★"}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 215, 0, 0.13)",
    borderWidth: 1,
    borderColor: "rgba(255, 215, 0, 0.38)",
  },
  symbol: {
    color: "#FFD700",
    fontSize: 42,
    fontWeight: "900",
  },
});
