import { GLView } from "expo-gl";
import { loadTextureAsync, Renderer } from "expo-three";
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

    /**
     * 贴图加载器
     *
     * 你只需要替换下面这些图片即可：
     *
     * coin.png            金币贴图
     * player.png          人物透明 PNG
     * tree.png            树透明 PNG
     * obstacle_long.png   长障碍物贴图
     * obstacle_slide.png  滑铲障碍物贴图
     * obstacle_jump.png   跳跃障碍物贴图
     */
    async function loadTexture(module) {
      const texture = await loadTextureAsync({ asset: module });
      texture.flipY = true;
      return texture;
    }

    const coinTexture = await loadTexture(
      require("../../../assets/images/temprun/coin.png"),
    );

    const playerTexture = await loadTexture(
      require("../../../assets/images/temprun/player.png"),
    );

    const treeTextures = [
      await loadTexture(require("../../../assets/images/temprun/tree_1.png")),
      await loadTexture(require("../../../assets/images/temprun/tree_2.png")),
      await loadTexture(require("../../../assets/images/temprun/tree_3.png")),
      await loadTexture(require("../../../assets/images/temprun/tree_4.png")),
    ];
    const obstacleLongTexture = await loadTexture(
      require("../../../assets/images/temprun/obstacle_long.png"),
    );

    const obstacleSlideTexture = await loadTexture(
      require("../../../assets/images/temprun/obstacle_slide.png"),
    );

    const obstacleJumpTexture = await loadTexture(
      require("../../../assets/images/temprun/obstacle_jump.png"),
    );
    /**
     * 摄像机
     *
     * position.set(x, y, z)
     * x：左右
     * y：高度
     * z：离玩家远近
     */
    const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 1000);
    camera.position.set(0, 2.8, 5.5);
    camera.lookAt(0, 1, -18);

    /**
     * 灯光
     */
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));

    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(0, 10, 10);
    scene.add(light);

    /**
     * 游戏基础参数
     */
    const lanes = [-4, 0, 4];

    const SEGMENT_GAP = 36;
    const COIN_SPACING = 3;
    const COIN_COUNT = 8;
    const COIN_PROBABILITY = 0.4;

    const ROAD_LENGTH = 80;
    const ROAD_COUNT = 6;

    const PLAYER_GROUND_Y = 0.25;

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

    /**
     * 人物
     *
     * 不用 glb，使用透明 PNG 平面。
     * player.png 建议：
     * - 透明背景
     * - 正面人物
     * - 竖图
     */
    const player = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 2.4),
      new THREE.MeshBasicMaterial({
        map: playerTexture,
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide,
      }),
    );

    player.position.set(lanes[currentLane], PLAYER_GROUND_Y, 0);
    scene.add(player);

    /**
     * 道路
     *
     * 每段道路是一个 Group：
     * - 黑色路面
     * - 两条白色车道线
     *
     * 这样道路循环移动时，车道线不会断。
     */
    const roads = [];
    const grasses = [];
    for (let i = 0; i < ROAD_COUNT; i++) {
      const roadGroup = new THREE.Group();
      // 左边草地
      const leftGrass = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.2, ROAD_LENGTH),
        new THREE.MeshBasicMaterial({
          color: 0x2e8b57,
        }),
      );

      leftGrass.position.set(-16, -1.2, 0);

      roadGroup.add(leftGrass);

      // 右边草地
      const rightGrass = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.2, ROAD_LENGTH),
        new THREE.MeshBasicMaterial({
          color: 0x2e8b57,
        }),
      );

      rightGrass.position.set(16, -1.2, 0);

      roadGroup.add(rightGrass);
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(13, 0.25, ROAD_LENGTH),
        new THREE.MeshBasicMaterial({ color: 0x333333 }),
      );

      road.position.set(0, -1.1, 0);
      roadGroup.add(road);

      for (const x of [-2, 2]) {
        const line = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.04, ROAD_LENGTH),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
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
    const trees = [];

    function getLaneX(lane) {
      return lanes[lane];
    }

    /**
     * 创建障碍物
     *
     * type 有三种：
     *
     * long：
     * - 长障碍物
     * - 不能跳
     * - 只能换道
     *
     * slide：
     * - 高处障碍
     * - 需要下滑滑铲
     *
     * jump：
     * - 地面障碍
     * - 需要跳跃
     */
    function createObstacleMesh(type) {
      let geometry;
      let material;
      let y;
      let length;

      if (type === "long") {
        geometry = new THREE.PlaneGeometry(4.5, 2.8);
        material = new THREE.MeshBasicMaterial({
          map: obstacleLongTexture,
          transparent: true,
          alphaTest: 0.1,
          side: THREE.DoubleSide,
        });

        y = -0.2;
        length = 2.2;
      } else if (type === "slide") {
        geometry = new THREE.PlaneGeometry(4.5, 2);
        material = new THREE.MeshBasicMaterial({
          map: obstacleSlideTexture,
          transparent: true,
          alphaTest: 0.1,
          side: THREE.DoubleSide,
        });

        y = 1;
        length = 1.8;
      } else {
        geometry = new THREE.PlaneGeometry(2.8, 2.8);
        material = new THREE.MeshBasicMaterial({
          map: obstacleJumpTexture,
          transparent: true,
          alphaTest: 0.1,
          side: THREE.DoubleSide,
        });

        y = -0.4;
        length = 1.6;
      }

      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.y = 0;

      /**
       * userData 用来保存碰撞信息
       */
      mesh.userData = {
        type,
        y,
        length,
      };

      scene.add(mesh);
      return mesh;
    }

    /**
     * 创建金币
     *
     * 使用圆柱体 + 金币贴图。
     */
    function createCoinMesh() {
      const geometry = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24);

      const material = new THREE.MeshBasicMaterial({
        map: coinTexture,
        color: 0xffffff,
      });

      const coin = new THREE.Mesh(geometry, material);

      coin.rotation.z = Math.PI / 2;

      scene.add(coin);
      return coin;
    }
    /**
     * 创建树
     *
     * 树不参与碰撞，只是道路两边装饰。
     * tree.png 建议使用透明背景 PNG。
     */
    function createTreeMesh() {
      const texture =
        treeTextures[Math.floor(Math.random() * treeTextures.length)];

      const tree = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 14),
        new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          alphaTest: 0.1,
          side: THREE.DoubleSide,
        }),
      );

      scene.add(tree);
      return tree;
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

    /**
     * 设置一个地图段
     *
     * 一个 segment 包含：
     * - 一个障碍物
     * - 一列金币
     */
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

    /**
     * 初始化障碍物和金币地图段
     */
    for (let i = 0; i < 12; i++) {
      const segment = {};
      setupSegment(segment, -35 - i * SEGMENT_GAP);
      segments.push(segment);
    }

    /**
     * 初始化树
     *
     * 树放在道路左右两边。
     */
    for (let i = 0; i < 12; i++) {
      const tree = createTreeMesh();

      const side = Math.random() < 0.5 ? -1 : 1;

      tree.position.set(side * 12, 2.2, -i * 32);
      trees.push(tree);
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

      /**
       * 滑铲时人物压扁，并稍微降低
       */
      player.scale.y = 0.45;
      player.position.y = -0.25;
    }

    function endSlide() {
      isSliding = false;
      slideTimer = 0;

      /**
       * 滑铲结束后恢复人物大小和高度
       */
      player.scale.y = 1;
      player.position.y = PLAYER_GROUND_Y;
    }

    function reset() {
      currentLane = 1;
      speed = 0.35;
      frame = 0;
      scoreValue = 0;
      isGameOver = false;

      velocityY = 0;
      isJumping = false;
      landingShake = 0;

      endSlide();

      player.position.set(lanes[currentLane], PLAYER_GROUND_Y, 0);

      roads.forEach((roadGroup, i) => {
        roadGroup.position.z = -i * ROAD_LENGTH;
      });

      segments.forEach((segment, i) => {
        setupSegment(segment, -35 - i * SEGMENT_GAP);
      });

      trees.forEach((tree, i) => {
        const side = Math.random() < 0.5 ? -1 : 1;
        tree.position.set(side * 12, 2.2, -i * 18);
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
      /**
       * 人物左右平滑移动
       */
      player.position.x += (getLaneX(currentLane) - player.position.x) * 0.22;

      if (isSliding) {
        slideTimer--;

        if (slideTimer <= 0) {
          endSlide();
        }
      }

      if (isJumping) {
        player.position.y += velocityY;
        velocityY -= 0.018;

        /**
         * 落地判断
         */
        if (player.position.y <= PLAYER_GROUND_Y) {
          player.position.y = PLAYER_GROUND_Y;
          velocityY = 0;
          isJumping = false;

          /**
           * 落地时触发镜头震动
           */
          landingShake = 0.22;
        }
      }

      /**
       * 人物始终面向摄像机
       */
      player.lookAt(camera.position);
    }

    function updateRoads() {
      roads.forEach((roadGroup) => {
        roadGroup.position.z += speed;

        /**
         * 道路经过玩家后，移动到最远处循环使用
         */
        if (roadGroup.position.z > ROAD_LENGTH) {
          roadGroup.position.z -= ROAD_LENGTH * ROAD_COUNT;
        }
      });
    }

    function updateTrees() {
      trees.forEach((tree) => {
        tree.position.z += speed;

        /**
         * 树经过玩家后回收到远处
         */
        if (tree.position.z > 12) {
          tree.position.z -= 32 * trees.length;

          const side = Math.random() < 0.5 ? -1 : 1;
          tree.position.x = side * 12;

          const texture =
            treeTextures[Math.floor(Math.random() * treeTextures.length)];

          tree.material.map = texture;
          tree.material.needsUpdate = true;
        }
        player.rotation.y = 0;
        /**
         * 树始终面向摄像机
         */
        // tree.lookAt(camera.position);
      });
    }

    function updateSegments() {
      segments.forEach((segment) => {
        segment.z += speed;

        const obstacle = segment.obstacle;
        obstacle.position.z += speed;

        /**
         * 判断金币是否都已经通过玩家
         * 防止金币后半段突然消失
         */
        const coinsPassed = !segment.coins?.some(
          (coin) => coin.visible && coin.position.z < 14,
        );

        /**
         * 障碍物和金币都通过后，才回收这个地图段
         */
        if (obstacle.position.z > 14 && coinsPassed) {
          recycleSegment(segment);
          return;
        }

        /**
         * 障碍物碰撞检测
         */
        const hitX = Math.abs(obstacle.position.x - player.position.x) < 1.25;
        const hitZ =
          Math.abs(obstacle.position.z - player.position.z) <
          0.9 + obstacle.userData.length / 2;

        if (hitX && hitZ) {
          if (obstacle.userData.type === "slide") {
            /**
             * slide 障碍物必须滑铲
             */
            if (!isSliding) {
              isGameOver = true;
              setGameOver(true);
            }
          } else if (obstacle.userData.type === "long") {
            /**
             * long 障碍物不能跳，只能换道
             */
            isGameOver = true;
            setGameOver(true);
          } else {
            /**
             * jump 障碍物需要跳跃
             */
            if (player.position.y < 1.05) {
              isGameOver = true;
              setGameOver(true);
            }
          }
        }

        /**
         * 金币更新
         */
        segment.coins?.forEach((coin) => {
          /**
           * 金币旋转
           */
          coin.rotation.y += 0.12;
          coin.rotation.x += 0.05;
          coin.scale.x = 1 + Math.sin(frame * 0.15 + coin.position.z) * 0.08;

          coin.scale.y = 1 + Math.sin(frame * 0.15 + coin.position.z) * 0.08;
          if (!coin.visible) return;

          /**
           * 金币上下漂浮
           */
          coin.position.y =
            0.5 + Math.sin(frame * 0.08 + coin.position.z) * 0.12;

          coin.position.z += speed;

          /**
           * 金币拾取检测
           */
          const collectX = Math.abs(coin.position.x - player.position.x) < 1.2;
          const collectZ = Math.abs(coin.position.z - player.position.z) < 1.2;

          /**
           * 当前规则：
           * 玩家跳起来时不能吃金币
           */
          const playerIsOnGround =
            player.position.y < PLAYER_GROUND_Y + 0.25 && !isJumping;

          if (collectX && collectZ && playerIsOnGround) {
            coin.visible = false;
            scoreValue += 100;
            setScore(scoreValue);
          }
        });
      });
    }

    function updateCamera() {
      /**
       * 基础镜头参数
       */
      let targetCameraY = 2.8;
      let targetCameraZ = 5.5;
      let targetFov = 70;
      let targetTilt = 0;

      /**
       * 跳跃镜头：
       * 抬高 + 后拉
       */
      if (isJumping) {
        targetCameraY = 3.4;
        targetCameraZ = 6.5;
      }

      /**
       * 滑铲镜头：
       * 压低 + 前冲 + 倾斜
       */
      if (isSliding) {
        targetCameraY = 2.1;
        targetCameraZ = 4.7;
        targetTilt = -0.08;
      }

      /**
       * 速度镜头：
       * 速度越快，FOV 越大，速度感越强
       */
      targetFov = 70 + speed * 18;
      targetFov = Math.min(targetFov, 82);

      /**
       * 落地震动
       */
      if (landingShake > 0) {
        targetCameraY -= landingShake;
        landingShake *= 0.75;

        if (landingShake < 0.01) {
          landingShake = 0;
        }
      }

      /**
       * 镜头左右跟随玩家
       */
      camera.position.x += (player.position.x - camera.position.x) * 0.08;

      /**
       * 镜头高度平滑变化
       */
      camera.position.y += (targetCameraY - camera.position.y) * 0.08;

      /**
       * 镜头远近平滑变化
       */
      camera.position.z += (targetCameraZ - camera.position.z) * 0.08;

      /**
       * FOV 平滑变化
       */
      camera.fov += (targetFov - camera.fov) * 0.04;
      camera.updateProjectionMatrix();

      /**
       * 镜头看向前方
       */
      camera.lookAt(player.position.x, 1, -20);

      /**
       * lookAt 会覆盖旋转，所以倾斜放在 lookAt 后面
       */
      camera.rotation.z += (targetTilt - camera.rotation.z) * 0.08;
    }

    function update() {
      if (isGameOver) return;

      frame++;
      scoreValue++;

      if (frame % 10 === 0) {
        setScore(scoreValue);
      }

      /**
       * 游戏速度逐渐增加
       */
      speed += 0.000035;

      updatePlayer();
      updateCamera();
      updateRoads();
      updateTrees();
      updateSegments();
    }

    function render() {
      requestAnimationFrame(render);

      update();

      renderer.render(scene, camera);

      /**
       * Expo GL 必须调用
       */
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
