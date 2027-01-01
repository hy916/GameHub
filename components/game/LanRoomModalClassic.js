import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";

import { useLan } from "../../contexts/LanContext";
import {
  createRoomCode,
  isValidIPv4,
  isValidRoomCode,
} from "../../utils/network";
import { getNexplayLayout } from "../nexplay/classic/responsive";

const DEFAULT_ROOM_NAME = "玩家的对战房间";
const ROOM_NAME_MAX = 16;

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
    onIpChange?.(isValidIPv4(ip) ? ip : "");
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
        placeholderTextColor="#687294"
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
        placeholderTextColor="#687294"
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
        placeholderTextColor="#687294"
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
        placeholderTextColor="#687294"
        returnKeyType="done"
      />
    </View>
  );
}

function SectionTitle({ color, title, trailing }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={[styles.sectionMark, { backgroundColor: color }]} />
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionSpacer} />
      {trailing}
    </View>
  );
}

function TabButton({ active, color, icon, label, onPress }) {
  return (
    <TouchableOpacity
      style={[
        styles.tabButton,
        active && { borderColor: color, backgroundColor: `${color}18` },
      ]}
      onPress={onPress}
      activeOpacity={0.88}
    >
      <Ionicons name={icon} size={19} color={active ? color : "#7883a6"} />
      <Text style={[styles.tabText, active && { color }]}>{label}</Text>
      {active && <View style={[styles.tabPointer, { borderTopColor: color }]} />}
    </TouchableOpacity>
  );
}

