import { AntDesign, Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Image, ScrollView, Text, TouchableOpacity, View } from "react-native";
import {
  getFavorites,
  getPlayCounts,
  getPlayerLevel,
  getRecentGames,
} from "../../../utils/storage";
import {
  AssetIcon,
  AvatarWithFrame,
  Background,
  Gradient,
  Stat,
  getGenderIcon,
} from "../components";
import { neon, profileArt } from "../constants";
import styles from "../styles";

function ProfileScreen({ profile, setScreen, openCollectionList }) {
  const [summary, setSummary] = useState({
    totalGames: 0,
    favorites: 0,
    recent: 0,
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
    <Background tight>
      <ScrollView
        contentContainerStyle={styles.profileContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileHead}>
          <AvatarWithFrame profile={profile} size={86} />
          <View style={styles.profileInfo}>
            <View style={styles.profileNameRow}>
              <View style={styles.profileNameGroup}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {profile?.nickname || "玩家"}
                </Text>
                <Image
                  source={getGenderIcon(profile?.gender)}
                  style={styles.profileGenderIcon}
                />
              </View>
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => setScreen("profileEdit")}
                accessibilityLabel="编辑资料"
                style={styles.profileEditInfoButton}
              >
                <AntDesign name="form" size={14} color="#fff" />
                <Text style={styles.profileEditInfoText}>编辑</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.vipPill}>Lv.{getPlayerLevel(exp)}</Text>
              <View style={styles.profileExpBox}>
                <Text style={styles.profileExpText}>{currentLevelExp}/100</Text>
                <View style={styles.profileExpTrack}>
                  <Gradient
                    style={[
                      styles.profileExpFill,
                      { width: `${expProgress}%` },
                    ]}
                    radius={3}
                    colors={["#1fcfff", "#855cff"]}
                  />
                </View>
              </View>
            </View>
            <Text style={styles.profileSignature} numberOfLines={2}>
              {profile?.signature ||
                "早呀！新的一天开始啦，希望你能活力满满\n把所有目标都拿下"}
            </Text>
          </View>
        </View>
        <LinearGradient
          colors={["#3b2108", "#c78227", "#412101"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.card}
        >
          {/* 左侧 */}
          <View style={styles.left}>
            <View style={styles.titleRow}>
              <Ionicons name="diamond" size={24} color="#F6B531" />
              <Text style={styles.title}>PRO 会员</Text>
            </View>

            <View style={styles.expireRow}>
              <Text style={styles.star}>✦</Text>
              <Text style={styles.expireText}>2099.12.31 到期</Text>
            </View>
          </View>

          {/* 按钮 */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setScreen("pro")}
          >
            <LinearGradient
              colors={["#ffe293", "#ff9915"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.button}
            >
              <Text style={styles.buttonText}>立即续费</Text>
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
        <View style={styles.profileStats}>
          <Stat
            icon={profileArt.coin}
            label="金币"
            value={profile?.coins ?? 0}
          />
          <Stat icon={profileArt.exp} label="经验" value={profile?.exp ?? 0} />
          <Stat
            icon={profileArt.total}
            label="总场次"
            value={summary.totalGames}
          />
        </View>
        {[
          [
            "排行榜",
            "查看玩家榜单与排名",
            profileArt.rank,
            "",
            () => setScreen("rank"),
          ],
          [
            "我的收藏",
            "你收藏的游戏都在这里",
            profileArt.favorite,
            String(summary.favorites),
            () => openList("favoriteList", "profile"),
          ],
          [
            "最近玩过",
            "回顾你的精彩对局",
            profileArt.recent,
            String(summary.recent),
            () => openList("recentList", "profile"),
          ],
          ["设置", "账号、隐私、通知等", profileArt.settings, ""],
        ].map(([label, subtitle, iconSource, extra, action]) => (
          <TouchableOpacity
            key={label}
            style={styles.profileRow}
            onPress={action}
          >
            <AssetIcon
              source={iconSource}
              size={34}
              style={styles.profileAssetIcon}
            />
            <View style={styles.profileRowCopy}>
              <Text style={styles.profileRowText}>{label}</Text>
              <Text style={styles.profileRowSub}>{subtitle}</Text>
            </View>
            <Text style={styles.profileRowExtra}>{extra}</Text>
            <Ionicons name="chevron-forward" size={18} color={neon.muted} />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </Background>
  );
}

export default ProfileScreen;
