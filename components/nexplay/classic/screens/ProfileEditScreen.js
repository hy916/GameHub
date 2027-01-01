import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Alert, Image, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";

import { clearLocalData, savePlayerProfile } from "../../../../utils/storage";
import { AvatarWithFrame, Background, FieldLabel, PrimaryButton } from "../components";
import { neon, profileArt } from "../constants";
import styles from "../styles";

function ProfileEditScreen({ profile, setScreen, onProfileChange, onLocalDataReset }) {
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
    Alert.alert("清除本机资料", "将删除昵称、头像、收藏、进度和本机游戏存档，且无法恢复。", [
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
    ]);
  };

  return (
    <Background>
      <View style={styles.editHeader}>
        <TouchableOpacity
          onPress={() => setScreen("profile")}
          style={styles.detailIconButton}
        >
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.editPageTitle}>编辑资料</Text>
        <View style={styles.detailIconButton} />
      </View>
      <ScrollView
        contentContainerStyle={styles.editContent}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={pickAvatar}
          accessibilityLabel="选择头像"
          style={styles.editAvatarTap}
        >
          <AvatarWithFrame
            profile={{ ...profile, avatarUri: draft.avatarUri }}
            size={118}
          />
          <View style={styles.editAvatarBadge}>
            <Ionicons name="image-outline" size={18} color="#fff" />
          </View>
        </TouchableOpacity>
        <FieldLabel text="昵称" count={`${draft.nickname.length}/6`} />
        <TextInput
          value={draft.nickname}
          onChangeText={(value) =>
            setDraft((current) => ({ ...current, nickname: value.slice(0, 6) }))
          }
          maxLength={6}
          style={styles.editTextInput}
          placeholder="输入昵称"
          placeholderTextColor={neon.muted}
        />
        <FieldLabel text="性别" />
        <View style={styles.genderRow}>
          {[
            ["男", profileArt.male],
            ["女", profileArt.female],
          ].map(([gender, icon]) => {
            const selected = draft.gender === gender;
            return (
              <TouchableOpacity
                key={gender}
                activeOpacity={0.82}
                onPress={() => setDraft((current) => ({ ...current, gender }))}
                style={[styles.genderOption, selected && styles.genderSelected]}
              >
                <Image source={icon} style={styles.genderIcon} />
                <Text
                  style={[
                    styles.genderText,
                    selected && styles.genderTextSelected,
                  ]}
                >
                  {gender}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <FieldLabel text="个性签名" count={`${draft.signature.length}/30`} />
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
          style={[styles.editTextInput, styles.signatureInput]}
          placeholder="写一句自己的游戏宣言"
          placeholderTextColor={neon.muted}
        />
        <PrimaryButton onPress={saveProfile} style={styles.saveProfileButton}>
          保存资料
        </PrimaryButton>
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleClearLocalData}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutButtonText}>清除本机资料与存档</Text>
        </TouchableOpacity>
      </ScrollView>
    </Background>
  );
}

export default ProfileEditScreen;
