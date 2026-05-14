import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useOnline } from "../../contexts/OnlineContext";

function OnlineButton() {
  const [showModal, setShowModal] = useState(false);
  const {
    status,
    serverIp,
    serverPort,
    serverUrl,
    setServerIp,
    setServerPort,
    connect,
    disconnect,
  } = useOnline();

  const autoConnected = useRef(false);

  useEffect(() => {
    if (!autoConnected.current && status === "idle") {
      autoConnected.current = true;
      connect();
    }
  }, [status, connect]);

  const isConnected = status !== "idle";
  const isConnecting = status === "connecting" || status === "matching";

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isConnected) {
      disconnect();
    } else {
      setShowModal(true);
    }
  };

  const handleConnect = () => {
    setShowModal(false);
    connect();
  };

  const statusColor =
    status === "playing" ? "#4CAF50" :
    status === "connected" || status === "matching" ? "#FF9800" :
    isConnecting ? "#2196F3" : "#999";

  const statusLabel =
    status === "playing" ? "对战中" :
    status === "matching" ? "匹配中" :
    status === "connected" ? "已连接" :
    status === "connecting" ? "连接中" : "联机";

  return (
    <>
      <TouchableOpacity
        style={styles.onlineBtn}
        onPress={handlePress}
        activeOpacity={0.7}
      >
        <View style={[styles.dot, { backgroundColor: statusColor }]} />
        <Text style={[styles.onlineText, isConnected && { color: statusColor }]}>
          {statusLabel}
        </Text>
      </TouchableOpacity>

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>联机服务器</Text>
            <Text style={styles.hint}>所有联机游戏共用此连接</Text>

            <Text style={styles.label}>IP 地址</Text>
            <View style={styles.ipRow}>
              <Text style={styles.ipPrefix}>ws://192.168.</Text>
              <TextInput
                style={styles.ipInput}
                value={serverIp}
                onChangeText={setServerIp}
                placeholder="1.100"
                placeholderTextColor="#bbb"
                keyboardType="decimal-pad"
              />
              <Text style={styles.ipSuffix}>:{serverPort}</Text>
            </View>

            <Text style={styles.currentUrl}>{serverUrl}</Text>

            <TouchableOpacity style={styles.connectBtn} onPress={handleConnect}>
              <Text style={styles.connectText}>连接服务器</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setShowModal(false)}
            >
              <Text style={styles.cancelText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: "#ff4578",
        tabBarInactiveTintColor: "#999",
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopWidth: 0,
          elevation: 4,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          height: 56,
          paddingBottom: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
        headerStyle: { backgroundColor: "#fff" },
        headerTitleStyle: {
          fontWeight: "bold",
          color: "#333",
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "游戏列表",
          headerRight: () => <OnlineButton />,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="game-controller" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          headerShown: false,
          tabBarLabel: "我的",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  onlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginRight: 16,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: "#f5f5f5",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  onlineText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#999",
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: 320,
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
  },
  hint: {
    fontSize: 13,
    color: "#999",
    marginTop: 4,
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
    alignSelf: "flex-start",
    marginBottom: 6,
  },
  ipRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f5f5f5",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  ipPrefix: {
    fontSize: 14,
    color: "#888",
    fontWeight: "600",
  },
  ipInput: {
    fontSize: 15,
    fontWeight: "700",
    color: "#333",
    paddingHorizontal: 4,
    paddingVertical: 8,
    minWidth: 50,
    textAlign: "center",
  },
  ipSuffix: {
    fontSize: 14,
    color: "#888",
    fontWeight: "600",
  },
  currentUrl: {
    fontSize: 12,
    color: "#aaa",
    marginTop: 8,
    marginBottom: 20,
  },
  connectBtn: {
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 40,
    marginBottom: 10,
  },
  connectText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  cancelBtn: {
    paddingVertical: 8,
  },
  cancelText: {
    color: "#999",
    fontSize: 14,
  },
});
