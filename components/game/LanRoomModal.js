import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useLan } from "../../contexts/LanContext";

function IpInput({ onIpChange }) {
  const [o1, setO1] = useState("");
  const [o2, setO2] = useState("");
  const [o3, setO3] = useState("");
  const [o4, setO4] = useState("");
  const ref2 = useRef(null);
  const ref3 = useRef(null);
  const ref4 = useRef(null);

  useEffect(() => {
    const ip = [o1, o2, o3, o4].join(".");
    onIpChange?.(o1 && o2 && o3 && o4 ? ip : "");
  }, [o1, o2, o3, o4, onIpChange]);

  const handleChange = (setter, nextRef, max) => (text) => {
    const cleaned = text.replace(/[^0-9]/g, "");
    if (cleaned.length > max) return;
    setter(cleaned);
    if (cleaned.length >= max && nextRef?.current) {
      nextRef.current.focus();
    }
  };

  return (
    <View style={styles.ipFieldsRow}>
      <TextInput
        style={styles.ipField}
        value={o1}
        onChangeText={handleChange(setO1, ref2, 3)}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="192"
        placeholderTextColor="#66708e"
        returnKeyType="next"
      />
      <Text style={styles.ipDot}>.</Text>
      <TextInput
        ref={ref2}
        style={styles.ipField}
        value={o2}
        onChangeText={handleChange(setO2, ref3, 3)}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="168"
        placeholderTextColor="#66708e"
        returnKeyType="next"
      />
      <Text style={styles.ipDot}>.</Text>
      <TextInput
        ref={ref3}
        style={styles.ipField}
        value={o3}
        onChangeText={handleChange(setO3, ref4, 3)}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="0"
        placeholderTextColor="#66708e"
        returnKeyType="next"
      />
      <Text style={styles.ipDot}>.</Text>
      <TextInput
        ref={ref4}
        style={styles.ipField}
        value={o4}
        onChangeText={handleChange(setO4, null, 3)}
        keyboardType="number-pad"
        maxLength={3}
        placeholder="1"
        placeholderTextColor="#66708e"
        returnKeyType="done"
      />
    </View>
  );
}

