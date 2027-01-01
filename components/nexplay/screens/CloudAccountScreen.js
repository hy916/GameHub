import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { palette } from "../../../constants/appleTheme";
import { Background, PressableScale, PrimaryButton, ScreenNav } from "../components";
import styles from "../styles";
import {
  isCloudLoggedIn,
  login,
  logout,
  pullAndMerge,
  register,
} from "../../../utils/cloudSync";
import { getPlayerProfile } from "../../../utils/storage";
import { api } from "../../../utils/api";
import {
  clearCloudBaseUrl,
  getCloudBaseUrl,
  saveCloudBaseUrl,
} from "../../../utils/cloudConfig";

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
  const [serverUrl, setServerUrl] = useState("");
  const [serverMsg, setServerMsg] = useState("");
  const [testing, setTesting] = useState(false);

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

  // 载入当前解析后的基地址（自动探测 / 已保存 / 默认）
  const loadResolvedServer = useCallback(async () => {
    try {
      setServerUrl(await getCloudBaseUrl());
    } catch {
      /* 忽略 */
    }
  }, []);

  useEffect(() => {
    loadResolvedServer();
  }, [loadResolvedServer]);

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

  const switchMode = useCallback((next) => {
    setMode(next);
    setError("");
    setNotice("");
  }, []);

  const handleSaveServer = useCallback(async () => {
    const v = serverUrl.trim();
    if (!/^https?:\/\/[^\s/]+/i.test(v)) {
      setServerMsg("请填写完整地址，如 http://192.168.1.10:3001/api");
      return;
    }
    await saveCloudBaseUrl(v);
    await loadResolvedServer();
    setServerMsg("已保存，立即生效");
  }, [serverUrl, loadResolvedServer]);

  const handleTestServer = useCallback(async () => {
    setTesting(true);
    setServerMsg("");
    try {
      const r = await api.pingHealth();
      setServerMsg(
        r.ok
          ? `连接成功（HTTP ${r.status}）`
          : `服务器可达但返回 ${r.status}，请确认地址是否正确`,
      );
    } catch {
      setServerMsg("连不上：请检查地址、是否同一网段、后端是否已启动");
    } finally {
      setTesting(false);
    }
  }, []);

  const handleResetServer = useCallback(async () => {
    await clearCloudBaseUrl();
    await loadResolvedServer();
    setServerMsg("已恢复自动探测（默认连本机后端）");
  }, [loadResolvedServer]);

  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="云端账号" onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.cloudContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.cloudHero}>
          <View style={styles.cloudIconWrap}>
            <Ionicons
              name={loggedInUser ? "cloud-done" : "cloud-outline"}
              size={34}
              color={palette.accent}
            />
          </View>
          <Text style={styles.cloudSubtitle}>
            {loggedInUser
              ? `已登录：${loggedInUser}`
              : "登录后，你的资料、收藏和成绩会在多设备间同步"}
          </Text>
        </View>

        {notice ? (
          <View style={styles.cloudNotice}>
            <Text style={styles.cloudNoticeText}>{notice}</Text>
            {syncing ? (
              <ActivityIndicator
                color={palette.accent}
                style={{ marginTop: 8 }}
                size="small"
              />
            ) : null}
          </View>
        ) : null}

        {loggedInUser ? (
          <PressableScale
            style={styles.cloudLogout}
            haptic="medium"
            onPress={handleLogout}
            accessibilityRole="button"
          >
            <Text style={styles.cloudLogoutText}>退出登录</Text>
          </PressableScale>
        ) : (
          <View style={styles.cloudForm}>
            <View style={styles.segment}>
              {[
                ["login", "登录"],
                ["register", "注册"],
              ].map(([key, label]) => {
                const active = mode === key;
                return (
                  <PressableScale
                    key={key}
                    haptic="selection"
                    onPress={() => switchMode(key)}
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

            <View style={styles.formPanel}>
              <TextInput
                style={styles.cloudInput}
                value={username}
                onChangeText={(v) => setUsername(v.slice(0, 32))}
                placeholder="用户名（字母/数字/下划线）"
                placeholderTextColor={palette.text3}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="用户名"
              />
              <View style={styles.cloudInputDivider} />
              <TextInput
                style={styles.cloudInput}
                value={password}
                onChangeText={setPassword}
                placeholder="密码（至少 6 位）"
                placeholderTextColor={palette.text3}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="密码"
              />
              {mode === "register" ? (
                <>
                  <View style={styles.cloudInputDivider} />
                  <TextInput
                    style={styles.cloudInput}
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="确认密码"
                    placeholderTextColor={palette.text3}
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="确认密码"
                  />
                  <View style={styles.cloudInputDivider} />
                  <TextInput
                    style={styles.cloudInput}
                    value={nickname}
                    onChangeText={(v) => setNickname(v.slice(0, 6))}
                    placeholder="昵称（可选，默认同用户名）"
                    placeholderTextColor={palette.text3}
                    maxLength={6}
                    accessibilityLabel="昵称"
                  />
                </>
              ) : null}
            </View>

            {error ? <Text style={styles.cloudError}>{error}</Text> : null}

            <PrimaryButton
              onPress={handleSubmit}
              disabled={loading}
              style={styles.cloudSubmit}
            >
              {loading
                ? "请稍候…"
                : mode === "register"
                  ? "注册并登录"
                  : "登录"}
            </PrimaryButton>

            <Text style={styles.cloudOfflineHint}>
              未联网或不想登录也能正常玩：本机进度优先保存，登录后自动补传云端。
            </Text>
          </View>
        )}

        <View style={styles.serverCard}>
          <View style={styles.serverHeader}>
            <Ionicons
              name="server-outline"
              size={15}
              color={palette.text2}
            />
            <Text style={styles.serverTitle}>服务器地址</Text>
          </View>
          <Text style={styles.serverHint}>
            真机联调时改成电脑局域网 IP（如 http://192.168.1.10:3001/api），与后端同一网络。
          </Text>
          <TextInput
            style={styles.serverInput}
            value={serverUrl}
            onChangeText={setServerUrl}
            placeholder="http://192.168.1.10:3001/api"
            placeholderTextColor={palette.text3}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="服务器地址"
          />
          <View style={styles.serverBtns}>
            <PressableScale
              style={styles.serverBtn}
              onPress={handleSaveServer}
              accessibilityRole="button"
            >
              <Text style={styles.serverBtnText}>保存</Text>
            </PressableScale>
            <PressableScale
              style={styles.serverBtn}
              onPress={handleTestServer}
              disabled={testing}
              accessibilityRole="button"
            >
              {testing ? (
                <ActivityIndicator color={palette.accent} size="small" />
              ) : (
                <Text style={styles.serverBtnText}>测试连接</Text>
              )}
            </PressableScale>
            <PressableScale
              style={styles.serverBtnGhost}
              onPress={handleResetServer}
              accessibilityRole="button"
            >
              <Text style={styles.serverBtnGhostText}>自动</Text>
            </PressableScale>
          </View>
          {serverMsg ? (
            <Text style={styles.serverMsg}>{serverMsg}</Text>
          ) : null}
        </View>
      </ScrollView>
    </Background>
  );
}

export default CloudAccountScreen;
