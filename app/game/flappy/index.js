import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";
import { sharedStyles } from "../../../constants/gameStyles";
import {
  loadGameSoundAsync,
  replayGameSoundAsync,
  unloadGameSoundsAsync,
} from "../../../utils/gameAudio";
import {
  addGameReward,
  getGameBestScore,
  saveGameBestScore,
} from "../../../utils/storage";

const BASE_W = 288;
const BASE_H = 505;
const HEADER_HEIGHT = 44;
const GROUND_Y = 393;
const GROUND_H = 112;
const BIRD_W = 34;
const BIRD_H = 24;
const BIRD_X = 50;
const PIPE_W = 54;
const PIPE_H = 320;
const PIPE_GAP = 150;
const PIPE_DIFFICULTY = 100;
const PIPE_INTERVAL = 0.9;
const GAME_SPEED = 200;
const BG_MENU_SPEED = 10;
const GROUND_MENU_SPEED = 100;
const GRAVITY = 1150;
const FLAP_VELOCITY = -350;
const FONT_SIZE = 72;
const FONT_IMAGE_W = 399;
const FONT_IMAGE_H = 512;
const BIRD_FRAME_MS = 1000 / 12;

const ASSETS = {
  background: require("./assets/background.png"),
  bird: require("./assets/bird.png"),
  font: require("./assets/fonts/flappyfont/flappyfont.png"),
  gameOver: require("./assets/gameover.png"),
  getReady: require("./assets/get-ready.png"),
  ground: require("./assets/ground.png"),
  instructions: require("./assets/instructions.png"),
  pipes: require("./assets/pipes.png"),
  scoreBoard: require("./assets/scoreboard.png"),
  startButton: require("./assets/start-button.png"),
  title: require("./assets/title.png"),
};

const SOUNDS = {
  flap: require("./assets/flap.wav"),
  ground: require("./assets/ouch.wav"),
  pipe: require("./assets/pipe-hit.wav"),
  score: require("./assets/score.wav"),
};

