import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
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
  useWindowDimensions,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { palette, radius, shadow } from "../../constants/appleTheme";
import { useLan } from "../../contexts/LanContext";
import {
  createRoomCode,
  isValidIPv4,
  isValidRoomCode,
} from "../../utils/network";
import { getNexplayLayout } from "../nexplay/responsive";
import PressableScale from "../ui/PressableScale";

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
        placeholderTextColor={palette.text3}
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
        placeholderTextColor={palette.text3}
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
        placeholderTextColor={palette.text3}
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
        placeholderTextColor={palette.text3}
        returnKeyType="done"
      />
    </View>
  );
}

function SectionHeader({ title, trailing }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionSpacer} />
      {trailing}
    </View>
  );
}

function PrimaryCta({ label, icon, onPress, disabled, style }) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      haptic="light"
      accessibilityRole="button"
      style={[styles.cta, disabled && styles.ctaDisabled, style]}
    >
      {icon ? <Ionicons name={icon} size={19} color="#ffffff" /> : null}
      <Text style={styles.ctaText}>{label}</Text>
    </PressableScale>
  );
}

export default function LanRoomModal({ visible, onClose, onConnected }) {
  const insets = useSafeAreaInsets();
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
    try {
      parsed = JSON.parse(data);
    } catch {
      parsed = null;
    }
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
        <SectionHeader title="房间设置" />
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
            placeholderTextColor={palette.text3}
            returnKeyType="done"
          />
          <Text style={styles.inputCount}>
            {createRoomName.length}/{ROOM_NAME_MAX}
          </Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <PrimaryCta label="创建房间" icon="home-outline" onPress={handleHost} />

      <View style={styles.bottomHint}>
        <Ionicons
          name="lock-closed-outline"
          size={13}
          color={palette.text3}
        />
        <Text style={styles.bottomHintText}>
          仅限可信同一 Wi‑Fi；请勿在公共网络创建房间
        </Text>
      </View>
    </>
  );

  const renderJoin = () => (
    <>
      <View style={styles.panel}>
        <SectionHeader
          title="自动搜索房间"
          trailing={
            discoveryActive ? (
              <ActivityIndicator size="small" color={palette.accent} />
            ) : null
          }
        />
        <Text style={styles.panelSub}>正在搜索同一局域网内的房间...</Text>

        <View style={styles.roomList}>
          {discoveredRooms.length > 0 ? (
            discoveredRooms.map((room, index) => (
              <View key={room.ip}>
                <PressableScale
                  style={styles.roomItem}
                  onPress={() => {
                    setJoinIp(room.ip);
                    setError("请输入房间码后加入");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`加入 ${room.roomName || room.ip}`}
                >
                  <View style={styles.roomIcon}>
                    <Ionicons
                      name="wifi"
                      size={17}
                      color={palette.accent}
                    />
                  </View>
                  <View style={styles.roomCopy}>
                    <Text style={styles.roomName} numberOfLines={1}>
                      {room.roomName || `${room.nickname || "玩家"}的对战房间`}
                    </Text>
                    <Text style={styles.roomMeta}>{room.ip}</Text>
                  </View>
                  <Text style={styles.roomJoinText}>加入</Text>
                </PressableScale>
                {index < discoveredRooms.length - 1 ? (
                  <View style={styles.roomDivider} />
                ) : null}
              </View>
            ))
          ) : (
            <View style={styles.noRooms}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={styles.noRoomsText}>正在扫描局域网房间...</Text>
            </View>
          )}
        </View>

        <PressableScale
          style={styles.refreshBtn}
          onPress={refreshDiscovery}
          haptic="selection"
          accessibilityRole="button"
        >
          <Ionicons name="refresh" size={16} color={palette.accent} />
          <Text style={styles.refreshText}>刷新列表</Text>
        </PressableScale>
      </View>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>或</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.panel}>
        <SectionHeader title="输入 IP 加入" />
        <View style={styles.manualRow}>
          <IpInput onIpChange={setJoinIp} />
          <PressableScale
            style={styles.scanSquare}
            onPress={openScanner}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="扫描二维码"
          >
            <Ionicons name="scan-outline" size={24} color={palette.accent} />
          </PressableScale>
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
            placeholderTextColor={palette.text3}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <PrimaryCta
        label="加入房间"
        icon="enter-outline"
        onPress={() => handleJoin(joinIp)}
        disabled={!joinIp}
      />

      <View style={styles.bottomHint}>
        <Ionicons
          name="shield-checkmark-outline"
          size={13}
          color={palette.text3}
        />
        <Text style={styles.bottomHintText}>向房主索要 IP 即可快速加入</Text>
      </View>
    </>
  );

  const renderHosting = () => {
    if (status === "idle") {
      return (
        <View style={styles.statePanel}>
          <Ionicons name="warning-outline" size={42} color={palette.danger} />
          <Text style={[styles.stateTitle, { color: palette.danger }]}>
            创建失败
          </Text>
          <Text style={styles.stateText}>
            无法获取 IP 地址，请确认已连接 WiFi 后重试
          </Text>
          <PrimaryCta label="重试" onPress={handleHost} style={{ width: "100%" }} />
          <PressableScale
            style={styles.textBtn}
            onPress={handleCancel}
            accessibilityRole="button"
          >
            <Text style={styles.textBtnText}>返回</Text>
          </PressableScale>
        </View>
      );
    }

    if (!localIp) {
      return (
        <View style={styles.statePanel}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={styles.stateTitle}>正在创建房间...</Text>
          <PressableScale
            style={styles.textBtn}
            onPress={handleCancel}
            accessibilityRole="button"
          >
            <Text style={styles.textBtnText}>取消</Text>
          </PressableScale>
        </View>
      );
    }

    return (
      <>
        <View style={styles.panel}>
          <SectionHeader title="房间已创建" />
          <Text style={styles.createdName}>{roomName || createRoomName}</Text>
          <Text style={styles.panelSub}>等待对手加入你的房间</Text>

          <View style={styles.qrWrap}>
            <QRCode
              value={JSON.stringify({ ip: localIp, roomCode })}
              size={136}
              color="#1d1d1f"
              backgroundColor="#ffffff"
            />
          </View>

          <View style={styles.ipBox}>
            <Text style={styles.ipLabel}>你的 IP 地址</Text>
            <View style={styles.ipRow}>
              <Text style={styles.ipText}>{localIp}</Text>
              <PressableScale
                onPress={copyIp}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="复制 IP 地址"
              >
                <Ionicons
                  name="copy-outline"
                  size={20}
                  color={palette.accent}
                />
              </PressableScale>
            </View>
            <Text style={styles.ipHint}>
              让对手扫描二维码或手动输入此 IP 加入
            </Text>
          </View>
          <View style={styles.ipBox}>
            <Text style={styles.ipLabel}>房间码</Text>
            <Text style={styles.ipText}>{roomCode}</Text>
            <Text style={styles.ipHint}>
              手动加入时需要同时输入 IP 和房间码
            </Text>
          </View>

          {peerNickname ? (
            <View style={styles.joinedBox}>
              <Ionicons
                name="checkmark-circle"
                size={19}
                color={palette.live}
              />
              <Text style={styles.joinedText}>
                {peerNickname} 已加入房间
              </Text>
            </View>
          ) : (
            <View style={styles.waitingRow}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={styles.waitingForPlayer}>等待玩家加入...</Text>
            </View>
          )}
        </View>

        <PressableScale
          style={styles.ghostWideBtn}
          onPress={handleCancel}
          accessibilityRole="button"
        >
          <Text style={styles.ghostBtnText}>关闭房间</Text>
        </PressableScale>
      </>
    );
  };

  const renderJoining = () => (
    <View style={styles.statePanel}>
      <ActivityIndicator size="large" color={palette.accent} />
      <Text style={styles.stateTitle}>正在连接房间...</Text>
      {joinIp ? <Text style={styles.stateText}>{joinIp}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PressableScale
        style={styles.textBtn}
        onPress={handleCancel}
        accessibilityRole="button"
      >
        <Text style={styles.textBtnText}>取消</Text>
      </PressableScale>
    </View>
  );

  const showTabs = step === "idle";

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <KeyboardAvoidingView style={styles.modalRoot} behavior="padding">
        <SafeAreaView style={styles.safeArea} edges={["left", "right"]}>
          <View style={[styles.page, layout.isTablet && styles.pageTablet]}>
            <View style={{ paddingTop: insets.top }}>
              <View style={styles.header}>
                <BlurView
                  pointerEvents="none"
                  tint="systemChromeMaterialLight"
                  intensity={80}
                  experimentalBlurMethod="dimezisBlurView"
                  style={StyleSheet.absoluteFill}
                />
                <View pointerEvents="none" style={styles.headerHairline} />
                <View style={styles.headerSide}>
                  <PressableScale
                    style={styles.headerIcon}
                    onPress={handleClose}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="返回"
                  >
                    <Ionicons
                      name="chevron-back"
                      size={26}
                      color={palette.accent}
                    />
                  </PressableScale>
                </View>
                <Text style={styles.title}>局域网对战</Text>
                <View style={[styles.headerSide, styles.headerSideRight]}>
                  <PressableScale
                    style={styles.headerIcon}
                    onPress={() =>
                      Alert.alert(
                        "局域网对战提示",
                        "请仅在可信的同一 Wi‑Fi 中使用。房间会向局域网广播昵称、房间名和本机地址；不要在公共网络中创建或加入房间。",
                      )
                    }
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="局域网对战说明"
                  >
                    <Ionicons
                      name="help-circle-outline"
                      size={24}
                      color={palette.accent}
                    />
                  </PressableScale>
                </View>
              </View>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.content,
                { paddingBottom: 20 + insets.bottom },
              ]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.subtitle}>
                确保所有设备连接到同一局域网，即可创建或加入房间进行对战
              </Text>

              {showTabs && (
                <View style={styles.segment}>
                  {[
                    ["create", "创建房间"],
                    ["join", "加入房间"],
                  ].map(([key, label]) => {
                    const active = activeTab === key;
                    return (
                      <PressableScale
                        key={key}
                        haptic="selection"
                        onPress={() => {
                          setActiveTab(key);
                          setError("");
                        }}
                        style={[
                          styles.segmentItem,
                          active && styles.segmentItemActive,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            active && styles.segmentTextActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              )}

              {step === "hosting"
                ? renderHosting()
                : step === "joining"
                  ? renderJoining()
                  : activeTab === "create"
                    ? renderCreate()
                    : renderJoin()}
            </ScrollView>
          </View>

          <Modal visible={scanning} animationType="slide">
            <View style={styles.scannerOverlay}>
              <CameraView
                style={StyleSheet.absoluteFill}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={scanning ? handleScan : undefined}
              />
              <View style={styles.scannerFrame} />
              <PressableScale
                style={[
                  styles.scannerClose,
                  { top: insets.top + 16 },
                ]}
                onPress={() => setScanning(false)}
                accessibilityRole="button"
                accessibilityLabel="关闭扫描"
              >
                <Ionicons name="close-circle" size={46} color="#ffffff" />
              </PressableScale>
              <Text style={styles.scannerHint}>
                将二维码对准框内自动扫描
              </Text>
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
    backgroundColor: palette.bg,
  },
  safeArea: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  page: {
    flex: 1,
    width: "100%",
  },
  pageTablet: {
    maxWidth: 720,
    alignSelf: "center",
  },
  header: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
  },
  headerHairline: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.12)",
  },
  headerSide: {
    width: 64,
    flexDirection: "row",
    alignItems: "center",
  },
  headerSideRight: {
    justifyContent: "flex-end",
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    textAlign: "center",
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 36,
    gap: 16,
  },
  subtitle: {
    color: palette.text2,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    paddingHorizontal: 12,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: palette.fill,
    borderRadius: 10,
    padding: 2,
  },
  segmentItem: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemActive: {
    backgroundColor: palette.surface,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: {
    color: palette.text2,
    fontSize: 14,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: palette.text,
    fontWeight: "600",
  },
  panel: {
    borderRadius: radius.panel,
    backgroundColor: palette.surface,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 24,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  sectionSpacer: {
    flex: 1,
  },
  fieldLabel: {
    color: palette.text2,
    fontSize: 13,
    fontWeight: "500",
  },
  textInputWrap: {
    height: 50,
    borderRadius: 12,
    backgroundColor: palette.bg,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  roomNameInput: {
    flex: 1,
    color: palette.text,
    fontSize: 17,
    paddingVertical: 0,
  },
  inputCount: {
    color: palette.text3,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
    marginLeft: 10,
  },
  error: {
    color: palette.danger,
    fontSize: 13,
  },
  cta: {
    height: 52,
    borderRadius: 16,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    ...shadow.cta,
  },
  ctaDisabled: {
    opacity: 0.4,
  },
  ctaText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  bottomHint: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
  },
  bottomHintText: {
    color: palette.text3,
    fontSize: 12,
    textAlign: "center",
  },
  panelSub: {
    color: palette.text2,
    fontSize: 13,
    lineHeight: 19,
  },
  roomList: {
    gap: 0,
  },
  roomItem: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  roomIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0, 113, 227, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  roomCopy: {
    flex: 1,
  },
  roomName: {
    color: palette.text,
    fontSize: 16,
    fontWeight: "500",
  },
  roomMeta: {
    color: palette.text3,
    fontSize: 13,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  roomJoinText: {
    color: palette.accent,
    fontSize: 15,
    fontWeight: "500",
  },
  roomDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.hairline,
    marginLeft: 46,
  },
  noRooms: {
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  noRoomsText: {
    color: palette.text2,
    fontSize: 13,
  },
  refreshBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: palette.fill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  refreshText: {
    color: palette.accent,
    fontSize: 15,
    fontWeight: "500",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(0, 0, 0, 0.1)",
  },
  dividerText: {
    color: palette.text3,
    fontSize: 13,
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
  },
  ipField: {
    flex: 1,
    height: 50,
    borderRadius: 10,
    backgroundColor: palette.bg,
    color: palette.text,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 2,
    paddingVertical: 0,
  },
  ipDot: {
    color: palette.text3,
    fontSize: 16,
    fontWeight: "600",
    paddingHorizontal: 3,
  },
  scanSquare: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: palette.fill,
    alignItems: "center",
    justifyContent: "center",
  },
  statePanel: {
    minHeight: 340,
    borderRadius: radius.panel,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },
  stateTitle: {
    color: palette.text,
    fontSize: 19,
    fontWeight: "600",
    textAlign: "center",
  },
  stateText: {
    color: palette.text2,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },
  textBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  textBtnText: {
    color: palette.accent,
    fontSize: 16,
    fontWeight: "500",
  },
  ghostWideBtn: {
    height: 50,
    borderRadius: 16,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostBtnText: {
    color: palette.accent,
    fontSize: 16,
    fontWeight: "500",
  },
  createdName: {
    color: palette.text,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  qrWrap: {
    alignSelf: "center",
    padding: 14,
    backgroundColor: "#ffffff",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.hairline,
  },
  ipBox: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: palette.bg,
    alignItems: "center",
    gap: 6,
  },
  ipLabel: {
    color: palette.text2,
    fontSize: 12,
  },
  ipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ipText: {
    color: palette.text,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
  ipHint: {
    color: palette.text3,
    fontSize: 12,
    textAlign: "center",
    lineHeight: 18,
  },
  joinedBox: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "rgba(48, 209, 88, 0.12)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  joinedText: {
    color: palette.text,
    fontSize: 15,
    fontWeight: "500",
  },
  waitingRow: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  waitingForPlayer: {
    color: palette.text2,
    fontSize: 14,
  },
  scannerOverlay: {
    flex: 1,
    backgroundColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
  },
  scannerFrame: {
    width: 240,
    height: 240,
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.9)",
    borderRadius: 20,
  },
  scannerClose: {
    position: "absolute",
    right: 24,
  },
  scannerHint: {
    position: "absolute",
    bottom: 100,
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 15,
    fontWeight: "500",
  },
});
