/**
 * App.js
 * ------------------------------------------------------------
 * React Native 页面入口。
 *
 * 这个文件只负责：
 * - 显示 GLView
 * - 显示分数 UI
 * - 显示 Game Over 遮罩
 * - 接收手势输入
 * - 调用 game/createTempleRunGame.js 提供的游戏控制方法
 *
 * 真正的 Three.js 游戏逻辑已经拆到 game/createTempleRunGame.js。
 */
import { GLView } from "expo-gl";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { sharedStyles } from "../../../constants/gameStyles";

import GameHeader from "../../../components/game/GameHeader";
import GameResultOverlay from "../../../components/game/GameResultOverlay";
import PanGestureView from "../../../components/game/PanGestureView";
import { createTempleRunGame } from "./createTempleRunGame";

export default function App() {
  /** 保存游戏实例，不放 state，避免每帧触发 React 渲染。 */
  const gameRef = useRef(null);

  /** UI 分数。游戏内部也有分数，这里只是展示用。 */
  const [score, setScore] = useState(0);

  /** 是否显示 Game Over 遮罩。 */
  const [gameOver, setGameOver] = useState(false);

  /**
   * 组件卸载时释放 Three.js 资源。
   *
   * 如果没有这一步，切换页面后 requestAnimationFrame 可能还在跑，
   * GPU 资源也可能没有释放。
   */
  useEffect(() => {
    return () => {
      gameRef.current?.dispose?.();
      gameRef.current = null;
    };
  }, []);

  /**
   * 手势控制。
   *
   * 左滑：左移
   * 右滑：右移
   * 上滑：跳跃
   * 下滑：滑铲
   */
  const swipeHandlers = useMemo(
    () => ({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,
      onPanResponderRelease: (_, g) => {
        const game = gameRef.current;
        if (!game || game.gameOver) return;

        const absX = Math.abs(g.dx);
        const absY = Math.abs(g.dy);

        /** 横向滑动优先判断换道。 */
        if (absX > absY) {
          if (g.dx > 15) game.moveRight();
          else if (g.dx < -15) game.moveLeft();
        } else {
          /** 纵向滑动判断跳跃/滑铲。 */
          if (g.dy < -15) game.jump();
          else if (g.dy > 15) game.slide();
        }
      },
    }),
    [],
  );

  /** 点击重新开始。 */
  const resetGame = () => {
    gameRef.current?.reset();
    setScore(0);
    setGameOver(false);
  };

  /**
   * GLView 创建 WebGL 上下文后会调用这里。
   *
   * 注意：如果 GLView 因为热更新或页面重建再次创建，
   * 先 dispose 旧实例，再创建新实例。
   */
  const onContextCreate = async (gl) => {
    gameRef.current?.dispose?.();

    gameRef.current = await createTempleRunGame(gl, {
      onScoreChange: setScore,
      onGameOver: () => setGameOver(true),
    });
  };

  const handleBack = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader title="疯狂酷跑" onBack={handleBack} onRestart={resetGame} />
      <PanGestureView style={styles.gameWrap} handlers={swipeHandlers}>
        <GLView style={styles.game} onContextCreate={onContextCreate} />

        {/* HUD 不需要响应点击，所以 pointerEvents 设置为 none。 */}
        <View style={styles.hud} pointerEvents="none">
          <Text style={styles.score}>Score: {score}</Text>
          <Text style={styles.tip}>左滑右滑换道 / 上滑跳跃 / 下滑滑铲</Text>
        </View>

        {gameOver && (
          <GameResultOverlay
            result="lose"
            title="Game Over"
            onClose={() => setGameOver(false)}
            reward={{ coins: 5, exp: 5 }}
            persistReward
            stats={[{ label: "Score", value: score }]}
            primaryLabel="重新开始"
            onPrimaryPress={resetGame}
            secondaryLabel="返回首页"
            onSecondaryPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          />
        )}
      </PanGestureView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: sharedStyles.container,
  gameWrap: { flex: 1 },
  game: { flex: 1 },
  hud: {
    position: "absolute",
    top: 10,
    left: 20,
  },
  score: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "bold",
  },
  tip: {
    color: "#fff",
    fontSize: 14,
    marginTop: 6,
  },
  overlay: {
    position: "absolute",
    inset: 0,
    backgroundColor: "rgba(0,0,0,0.65)",
    alignItems: "center",
    justifyContent: "center",
  },
  gameOver: {
    color: "#fff",
    fontSize: 42,
    fontWeight: "bold",
    marginBottom: 12,
  },
  finalScore: {
    color: "#fff",
    fontSize: 24,
    marginBottom: 30,
  },
  restart: {
    backgroundColor: "#ff3333",
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 12,
  },
  restartText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
  },
});
