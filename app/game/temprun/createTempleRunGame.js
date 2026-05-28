/**
 * game/createTempleRunGame.js
 * ------------------------------------------------------------
 * 游戏核心文件。
 *
 * 这里负责：
 * - 创建 Three.js renderer / scene / camera
 * - 加载贴图
 * - 创建玩家、道路、树、地图段
 * - 维护游戏状态
 * - 处理跳跃、滑铲、换道、重开
 * - 每帧更新游戏逻辑
 * - 每帧渲染画面
 * - dispose 时释放资源
 *
 * App.js 只负责 React UI 和手势输入，真正的游戏都在这里。
 */
import { Renderer } from "expo-three";
import * as THREE from "three";
import { loadGameTextures } from "./assets";
import { checkCoinCollect, checkObstacleCollision } from "./collision";
import {
  BASE_SPEED,
  CAMERA_CONFIG,
  COIN_CONFIG,
  LANES,
  MAX_SPEED,
  PLAYER_CONFIG,
  PLAYER_GROUND_Y,
  PLAYER_STATE,
  ROAD_COUNT,
  ROAD_LENGTH,
  SEGMENT_COUNT,
  SEGMENT_GAP,
  TREE_COUNT,
  TREE_GAP,
} from "./constants";
import { disposeObject3D } from "./dispose";
import {
  createPlayer,
  createRoadSegment,
  createTreeMesh,
  updateTreeTexture,
} from "./factory";
import { createSegments, recycleSegment, setupSegment } from "./segments";

/**
 * 创建游戏实例。
 *
 * gl：Expo GLView 创建出来的 WebGL 上下文。
 * onScoreChange：分数变化时通知 React UI。
 * onGameOver：游戏结束时通知 React UI。
 */
