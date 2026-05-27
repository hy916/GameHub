import { Asset } from "expo-asset";
import { GLView } from "expo-gl";
import { Renderer } from "expo-three";
import React, { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";

const MODEL_FILES = {
  player: require("../../../assets/models/player_character.glb"),
  ae86: require("../../../assets/models/ae86_car.glb"),
  rx7: require("../../../assets/models/rx7_car.glb"),
  yellowCar: require("../../../assets/models/yellow_car.glb"),
  greyBarrier: require("../../../assets/models/grey_barrier.glb"),
  polyBarrier: require("../../../assets/models/poly_barrier.glb"),
  roadBarrier: require("../../../assets/models/road_barrier.glb"),
  billboard: require("../../../assets/models/solo_billboard.glb"),
};

async function loadGLB(assetModule) {
  const asset = Asset.fromModule(assetModule);
  await asset.downloadAsync();

  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(asset.localUri || asset.uri, resolve, undefined, reject);
  });
}

function cloneModel(source) {
  const clone = source.clone(true);
  clone.traverse((child) => {
    if (child.isMesh) {
      child.frustumCulled = false;
      child.receiveShadow = true;
      if (child.material) child.material.side = THREE.DoubleSide;
    }
  });
  return clone;
}

function normalizeModel(
  model,
  { width = null, height = null, depth = null, rotateY = 0 },
) {
  const group = new THREE.Group();
  group.add(model);

  model.rotation.y = rotateY;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();

  box.getSize(size);
  box.getCenter(center);

  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;

  const sx = width ? width / size.x : Infinity;
  const sy = height ? height / size.y : Infinity;
  const sz = depth ? depth / size.z : Infinity;
  const scale = Math.min(sx, sy, sz);

  if (Number.isFinite(scale) && scale > 0) {
    group.scale.setScalar(scale);
  }

  return group;
}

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

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));

    const light = new THREE.DirectionalLight(0xffffff, 1.1);
    light.position.set(0, 10, 10);
    scene.add(light);

    const gltfs = await Promise.all(
      Object.entries(MODEL_FILES).map(async ([key, value]) => [
        key,
        await loadGLB(value),
      ]),
    );

    const models = Object.fromEntries(gltfs);

    const lanes = [-4, 0, 4];
    const SEGMENT_GAP = 36;
    const COIN_SPACING = 1.5;
    const COIN_COUNT = 8;
    const COIN_PROBABILITY = 0.4;
    const ROAD_LENGTH = 120;
    const ROAD_COUNT = 8;

    let currentLane = 1;
    let speed = 0.35;
    let frame = 0;
    let scoreValue = 0;
    let isGameOver = false;
    let velocityY = 0;
    let isJumping = false;
    let isSliding = false;
    let slideTimer = 0;

    function getLaneX(lane) {
      return lanes[lane];
    }

    const player = normalizeModel(cloneModel(models.player.scene), {
      height: 2.1,
      width: 1.35,
      depth: 1.2,
      rotateY: Math.PI,
    });

    const playerBaseScale = player.scale.clone();

    player.position.set(lanes[currentLane], 0, 0);
    scene.add(player);

    const roads = [];

    for (let i = 0; i < ROAD_COUNT; i++) {
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(13, 0.25, ROAD_LENGTH),
        new THREE.MeshStandardMaterial({ color: 0x333333 }),
      );

      road.position.set(0, -1.1, -i * ROAD_LENGTH);
      scene.add(road);
      roads.push(road);
    }

    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(80, 0.1, 1200),
      new THREE.MeshStandardMaterial({ color: 0x228b22 }),
    );

    ground.position.set(0, -1.3, -500);
    scene.add(ground);

    for (const x of [-2, 2]) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.04, 160),
        new THREE.MeshStandardMaterial({ color: 0xffffff }),
      );

      line.position.set(x, -0.9, -70);
      scene.add(line);
    }

    const segments = [];

    function createObstacleMesh(type) {
      let mesh;
      let y;
      let length;
      let hitWidth;

      if (type === "long") {
        const carSources = [
          models.ae86.scene,
          models.rx7.scene,
          models.yellowCar.scene,
        ];

        const source =
          carSources[Math.floor(Math.random() * carSources.length)];

        mesh = normalizeModel(cloneModel(source), {
          width: 2.25,
          height: 1.45,
          depth: 5.4,
          rotateY: Math.PI,
        });

        y = -0.95;
        length = 5.4;
        hitWidth = 1.35;
      } else if (type === "slide") {
        mesh = normalizeModel(cloneModel(models.billboard.scene), {
          width: 3.2,
          height: 2.8,
          depth: 0.7,
          rotateY: 0,
        });

        y = 0.45;
        length = 1.6;
        hitWidth = 1.45;
      } else {
        const barrierSources = [
          models.greyBarrier.scene,
          models.polyBarrier.scene,
          models.roadBarrier.scene,
        ];

        const source =
          barrierSources[Math.floor(Math.random() * barrierSources.length)];

        mesh = normalizeModel(cloneModel(source), {
          width: 2.2,
          height: 1.15,
          depth: 1.2,
          rotateY: 0,
        });

        y = -1.0;
        length = 1.5;
        hitWidth = 1.25;
      }

      mesh.userData = { type, y, length, hitWidth };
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

      if (
        !segment.obstacle ||
        segment.obstacle.userData.type !== obstacleType
      ) {
        if (segment.obstacle) {
          scene.remove(segment.obstacle);
        }

        segment.obstacle = createObstacleMesh(obstacleType);
      }

      segment.obstacle.visible = true;
      segment.obstacle.position.set(
        lanes[obstacleLane],
        segment.obstacle.userData.y,
        z,
      );

      if (!segment.coins) segment.coins = [];

      segment.coins.forEach((coin) => {
        coin.visible = false;
      });

      if (Math.random() < COIN_PROBABILITY) {
        const coinLane = randomLane(obstacleLane);

        for (let i = 0; i < COIN_COUNT; i++) {
          let coin = segment.coins[i];

          if (!coin) {
            coin = createCoinMesh();
            segment.coins[i] = coin;
          }

          coin.visible = true;
          coin.position.set(lanes[coinLane], 0.5, z - 8 - i * COIN_SPACING);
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
      player.scale.set(
        playerBaseScale.x,
        playerBaseScale.y * 0.45,
        playerBaseScale.z,
      );
      player.position.y = -0.55;
    }

    function endSlide() {
      isSliding = false;
      slideTimer = 0;
      player.scale.copy(playerBaseScale);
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
          let farthestRoad = roads[0];

          roads.forEach((r) => {
            if (r.position.z < farthestRoad.position.z) {
              farthestRoad = r;
            }
          });

          road.position.z = farthestRoad.position.z - ROAD_LENGTH;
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

        const hitX =
          Math.abs(obstacle.position.x - player.position.x) <
          obstacle.userData.hitWidth;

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
          } else if (player.position.y < 1.05) {
            isGameOver = true;
            setGameOver(true);
          }
        }

        segment.coins?.forEach((coin) => {
          coin.rotation.y += 0.15;

          if (!coin.visible) return;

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

      if (frame % 10 === 0) setScore(scoreValue);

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
        <Text style={styles.tip}>左右滑换道 / 上滑跳跃 / 下滑滑铲</Text>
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
