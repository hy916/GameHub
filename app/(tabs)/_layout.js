import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useOnline } from "../../contexts/OnlineContext";
import { getEasterEggUnlocked, setEasterEggUnlocked } from "../../utils/storage";

const EasterEggCtx = createContext({ unlocked: false, visible: false, refresh: () => {}, toggleVisible: () => {} });
export const useEasterEgg = () => useContext(EasterEggCtx);

function OnlineButton() {
  const [showModal, setShowModal] = useState(false);
  const {
    status,
    serverIp,
    serverPort,
    serverUrl,
    setServerIp,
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

function EasterEggHeader() {
  const { unlocked, refresh, toggleVisible } = useEasterEgg();
  const [showPwd, setShowPwd] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState(false);
  const clicks = useRef(0);
  const timer = useRef(null);

  const handleClick = useCallback(() => {
    clicks.current += 1;
    if (clicks.current === 1) {
      timer.current = setTimeout(() => {
        clicks.current = 0;
      }, 800);
    } else if (clicks.current >= 3) {
      clearTimeout(timer.current);
      clicks.current = 0;
      if (unlocked) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        toggleVisible();
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setShowPwd(true);
      }
    }
  }, [unlocked, toggleVisible]);

  const handleSubmit = useCallback(async () => {
    if (password === "666") {
      await setEasterEggUnlocked();
      setShowPwd(false);
      setPassword("");
      setError(false);
      refresh();
    } else {
      setError(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  }, [password, refresh]);

  const handleClose = useCallback(() => {
    setShowPwd(false);
    setPassword("");
    setError(false);
  }, []);

  return (
    <>
      <TouchableOpacity onPress={handleClick} activeOpacity={0.9}>
        <Text style={styles.headerTitle}>游戏列表</Text>
      </TouchableOpacity>

      <Modal visible={showPwd} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.pwdCard}>
            <Text style={styles.pwdTitle}>🔐 输入密码</Text>
            <TextInput
              style={styles.pwdInput}
              value={password}
              onChangeText={(t) => { setPassword(t); setError(false); }}
              placeholder="输入密码"
              placeholderTextColor="#bbb"
              keyboardType="number-pad"
              secureTextEntry
              autoFocus
            />
            <Text style={styles.pwdHint}>扣666</Text>
            {error && <Text style={styles.pwdError}>密码错误</Text>}
            <TouchableOpacity style={styles.pwdBtn} onPress={handleSubmit}>
              <Text style={styles.pwdBtnText}>确定</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pwdCancelBtn} onPress={handleClose}>
              <Text style={styles.pwdCancelText}>取消</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function TabLayout() {
  const [unlocked, setUnlocked] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    getEasterEggUnlocked().then((v) => {
      setUnlocked(v);
      setVisible(false);
    });
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") setVisible(false);
    });
    return () => subscription.remove();
  }, []);

  const refresh = useCallback(async () => {
    const val = await getEasterEggUnlocked();
    setUnlocked(val);
    setVisible(false);
  }, []);

  const toggleVisible = useCallback(() => {
    setVisible((v) => !v);
  }, []);

  return (
    <EasterEggCtx.Provider value={{ unlocked, visible, refresh, toggleVisible }}>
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
            tabBarLabel: "游戏",
            headerTitle: () => <EasterEggHeader />,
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
    </EasterEggCtx.Provider>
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
  headerTitle: {
    fontWeight: "bold",
    color: "#333",
    fontSize: 18,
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
  pwdCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: 300,
    alignItems: "center",
  },
  pwdTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 20,
  },
  pwdInput: {
    width: "100%",
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 18,
    color: "#333",
    textAlign: "center",
    letterSpacing: 4,
  },
  pwdHint: {
    fontSize: 12,
    color: "#ccc",
    marginTop: 6,
    marginBottom: 4,
  },
  pwdError: {
    fontSize: 13,
    color: "#e53935",
    marginTop: 4,
  },
  pwdBtn: {
    backgroundColor: "#42a5f5",
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 40,
    marginTop: 20,
    width: "100%",
    alignItems: "center",
  },
  pwdBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  pwdCancelBtn: {
    paddingVertical: 10,
    marginTop: 4,
  },
  pwdCancelText: {
    color: "#999",
    fontSize: 14,
  },
});
