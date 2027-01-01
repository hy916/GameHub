import { Image } from "expo-image";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import {
  Background,
  GlassSurface,
  PressableScale,
  ScreenNav,
  getAvatarSource,
} from "../components";
import { ranking } from "../constants";
import styles from "../styles";

function RankingScreen({ profile, setScreen }) {
  const [tab, setTab] = useState("global");
  const profileName = profile?.nickname || "玩家";
  const visibleRanking = ranking.map(([name, score]) => [
    name === "玩家" ? profileName : name,
    score,
  ]);
  const myRankIndex = visibleRanking.findIndex(
    ([name]) => name === profileName,
  );
  const myScore = visibleRanking[myRankIndex]?.[1] ?? 0;
  const rows = tab === "global" ? visibleRanking : [];

  return (
    <Background edges={["bottom"]}>
      <ScreenNav title="排行榜" onBack={() => setScreen?.("profile")} />
      <View style={styles.segment}>
        {[
          ["global", "全球榜"],
          ["friends", "好友榜"],
        ].map(([key, label]) => {
          const active = tab === key;
          return (
            <PressableScale
              key={key}
              haptic="selection"
              onPress={() => setTab(key)}
              style={[styles.segmentItem, active && styles.segmentItemActive]}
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

      <ScrollView
        contentContainerStyle={styles.rankListContent}
        showsVerticalScrollIndicator={false}
      >
        {rows.length ? (
          <View style={styles.panel}>
            {rows.map(([name, score], i) => {
              const isMe = name === profileName;
              return (
                <View key={name}>
                  <View
                    style={[styles.rankRow, isMe && styles.rankRowMe]}
                  >
                    <Text style={styles.rankNo}>{i + 1}</Text>
                    <Image
                      source={
                        isMe
                          ? getAvatarSource(profile)
                          : getAvatarSource(null)
                      }
                      style={styles.rankAvatar}
                      contentFit="cover"
                    />
                    <Text
                      style={[styles.rankName, isMe && styles.rankNameMe]}
                      numberOfLines={1}
                    >
                      {name}
                    </Text>
                    <Text
                      style={[
                        styles.rankScore,
                        isMe && styles.rankNameMe,
                      ]}
                    >
                      {score}
                    </Text>
                  </View>
                  {i < rows.length - 1 ? (
                    <View style={styles.rankDivider} />
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.rankEmpty}>
            <Text style={styles.libraryEmptyTitle}>还没有好友上榜</Text>
            <Text style={styles.libraryEmptyText}>
              邀请好友一起玩后会显示在这里
            </Text>
          </View>
        )}
      </ScrollView>

      <GlassSurface style={styles.myRankBar}>
        <View style={styles.myRankInner}>
          <View>
            <Text style={styles.myRankLabel}>我的排名</Text>
            <Text style={styles.myRankValue}>
              {myRankIndex >= 0 ? `第 ${myRankIndex + 1} 名` : "未上榜"}
            </Text>
          </View>
          <Text style={styles.myRankScore}>{myScore} 分</Text>
        </View>
      </GlassSurface>
    </Background>
  );
}

export default RankingScreen;