export async function createTempleRunGame(gl, { onScoreChange, onGameOver }) {
  /** GLView 的实际绘制尺寸。 */
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;

  /** expo-three 的 Renderer，负责把 Three.js 画面渲染到 GLView。 */
  const renderer = new Renderer({ gl });
  renderer.setSize(width, height);

  /** 场景。 */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);

  /** 先加载所有贴图，后面创建物体时直接使用。 */
  const textures = await loadGameTextures();

  /** 摄像机。 */
  const camera = new THREE.PerspectiveCamera(
    CAMERA_CONFIG.fov,
    width / height,
    0.1,
    1000,
  );
  camera.position.set(0, CAMERA_CONFIG.y, CAMERA_CONFIG.z);
  camera.lookAt(0, 1, -18);

  /** 基础光照。MeshBasicMaterial 不太依赖光照，但保留灯光方便以后换材质。 */
  scene.add(new THREE.AmbientLight(0xffffff, 0.65));

  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.position.set(0, 10, 10);
  scene.add(light);

  /** 创建玩家。 */
  const player = createPlayer(textures);
  scene.add(player);

  /** 创建循环道路。 */
  const roads = Array.from({ length: ROAD_COUNT }, (_, index) => {
    const road = createRoadSegment();
    road.position.z = -index * ROAD_LENGTH;
    scene.add(road);
    return road;
  });

  /** 创建地图段：障碍物 + 金币。 */
  const segments = createSegments({ scene, textures, count: SEGMENT_COUNT });

  /** 创建道路两侧树木装饰。 */
  const trees = Array.from({ length: TREE_COUNT }, (_, index) => {
    const tree = createTreeMesh(textures);
    const side = Math.random() < 0.5 ? -1 : 1;
    tree.position.set(side * 12, 2.2, -index * TREE_GAP);
    scene.add(tree);
    return tree;
  });

  /**
   * 游戏运行时状态。
   *
   * 这些值不放 React state，原因是：
   * - 每帧更新非常频繁
   * - 放 React state 会导致大量 re-render
   * - 游戏内部状态用普通对象更高效
   */
  const state = {
    currentLane: 1,
    speed: BASE_SPEED,
    frame: 0,
    score: 0,
    gameOver: false,
    playerState: PLAYER_STATE.RUNNING,
    velocityY: 0,
    slideTimer: 0,
    landingShake: 0,
    animationFrameId: null,
    disposed: false,
    lastScoreSyncAt: 0,
  };

  /**
   * 同步分数到 React UI。
   *
   * force = true：立即同步，例如吃金币、游戏结束、重开。
   * force = false：每隔一段帧数同步一次，减少 React 重渲染。
   */
  function syncScore(force = false) {
    if (force || state.frame - state.lastScoreSyncAt >= 15) {
      state.lastScoreSyncAt = state.frame;
      onScoreChange?.(state.score);
    }
  }

  /** 左移一条车道。 */
  function moveLeft() {
    state.currentLane = Math.max(0, state.currentLane - 1);
  }

  /** 右移一条车道。 */
  function moveRight() {
    state.currentLane = Math.min(2, state.currentLane + 1);
  }

  /** 跳跃。只有 running 状态可以跳。 */
  function jump() {
    if (state.playerState !== PLAYER_STATE.RUNNING) return;
    state.velocityY = PLAYER_CONFIG.jumpVelocity;
    state.playerState = PLAYER_STATE.JUMPING;
  }

  /** 滑铲。只有 running 状态可以滑。 */
  function slide() {
    if (state.playerState !== PLAYER_STATE.RUNNING) return;
    state.playerState = PLAYER_STATE.SLIDING;
    state.slideTimer = PLAYER_CONFIG.slideDuration;

    /** 滑铲时把人物压扁，并降低位置。 */
    player.scale.y = PLAYER_CONFIG.slideScaleY;
    player.position.y = PLAYER_CONFIG.slideY;
  }

  /** 结束滑铲，恢复人物大小和位置。 */
  function endSlide() {
    if (state.playerState === PLAYER_STATE.SLIDING) {
      state.playerState = PLAYER_STATE.RUNNING;
    }

    state.slideTimer = 0;
    player.scale.y = 1;
    player.position.y = PLAYER_GROUND_Y;
  }

  /** 游戏结束。 */
  function setGameOver() {
    if (state.gameOver) return;
    state.gameOver = true;
    state.playerState = PLAYER_STATE.DEAD;
    syncScore(true);
    onGameOver?.();
  }

  /**
   * 重置游戏。
   *
   * 注意：这里不重新创建对象，只重置位置和状态。
   * 这就是对象池版本比原版更稳定的原因。
   */
  function reset() {
    state.currentLane = 1;
    state.speed = BASE_SPEED;
    state.frame = 0;
    state.score = 0;
    state.gameOver = false;
    state.playerState = PLAYER_STATE.RUNNING;
    state.velocityY = 0;
    state.slideTimer = 0;
    state.landingShake = 0;
    state.lastScoreSyncAt = 0;

    player.scale.set(1, 1, 1);
    player.position.set(LANES[state.currentLane], PLAYER_GROUND_Y, 0);

    roads.forEach((road, index) => {
      road.position.z = -index * ROAD_LENGTH;
    });

    segments.forEach((segment, index) => {
      setupSegment(segment, -35 - index * SEGMENT_GAP);
    });

    trees.forEach((tree, index) => {
      const side = Math.random() < 0.5 ? -1 : 1;
      tree.position.set(side * 12, 2.2, -index * TREE_GAP);
      updateTreeTexture(tree, textures);
    });

    syncScore(true);
  }

  /** 更新玩家位置和动作。 */
  function updatePlayer() {
    /** 左右换道使用平滑插值，不是瞬移。 */
    player.position.x +=
      (LANES[state.currentLane] - player.position.x) * PLAYER_CONFIG.laneSmooth;

    /** 滑铲倒计时。 */
    if (state.playerState === PLAYER_STATE.SLIDING) {
      state.slideTimer -= 1;
      if (state.slideTimer <= 0) endSlide();
    }

    /** 跳跃物理：速度 + 重力。 */
    if (state.playerState === PLAYER_STATE.JUMPING) {
      player.position.y += state.velocityY;
      state.velocityY -= PLAYER_CONFIG.gravity;

      /** 落地。 */
      if (player.position.y <= PLAYER_GROUND_Y) {
        player.position.y = PLAYER_GROUND_Y;
        state.velocityY = 0;
        state.playerState = PLAYER_STATE.RUNNING;
        state.landingShake = PLAYER_CONFIG.landingShakeStrength;
      }
    }

    /** 保证人物始终面向摄像机。 */
    player.rotation.y = 0;
    player.lookAt(camera.position);
  }

  /** 更新循环道路。 */
  function updateRoads() {
    roads.forEach((road) => {
      road.position.z += state.speed;

      /** 道路经过玩家后，移动到最远处。 */
      if (road.position.z > ROAD_LENGTH) {
        road.position.z -= ROAD_LENGTH * ROAD_COUNT;
      }
    });
  }

  /** 更新道路两边的树。 */
  function updateTrees() {
    trees.forEach((tree) => {
      tree.position.z += state.speed;

      /** 树经过玩家后，回收到远处，并随机左右/换贴图。 */
      if (tree.position.z > 12) {
        tree.position.z -= TREE_GAP * trees.length;
        tree.position.x = (Math.random() < 0.5 ? -1 : 1) * 12;
        updateTreeTexture(tree, textures);
      }
    });
  }

  /** 更新地图段：障碍物、金币、回收、碰撞。 */
  function updateSegments() {
    segments.forEach((segment) => {
      segment.z += state.speed;
      segment.obstacle.position.z += state.speed;

      /**
       * 判断金币是否都通过玩家。
       * 防止障碍物过了以后 segment 立刻回收，导致后面金币突然消失。
       */
      const coinsPassed = !segment.coins.some(
        (coin) => coin.visible && coin.position.z < 14,
      );

      /** 障碍物和金币都通过后，回收这个地图段。 */
      if (segment.obstacle.position.z > 14 && coinsPassed) {
        recycleSegment(segment, segments);
        return;
      }

      /** 障碍物碰撞。 */
      if (
        checkObstacleCollision({
          obstacle: segment.obstacle,
          player,
          playerState: state.playerState,
        })
      ) {
        setGameOver();
        return;
      }

      /** 金币动画、移动、拾取。 */
      segment.coins.forEach((coin) => {
        /** 即使隐藏，也可以保留旋转逻辑；如果想极限优化，可以放到 visible 判断后面。 */
        const visible = coin.position.z > -35 && coin.position.z < 8;
        coin.visible = visible;

        if (!visible) return;
        /** 金币上下漂浮。 */
        coin.position.y =
          COIN_CONFIG.y + Math.sin(state.frame * 0.08 + coin.position.z) * 0.12;
        coin.position.z += state.speed;

        /** 拾取金币。 */
        if (
          checkCoinCollect({ coin, player, playerState: state.playerState })
        ) {
          coin.visible = false;
          state.score += COIN_CONFIG.collectScore;
          syncScore(true);
        }
      });
    });
  }

  /** 更新镜头。 */
  function updateCamera() {
    let targetCameraY = CAMERA_CONFIG.y;
    let targetCameraZ = CAMERA_CONFIG.z;
    let targetTilt = 0;

    /** 跳跃时镜头抬高并后拉。 */
    if (state.playerState === PLAYER_STATE.JUMPING) {
      targetCameraY = CAMERA_CONFIG.jumpY;
      targetCameraZ = CAMERA_CONFIG.jumpZ;
    }

    /** 滑铲时镜头压低、前冲、轻微倾斜。 */
    if (state.playerState === PLAYER_STATE.SLIDING) {
      targetCameraY = CAMERA_CONFIG.slideY;
      targetCameraZ = CAMERA_CONFIG.slideZ;
      targetTilt = CAMERA_CONFIG.slideTilt;
    }

    /** 速度越快，FOV 越大，速度感越强。 */
    let targetFov = CAMERA_CONFIG.fov + state.speed * 18;
    targetFov = Math.min(targetFov, CAMERA_CONFIG.maxFov);

    /** 落地震动。 */
    if (state.landingShake > 0) {
      targetCameraY -= state.landingShake;
      state.landingShake *= 0.75;
      if (state.landingShake < 0.01) state.landingShake = 0;
    }

    /** 镜头平滑跟随。 */
    camera.position.x +=
      (player.position.x - camera.position.x) * CAMERA_CONFIG.followX;
    camera.position.y +=
      (targetCameraY - camera.position.y) * CAMERA_CONFIG.followY;
    camera.position.z +=
      (targetCameraZ - camera.position.z) * CAMERA_CONFIG.followZ;

    camera.fov += (targetFov - camera.fov) * 0.04;
    camera.updateProjectionMatrix();

    camera.lookAt(player.position.x, CAMERA_CONFIG.lookY, CAMERA_CONFIG.lookZ);
    /** lookAt 会覆盖旋转，所以倾斜要放在 lookAt 后面。 */
    camera.rotation.z += (targetTilt - camera.rotation.z) * 0.08;
  }

  /** 每帧更新游戏逻辑。 */
  function update() {
    if (state.gameOver) return;

    state.frame += 1;
    state.score += 1;

    /** 速度逐渐增加，但不超过最大速度。 */
    state.speed = Math.min(MAX_SPEED, state.speed + 0.000035);

    updatePlayer();
    updateCamera();
    updateRoads();
    updateTrees();
    updateSegments();
    syncScore(false);
  }

  /** 渲染循环。 */
  function render() {
    if (state.disposed) return;

    update();
    renderer.render(scene, camera);

    /** Expo GLView 必须调用 endFrameEXP 才会显示这一帧。 */
    gl.endFrameEXP();

    state.animationFrameId = requestAnimationFrame(render);
  }

  /**
   * 释放资源。
   *
   * App 卸载、GLView 重建时必须调用。
   */
  function dispose() {
    state.disposed = true;

    if (state.animationFrameId) cancelAnimationFrame(state.animationFrameId);

    disposeObject3D(scene);

    /** 释放贴图。 */
    Object.values(textures.obstacles).forEach((texture) => texture.dispose?.());
    textures.trees.forEach((texture) => texture.dispose?.());
    textures.coin.dispose?.();
    textures.player.dispose?.();

    renderer.dispose?.();
  }

  /** 初始化一次，然后开始渲染。 */
  reset();
  render();

  /** 暴露给 App.js 使用的控制接口。 */
  return {
    moveLeft,
    moveRight,
    jump,
    slide,
    reset,
    dispose,
    get gameOver() {
      return state.gameOver;
    },
  };
}
