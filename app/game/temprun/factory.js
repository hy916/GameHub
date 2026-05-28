/**
 * game/factory.js
 * ------------------------------------------------------------
 * 这个文件负责创建 Three.js 里的各种对象：
 * - 人物
 * - 道路
 * - 障碍物对象池
 * - 金币对象池
 * - 树木装饰
 *
 * 把创建逻辑集中在这里，主循环会更清楚。
 */
import * as THREE from "three";
import {
  COIN_CONFIG,
  COIN_COUNT,
  OBSTACLE_CONFIG,
  PLAYER_CONFIG,
  ROAD_LENGTH,
} from "./constants";
import { randomItem } from "./random";

/**
 * 创建玩家。
 *
 * 当前玩家不是 3D 模型，而是一个贴透明 PNG 的平面。
 * 好处：性能好，替换图片简单。
 */
export function createPlayer(textures) {
  const player = new THREE.Mesh(
    new THREE.PlaneGeometry(PLAYER_CONFIG.width, PLAYER_CONFIG.height),
    new THREE.MeshBasicMaterial({
      map: textures.player,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
    }),
  );

  return player;
}

/**
 * 创建一段道路。
 *
 * 每段道路是一个 Group，里面包含：
 * - 左草地
 * - 右草地
 * - 黑色路面
 * - 两条白色车道线
 *
 * 道路会循环向后移动，超过玩家后再放回远处。
 */
export function createRoadSegment() {
  const roadGroup = new THREE.Group();

  const leftGrass = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.2, ROAD_LENGTH),
    new THREE.MeshBasicMaterial({ color: 0x2e8b57 }),
  );
  leftGrass.position.set(-16, -1.2, 0);
  roadGroup.add(leftGrass);

  /** clone 可以复用左草地的 geometry/material，减少重复创建。 */
  const rightGrass = leftGrass.clone();
  rightGrass.position.set(16, -1.2, 0);
  roadGroup.add(rightGrass);

  const road = new THREE.Mesh(
    new THREE.BoxGeometry(13, 0.25, ROAD_LENGTH),
    new THREE.MeshBasicMaterial({ color: 0x333333 }),
  );
  road.position.set(0, -1.1, 0);
  roadGroup.add(road);

  /** 两条车道线，x = -2 和 x = 2。 */
  for (const x of [-2, 2]) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, ROAD_LENGTH),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    line.position.set(x, -0.9, 0);
    roadGroup.add(line);
  }

  return roadGroup;
}

/**
 * 创建一个“障碍物对象池”。
 *
 * 为什么不是每次创建一个障碍物？
 * 原始版本每次回收地图段都会 remove 旧障碍物、new 新障碍物，
 * 长时间运行后容易产生内存压力。
 *
 * 现在每个地图段固定持有一个 Group，Group 里提前放好三种障碍物：
 * - long
 * - slide
 * - jump
 *
 * 回收地图段时只切换 visible，不再反复 new Mesh。
 */
export function createObstaclePoolMesh(textures) {
  const group = new THREE.Group();

  /** userData 用来保存碰撞检测需要的数据。 */
  group.userData.type = "long";
  group.userData.lane = 1;
  group.userData.depth = OBSTACLE_CONFIG.long.depth;
  group.userData.hitWidth = OBSTACLE_CONFIG.long.hitWidth;

  Object.entries(OBSTACLE_CONFIG).forEach(([type, config]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(config.width, config.height),
      new THREE.MeshBasicMaterial({
        map: textures.obstacles[type],
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide,
      }),
    );

    /** y 是这种障碍物自己的高度。Group 的 y 保持 0。 */
    mesh.position.y = config.y;
    mesh.visible = false;
    mesh.userData.type = type;
    group.add(mesh);
  });

  return group;
}

/**
 * 切换障碍物类型。
 *
 * 这个函数不会创建新对象，只是：
 * - 更新 Group 的碰撞数据
 * - 显示对应类型的 mesh
 * - 隐藏其他类型的 mesh
 */
export function setObstacleType(obstacleGroup, type) {
  const config = OBSTACLE_CONFIG[type];

  obstacleGroup.userData.type = type;
  obstacleGroup.userData.depth = config.depth;
  obstacleGroup.userData.hitWidth = config.hitWidth;

  obstacleGroup.children.forEach((mesh) => {
    mesh.visible = mesh.userData.type === type;
  });
}

/** 创建一枚金币。 */
export function createCoinMesh(texture) {
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(
      COIN_CONFIG.radius,
      COIN_CONFIG.radius,
      COIN_CONFIG.depth,
      COIN_CONFIG.segments,
    ),
    new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff }),
  );

  /** 让圆柱横过来，看起来像面向玩家的金币。 */
  coin.rotation.z = Math.PI / 2;

  /** 默认隐藏，等地图段需要金币时再显示。 */
  coin.visible = false;
  return coin;
}

/**
 * 创建金币池。
 *
 * 每个地图段固定拥有 COIN_COUNT 个金币，
 * 需要时显示，不需要时隐藏。
 */
export function createCoinPool(texture) {
  return Array.from({ length: COIN_COUNT }, () => createCoinMesh(texture));
}

/** 创建树木装饰。 */
export function createTreeMesh(textures) {
  const tree = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 14),
    new THREE.MeshBasicMaterial({
      map: randomItem(textures.trees),
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
    }),
  );

  return tree;
}

/**
 * 树回收时随机换一张树贴图，让场景看起来更丰富。
 */
export function updateTreeTexture(tree, textures) {
  tree.material.map = randomItem(textures.trees);
  tree.material.needsUpdate = true;
}
