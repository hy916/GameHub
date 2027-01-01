import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";

import { palette } from "../../../constants/appleTheme";
import {
  getFavorites,
  getPlayCounts,
  getPlayerLevel,
  getRecentGames,
} from "../../../utils/storage";
import {
  AvatarWithFrame,
  Background,
  CollapsedNav,
  GroupPanel,
  LargeTitle,
  PressableRow,
  PressableScale,
} from "../components";
import ThemeToggle from "../../ui/ThemeToggle";
import styles from "../styles";

function ProfileScreen({ profile, setScreen, openCollectionList }) {
  const [summary, setSummary] = useState({
    totalGames: 0,
    favorites: 0,
    recent: 0,
  });
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    "worklet";
    scrollY.set(event.contentOffset.y);
  });

  useEffect(() => {
    let mounted = true;
    Promise.all([getPlayCounts(), getFavorites(), getRecentGames(20)])
      .then(([counts, favorites, recent]) => {
        if (!mounted) return;
        setSummary({
          totalGames: Object.values(counts).reduce(
            (sum, count) => sum + count,
            0,
          ),
          favorites: favorites.length,
          recent: recent.length,
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [profile]);

  const exp = profile?.exp ?? 0;
  const currentLevelExp = exp % 100;
  const expProgress = Math.max(0, Math.min(100, currentLevelExp));
  const openList = openCollectionList ?? ((target) => setScreen(target));

  return (
    <Background edges={["top"]} tight>
      <CollapsedNav scrollY={scrollY} title="我的" />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.profileContent}
        showsVerticalScrollIndicator={false}
      >
        <LargeTitle title="我的" />

        <View style={styles.profilePanel}>
          <AvatarWithFrame profile={profile} size={68} />
          <View style={styles.profileInfo}>
            <View style={styles.profileNameRow}>
              <Text style={styles.profileName} numberOfLines={1}>
                {profile?.nickname || "玩家"}
              </Text>
              <Ionicons
                name={profile?.gender === "女" ? "female" : "male"}
                size={16}
                color={palette.text3}
              />
            </View>
            <Text style={styles.profileLevel}>
              Lv.{getPlayerLevel(exp)} · {currentLevelExp}/100 经验
            </Text>
            <View style={styles.profileExpTrack}>
              <View
                style={[styles.profileExpFill, { width: `${expProgress}%` }]}
              />
            </View>
            <Text style={styles.profileSignature} numberOfLines={2}>
              {profile?.signature ||
                "早呀！新的一天开始啦，希望你能活力满满，把所有目标都拿下"}
            </Text>
          </View>
        </View>

        <View style={styles.proBand}>
          <View style={styles.proBandCopy}>
            <View style={styles.proTitleRow}>
              <Ionicons
                name="sparkles"
                size={15}
                color={palette.accentDark}
              />
              <Text style={styles.proTitle}>PRO 会员</Text>
            </View>
            <Text style={styles.proExpire}>2099.12.31 到期</Text>
          </View>
          <PressableScale
            style={styles.proCta}
            haptic="light"
            onPress={() => setScreen("pro")}
            accessibilityRole="button"
            accessibilityLabel="立即续费"
          >
            <Text style={styles.proCtaText}>立即续费</Text>
          </PressableScale>
        </View>

        <View style={styles.themeCard}>
          <View style={styles.themeCardCopy}>
            <View style={styles.themeCardTitleRow}>
              <Ionicons
                name="color-palette-outline"
                size={16}
                color={palette.accent}
              />
              <Text style={styles.themeCardTitle}>主题风格</Text>
            </View>
            <Text style={styles.themeCardSub}>游戏风 / 极简风</Text>
          </View>
          <ThemeToggle />
        </View>

        <GroupPanel style={styles.profileGroup}>
          <PressableRow
            icon="cloud-outline"
            title="云端账号"
            subtitle="登录后多端同步进度与收藏"
            onPress={() => setScreen("cloud")}
            last
          />
          <PressableRow
            icon="podium-outline"
            title="排行榜"
            subtitle="查看玩家榜单与排名"
            onPress={() => setScreen("rank")}
            last
          />
          <PressableRow
            icon="heart-outline"
            title="我的收藏"
            subtitle="你收藏的游戏都在这里"
            value={String(summary.favorites)}
            onPress={() => openList("favoriteList", "profile")}
            last
          />
          <PressableRow
            icon="time-outline"
            title="最近玩过"
            subtitle="回顾你的精彩对局"
            value={String(summary.recent)}
            onPress={() => openList("recentList", "profile")}
            last
          />
          <PressableRow
            icon="settings-outline"
            title="设置"
            subtitle="账号、隐私、通知等"
            onPress={() => setScreen("profileEdit")}
            last
          />
        </GroupPanel>

        <View style={styles.statsPanel}>
          <View style={styles.statCell}>
            <Text style={styles.statValue}>{profile?.coins ?? 0}</Text>
            <Text style={styles.statLabel}>金币</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statValue}>{exp}</Text>
            <Text style={styles.statLabel}>经验</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statValue}>{summary.totalGames}</Text>
            <Text style={styles.statLabel}>总场次</Text>
          </View>
        </View>
      </Animated.ScrollView>
    </Background>
  );
}

export default ProfileScreen;