export default function LanRoomModal({ visible, onClose, onConnected }) {
  const {
    status,
    localIp,
    peerNickname,
    discoveredRooms,
    startDiscovery,
    refreshDiscovery,
    startHost,
    joinHost,
    disconnect,
  } = useLan();

  const [step, setStep] = useState("menu");
  const [joinIp, setJoinIp] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [perm, requestPerm] = useCameraPermissions();
  const connectedHandledRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      setStep("menu");
      setJoinIp("");
      setError("");
      connectedHandledRef.current = false;
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const foundPlayer =
      status === "connected" &&
      peerNickname &&
      (step === "hosting" || step === "joining");
    if (foundPlayer && !connectedHandledRef.current) {
      connectedHandledRef.current = true;
      onConnected?.();
      onClose?.("connected");
    }
    if (status === "playing" && (step === "hosting" || step === "joining")) {
      onClose?.("playing");
    }
  }, [visible, status, step, peerNickname, onConnected, onClose]);

  useEffect(() => {
    if (visible) {
      startDiscovery();
      const timer = setInterval(() => refreshDiscovery(), 3000);
      return () => clearInterval(timer);
    }
  }, [visible, startDiscovery, refreshDiscovery]);

  const handleHost = async () => {
    setStep("hosting");
    setError("");
    await startHost();
  };

  const handleJoin = (ip) => {
    setStep("joining");
    setError("");
    joinHost(ip);
  };

  const handleCancel = () => {
    disconnect();
    setStep("menu");
    setError("");
    startDiscovery();
  };

  const handleClose = () => {
    disconnect();
    onClose?.("cancel");
  };

  const copyIp = async () => {
    try {
      const Clipboard = require("expo-clipboard");
      await Clipboard.setStringAsync(localIp);
    } catch {}
  };

  const openScanner = async () => {
    if (!perm?.granted) {
      const result = await requestPerm();
      if (!result.granted) return;
    }
    setScanning(true);
  };

  const scannedRef = useRef(false);

  useEffect(() => {
    if (scanning) scannedRef.current = false;
  }, [scanning]);

  const handleScan = ({ data }) => {
    if (!data || scannedRef.current) return;
    scannedRef.current = true;
    setScanning(false);
    const ip = data.trim();
    const parts = ip.split(".");
    if (parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p))) {
      setJoinIp(ip);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <TouchableOpacity style={styles.closeBtn} onPress={handleClose}>
            <Ionicons name="close" size={24} color="#93a1c7" />
          </TouchableOpacity>

          {step === "menu" && (
            <>
              <Text style={styles.title}>局域网对战</Text>
              <Text style={styles.subtitle}>
                两台手机连接同一个 WiFi，一人创建房间，另一人加入即可对战。
              </Text>

              <TouchableOpacity style={styles.hostBtn} onPress={handleHost}>
                <Ionicons name="home" size={22} color="#050611" />
                <Text style={styles.hostBtnText}>创建房间</Text>
              </TouchableOpacity>

              {discoveredRooms.length > 0 && (
                <View style={styles.roomsSection}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="wifi" size={16} color="#39e7ff" />
                    <Text style={styles.sectionTitle}>
                      发现 {discoveredRooms.length} 个房间
                    </Text>
                  </View>
                  <ScrollView
                    style={styles.roomsList}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {discoveredRooms.map((room) => (
                      <TouchableOpacity
                        key={room.ip}
                        style={styles.roomItem}
                        onPress={() => handleJoin(room.ip)}
                      >
                        <Ionicons name="game-controller" size={18} color="#39e7ff" />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.roomIp}>{room.nickname || "玩家"}</Text>
                          <Text style={styles.roomIpSub}>{room.ip}</Text>
                        </View>
                        <Text style={styles.roomHint}>加入</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {discoveredRooms.length === 0 && (
                <View style={styles.noRooms}>
                  <ActivityIndicator size="small" color="#39e7ff" />
                  <Text style={styles.noRoomsText}>正在扫描局域网房间...</Text>
                </View>
              )}

              <TouchableOpacity style={styles.scanBtn} onPress={openScanner}>
                <Ionicons name="scan-outline" size={20} color="#39e7ff" />
                <Text style={styles.scanBtnText}>扫一扫</Text>
              </TouchableOpacity>

              <View style={styles.manualSection}>
                <Text style={styles.manualLabel}>或手动输入 IP 加入</Text>
                <View style={styles.manualRow}>
                  <IpInput onIpChange={setJoinIp} />
                  <TouchableOpacity
                    style={[styles.joinBtn, !joinIp && styles.joinBtnDisabled]}
                    onPress={() => handleJoin(joinIp)}
                    disabled={!joinIp}
                  >
                    <Text style={styles.joinBtnText}>加入</Text>
                  </TouchableOpacity>
                </View>
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </>
          )}

          <Modal visible={scanning} animationType="slide">
            <View style={styles.scannerOverlay}>
              <CameraView
                style={StyleSheet.absoluteFill}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={scanning ? handleScan : undefined}
              />
              <View style={styles.scannerFrame}>
                <View style={styles.scannerCorners} />
              </View>
              <TouchableOpacity
                style={styles.scannerClose}
                onPress={() => setScanning(false)}
              >
                <Ionicons name="close-circle" size={48} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.scannerHint}>
                将二维码对准框内自动扫描
              </Text>
            </View>
          </Modal>

          {step === "hosting" && (
            <View style={styles.hostingWrap}>
              {status === "idle" ? (
                <>
                  <Ionicons name="warning" size={40} color="#ff647a" />
                  <Text style={[styles.hostingTitle, { color: "#ff647a" }]}>
                    创建失败
                  </Text>
                  <Text style={styles.hostingDesc}>
                    无法获取 IP 地址，请确认已连接 WiFi 后重试
                  </Text>
                  <TouchableOpacity style={styles.hostBtn} onPress={handleHost}>
                    <Text style={styles.hostBtnText}>重试</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
                    <Text style={styles.cancelBtnText}>返回</Text>
                  </TouchableOpacity>
                </>
              ) : localIp ? (
                <>
                  <Ionicons name="home" size={40} color="#39e7ff" />
                  <Text style={styles.hostingTitle}>房间已创建</Text>
                  <Text style={styles.hostingDesc}>
                    等待对手加入你的房间
                  </Text>

                  <View style={styles.qrWrap}>
                    <QRCode
                      value={localIp}
                      size={130}
                      color="#050611"
                      backgroundColor="#ffffff"
                    />
                  </View>

                  <View style={styles.ipBox}>
                    <Text style={styles.ipLabel}>你的 IP 地址</Text>
                    <View style={styles.ipRow}>
                      <Text style={styles.ipText}>{localIp}</Text>
                      <TouchableOpacity onPress={copyIp}>
                        <Ionicons name="copy-outline" size={20} color="#39e7ff" />
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.ipHint}>
                      让对手扫描二维码或手动输入此 IP 加入
                    </Text>
                  </View>

                  {peerNickname ? (
                    <View style={styles.joinedBox}>
                      <Ionicons name="checkmark-circle" size={22} color="#4caf50" />
                      <Text style={styles.joinedText}>
                        {peerNickname} 已加入房间
                      </Text>
                    </View>
                  ) : (
                    <>
                      <ActivityIndicator size="small" color="#39e7ff" />
                      <Text style={styles.waitingForPlayer}>等待玩家加入...</Text>
                    </>
                  )}

                  <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
                    <Text style={styles.cancelBtnText}>关闭房间</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <ActivityIndicator size="large" color="#39e7ff" />
                  <Text style={styles.waitingText}>正在创建房间...</Text>
                  <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
                    <Text style={styles.cancelBtnText}>取消</Text>
                  </TouchableOpacity>
                </>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </View>
          )}

          {step === "joining" && (
            <View style={styles.waitingWrap}>
              <ActivityIndicator size="large" color="#39e7ff" />
              <Text style={styles.waitingText}>正在连接房间...</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    maxHeight: "85%",
    backgroundColor: "rgba(13, 15, 33, 0.98)",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.5)",
  },
  closeBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: "#fff",
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    color: "#93a1c7",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  hostBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#39e7ff",
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 16,
  },
  hostBtnText: {
    color: "#050611",
    fontSize: 17,
    fontWeight: "900",
  },
  roomsSection: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  sectionTitle: {
    color: "#39e7ff",
    fontSize: 14,
    fontWeight: "700",
  },
  roomsList: {
    maxHeight: 120,
  },
  roomItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(57, 231, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.2)",
  },
  roomIp: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  roomIpSub: {
    color: "#66708e",
    fontSize: 12,
    fontWeight: "400",
    marginTop: 2,
  },
  roomHint: {
    color: "#39e7ff",
    fontSize: 13,
    fontWeight: "700",
  },
  noRooms: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
  },
  noRoomsText: {
    color: "#66708e",
    fontSize: 13,
  },
  manualSection: {
    borderTopWidth: 1,
    borderTopColor: "rgba(139, 154, 190, 0.2)",
    paddingTop: 14,
    gap: 10,
  },
  manualLabel: {
    fontSize: 13,
    color: "#93a1c7",
    fontWeight: "600",
  },
  manualRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  ipFieldsRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 0,
  },
  ipField: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.5)",
    backgroundColor: "rgba(255,255,255,0.06)",
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    paddingHorizontal: 4,
  },
  ipDot: {
    color: "#66708e",
    fontSize: 18,
    fontWeight: "700",
    paddingHorizontal: 2,
  },
  joinBtn: {
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: "#39e7ff",
    alignItems: "center",
    justifyContent: "center",
  },
  joinBtnDisabled: {
    opacity: 0.4,
  },
  joinBtnText: {
    color: "#050611",
    fontSize: 15,
    fontWeight: "800",
  },
  error: {
    color: "#ff647a",
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
  },
  hostingWrap: {
    alignItems: "center",
    gap: 16,
    paddingVertical: 8,
  },
  hostingTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#39e7ff",
  },
  hostingDesc: {
    fontSize: 14,
    color: "#93a1c7",
    textAlign: "center",
  },
  qrWrap: {
    padding: 12,
    backgroundColor: "#ffffff",
    borderRadius: 14,
  },
  ipBox: {
    width: "100%",
    padding: 16,
    borderRadius: 14,
    backgroundColor: "rgba(57, 231, 255, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.18)",
    alignItems: "center",
    gap: 6,
  },
  ipLabel: {
    fontSize: 11,
    color: "#93a1c7",
    fontWeight: "600",
  },
  ipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ipText: {
    fontSize: 28,
    fontWeight: "900",
    color: "#39e7ff",
    letterSpacing: 3,
  },
  ipHint: {
    fontSize: 12,
    color: "#66708e",
    textAlign: "center",
    lineHeight: 18,
  },
  waitingForPlayer: {
    fontSize: 14,
    color: "#d7def6",
    fontWeight: "600",
  },
  joinedBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "rgba(76, 175, 80, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(76, 175, 80, 0.3)",
  },
  joinedText: {
    color: "#4caf50",
    fontSize: 15,
    fontWeight: "700",
  },
  waitingWrap: {
    alignItems: "center",
    gap: 16,
    paddingVertical: 16,
  },
  waitingText: {
    fontSize: 17,
    color: "#d7def6",
    fontWeight: "700",
  },
  cancelBtn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(139, 154, 190, 0.5)",
  },
  cancelBtnText: {
    color: "#d7def6",
    fontSize: 15,
    fontWeight: "600",
  },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "rgba(57, 231, 255, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.3)",
    marginBottom: 14,
  },
  scanBtnText: {
    color: "#39e7ff",
    fontSize: 16,
    fontWeight: "700",
  },
  scannerOverlay: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  scannerFrame: {
    width: 240,
    height: 240,
    borderWidth: 2,
    borderColor: "rgba(57, 231, 255, 0.6)",
    borderRadius: 16,
  },
  scannerClose: {
    position: "absolute",
    top: 60,
    right: 24,
  },
  scannerHint: {
    position: "absolute",
    bottom: 100,
    color: "rgba(255,255,255,0.7)",
    fontSize: 15,
    fontWeight: "600",
  },
});
