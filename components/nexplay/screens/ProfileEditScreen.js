import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";

import { palette } from "../../../constants/appleTheme";
import { clearLocalData, savePlayerProfile } from "../../../utils/storage";
import {
  AvatarWithFrame,
  Background,
  PressableScale,
  PrimaryButton,
  ScreenNav,
} from "../components";
import styles from "../styles";

function ProfileEditScreen({
  profile,
  setScreen,
  onProfileChange,
  onLocalDataReset,
}) {
  const [draft, setDraft] = useState(() => ({
    nickname: profile?.nickname || "玩家",
    avatarUri: profile?.avatarUri || null,
    gender: profile?.gender === "女" ? "女" : "男",
    signature: profile?.signature || "",
  }));

  useEffect(() => {
    setDraft({
      nickname: profile?.nickname || "玩家",
      avatarUri: profile?.avatarUri || null,
      gender: profile?.gender === "女" ? "女" : "男",
      signature: profile?.signature || "",
    });
  }, [profile]);

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("需要相册权限", "允许访问相册后才能选择头像。");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.length > 0) {
      setDraft((current) => ({
        ...current,
        avatarUri: result.assets[0].uri,
      }));
    }
  };

  const saveProfile = async () => {
    const nextProfile = await savePlayerProfile({
      ...draft,
      nickname: draft.nickname || "玩家",
    });
    onProfileChange?.(nextProfile);
    setScreen("profile");
  };

  const handleClearLocalData = () => {
    Alert.alert(
      "清除本机资料",
      "将删除昵称、头像、收藏、进度和本机游戏存档，且无法恢复。",
      [
        { text: "取消", style: "cancel" },
        {
          text: "清除",
          style: "destructive",
          onPress: async () => {
            try {
              await clearLocalData();
              onLocalDataReset?.();
            } catch {
              Alert.alert("清除失败", "本机数据暂时无法清除，请稍后重试。");
            }
          },
        },
      ],
    );
  };

  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="编辑资料" onBack={() => setScreen("profile")} />
      <ScrollView
        contentContainerStyle={styles.editContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.editAvatarWrap}>
          <PressableScale
            onPress={pickAvatar}
            activeScale={0.96}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="选择头像"
          >
            <AvatarWithFrame
              profile={{ ...profile, avatarUri: draft.avatarUri }}
              size={96}
            />
            <View style={styles.editAvatarBadge}>
              <Ionicons name="camera" size={15} color="#ffffff" />
            </View>
          </PressableScale>
          <Text style={styles.editAvatarHint}>点击更换头像</Text>
        </View>

        <View style={styles.formPanel}>
          <View style={styles.formBlock}>
            <View style={styles.formLabelRow}>
              <Text style={styles.formLabel}>昵称</Text>
              <Text style={styles.formCount}>
                {draft.nickname.length}/6
              </Text>
            </View>
            <TextInput
              value={draft.nickname}
              onChangeText={(value) =>
                setDraft((current) => ({
                  ...current,
                  nickname: value.slice(0, 6),
                }))
              }
              maxLength={6}
              style={styles.formInput}
              placeholder="输入昵称"
              placeholderTextColor={palette.text3}
              returnKeyType="done"
              accessibilityLabel="昵称"
            />
          </View>

          <View style={styles.formDivider} />

          <View style={styles.formBlock}>
            <Text style={styles.formLabel}>性别</Text>
            <View style={styles.segment}>
              {["男", "女"].map((gender) => {
                const selected = draft.gender === gender;
                return (
                  <PressableScale
                    key={gender}
                    haptic="selection"
                    onPress={() =>
                      setDraft((current) => ({ ...current, gender }))
                    }
                    style={[
                      styles.segmentItem,
                      selected && styles.segmentItemActive,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Ionicons
                      name={gender === "女" ? "female" : "male"}
                      size={14}
                      color={selected ? palette.text : palette.text2}
                    />
                    <Text
                      style={[
                        styles.segmentText,
                        selected && styles.segmentTextActive,
                      ]}
                    >
                      {gender}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>

          <View style={styles.formDivider} />

          <View style={styles.formBlock}>
            <View style={styles.formLabelRow}>
              <Text style={styles.formLabel}>个性签名</Text>
              <Text style={styles.formCount}>
                {draft.signature.length}/30
              </Text>
            </View>
            <TextInput
              value={draft.signature}
              onChangeText={(value) =>
                setDraft((current) => ({
                  ...current,
                  signature: value.slice(0, 30),
                }))
              }
              maxLength={30}
              multiline
              style={[styles.formInput, styles.formInputMulti]}
              placeholder="写一句自己的游戏宣言"
              placeholderTextColor={palette.text3}
              accessibilityLabel="个性签名"
            />
          </View>
        </View>

        <PrimaryButton onPress={saveProfile} style={styles.saveProfileButton}>
          保存资料
        </PrimaryButton>

        <PressableScale
          style={styles.destructiveRow}
          haptic="medium"
          onPress={handleClearLocalData}
          accessibilityRole="button"
        >
          <Text style={styles.destructiveText}>清除本机资料与存档</Text>
        </PressableScale>
      </ScrollView>
    </Background>
  );
}

export default ProfileEditScreen;
