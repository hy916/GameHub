import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Background } from "../components";
import { neon } from "../constants";
import {
  isCloudLoggedIn,
  login,
  logout,
  pullAndMerge,
  register,
} from "../../../utils/cloudSync";
import { getPlayerProfile } from "../../../utils/storage";
import { api } from "../../../utils/api";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;

function CloudAccountScreen({ setScreen, onProfileChange, onSynced }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loggedInUser, setLoggedInUser] = useState("");

  const refreshLoggedIn = useCallback(async () => {
    try {
      const ok = await isCloudLoggedIn();
      if (!ok) {
        setLoggedInUser("");
        return;
      }
      // 试探性确认令牌有效（失效会自动刷新一次）
      const me = await api.me();
      setLoggedInUser(me?.user?.username || "已登录");
    } catch {
      setLoggedInUser("");
    }
  }, []);

  useEffect(() => {
    refreshLoggedIn();
  }, [refreshLoggedIn]);

  const goBack = useCallback(() => setScreen?.("profile"), [setScreen]);

  const afterAuth = useCallback(
    async (userName) => {
      setLoggedInUser(userName || "已登录");
      setNotice("登录成功，正在合并云端进度…");
      setSyncing(true);
      try {
        const merged = await pullAndMerge();
        const p = await getPlayerProfile();
        onProfileChange?.(p);
        onSynced?.();
        setNotice(
          merged ? "已合并云端资料、收藏与成绩" : "已连接云端（本地优先，离线数据保留）",
        );
      } catch {
        setNotice("已登录，但云端合并失败（离线也不影响本地游玩）");
      } finally {
        setSyncing(false);
      }
    },
    [onProfileChange, onSynced],
  );

  const handleSubmit = useCallback(async () => {
    setError("");
    setNotice("");
    const u = username.trim();
    if (!USERNAME_RE.test(u)) {
      setError("用户名需为 3-32 位字母、数字或下划线");
      return;
    }
    if (String(password).length < 6) {
      setError("密码至少 6 位");
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setLoading(true);
    try {
      const result =
        mode === "register"
          ? await register(u, password, nickname.trim() || u)
          : await login(u, password);
      await afterAuth(result?.user?.username || u);
    } catch (err) {
      setError(err?.message || "操作失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, [afterAuth, confirm, mode, nickname, password, register, login, username]);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
    } catch {
      /* 忽略 */
    }
    setLoggedInUser("");
    setNotice("已退出云端账号，本地数据完整保留");
    setUsername("");
    setPassword("");
    setConfirm("");
    setNickname("");
  }, []);

  const switchMode = useCallback(
    (next) => {
      setMode(next);
      setError("");
      setNotice("");
    },
    [],
  );

  return (
    <Background tight tabletInset>
      <SafeAreaView style={localStyles.safe} edges={["top", "bottom"]}>
        <View style={localStyles.header}>
          <TouchableOpacity onPress={goBack} hitSlop={10} style={localStyles.back}>
            <Ionicons name="chevron-back" size={24} color="#ffffff" />
          </TouchableOpacity>
          <Text style={localStyles.title}>云端账号</Text>
          <View style={localStyles.back} />
        </View>

        <ScrollView
          contentContainerStyle={localStyles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={localStyles.iconWrap}>
            <Ionicons
              name={loggedInUser ? "cloud-done" : "cloud-outline"}
              size={54}
              color={loggedInUser ? "#1fcfff" : neon.muted}
            />
          </View>
          <Text style={localStyles.subtitle}>
            {loggedInUser
              ? `已登录：${loggedInUser}`
              : "登录后，你的资料、收藏和成绩会在多设备间同步"}
          </Text>

          {notice ? (
            <View style={localStyles.notice}>
              <Text style={localStyles.noticeText}>{notice}</Text>
              {syncing ? (
                <ActivityIndicator
                  color="#1fcfff"
                  style={{ marginTop: 8 }}
                  size="small"
                />
              ) : null}
            </View>
          ) : null}

          {loggedInUser ? (
            <TouchableOpacity
              style={localStyles.logoutBtn}
              onPress={handleLogout}
              activeOpacity={0.8}
            >
              <Text style={localStyles.logoutText}>退出登录</Text>
            </TouchableOpacity>
          ) : (
            <View style={localStyles.form}>
              <View style={localStyles.tabs}>
                {[
                  ["login", "登录"],
                  ["register", "注册"],
                ].map(([key, label]) => (
                  <TouchableOpacity
                    key={key}
                    style={[
                      localStyles.tab,
                      mode === key && localStyles.tabActive,
                    ]}
                    onPress={() => switchMode(key)}
                  >
                    <Text
                      style={[
                        localStyles.tabText,
                        mode === key && localStyles.tabTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={localStyles.input}
                value={username}
                onChangeText={(v) => setUsername(v.slice(0, 32))}
                placeholder="用户名（字母/数字/下划线）"
                placeholderTextColor={neon.muted}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextInput
                style={localStyles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="密码（至少 6 位）"
                placeholderTextColor={neon.muted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              {mode === "register" ? (
                <>
                  <TextInput
                    style={localStyles.input}
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="确认密码"
                    placeholderTextColor={neon.muted}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TextInput
                    style={localStyles.input}
                    value={nickname}
                    onChangeText={(v) => setNickname(v.slice(0, 6))}
                    placeholder="昵称（可选，默认同用户名）"
                    placeholderTextColor={neon.muted}
                    maxLength={6}
                  />
                </>
              ) : null}

              {error ? <Text style={localStyles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={[localStyles.submit, loading && localStyles.submitDisabled]}
                onPress={handleSubmit}
                disabled={loading}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={["#1fcfff", "#855cff"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={localStyles.submitGradient}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={localStyles.submitText}>
                      {mode === "register" ? "注册并登录" : "登录"}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <Text style={localStyles.offlineHint}>
                未联网或不想登录也能正常玩：本机进度优先保存，登录后自动补传云端。
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={localStyles.backRow}
            onPress={goBack}
            activeOpacity={0.7}
          >
            <Text style={localStyles.backText}>返回「我的」</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Background>
  );
}

export default CloudAccountScreen;

const localStyles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  back: { width: 32, alignItems: "center", justifyContent: "center" },
  title: { color: "#f8fbff", fontSize: 18, fontWeight: "800" },
  content: { padding: 20, paddingBottom: 40, alignItems: "center" },
  iconWrap: {
    marginTop: 8,
    marginBottom: 10,
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(31,207,255,0.1)",
  },
  subtitle: {
    color: "#c4cce3",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 14,
    paddingHorizontal: 8,
  },
  notice: {
    width: "100%",
    backgroundColor: "rgba(31,207,255,0.12)",
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  noticeText: { color: "#bfeaff", fontSize: 13, textAlign: "center" },
  form: { width: "100%" },
  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 9 },
  tabActive: { backgroundColor: "rgba(31,207,255,0.18)" },
  tabText: { color: "#aab5d5", fontSize: 14, fontWeight: "700" },
  tabTextActive: { color: "#f8fbff" },
  input: {
    backgroundColor: "rgba(255,255,255,0.07)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    color: "#f8fbff",
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  errorText: { color: "#ff9cab", fontSize: 13, fontWeight: "700", marginBottom: 10 },
  submit: { borderRadius: 14, marginTop: 4 },
  submitDisabled: { opacity: 0.6 },
  submitGradient: {
    alignItems: "center",
    borderRadius: 14,
    justifyContent: "center",
    minHeight: 48,
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  offlineHint: {
    color: "#8b96b8",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
    textAlign: "center",
  },
  logoutBtn: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,100,122,0.5)",
    paddingVertical: 14,
    alignItems: "center",
  },
  logoutText: { color: "#ff9cab", fontSize: 15, fontWeight: "800" },
  backRow: { marginTop: 22, paddingVertical: 8 },
  backText: { color: "#71cfff", fontSize: 14, fontWeight: "700" },
});