export default function LanRoomModal({ visible, onClose, onConnected }) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const {
    status,
    localIp,
    peerNickname,
    discoveredRooms,
    discoveryActive,
    roomName,
    roomCode,
    startDiscovery,
    refreshDiscovery,
    startHost,
    joinHost,
    disconnect,
  } = useLan();

  const [activeTab, setActiveTab] = useState("create");
  const [step, setStep] = useState("idle");
  const [joinIp, setJoinIp] = useState("");
  const [createRoomName, setCreateRoomName] = useState(DEFAULT_ROOM_NAME);
  const [joinRoomCode, setJoinRoomCode] = useState("");
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [perm, requestPerm] = useCameraPermissions();
  const connectedHandledRef = useRef(false);
  const scannedRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      setActiveTab("create");
      setStep("idle");
      setJoinIp("");
      setJoinRoomCode("");
      setCreateRoomName(DEFAULT_ROOM_NAME);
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
    if (!visible) return undefined;
    startDiscovery();
    const timer = setInterval(() => refreshDiscovery(), 3000);
    return () => clearInterval(timer);
  }, [visible, startDiscovery, refreshDiscovery]);

  useEffect(() => {
    if (scanning) scannedRef.current = false;
  }, [scanning]);

  useEffect(() => {
    if (step === "joining" && status === "idle") {
      setStep("idle");
      setError("连接失败或房间码不正确，请检查后重试");
    }
  }, [status, step]);

  const handleHost = async () => {
    const nextRoomName = createRoomName.trim();
    if (!nextRoomName) {
      setError("请输入房间名称");
      return;
    }
    setActiveTab("create");
    setStep("hosting");
    setError("");
    const nextRoomCode = createRoomCode();
    const started = await startHost({
      roomName: nextRoomName,
      roomCode: nextRoomCode,
    });
    if (!started) {
      setStep("idle");
      setError("无法创建房间，请确认已连接 Wi‑Fi 后重试");
    }
  };

  const handleJoin = (ip) => {
    if (!isValidIPv4(ip)) {
      setError("请输入有效的 IPv4 地址");
      return;
    }
    if (!isValidRoomCode(joinRoomCode)) {
      setError("请输入 6 位房间码");
      return;
    }
    setActiveTab("join");
    setStep("joining");
    setError("");
    if (!joinHost(ip, joinRoomCode)) {
      setStep("idle");
      setError("无法连接该地址，请检查后重试");
    }
  };

  const handleCancel = () => {
    disconnect();
    setStep("idle");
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

  const handleScan = ({ data }) => {
    if (!data || scannedRef.current) return;
    scannedRef.current = true;
    setScanning(false);
    let parsed;
    try { parsed = JSON.parse(data); } catch { parsed = null; }
    const ip = parsed?.ip ?? data.trim();
    const code = parsed?.roomCode ?? "";
    if (isValidIPv4(ip) && (!code || isValidRoomCode(code))) {
      setJoinIp(ip);
      if (code) setJoinRoomCode(code);
      setActiveTab("join");
      setError("");
    } else {
      setError("二维码中不包含有效的 IPv4 地址");
    }
  };

  const renderCreate = () => (
    <>
      <View style={styles.panel}>
        <SectionTitle color="#b76cff" title="房间设置" />
        <Text style={styles.fieldLabel}>房间名称</Text>
        <View style={styles.textInputWrap}>
          <TextInput
            style={styles.roomNameInput}
            value={createRoomName}
            onChangeText={(text) => {
              setCreateRoomName(text.slice(0, ROOM_NAME_MAX));
              if (error) setError("");
            }}
            maxLength={ROOM_NAME_MAX}
            placeholder="请输入房间名称"
            placeholderTextColor="#687294"
            returnKeyType="done"
          />
          <Text style={styles.inputCount}>
            {createRoomName.length}/{ROOM_NAME_MAX}
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <TouchableOpacity style={styles.createCta} onPress={handleHost} activeOpacity={0.9}>
        <Ionicons name="home" size={25} color="#06111f" />
        <Text style={styles.createCtaText}>创建房间</Text>
      </TouchableOpacity>

      <View style={styles.bottomHint}>
        <Ionicons name="lock-closed-outline" size={13} color="#6f7ca0" />
        <Text style={styles.bottomHintText}>
          仅限可信同一 Wi‑Fi；请勿在公共网络创建房间
        </Text>
      </View>
    </>
  );

  const renderJoin = () => (
    <>
      <View style={styles.panel}>
        <SectionTitle
          color="#39e7ff"
          title="自动搜索房间"
          trailing={
            discoveryActive ? (
              <ActivityIndicator size="small" color="#9b68ff" />
            ) : null
          }
        />
        <Text style={styles.panelSub}>正在搜索同一局域网内的房间...</Text>

        <View style={styles.roomList}>
          {discoveredRooms.length > 0 ? (
            discoveredRooms.map((room) => (
              <TouchableOpacity
                key={room.ip}
                style={styles.roomItem}
                onPress={() => {
                  setJoinIp(room.ip);
                  setError("请输入房间码后加入");
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="cellular" size={22} color="#4be28a" />
                <View style={styles.roomCopy}>
                  <Text style={styles.roomName}>
                    {room.roomName || `${room.nickname || "玩家"}的对战房间`}
                  </Text>
                  <Text style={styles.roomMeta}>{room.ip}</Text>
                </View>
                <Text style={styles.roomJoinText}>加入</Text>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.noRooms}>
              <ActivityIndicator size="small" color="#39e7ff" />
              <Text style={styles.noRoomsText}>正在扫描局域网房间...</Text>
            </View>
          )}
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={refreshDiscovery}
          activeOpacity={0.9}
        >
          <Ionicons name="refresh" size={22} color="#d9f9ff" />
          <Text style={styles.refreshText}>刷新列表</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>或</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.panel}>
        <SectionTitle color="#39e7ff" title="输入 IP 加入" />
        <View style={styles.manualRow}>
          <IpInput onIpChange={setJoinIp} />
          <TouchableOpacity style={styles.scanSquare} onPress={openScanner}>
            <Ionicons name="scan-outline" size={28} color="#d7c4ff" />
          </TouchableOpacity>
        </View>
        <View style={styles.textInputWrap}>
          <TextInput
            style={styles.roomNameInput}
            value={joinRoomCode}
            onChangeText={(text) => {
              setJoinRoomCode(text.replace(/[^0-9]/g, "").slice(0, 6));
              if (error) setError("");
            }}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="请输入 6 位房间码"
            placeholderTextColor="#687294"
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <TouchableOpacity
        style={[styles.joinCta, !joinIp && styles.ctaDisabled]}
        onPress={() => handleJoin(joinIp)}
        disabled={!joinIp}
        activeOpacity={0.9}
      >
        <Ionicons name="enter" size={26} color="#fff" />
        <Text style={styles.joinCtaText}>加入房间</Text>
      </TouchableOpacity>

      <View style={styles.bottomHint}>
        <Ionicons name="shield-checkmark-outline" size={13} color="#6f7ca0" />
        <Text style={styles.bottomHintText}>向房主索要 IP 即可快速加入</Text>
      </View>
    </>
  );

  const renderHosting = () => {
    if (status === "idle") {
      return (
        <View style={styles.statePanel}>
          <Ionicons name="warning" size={44} color="#ff647a" />
          <Text style={[styles.stateTitle, { color: "#ff647a" }]}>创建失败</Text>
          <Text style={styles.stateText}>无法获取 IP 地址，请确认已连接 WiFi 后重试</Text>
          <TouchableOpacity style={styles.createCta} onPress={handleHost}>
            <Text style={styles.createCtaText}>重试</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.ghostBtn} onPress={handleCancel}>
            <Text style={styles.ghostBtnText}>返回</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (!localIp) {
      return (
        <View style={styles.statePanel}>
          <ActivityIndicator size="large" color="#39e7ff" />
          <Text style={styles.stateTitle}>正在创建房间...</Text>
          <TouchableOpacity style={styles.ghostBtn} onPress={handleCancel}>
            <Text style={styles.ghostBtnText}>取消</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <>
        <View style={styles.panel}>
          <SectionTitle color="#39e7ff" title="房间已创建" />
          <Text style={styles.createdName}>{roomName || createRoomName}</Text>
          <Text style={styles.panelSub}>等待对手加入你的房间</Text>

          <View style={styles.qrWrap}>
            <QRCode
              value={JSON.stringify({ ip: localIp, roomCode })}
              size={136}
              color="#050611"
              backgroundColor="#ffffff"
            />
          </View>

          <View style={styles.ipBox}>
            <Text style={styles.ipLabel}>你的 IP 地址</Text>
            <View style={styles.ipRow}>
              <Text style={styles.ipText}>{localIp}</Text>
              <TouchableOpacity onPress={copyIp} hitSlop={10}>
                <Ionicons name="copy-outline" size={22} color="#39e7ff" />
              </TouchableOpacity>
            </View>
            <Text style={styles.ipHint}>让对手扫描二维码或手动输入此 IP 加入</Text>
          </View>
          <View style={styles.ipBox}>
            <Text style={styles.ipLabel}>房间码</Text>
            <Text style={styles.ipText}>{roomCode}</Text>
            <Text style={styles.ipHint}>手动加入时需要同时输入 IP 和房间码</Text>
          </View>

          {peerNickname ? (
            <View style={styles.joinedBox}>
              <Ionicons name="checkmark-circle" size={23} color="#4be28a" />
              <Text style={styles.joinedText}>{peerNickname} 已加入房间</Text>
            </View>
          ) : (
            <View style={styles.waitingRow}>
              <ActivityIndicator size="small" color="#39e7ff" />
              <Text style={styles.waitingForPlayer}>等待玩家加入...</Text>
            </View>
          )}
        </View>

        <TouchableOpacity style={styles.ghostWideBtn} onPress={handleCancel}>
          <Text style={styles.ghostBtnText}>关闭房间</Text>
        </TouchableOpacity>
      </>
    );
  };

  const renderJoining = () => (
    <View style={styles.statePanel}>
      <ActivityIndicator size="large" color="#9b68ff" />
      <Text style={styles.stateTitle}>正在连接房间...</Text>
      {joinIp ? <Text style={styles.stateText}>{joinIp}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TouchableOpacity style={styles.ghostBtn} onPress={handleCancel}>
        <Text style={styles.ghostBtnText}>取消</Text>
      </TouchableOpacity>
    </View>
  );

  const showTabs = step === "idle";

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <KeyboardAvoidingView style={styles.modalRoot} behavior="padding">
        <SafeAreaView
          style={[styles.safeArea, layout.isTablet && styles.safeAreaTablet]}
        >
          <View style={styles.backgroundGlow} />
          <View style={styles.header}>
            <TouchableOpacity style={styles.headerIcon} onPress={handleClose}>
              <Ionicons name="chevron-back" size={32} color="#aeb9dc" />
            </TouchableOpacity>
            <Text style={styles.title}>局域网对战</Text>
            <TouchableOpacity
              style={styles.headerIcon}
              onPress={() =>
                Alert.alert(
                  "局域网对战提示",
                  "请仅在可信的同一 Wi‑Fi 中使用。房间会向局域网广播昵称、房间名和本机地址；不要在公共网络中创建或加入房间。",
                )
              }
              accessibilityLabel="局域网对战说明"
            >
              <Ionicons name="help-circle-outline" size={28} color="#aeb9dc" />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            确保所有设备连接到同一局域网，即可创建或加入房间进行对战
          </Text>

          {showTabs && (
            <View style={styles.tabs}>
              <TabButton
                active={activeTab === "create"}
                color="#39e7ff"
                icon="home"
                label="创建房间"
                onPress={() => {
                  setActiveTab("create");
                  setError("");
                }}
              />
              <TabButton
                active={activeTab === "join"}
                color="#9b68ff"
                icon="enter"
                label="加入房间"
                onPress={() => {
                  setActiveTab("join");
                  setError("");
                }}
              />
            </View>
          )}

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {step === "hosting"
              ? renderHosting()
              : step === "joining"
                ? renderJoining()
                : activeTab === "create"
                  ? renderCreate()
                  : renderJoin()}
          </ScrollView>

          <Modal visible={scanning} animationType="slide">
            <View style={styles.scannerOverlay}>
              <CameraView
                style={StyleSheet.absoluteFill}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={scanning ? handleScan : undefined}
              />
              <View style={styles.scannerFrame} />
              <TouchableOpacity
                style={styles.scannerClose}
                onPress={() => setScanning(false)}
              >
                <Ionicons name="close-circle" size={48} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.scannerHint}>将二维码对准框内自动扫描</Text>
            </View>
          </Modal>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: "#030612",
  },
  safeArea: {
    flex: 1,
    backgroundColor: "#030612",
  },
  safeAreaTablet: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "rgba(104, 116, 160, 0.28)",
  },
  backgroundGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(21, 29, 64, 0.42)",
  },
  header: {
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
  },
  headerIcon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: "#f4f8ff",
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
  },
  subtitle: {
    color: "#9ca8ca",
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 24,
    textAlign: "center",
    paddingHorizontal: 44,
    marginBottom: 22,
  },
  tabs: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 24,
    marginBottom: 22,
  },
  tabButton: {
    flex: 1,
    height: 62,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(75, 86, 125, 0.28)",
    backgroundColor: "rgba(19, 26, 52, 0.74)",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  tabText: {
    color: "#7883a6",
    fontSize: 18,
    fontWeight: "900",
  },
  tabPointer: {
    position: "absolute",
    bottom: -10,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    gap: 20,
  },
  panel: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(104, 116, 160, 0.42)",
    backgroundColor: "rgba(9, 15, 34, 0.78)",
    padding: 16,
    gap: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 26,
  },
  sectionMark: {
    width: 3,
    height: 24,
    borderRadius: 2,
    marginRight: 8,
  },
  sectionTitle: {
    color: "#f4f8ff",
    fontSize: 18,
    fontWeight: "900",
  },
  sectionSpacer: {
    flex: 1,
  },
  fieldLabel: {
    color: "#b7c1de",
    fontSize: 14,
    fontWeight: "800",
  },
  textInputWrap: {
    height: 58,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(111, 124, 170, 0.52)",
    backgroundColor: "rgba(255,255,255,0.045)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  roomNameInput: {
    flex: 1,
    color: "#f4f8ff",
    fontSize: 17,
    fontWeight: "800",
    paddingVertical: 0,
  },
  inputCount: {
    color: "#9ca8ca",
    fontSize: 14,
    fontWeight: "700",
    marginLeft: 10,
  },
  error: {
    color: "#ff647a",
    fontSize: 13,
    fontWeight: "700",
  },
  createCta: {
    height: 72,
    borderRadius: 14,
    backgroundColor: "#39e7ff",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 12,
  },
  createCtaText: {
    color: "#06111f",
    fontSize: 21,
    fontWeight: "900",
  },
  joinCta: {
    height: 72,
    borderRadius: 14,
    backgroundColor: "#8d58ff",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 12,
  },
  ctaDisabled: {
    opacity: 0.42,
  },
  joinCtaText: {
    color: "#fff",
    fontSize: 21,
    fontWeight: "900",
  },
  bottomHint: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  bottomHintText: {
    color: "#6f7ca0",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  panelSub: {
    color: "#8c97ba",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 21,
  },
  roomList: {
    gap: 10,
  },
  roomItem: {
    minHeight: 78,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(111, 124, 170, 0.44)",
    backgroundColor: "rgba(255,255,255,0.04)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 12,
  },
  roomCopy: {
    flex: 1,
  },
  roomName: {
    color: "#eef4ff",
    fontSize: 17,
    fontWeight: "900",
  },
  roomMeta: {
    color: "#8c97ba",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 5,
  },
  roomJoinText: {
    color: "#39e7ff",
    fontSize: 14,
    fontWeight: "900",
  },
  noRooms: {
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  noRoomsText: {
    color: "#8c97ba",
    fontSize: 14,
    fontWeight: "700",
  },
  refreshBtn: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#39e7ff",
    backgroundColor: "rgba(57, 231, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 10,
  },
  refreshText: {
    color: "#d9f9ff",
    fontSize: 17,
    fontWeight: "900",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(111, 124, 170, 0.32)",
  },
  dividerText: {
    color: "#8c97ba",
    fontSize: 15,
    fontWeight: "800",
  },
  manualRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  ipFieldsRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  ipField: {
    flex: 1,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(111, 124, 170, 0.52)",
    backgroundColor: "rgba(255,255,255,0.045)",
    color: "#f4f8ff",
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
    paddingHorizontal: 2,
  },
  ipDot: {
    color: "#687294",
    fontSize: 18,
    fontWeight: "900",
    paddingHorizontal: 2,
  },
  scanSquare: {
    width: 58,
    height: 58,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#9b68ff",
    backgroundColor: "rgba(155, 104, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  statePanel: {
    minHeight: 360,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(104, 116, 160, 0.42)",
    backgroundColor: "rgba(9, 15, 34, 0.78)",
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
    gap: 16,
  },
  stateTitle: {
    color: "#f4f8ff",
    fontSize: 21,
    fontWeight: "900",
    textAlign: "center",
  },
  stateText: {
    color: "#9ca8ca",
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
    textAlign: "center",
  },
  ghostBtn: {
    minWidth: 118,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(156, 168, 202, 0.52)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  ghostWideBtn: {
    height: 54,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(156, 168, 202, 0.52)",
    alignItems: "center",
    justifyContent: "center",
  },
  ghostBtnText: {
    color: "#d7def6",
    fontSize: 15,
    fontWeight: "800",
  },
  createdName: {
    color: "#f4f8ff",
    fontSize: 21,
    fontWeight: "900",
    textAlign: "center",
  },
  qrWrap: {
    alignSelf: "center",
    padding: 12,
    backgroundColor: "#ffffff",
    borderRadius: 14,
  },
  ipBox: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: "rgba(57, 231, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.22)",
    alignItems: "center",
    gap: 6,
  },
  ipLabel: {
    color: "#9ca8ca",
    fontSize: 12,
    fontWeight: "800",
  },
  ipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ipText: {
    color: "#39e7ff",
    fontSize: 25,
    fontWeight: "900",
  },
  ipHint: {
    color: "#8c97ba",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 19,
  },
  joinedBox: {
    height: 48,
    borderRadius: 12,
    backgroundColor: "rgba(75, 226, 138, 0.13)",
    borderWidth: 1,
    borderColor: "rgba(75, 226, 138, 0.32)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  joinedText: {
    color: "#4be28a",
    fontSize: 15,
    fontWeight: "900",
  },
  waitingRow: {
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  waitingForPlayer: {
    color: "#d7def6",
    fontSize: 15,
    fontWeight: "800",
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
    borderColor: "rgba(57, 231, 255, 0.72)",
    borderRadius: 18,
  },
  scannerClose: {
    position: "absolute",
    top: 60,
    right: 24,
  },
  scannerHint: {
    position: "absolute",
    bottom: 100,
    color: "rgba(255,255,255,0.72)",
    fontSize: 15,
    fontWeight: "700",
  },
});
