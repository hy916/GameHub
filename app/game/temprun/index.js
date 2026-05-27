import { GLView } from "expo-gl";
import { Renderer } from "expo-three";
import React, { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import * as THREE from "three";

export default function App() {
  const gameRef = useRef(null);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8,

      onPanResponderRelease: (_, g) => {
        const game = gameRef.current;
        if (!game || game.gameOver) return;

        const absX = Math.abs(g.dx);
        const absY = Math.abs(g.dy);

        if (absX > absY) {
          if (g.dx > 15) game.moveRight();
          else if (g.dx < -15) game.moveLeft();
        } else {
          if (g.dy < -15) game.jump();
          else if (g.dy > 15) game.slide();
        }
      },
    }),
  ).current;

  const resetGame = () => {
    gameRef.current?.reset();
    setScore(0);
    setGameOver(false);
  };

  const onContextCreate = async (gl) => {
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;

    const renderer = new Renderer({ gl });
    renderer.setSize(width, height);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);

    const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 1000);
    camera.position.set(0, 6, 10);
    camera.lookAt(0, 1, -15);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));

    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(0, 10, 10);
    scene.add(light);

    const lanes = [-4, 0, 4];
    // 地图段之间的距离（z轴方向）
    // 数值越大：
    // - 障碍物之间距离越远
    // - 游戏更简单
    // - 地图更空
    // 数值越小：
    // - 障碍物更密集
    // - 节奏更快
    // - 更容易连续操作
    // 推荐范围：14 ~ 24
    const SEGMENT_GAP = 36;
    // 金币之间的固定间距（z轴方向）
    // 控制“一长列金币”里每个金币之间的距离。
    // 数值越大：
    // - 金币列更长
    // - 更稀疏
    // 数值越小：
    // - 金币更密集
    // - 更容易连续吃到
    // 推荐范围：1.5 ~ 3
    const COIN_SPACING = 1.5;
    // 每一列金币生成多少个金币
    // 比如：
    // 9 = 一长列有9个金币
    // 数值越大：
    // - 金币列更长
    // - 得分更高
    // 推荐范围：5 ~ 15
    const COIN_COUNT = 8;
    // 金币列生成概率
    // 0.4 = 40%
    // 意思是：
    // 每个地图段有40%概率生成一整列金币。
    // 0   = 永远不生成金币
    // 0.5 = 一半概率
    // 1   = 每段都生成
    // 推荐范围：0.25 ~ 0.6
    const COIN_PROBABILITY = 0.4;
    const ROAD_LENGTH = 80;
    const ROAD_COUNT = 5;
    const roadCurve = [0, 0, 2, 4, 4, 2, 0, -2, -4, -4, -2, 0];

    let currentLane = 1;
    let speed = 0.35;
    let frame = 0;
    let scoreValue = 0;
    let isGameOver = false;

    let velocityY = 0;
    let isJumping = false;
    let isSliding = false;
    let slideTimer = 0;
    let roadIndex = ROAD_COUNT;
    let roadCenterX = 0;

    function getLaneX(lane) {
      return roadCenterX + lanes[lane];
    }
    const player = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xff3333 }),
    );
    player.position.set(lanes[currentLane], 0, 0);
    scene.add(player);

    const roads = [];
    for (let i = 0; i < ROAD_COUNT; i++) {
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(13, 0.25, ROAD_LENGTH),
        new THREE.MeshStandardMaterial({ color: 0x333333 }),
      );
      //创建道路
      road.position.set(
        roadCurve[i % roadCurve.length],
        -1.1,
        -i * ROAD_LENGTH,
      );
      scene.add(road);
      roads.push(road);
    }
    for (const x of [-2, 2]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.04, 160),
        new THREE.MeshStandardMaterial({ color: 0xffffff }),
      );
      line.position.set(x, -0.9, -70);
      scene.add(line);
    }

    const obstacles = [];
    const coins = [];
    const segments = [];

    function createObstacleMesh(type) {
      let geometry;
      let material;
      let y;
      let length;

      if (type === "long") {
        geometry = new THREE.BoxGeometry(1.8, 1.2, 6.2);
        material = new THREE.MeshStandardMaterial({ color: 0x050505 });
        y = -0.25;
        length = 6.2;
      } else if (type === "slide") {
        geometry = new THREE.BoxGeometry(2.3, 0.8, 1.8);
        material = new THREE.MeshStandardMaterial({ color: 0x663399 });
        y = 1.15;
        length = 1.8;
      } else {
        geometry = new THREE.BoxGeometry(1.6, 1.6, 1.6);
        material = new THREE.MeshStandardMaterial({ color: 0x222222 });
        y = -0.1;
        length = 1.6;
      }

      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData = { type, y, length };
      scene.add(mesh);
      return mesh;
    }

    function createCoinMesh() {
      const coin = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xffcc00 }),
      );
      scene.add(coin);
      return coin;
    }

    function randomLane(excludeLane = null) {
      const available = [0, 1, 2].filter((lane) => lane !== excludeLane);
      return available[Math.floor(Math.random() * available.length)];
    }

    function randomObstacleType() {
      const r = Math.random();

      if (r < 0.35) return "long";
      if (r < 0.65) return "slide";
      return "jump";
    }

    function setupSegment(segment, z) {
      const obstacleLane = Math.floor(Math.random() * 3);
      const obstacleType = randomObstacleType();

      segment.z = z;
      segment.obstacleLane = obstacleLane;
      segment.obstacleType = obstacleType;

      if (!segment.obstacle) {
        segment.obstacle = createObstacleMesh(obstacleType);
        obstacles.push(segment.obstacle);
      }

      const oldObstacle = segment.obstacle;
      scene.remove(oldObstacle);

      segment.obstacle = createObstacleMesh(obstacleType);
      obstacles.push(segment.obstacle);

      segment.obstacle.position.set(
        lanes[obstacleLane],
        segment.obstacle.userData.y,
        z,
      );

      segment.obstacle.userData.lane = obstacleLane;

      const shouldCreateCoins = Math.random() < COIN_PROBABILITY;

      if (!segment.coins) {
        segment.coins = [];
      }

      segment.coins.forEach((coin) => {
        coin.visible = false;
      });

      if (shouldCreateCoins) {
        const coinLane = randomLane(obstacleLane);

        for (let i = 0; i < COIN_COUNT; i++) {
          let coin = segment.coins[i];

          if (!coin) {
            coin = createCoinMesh();
            segment.coins[i] = coin;
            coins.push(coin);
          }

          coin.visible = true;
          coin.position.set(
            centerX + lanes[coinLane],
            0.5,
            z - 8 - i * COIN_SPACING,
          );
          coin.userData.lane = coinLane;
        }
      }
    }

    for (let i = 0; i < 12; i++) {
      const segment = {};
      setupSegment(segment, -35 - i * SEGMENT_GAP);
      segments.push(segment);
    }

    function moveLeft() {
      currentLane = Math.max(0, currentLane - 1);
    }

    function moveRight() {
      currentLane = Math.min(2, currentLane + 1);
    }

    function jump() {
      if (isJumping || isSliding) return;
      velocityY = 0.32;
      isJumping = true;
    }

    function slide() {
      if (isJumping || isSliding) return;
      isSliding = true;
      slideTimer = 38;
      player.scale.y = 0.45;
      player.position.y = -0.55;
    }

    function endSlide() {
      isSliding = false;
      slideTimer = 0;
      player.scale.y = 1;
      player.position.y = 0;
    }

    function reset() {
      currentLane = 1;
      speed = 0.35;
      frame = 0;
      scoreValue = 0;
      isGameOver = false;
      velocityY = 0;
      isJumping = false;
      endSlide();

      player.position.set(lanes[currentLane], 0, 0);

      segments.forEach((segment, i) => {
        setupSegment(segment, -35 - i * SEGMENT_GAP);
      });
    }

    gameRef.current = {
      moveLeft,
      moveRight,
      jump,
      slide,
      reset,
      get gameOver() {
        return isGameOver;
      },
    };

    function recycleSegment(segment) {
      let farthestZ = -35;

      segments.forEach((s) => {
        if (s.z < farthestZ) farthestZ = s.z;
      });

      setupSegment(segment, farthestZ - SEGMENT_GAP);
    }

    function updatePlayer() {
      player.position.x += (getLaneX(currentLane) - player.position.x) * 0.22;

      if (isSliding) {
        slideTimer--;
        if (slideTimer <= 0) endSlide();
      }

      if (isJumping) {
        player.position.y += velocityY;
        velocityY -= 0.018;

        if (player.position.y <= 0) {
          player.position.y = 0;
          velocityY = 0;
          isJumping = false;
        }
      }
    }

    function updateRoads() {
      roads.forEach((road) => {
        road.position.z += speed;

        if (road.position.z > ROAD_LENGTH) {
          road.position.z -= ROAD_LENGTH * ROAD_COUNT;

          road.position.x = roadCurve[roadIndex % roadCurve.length];
          roadIndex++;
        }
      });
    }

    function updateSegments() {
      segments.forEach((segment) => {
        segment.z += speed;

        const obstacle = segment.obstacle;
        obstacle.position.z += speed;

        if (obstacle.position.z > 14) {
          recycleSegment(segment);
          return;
        }

        const hitX = Math.abs(obstacle.position.x - player.position.x) < 1.25;
        const hitZ =
          Math.abs(obstacle.position.z - player.position.z) <
          0.9 + obstacle.userData.length / 2;

        if (hitX && hitZ) {
          if (obstacle.userData.type === "slide") {
            if (!isSliding) {
              isGameOver = true;
              setGameOver(true);
            }
          } else if (obstacle.userData.type === "long") {
            // 长黑色障碍物不能跳过，只能换道
            isGameOver = true;
            setGameOver(true);
          } else {
            // 普通障碍物可以跳过
            if (player.position.y < 1.05) {
              isGameOver = true;
              setGameOver(true);
            }
          }
        }

        segment.coins?.forEach((coin) => {
          coin.rotation.y += 0.15;

          if (!coin.visible) return;

          coin.position.z += speed;

          const collectX = Math.abs(coin.position.x - player.position.x) < 1.2;
          const collectZ = Math.abs(coin.position.z - player.position.z) < 1.2;

          // 跳起来不能拾取金币
          const playerIsOnGround = player.position.y < 0.25 && !isJumping;

          if (collectX && collectZ && playerIsOnGround) {
            coin.visible = false;
            scoreValue += 100;
            setScore(scoreValue);
          }
        });
      });
    }

    function update() {
      if (isGameOver) return;

      frame++;
      scoreValue++;

      if (frame % 10 === 0) {
        setScore(scoreValue);
      }

      speed += 0.000035;

      updatePlayer();
      updateRoads();
      updateSegments();
    }

    function render() {
      requestAnimationFrame(render);
      update();
      renderer.render(scene, camera);
      gl.endFrameEXP();
    }

    render();
  };

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <GLView style={styles.game} onContextCreate={onContextCreate} />

      <View style={styles.hud}>
        <Text style={styles.score}>Score: {score}</Text>
        <Text style={styles.tip}>上滑跳跃 / 下滑滑铲</Text>
      </View>

      {gameOver && (
        <View style={styles.overlay}>
          <Text style={styles.gameOver}>Game Over</Text>
          <Text style={styles.finalScore}>Score: {score}</Text>

          <Pressable style={styles.restart} onPress={resetGame}>
            <Text style={styles.restartText}>重新开始</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  game: { flex: 1 },
  hud: {
    position: "absolute",
    top: 60,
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
