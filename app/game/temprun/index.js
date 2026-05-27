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

    const textureLoader = new THREE.TextureLoader();
    const coinTexture = textureLoader.load(
      require("../../../assets/images/temprun/coin.png"),
    );
    coinTexture.flipY = false;

    scene.background = new THREE.Color(0x87ceeb);

    const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 1000);

    // camera.position.set(0, 6, 10);
    // camera.lookAt(0, 1, -15);

    // camera.position.set(0, 3.5, 7);
    // camera.lookAt(0, 1, -20);

    camera.position.set(0, 2.8, 5.5);
    camera.lookAt(0, 1, -18);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));

    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(0, 10, 10);
    scene.add(light);

    const lanes = [-4, 0, 4];

    const SEGMENT_GAP = 36;
    const COIN_SPACING = 1.5;
    const COIN_COUNT = 8;
    const COIN_PROBABILITY = 0.4;

    const ROAD_LENGTH = 80;
    const ROAD_COUNT = 6;

    let currentLane = 1;
    let speed = 0.35;
    let frame = 0;
    let scoreValue = 0;
    let isGameOver = false;

    let velocityY = 0;
    let isJumping = false;
    let isSliding = false;
    let slideTimer = 0;
    let landingShake = 0;

    const player = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xff3333 }),
    );
    player.position.set(lanes[currentLane], 0, 0);
    scene.add(player);

    const roads = [];

    for (let i = 0; i < ROAD_COUNT; i++) {
      const roadGroup = new THREE.Group();

      const road = new THREE.Mesh(
        new THREE.BoxGeometry(13, 0.25, ROAD_LENGTH),
        new THREE.MeshStandardMaterial({ color: 0x333333 }),
      );
      road.position.set(0, -1.1, 0);
      roadGroup.add(road);

      for (const x of [-2, 2]) {
        const line = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.04, ROAD_LENGTH),
          new THREE.MeshStandardMaterial({ color: 0xffffff }),
        );
        line.position.set(x, -0.9, 0);
        roadGroup.add(line);
      }

      roadGroup.position.z = -i * ROAD_LENGTH;
      scene.add(roadGroup);
      roads.push(roadGroup);
    }

    const obstacles = [];
    const coins = [];
    const segments = [];

    function getLaneX(lane) {
      return lanes[lane];
    }

    function createObstacleMesh(type) {
      let geometry;
      let material;
      let y;
      let length;

      if (type === "long") {
        geometry = new THREE.BoxGeometry(1.8, 1.2, 6.2);

        // 红色
        material = new THREE.MeshStandardMaterial({
          color: 0xff3333,
          emissive: 0x441111,
        });

        y = -0.25;
        length = 6.2;
      } else if (type === "slide") {
        geometry = new THREE.BoxGeometry(2.3, 0.8, 1.8);

        // 蓝色
        material = new THREE.MeshStandardMaterial({
          color: 0x3399ff,
          emissive: 0x112244,
        });

        y = 1.15;
        length = 1.8;
      } else {
        geometry = new THREE.BoxGeometry(1.6, 1.6, 1.6);

        // 黄色
        material = new THREE.MeshStandardMaterial({
          color: 0xffcc00,
          emissive: 0x554400,
        });

        y = -0.1;
        length = 1.6;
      }

      const mesh = new THREE.Mesh(geometry, material);

      mesh.userData = { type, y, length };

      scene.add(mesh);

      return mesh;
    }

    function createCoinMesh() {
      const geometry = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 32);

      const material = new THREE.MeshStandardMaterial({
        // 金币贴图
        map: coinTexture,

        // 金属感
        metalness: 0.85,

        // 光滑程度
        roughness: 0.25,

        // 发光
        emissive: 0x775500,

        emissiveIntensity: 0.7,
      });

      const coin = new THREE.Mesh(geometry, material);

      // 立起来
      coin.rotation.z = Math.PI / 2;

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

      if (segment.obstacle) {
        scene.remove(segment.obstacle);
      }

      segment.obstacle = createObstacleMesh(obstacleType);
      obstacles.push(segment.obstacle);

      segment.obstacle.position.set(
        lanes[obstacleLane],
        segment.obstacle.userData.y,
        z,
      );

      segment.obstacle.userData.lane = obstacleLane;

      if (!segment.coins) {
        segment.coins = [];
      }

      segment.coins.forEach((coin) => {
        coin.visible = false;
      });

      const shouldCreateCoins = Math.random() < COIN_PROBABILITY;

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
          coin.position.set(lanes[coinLane], 0.5, z - 8 - i * COIN_SPACING);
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

      roads.forEach((roadGroup, i) => {
        roadGroup.position.z = -i * ROAD_LENGTH;
      });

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

          // 落地震动
          landingShake = 0.22;
        }
      }
    }

    function updateRoads() {
      roads.forEach((roadGroup) => {
        roadGroup.position.z += speed;

        if (roadGroup.position.z > ROAD_LENGTH) {
          roadGroup.position.z -= ROAD_LENGTH * ROAD_COUNT;
        }
      });
    }

    function updateSegments() {
      segments.forEach((segment) => {
        segment.z += speed;

        const obstacle = segment.obstacle;
        obstacle.position.z += speed;

        const coinsPassed = !segment.coins?.some(
          (coin) => coin.visible && coin.position.z < 14,
        );

        if (obstacle.position.z > 14 && coinsPassed) {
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
            isGameOver = true;
            setGameOver(true);
          } else {
            if (player.position.y < 1.05) {
              isGameOver = true;
              setGameOver(true);
            }
          }
        }

        segment.coins?.forEach((coin) => {
          coin.rotation.y += 0.12;
          coin.rotation.x += 0.05;
          if (!coin.visible) return;
          coin.position.y =
            0.5 + Math.sin(frame * 0.08 + coin.position.z) * 0.12;
          coin.position.z += speed;

          const collectX = Math.abs(coin.position.x - player.position.x) < 1.2;
          const collectZ = Math.abs(coin.position.z - player.position.z) < 1.2;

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

      // 基础镜头位置
      let targetCameraY = 2.8;
      let targetCameraZ = 5.5;
      let targetFov = 70;
      let targetTilt = 0;

      // 跳跃镜头：抬高、后拉
      if (isJumping) {
        targetCameraY = 3.4;
        targetCameraZ = 6.5;
      }

      // 滑铲镜头：压低、前冲、倾斜
      if (isSliding) {
        targetCameraY = 2.1;
        targetCameraZ = 4.7;
        targetTilt = -0.08;
      }

      // 速度镜头：速度越快，视野越广
      targetFov = 70 + speed * 18;

      // 防止 FOV 过大
      targetFov = Math.min(targetFov, 82);

      // 落地震动
      if (landingShake > 0) {
        targetCameraY -= landingShake;
        landingShake *= 0.75;

        if (landingShake < 0.01) {
          landingShake = 0;
        }
      }

      // 镜头平滑跟随
      camera.position.x += (player.position.x - camera.position.x) * 0.08;

      camera.position.y += (targetCameraY - camera.position.y) * 0.08;

      camera.position.z += (targetCameraZ - camera.position.z) * 0.08;

      // FOV 平滑变化
      camera.fov += (targetFov - camera.fov) * 0.04;
      camera.updateProjectionMatrix();

      // 滑铲镜头倾斜
      camera.rotation.z += (targetTilt - camera.rotation.z) * 0.08;

      camera.lookAt(player.position.x, 1, -20);

      // lookAt 会重置部分旋转，所以倾斜要放在 lookAt 后面
      camera.rotation.z += (targetTilt - camera.rotation.z) * 0.08;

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
        <Text style={styles.tip}>左滑右滑换道 / 上滑跳跃 / 下滑滑铲</Text>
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