const DIGITS = {
  0: { x: 339, y: 262, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  1: { x: 266, y: 262, width: 27, height: 63, xoffset: -3, yoffset: 0, xadvance: 26 },
  2: { x: 287, y: 327, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  3: { x: 295, y: 262, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  4: { x: 331, y: 197, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  5: { x: 334, y: 132, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  6: { x: 344, y: 67, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  7: { x: 355, y: 2, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  8: { x: 287, y: 392, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
  9: { x: 331, y: 327, width: 42, height: 63, xoffset: -3, yoffset: 0, xadvance: 41 },
};

function mod(value, size) {
  return ((value % size) + size) % size;
}

function createRuntime(bestScore = 0, phase = "menu") {
  return {
    phase,
    score: 0,
    bestScore,
    birdY: 150,
    birdVelocity: 0,
    birdAngle: 0,
    birdFrame: 0,
    birdFrameElapsed: 0,
    bgOffset: 0,
    groundOffset: 0,
    pipeElapsed: 0,
    nextPipeId: 1,
    pipes: [],
    titleTime: 0,
    hasHitGround: false,
    rewardGiven: false,
    lastTick: Date.now(),
  };
}

function resetPlayState(game, phase = "ready") {
  const bestScore = game.bestScore;
  Object.assign(game, createRuntime(bestScore, phase));
}

function createSnapshot(game) {
  return {
    ...game,
    pipes: game.pipes.map((pipe) => ({ ...pipe })),
  };
}

function spawnPipe(game) {
  const range = BASE_H - GROUND_H - PIPE_DIFFICULTY - PIPE_GAP;
  const position = 50 + Math.floor(range * Math.random());
  game.pipes.push({
    id: game.nextPipeId,
    x: BASE_W,
    topY: position - PIPE_H,
    bottomY: position + PIPE_GAP,
    scored: false,
  });
  game.nextPipeId += 1;
}

function rectsOverlap(a, b) {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function birdRect(game) {
  return {
    left: BIRD_X - BIRD_W / 2,
    top: game.birdY - BIRD_H / 2,
    width: BIRD_W,
    height: BIRD_H,
  };
}

function setBestScore(game) {
  if (game.score <= game.bestScore) return;
  game.bestScore = game.score;
  saveGameBestScore("flappy", game.bestScore).catch(() => {});
}

function awardGame(game) {
  if (game.rewardGiven) return;
  game.rewardGiven = true;
  addGameReward({ coins: 5, exp: 5 }).catch(() => {});
}

function WorldImage({
  source,
  x,
  y,
  width,
  height,
  scale,
  anchor = "top-left",
  resizeMode = "contain",
  style,
}) {
  const left = anchor === "center" || anchor === "center-top" ? x - width / 2 : x;
  const top = anchor === "center" ? y - height / 2 : y;
  return (
    <Image
      source={source}
      resizeMode={resizeMode}
      style={[
        styles.worldImage,
        {
          left: left * scale,
          top: top * scale,
          width: width * scale,
          height: height * scale,
        },
        style,
      ]}
    />
  );
}

function SpriteFrame({
  source,
  sheetWidth,
  sheetHeight,
  frameX,
  frameY = 0,
  x,
  y,
  width,
  height,
  scale,
  anchor = "top-left",
  angle = 0,
  zIndex,
}) {
  const left = anchor === "center" ? x - width / 2 : x;
  const top = anchor === "center" ? y - height / 2 : y;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.spriteClip,
        {
          left: left * scale,
          top: top * scale,
          width: width * scale,
          height: height * scale,
          transform: [{ rotate: `${angle}deg` }],
          zIndex,
        },
      ]}
    >
      <Image
        source={source}
        resizeMode="stretch"
        style={{
          position: "absolute",
          left: -frameX * scale,
          top: -frameY * scale,
          width: sheetWidth * scale,
          height: sheetHeight * scale,
        }}
      />
    </View>
  );
}

function TiledImage({ source, y = 0, width, height, offset, scale, zIndex }) {
  const start = -mod(offset, width);
  const count = Math.ceil(BASE_W / width) + 2;
  return Array.from({ length: count }, (_, index) => (
    <WorldImage
      key={`${y}-${index}`}
      source={source}
      x={start + width * index}
      y={y}
      width={width}
      height={height}
      scale={scale}
      resizeMode="stretch"
      style={{ zIndex }}
    />
  ));
}

function BitmapText({ value, x, y, fontSize, scale, zIndex }) {
  const fontScale = fontSize / FONT_SIZE;
  const imageScale = fontScale * scale;
  let cursor = 0;

  return String(Math.max(0, Math.floor(Number(value) || 0)))
    .split("")
    .map((digit, index) => {
      const glyph = DIGITS[digit];
      if (!glyph) return null;

      const left = (x + (cursor + glyph.xoffset) * fontScale) * scale;
      const top = (y + glyph.yoffset * fontScale) * scale;
      cursor += glyph.xadvance;

      return (
        <View
          key={`${digit}-${index}`}
          pointerEvents="none"
          style={[
            styles.fontGlyph,
            {
              left,
              top,
              width: glyph.width * imageScale,
              height: glyph.height * imageScale,
              zIndex,
            },
          ]}
        >
          <Image
            source={ASSETS.font}
            resizeMode="stretch"
            style={{
              position: "absolute",
              left: -glyph.x * imageScale,
              top: -glyph.y * imageScale,
              width: FONT_IMAGE_W * imageScale,
              height: FONT_IMAGE_H * imageScale,
            }}
          />
        </View>
      );
    });
}

function Pipes({ pipes, scale }) {
  return pipes.map((pipe) => (
    <View key={pipe.id} pointerEvents="none">
      <SpriteFrame
        source={ASSETS.pipes}
        sheetWidth={108}
        sheetHeight={320}
        frameX={0}
        x={pipe.x}
        y={pipe.topY}
        width={PIPE_W}
        height={PIPE_H}
        scale={scale}
        zIndex={3}
      />
      <SpriteFrame
        source={ASSETS.pipes}
        sheetWidth={108}
        sheetHeight={320}
        frameX={54}
        x={pipe.x}
        y={pipe.bottomY}
        width={PIPE_W}
        height={PIPE_H}
        scale={scale}
        zIndex={3}
      />
    </View>
  ));
}

function MenuScene({ snapshot, scale, onStart }) {
  if (snapshot.phase !== "menu") return null;
  const titleY = 110 + Math.sin(snapshot.titleTime * Math.PI * 2) * 10;
  const frameX = snapshot.birdFrame * BIRD_W;

  return (
    <>
      <View
        pointerEvents="none"
        style={[
          styles.titleGroup,
          {
            left: 35 * scale,
            top: titleY * scale,
            width: 224 * scale,
            height: 58 * scale,
          },
        ]}
      >
        <WorldImage
          source={ASSETS.title}
          x={0}
          y={0}
          width={179}
          height={48}
          scale={scale}
        />
        <SpriteFrame
          source={ASSETS.bird}
          sheetWidth={102}
          sheetHeight={24}
          frameX={frameX}
          x={190}
          y={10}
          width={BIRD_W}
          height={BIRD_H}
          scale={scale}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="开始 Flappy Bird"
        onPress={onStart}
        style={[
          styles.startButton,
          {
            left: (BASE_W / 2 - 52) * scale,
            top: (BASE_H / 2 - 29) * scale,
            width: 104 * scale,
            height: 58 * scale,
          },
        ]}
      >
        <WorldImage
          source={ASSETS.startButton}
          x={0}
          y={0}
          width={104}
          height={58}
          scale={scale}
        />
      </Pressable>
    </>
  );
}

function ReadyScene({ snapshot, scale }) {
  if (snapshot.phase !== "ready") return null;
  return (
    <>
      <WorldImage
        source={ASSETS.getReady}
        x={BASE_W / 2}
        y={40}
        width={184}
        height={52}
        scale={scale}
        anchor="center-top"
        style={styles.readyImage}
      />
      <WorldImage
        source={ASSETS.instructions}
        x={BASE_W / 2}
        y={300}
        width={114}
        height={98}
        scale={scale}
        anchor="center-top"
        style={styles.readyImage}
      />
    </>
  );
}

function GameOverScene({ snapshot, scale, onReplay }) {
  if (snapshot.phase !== "gameover") return null;

  return (
    <>
      <WorldImage
        source={ASSETS.gameOver}
        x={BASE_W / 2}
        y={30}
        width={192}
        height={44}
        scale={scale}
        anchor="center-top"
        style={styles.gameOverAsset}
      />
      <WorldImage
        source={ASSETS.scoreBoard}
        x={BASE_W / 2}
        y={100}
        width={226}
        height={114}
        scale={scale}
        anchor="center-top"
        style={styles.gameOverAsset}
      />
      <BitmapText
        value={snapshot.score}
        x={BASE_W / 2 + 60}
        y={135}
        fontSize={20}
        scale={scale}
        zIndex={20}
      />
      <BitmapText
        value={snapshot.bestScore}
        x={BASE_W / 2 + 60}
        y={183}
        fontSize={20}
        scale={scale}
        zIndex={20}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="重新开始 Flappy Bird"
        onPress={onReplay}
        style={[
          styles.replayButton,
          {
            left: (BASE_W / 2 - 52) * scale,
            top: 240 * scale,
            width: 104 * scale,
            height: 58 * scale,
          },
        ]}
      >
        <WorldImage
          source={ASSETS.startButton}
          x={0}
          y={0}
          width={104}
          height={58}
          scale={scale}
        />
      </Pressable>
    </>
  );
}

export default function FlappyGame() {
  const windowSize = useWindowDimensions();
  const gameRef = useRef(createRuntime());
  const soundsRef = useRef({});
  const [snapshot, setSnapshot] = useState(() => createSnapshot(gameRef.current));

  const scale = useMemo(() => {
    const availableH = Math.max(1, windowSize.height - HEADER_HEIGHT);
    return Math.min(windowSize.width / BASE_W, availableH / BASE_H);
  }, [windowSize.height, windowSize.width]);

  const publish = useCallback(() => {
    setSnapshot(createSnapshot(gameRef.current));
  }, []);

  const playSound = useCallback((key) => {
    replayGameSoundAsync(soundsRef.current[key]).catch(() => {});
  }, []);

  const hitGround = useCallback(
    (game) => {
      if (game.hasHitGround) return;
      game.hasHitGround = true;
      game.phase = "gameover";
      game.birdY = GROUND_Y - BIRD_H / 2;
      game.birdVelocity = 0;
      game.birdFrame = 0;
      setBestScore(game);
      awardGame(game);
      playSound("ground");
    },
    [playSound],
  );

  const crash = useCallback(
    (game, soundKey) => {
      if (game.phase !== "playing") return;
      game.phase = "falling";
      game.birdFrame = 0;
      playSound(soundKey);
    },
    [playSound],
  );

  const updateGame = useCallback(
    (game, dt) => {
      const animatesBird = ["menu", "ready", "playing"].includes(game.phase);
      if (animatesBird) {
        game.birdFrameElapsed += dt * 1000;
        while (game.birdFrameElapsed >= BIRD_FRAME_MS) {
          game.birdFrameElapsed -= BIRD_FRAME_MS;
          game.birdFrame = (game.birdFrame + 1) % 3;
        }
      }

      if (game.phase === "menu") {
        game.titleTime += dt;
        game.bgOffset += BG_MENU_SPEED * dt;
        game.groundOffset += GROUND_MENU_SPEED * dt;
        return;
      }

      if (game.phase === "playing") {
        game.bgOffset += (GAME_SPEED / 10) * dt;
        game.groundOffset += GAME_SPEED * dt;
        game.pipeElapsed += dt;
        while (game.pipeElapsed >= PIPE_INTERVAL) {
          game.pipeElapsed -= PIPE_INTERVAL;
          spawnPipe(game);
        }
        game.pipes.forEach((pipe) => {
          pipe.x -= GAME_SPEED * dt;
        });
      }

      if (!["playing", "falling"].includes(game.phase)) return;

      game.birdVelocity += GRAVITY * dt;
      game.birdY += game.birdVelocity * dt;
      game.birdAngle = Math.min(90, game.birdAngle + 150 * dt);

      const bird = birdRect(game);
      if (bird.top + bird.height >= GROUND_Y) {
        hitGround(game);
        return;
      }

      if (game.phase !== "playing") return;

      if (bird.top <= 0) {
        crash(game, "pipe");
        return;
      }

      for (const pipe of game.pipes) {
        const topPipe = { left: pipe.x, top: pipe.topY, width: PIPE_W, height: PIPE_H };
        const bottomPipe = {
          left: pipe.x,
          top: pipe.bottomY,
          width: PIPE_W,
          height: PIPE_H,
        };
        if (rectsOverlap(bird, topPipe) || rectsOverlap(bird, bottomPipe)) {
          crash(game, "pipe");
          return;
        }

        if (!pipe.scored && pipe.x <= BIRD_X - BIRD_W / 2 - PIPE_W) {
          pipe.scored = true;
          game.score += 1;
          playSound("score");
        }
      }

      game.pipes = game.pipes.filter((pipe) => pipe.x > -PIPE_W - 4);
    },
    [crash, hitGround, playSound],
  );

  const startMenuGame = useCallback(() => {
    resetPlayState(gameRef.current, "ready");
    publish();
  }, [publish]);

  const replay = useCallback(() => {
    resetPlayState(gameRef.current, "ready");
    publish();
  }, [publish]);

  const handleCanvasPress = useCallback(() => {
    const game = gameRef.current;
    if (game.phase === "ready") {
      game.phase = "playing";
      game.pipeElapsed = 0;
      publish();
      return;
    }

    if (game.phase !== "playing") return;
    game.birdVelocity = FLAP_VELOCITY;
    game.birdAngle = -30;
    playSound("flap");
    publish();
  }, [playSound, publish]);

  const restart = useCallback(() => {
    resetPlayState(gameRef.current, "ready");
    publish();
  }, [publish]);

  const handleBack = useCallback(() => {
    router.back();
  }, []);

  useEffect(() => {
    let mounted = true;
    getGameBestScore("flappy")
      .then((bestScore) => {
        if (!mounted) return;
        gameRef.current.bestScore = bestScore;
        publish();
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [publish]);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      Object.entries(SOUNDS).map(async ([key, source]) => {
        const sound = await loadGameSoundAsync(source, { volume: 0.7 });
        return [key, sound];
      }),
    ).then((entries) => {
      if (cancelled) {
      unloadGameSoundsAsync(entries.map(([, sound]) => sound)).catch(() => {});
      return;
      }
      soundsRef.current = Object.fromEntries(entries);
    });

    return () => {
      cancelled = true;
      unloadGameSoundsAsync(Object.values(soundsRef.current)).catch(() => {});
      soundsRef.current = {};
    };
  }, []);

  useEffect(() => {
    let frame;
    const loop = () => {
      const game = gameRef.current;
      const now = Date.now();
      const dt = Math.min(0.05, (now - game.lastTick) / 1000 || 0);
      game.lastTick = now;
      updateGame(game, dt);
      publish();
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [publish, updateGame]);

  return (
    <SafeAreaView style={styles.root} edges={["bottom"]}>
      <GameHeader title="Flappy Bird" onBack={handleBack} onRestart={restart} />
      <View style={styles.stage}>
        <View
          style={[
            styles.canvas,
            {
              width: BASE_W * scale,
              height: BASE_H * scale,
            },
          ]}
        >
          <TiledImage
            source={ASSETS.background}
            width={BASE_W}
            height={BASE_H}
            offset={snapshot.bgOffset}
            scale={scale}
            zIndex={0}
          />
          <Pipes pipes={snapshot.pipes} scale={scale} />
          {snapshot.phase !== "menu" && (
            <SpriteFrame
              source={ASSETS.bird}
              sheetWidth={102}
              sheetHeight={24}
              frameX={snapshot.birdFrame * BIRD_W}
              x={BIRD_X}
              y={snapshot.birdY}
              width={BIRD_W}
              height={BIRD_H}
              scale={scale}
              anchor="center"
              angle={snapshot.birdAngle}
              zIndex={6}
            />
          )}
          {["ready", "playing", "falling"].includes(snapshot.phase) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Flappy Bird 游戏区域"
              onPress={handleCanvasPress}
              style={styles.tapLayer}
            />
          )}
          {snapshot.phase !== "gameover" && snapshot.phase !== "menu" && (
            <BitmapText
              value={snapshot.score}
              x={BASE_W / 2 - 20}
              y={30}
              fontSize={36}
              scale={scale}
              zIndex={12}
            />
          )}
          <ReadyScene snapshot={snapshot} scale={scale} />
          <MenuScene snapshot={snapshot} scale={scale} onStart={startMenuGame} />
          <GameOverScene snapshot={snapshot} scale={scale} onReplay={replay} />
          <TiledImage
            source={ASSETS.ground}
            y={GROUND_Y}
            width={335}
            height={GROUND_H}
            offset={snapshot.groundOffset}
            scale={scale}
            zIndex={8}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: sharedStyles.container,
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#000",
  },
  canvas: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#70c5ce",
  },
  worldImage: {
    position: "absolute",
  },
  spriteClip: {
    position: "absolute",
    overflow: "hidden",
  },
  fontGlyph: {
    position: "absolute",
    overflow: "hidden",
  },
  tapLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 11,
  },
  titleGroup: {
    position: "absolute",
    zIndex: 10,
  },
  startButton: {
    position: "absolute",
    zIndex: 20,
  },
  replayButton: {
    position: "absolute",
    zIndex: 25,
  },
  readyImage: {
    zIndex: 14,
  },
  gameOverAsset: {
    zIndex: 18,
  },
});
