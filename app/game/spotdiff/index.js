import { getSpotdiffMaxLevel, saveSpotdiffMaxLevel } from "@/utils/storage";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Audio } from "expo-av";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from "react-native";

const { width } = Dimensions.get("window");
const IMG_WIDTH = width - 30;
const IMG_HEIGHT = IMG_WIDTH * 0.6;
const BASE_W = 800;
const BASE_H = 500;

const LEVELS = [
  {
    id: 1,
    title: "汤姆和杰瑞",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/1.jpg"),
    diff: require("../../../assets/images/spotdiff/1_diff.jpg"),
    diffPoints: [
      { x: 366, y: 151 },
      { x: 203, y: 70 },
      { x: 289, y: 357 },
      { x: 385, y: 404 },
      { x: 450, y: 163 },
      { x: 506, y: 210 },
    ],
    total: 6,
  },
  {
    id: 2,
    title: "疯狂动物城",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/2.jpg"),
    diff: require("../../../assets/images/spotdiff/2_diff.jpg"),
    diffPoints: [
      // 1. 左上角招牌 DMV → EMV
      { x: 79, y: 28 },
      // 2. 尼克的领带花纹
      { x: 276, y: 270 },
      // 3. 尼克的右耳颜色
      { x: 291, y: 33 },
      // 4. 桌上的纸张（白纸→纸飞机）
      { x: 354, y: 339 },
      // 5. 树懒的嘴部表情（闭合→大张）
      { x: 548, y: 193 },
      // 6. 马克杯文字
      { x: 556, y: 373 },
      // 7. 树懒的手表时间/颜色
      { x: 671, y: 378 },
      // 8. 电脑屏幕照片（朱迪→尼克）
      { x: 430, y: 299 },
      // 9. 时钟时间
      { x: 380, y: 42 },
      // 10. 墙上日历图案
      { x: 708, y: 13 },
      // 11. 朱迪头发
      { x: 165, y: 237 },
      // 12. 朱迪的臂膀上的萝卜
      { x: 94, y: 387 },
      // 13. 花盆树枝
      { x: 34, y: 96 },
    ],
    total: 13,
  },
  {
    id: 3,
    title: "辛普森·打车",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/3.jpg"),
    diff: require("../../../assets/images/spotdiff/3_diff.jpg"),
    diffPoints: [
      // 1. 路牌：汽车标志 → P字停车标志ok
      { x: 61, y: 121 },
      // 2. 司机的帽子：有帽子 → 光头ok
      { x: 358, y: 165 },
      // 3. 小狗：无舌头 → 伸舌头ok
      { x: 200, y: 400 },
      // 4. 地上：手机/钱包 → 消失ok
      { x: 553, y: 481 },
      // 5. 出租车雨刮刷ok
      { x: 133, y: 257 },
      // 6. 行李箱：空箱 → 有报纸露出ok
      { x: 718, y: 318 },
      // 7. 建筑窗户旁：空白 → 数字"27"0k
      { x: 539, y: 41 },
      // 7. 建筑窗户旁：空白 → 数字"27"0k
      { x: 659, y: 103 },
      // 8. 打车人衣服衬衫褶皱ok
      { x: 586, y: 259 },
      // 9. 狗旁边：狗屎 → 消失ok
      { x: 53, y: 477 },
      // 10. 出租车左后视镜ok
      { x: 317, y: 260 },
    ],
    total: 10,
  },
  {
    id: 4,
    title: "糖果屋找不同",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/4.jpg"),
    diff: require("../../../assets/images/spotdiff/4_diff.jpg"),
    diffPoints: [
      // 1. 冰淇淋顶部：粉色糖粒 → 绿色糖粒
      { x: 173, y: 48 },
      // 2. 屋顶奶油装饰：4个粉色糖粒 → 3个粉色糖粒
      { x: 425, y: 22 },
      // 3. 屋顶烟囱旁的云朵样子
      { x: 659, y: 52 },
      // 4. 房子中间装饰：花朵 → 椒盐卷饼
      { x: 445, y: 182 },
      // 5. 姜饼人：红色蝴蝶结 → 无蝴蝶结
      { x: 242, y: 375 },
      // 6. 地上糖果：条纹糖果 → 彩色糖果
      { x: 168, y: 480 },
      // 7. 地上巧克力：方形带黄 → 普通方形
      { x: 413, y: 466 },
      // 8. 地上圆柱糖果：蓝粉各4个 → 蓝粉数量变化
      { x: 538, y: 438 },
      // 9. 右侧棒棒糖：带绿色花纹 → 纯红白花纹
      { x: 755, y: 162 },
      // 10. 屋子左边窗户形状不一样
      { x: 236, y: 240 },
      // 11. 右边地上巧克力花纹不一样
      { x: 671, y: 474 },
      // 12. 左边屋顶格子上方形状不一样
      { x: 326, y: 109 },
    ],
    total: 12,
  },
  {
    id: 5,
    title: "蜡笔小新的家",
    theme: "动漫",
    origin: require("../../../assets/images/spotdiff/5.jpg"),
    diff: require("../../../assets/images/spotdiff/5_diff.jpg"),
    diffPoints: [
      // 1. 晾衣绳颜色
      { x: 401, y: 145 },
      // 2. 房子上方的天线：有天线 → 无天线
      { x: 467, y: 22 },
      // 3. 邮箱图标
      { x: 347, y: 423 },
      // 4. 右侧二楼窗户：有狗 → 无狗
      { x: 619, y: 254 },
      // 5. 左边一楼玻璃门左上角排烟孔
      { x: 105, y: 433 },
      // 6. 白色被子褶皱不同
      { x: 309, y: 224 },
    ],
    total: 6,
  },
  {
    id: 6,
    title: "复古街景",
    theme: "写实",
    origin: require("../../../assets/images/spotdiff/6.jpg"),
    diff: require("../../../assets/images/spotdiff/6_diff.jpg"),
    diffPoints: [
      // 1. 店铺招牌："1988" → "1985"
      { x: 736, y: 76 },
      // 2. 菜鸟驿站logo：有logo → 无logo
      { x: 554, y: 71 },
      // 3. 修车店楼顶：空白 → 望远镜
      { x: 455, y: 25 },
      // 4. 修车店门：右侧门有字 → 门无文字
      { x: 385, y: 180 },
      // 5. 奔跑小女孩前面男孩：有男孩 → 男孩消失
      { x: 227, y: 370 },
      // 6. 修车店门前车轮：有车轮 → 无车轮
      { x: 420, y: 299 },
      // 7. 右下角店铺招牌："小吃部" → "陕北特色"
      { x: 749, y: 315 },
      // 8. 右上角柜台物品：有物品 → 无物品
      { x: 166, y: 48 },
    ],
    total: 8,
  },
  {
    id: 7,
    title: "猪猪古风",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/7.jpg"),
    diff: require("../../../assets/images/spotdiff/7_diff.jpg"),
    diffPoints: [
      // 1. 桌子上的玩偶颜色：粉色玩偶 → 绿色玩偶
      { x: 95, y: 225 },
      // 2. 推车的书本：蓝色书 → 紫色书
      { x: 361, y: 395 },
      // 3. 吃饭小猪的筷子：拿筷子姿势不同
      { x: 368, y: 80 },
      // 4. 抬轿小猪头顶帽子：有 → 无
      { x: 478, y: 110 },
      // 5. 扫地小猪扫把方向：向左 → 向右
      { x: 597, y: 440 },
    ],
    total: 5,
  },
  {
    id: 8,
    title: "蜡笔小新·昆虫版",
    theme: "动漫",
    origin: require("../../../assets/images/spotdiff/8.jpg"),
    diff: require("../../../assets/images/spotdiff/8_diff.jpg"),
    diffPoints: [
      // 1. 左下角花瓣颜色：绿色 → 紫色
      { x: 15, y: 492 },
      // 2. 粉色花瓣下面点数：2个 → 1个
      { x: 510, y: 356 },
      // 3. 七色虫头上触角：有 → 无
      { x: 705, y: 234 },
      // 4. 蜡笔小新左边胳肢窝褶皱：有褶皱 → 无褶皱
      { x: 33, y: 131 },
      // 5. 七星瓢虫腹部横线：有 → 无
      { x: 238, y: 211 },
      // 6. 底部花丛颜色：橙色 → 黄色
      { x: 525, y: 471 },
      // 7. 向日葵白色部分不一样
      { x: 269, y: 485 },
    ],
    total: 7,
  },
  {
    id: 9,
    title: "极地度假",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/9.jpg"),
    diff: require("../../../assets/images/spotdiff/9_diff.jpg"),
    diffPoints: [
      // 1. 冰箱文字：位置/细节差异
      { x: 136, y: 17 },
      // 2. 冰箱文字后面天空部分：有云朵 → 无云朵
      { x: 12, y: 30 },
      // 2. 企鹅的翅膀：无白色线条 → 有白色线条
      { x: 50, y: 340 },
      // 4. 饮料杯位置：杯子在右 → 杯子在左
      { x: 246, y: 271 },
      // 5. 躺椅背部条纹有无：有条纹 → 无条纹
      { x: 294, y: 128 },
      // 6. 海象鼻子：黑色鼻子 → 粉色鼻子
      { x: 543, y: 149 },
      // 7. 海象牙齿：上牙短 → 上牙长
      { x: 473, y: 301 },
      // 8. 海象牙齿：上牙短 → 上牙长
      { x: 563, y: 349 },
      // 9. 泳池水面：绿色水面 → 灰色水面
      { x: 384, y: 342 },
      // 10. 背景冰山：冰块细节差异
      { x: 767, y: 27 },
      // 11. 右边泳池水面：绿色水面 → 灰色水面
      { x: 780, y: 305 },
      // 12. 伞下躺椅：阴影/细节差异
      { x: 369, y: 206 },
    ],
    total: 12,
  },
  {
    id: 10,
    title: "猫狗钓鱼",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/10.jpg"),
    diff: require("../../../assets/images/spotdiff/10_diff.jpg"),
    diffPoints: [
      // 1. 小猫帽子上的蝴蝶结：在帽子前面 → 在帽子侧面
      { x: 93, y: 84 },
      // 2. 小猫帽子上的蝴蝶结：在帽子前面 → 在帽子侧面
      { x: 185, y: 38 },
      // 3. 小猫的裙子条纹多少：多条纹 → 少条纹
      { x: 130, y: 250 },
      // 4. 小猫的尾巴大小：大 → 小
      { x: 48, y: 241 },
      // 5. 左侧草丛的芦苇：2根 → 3根
      { x: 186, y: 444 },
      // 6. 小狗的帽子：高帽子 → 低帽子
      { x: 327, y: 126 },
      // 7. 小狗的裤子：蓝色短裤 → 红色短裤
      { x: 380, y: 363 },
      // 8. 鱼线末端的鱼饵：细节/形状差异
      { x: 721, y: 416 },
      // 9. 右侧草丛的芦苇：1根 → 0根
      { x: 721, y: 215 },
      // 10. 水桶远近位置：水桶在前 → 水桶在后
      { x: 536, y: 328 },
      // 11. 背景灌木丛：叶片细节差异
      { x: 638, y: 19 },
    ],
    total: 11,
  },
  {
    id: 11,
    title: "蜡笔小新全家福",
    theme: "动漫",
    origin: require("../../../assets/images/spotdiff/11.jpg"),
    diff: require("../../../assets/images/spotdiff/11_diff.jpg"),
    diffPoints: [
      // 1. 桌上的餐盘：有餐盘 → 无餐盘
      { x: 125, y: 408 },
      // 2. 狗狗的肚脐：有 → 无
      { x: 565, y: 335 },
      // 3. 绿衣女士的领口：粉色内搭 → 无粉色内搭
      { x: 519, y: 120 },
      // 4. 右下角剪刀手：剪刀手 → 普通手势
      { x: 729, y: 470 },
      // 5. 小新的面部表情：表情不同
      { x: 468, y: 320 },
      // 6. 桌上的酒瓶：标签细节不同
      { x: 335, y: 325 },
    ],
    total: 6,
  },
  {
    id: 12,
    title: "小新的客厅",
    theme: "动漫",
    origin: require("../../../assets/images/spotdiff/12.jpg"),
    diff: require("../../../assets/images/spotdiff/12_diff.jpg"),
    diffPoints: [
      // 1. 左上角标题旁：有文字提示 → 无文字提示
      { x: 42, y: 49 },
      // 2. 电视画面：小新闭眼 → 小新睁眼
      { x: 108, y: 206 },
      // 3. 墙上的小画：黄色花 → 红色花
      { x: 468, y: 71 },
      // 4. 沙发右侧的抱枕：紫色 → 蓝色
      { x: 704, y: 275 },
      // 5. 墙上的大画：风景画 → 三朵花
      { x: 664, y: 66 },
      // 6. 小白的项圈：蓝色 → 无项圈
      { x: 637, y: 424 },
      // 7. 小新脸部腮红：有腮红 → 无腮红
      { x: 607, y: 267 },
      // 8. 花瓶里面花瓣
      { x: 309, y: 174 },
      // 9. 抱枕斑点
      { x: 430, y: 250 },
    ],
    total: 9,
  },
  {
    id: 13,
    title: "春日花店",
    theme: "治愈",
    origin: require("../../../assets/images/spotdiff/13.jpg"),
    diff: require("../../../assets/images/spotdiff/13_diff.jpg"),
    diffPoints: [
      // 1. 粉色郁金香：粉色
      { x: 40, y: 262 },
      // 2. 左上叶子缺失
      { x: 56, y: 55 },
      // 3. 蝴蝶兰花瓣颜色不一样
      { x: 278, y: 71 },
      // 4. 猫的眼睛：睁着 → 闭着
      { x: 285, y: 468 },
      // 5. 猫的上面的花蕊颜色
      { x: 307, y: 229 },
      // 6. 小鸟左上掉落的花
      { x: 409, y: 426 },
      // 7. 小鸟头上花盆叶子
      { x: 506, y: 291 },
      // 8. 木箱上的紫色小花：在右上角 → 在右下角
      { x: 672, y: 404 },
      // 9. 左上角紫色兰花：多了一朵 → 少了一朵
      { x: 735, y: 267 },
      // 10. 最右侧粉色绣球：花瓣数量差异
      { x: 753, y: 57 },
    ],
    total: 10,
  },
  {
    id: 14,
    title: "城市遛狗",
    theme: "卡通",
    origin: require("../../../assets/images/spotdiff/14.jpg"),
    diff: require("../../../assets/images/spotdiff/14_diff.jpg"),
    diffPoints: [
      // 1. 女士的腰带：无腰带 → 有棕色腰带
      { x: 214, y: 70 },
      // 2. 女士的袜子：紫色条纹 → 蓝色条纹
      { x: 238, y: 326 },
      // 3. 金毛的舌头：吐舌头 → 闭着嘴
      { x: 432, y: 234 },
      // 4. 碎花裙图饰
      { x: 439, y: 10 },
      // 5. 卷毛狗步伐
      { x: 276, y: 135 },
      // 6. 购物袋文字："FLOW" → "LOVE"
      { x: 548, y: 231 },
      // 7. 女士的项链
      { x: 640, y: 29 },
      // 8. 女士遛狗绳手端位置
      { x: 745, y: 198 },
      // 9. 女士的鞋子：蓝色鞋子 → 粉色鞋子
      { x: 741, y: 362 },
      // 10. 腊肠狗的衣服：棕黄色菱格 → 蓝色菱格
      { x: 539, y: 420 },
      // 11. 包包丝巾
      { x: 63, y: 122 },
      // 12. 狗尾巴开衩
      { x: 31, y: 304 },
    ],
    total: 12,
  },
];

const getStarRank = (useTime, clickStep, totalDiff) => {
  let star = 1;
  if (useTime <= 60 && clickStep <= totalDiff * 2) star = 3;
  else if (useTime <= 120 && clickStep <= totalDiff * 3) star = 2;
  return star;
};

export default function FindDiffGame() {
  const [curLevelIdx, setCurLevelIdx] = useState(0);
  const [foundList, setFoundList] = useState([]);
  const [lifeNum, setLifeNum] = useState(3);
  const [gameTime, setGameTime] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isLevelWin, setIsLevelWin] = useState(false);
  const [hintPos, setHintPos] = useState(null);
  const [useHintCount, setUseHintCount] = useState(0);
  const MAX_HINT = 3;

  const [showLevelPage, setShowLevelPage] = useState(false);
  const [showSettingPage, setShowSettingPage] = useState(false);
  const [maxCompletedLevel, setMaxCompletedLevel] = useState(-1);
  const [soundOpen, setSoundOpen] = useState(true);

  const isAllCleared = maxCompletedLevel >= LEVELS.length - 1;

  // 判断关卡是否解锁：全部通关 → 所有关都可选；否则只能选已完成关的下一关
  const isLevelUnlocked = (idx) => {
    return isAllCleared || idx <= maxCompletedLevel + 1;
  };

  const timer = useRef(null);
  const soundRight = useRef(null);
  const soundWrong = useRef(null);

  // ✅ 修复动画定义（标准写法）
  const hintFadeAnim = useRef(new Animated.Value(0));
  const winScaleAnim = useRef(new Animated.Value(0));

  const curLevel = LEVELS[curLevelIdx];
  const totalDiff = curLevel.diffPoints.length;

  useEffect(() => {
    const initAudio = async () => {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
      soundRight.current = (
        await Audio.Sound.createAsync(
          require("../../../assets/audio/clear.mp3"),
        )
      ).sound;
      soundWrong.current = (
        await Audio.Sound.createAsync(
          require("../../../assets/audio/weidazhong.mp3"),
        )
      ).sound;
    };
    initAudio();
    return () => {
      soundRight.current?.unloadAsync();
      soundWrong.current?.unloadAsync();
    };
  }, []);

  useEffect(() => {
    const loadData = async () => {
      const maxLv = await getSpotdiffMaxLevel();
      // 兼容旧版 AsyncStorage 数据
      if (maxLv < 0) {
        const old = await AsyncStorage.getItem("findDiffUnlock");
        if (old) {
          const arr = JSON.parse(old);
          setMaxCompletedLevel(arr.length - 1);
          saveSpotdiffMaxLevel(arr.length - 1);
          return;
        }
      }
      setMaxCompletedLevel(maxLv);
    };
    loadData();
  }, []);

  useEffect(() => {
    const loadSoundSetting = async () => {
      const soundState = await AsyncStorage.getItem("findDiffSound");
      if (soundState !== null) setSoundOpen(JSON.parse(soundState));
    };
    loadSoundSetting();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem("findDiffSound", JSON.stringify(soundOpen));
  }, [soundOpen]);

  useEffect(() => {
    if (!isGameOver && !isLevelWin) {
      timer.current = setInterval(() => setGameTime((t) => t + 1), 1000);
    } else clearInterval(timer.current);
    return () => clearInterval(timer.current);
  }, [isGameOver, isLevelWin]);

  const playCorrect = () => {
    if (!soundOpen) return;
    soundRight.current?.replayAsync();
    Vibration.vibrate(50);
  };
  const playError = () => {
    if (!soundOpen) return;
    soundWrong.current?.replayAsync();
    Vibration.vibrate([80, 80]);
  };

  const resetCurrentLevel = (index) => {
    setCurLevelIdx(index);
    setFoundList([]);
    setLifeNum(3);
    setGameTime(0);
    setClickCount(0);
    setIsGameOver(false);
    setIsLevelWin(false);
    setHintPos(null);
    setUseHintCount(0);
  };

  const handleImageClick = (e) => {
    if (isGameOver || isLevelWin) return;
    const { locationX, locationY } = e.nativeEvent;
    const clickPerX = locationX / IMG_WIDTH;
    const clickPerY = locationY / IMG_HEIGHT;

    console.log(
      "点位坐标",
      Math.round(clickPerX * BASE_W),
      Math.round(clickPerY * BASE_H),
    );
    setClickCount((c) => c + 1);

    const targetDiff = curLevel.diffPoints.find((item) => {
      const pointPerX = item.x / BASE_W;
      const pointPerY = item.y / BASE_H;
      const key = `${item.x}-${item.y}`;
      return (
        Math.abs(clickPerX - pointPerX) < 0.07 &&
        Math.abs(clickPerY - pointPerY) < 0.07 &&
        !foundList.includes(key)
      );
    });

    if (targetDiff) {
      playCorrect();
      const newFound = [...foundList, `${targetDiff.x}-${targetDiff.y}`];
      setFoundList(newFound);

      if (newFound.length >= totalDiff) {
        setIsLevelWin(true);
        startWinAnim();
        if (curLevelIdx > maxCompletedLevel) {
          setMaxCompletedLevel(curLevelIdx);
          saveSpotdiffMaxLevel(curLevelIdx);
        }
      }
    } else {
      playError();
      const nowLife = lifeNum - 1;
      setLifeNum(nowLife);
      if (nowLife <= 0) {
        setIsGameOver(true);
        Alert.alert("游戏失败", "生命值用完啦，重新挑战吧！", [
          { text: "重新开始", onPress: () => resetCurrentLevel(curLevelIdx) },
        ]);
      }
    }
  };

  // ✅ 修复提示动画
  const openHint = () => {
    if (isGameOver || isLevelWin) return;
    if (useHintCount >= MAX_HINT)
      return Alert.alert("提示已用完", "本关最多使用3次提示");
    const remainPoints = curLevel.diffPoints.filter(
      (p) => !foundList.includes(`${p.x}-${p.y}`),
    );
    if (remainPoints.length === 0) return;

    const tipPoint = remainPoints[0];
    const tipX = (tipPoint.x / BASE_W) * IMG_WIDTH;
    const tipY = (tipPoint.y / BASE_H) * IMG_HEIGHT;
    setHintPos({ x: tipX, y: tipY });
    setUseHintCount((c) => c + 1);

    hintFadeAnim.current.setValue(0);
    Animated.loop(
      Animated.timing(hintFadeAnim.current, {
        toValue: 1,
        duration: 400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();

    setTimeout(() => {
      setHintPos(null);
      hintFadeAnim.current.stopAnimation();
    }, 2500);
  };

  // ✅ 修复通关动画
  const startWinAnim = () => {
    winScaleAnim.current.setValue(0);
    Animated.spring(winScaleAnim.current, {
      toValue: 1,
      friction: 6,
      useNativeDriver: true,
    }).start();
  };

  const renderFoundMark = () => {
    return foundList.map((key) => {
      const [x, y] = key.split("-");
      const markX = (Number(x) / BASE_W) * IMG_WIDTH;
      const markY = (Number(y) / BASE_H) * IMG_HEIGHT;
      return (
        <View
          key={key}
          style={[styles.markCircle, { left: markX - 20, top: markY - 20 }]}
        />
      );
    });
  };

  const formatTime = (s) => {
    let m = Math.floor(s / 60);
    let sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const renderStar = () => {
    const star = getStarRank(gameTime, clickCount, totalDiff);
    let str = "";
    for (let i = 0; i < 3; i++) str += i < star ? "⭐" : "☆";
    return str;
  };

  if (showLevelPage) {
    return (
      <View style={styles.pageWrap}>
        <Text style={styles.pageTitle}>选择关卡</Text>
        {isAllCleared && (
          <Text style={styles.allClearedHint}>🎉 已全部通关，可任选关卡</Text>
        )}
        {LEVELS.map((item, idx) => {
          const unlocked = isLevelUnlocked(idx);
          return (
            <TouchableOpacity
              key={item.id}
              disabled={!unlocked}
              style={[styles.levelItem, !unlocked && styles.lockItem]}
              onPress={() => {
                resetCurrentLevel(idx);
                setShowLevelPage(false);
              }}
            >
              <Text style={styles.levelText}>
                {unlocked
                  ? `第${item.id}关 · ${item.title}${idx <= maxCompletedLevel ? " ✅" : ""}`
                  : `🔒 第${item.id}关 未解锁`}
              </Text>
              <Text style={styles.themeTxt}>风格：{item.theme}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setShowLevelPage(false)}
        >
          <Text style={styles.backTxt}>返回游戏</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (showSettingPage) {
    return (
      <View style={styles.pageWrap}>
        <Text style={styles.pageTitle}>游戏设置</Text>
        <View style={styles.setRow}>
          <Text style={styles.setTxt}>音效开启</Text>
          <Switch value={soundOpen} onValueChange={setSoundOpen} />
        </View>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setShowSettingPage(false)}
        >
          <Text style={styles.backTxt}>返回游戏</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topInfoBar}>
        <TouchableOpacity onPress={() => setShowLevelPage(true)}>
          <Text style={styles.levelName}>{curLevel.title}</Text>
        </TouchableOpacity>
        <Text style={styles.liveTxt}>❤️ {lifeNum}</Text>
        <Text style={styles.timeTxt}>⏱ {formatTime(gameTime)}</Text>
        <Text style={styles.progressTxt}>
          {foundList.length}/{totalDiff}
        </Text>
      </View>

      <View style={styles.imgBox}>
        <Image
          source={curLevel.origin}
          style={styles.imgStyle}
          resizeMode="cover"
        />
      </View>

      <TouchableOpacity
        style={styles.imgBox}
        activeOpacity={0.9}
        onPress={handleImageClick}
      >
        <Image
          source={curLevel.diff}
          style={styles.imgStyle}
          resizeMode="cover"
        />
        {renderFoundMark()}
        {hintPos && (
          <Animated.View
            style={[
              styles.hintCircle,
              {
                left: hintPos.x - 30,
                top: hintPos.y - 30,
                opacity: hintFadeAnim.current.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.2, 1],
                }),
              },
            ]}
          />
        )}
      </TouchableOpacity>

      <View style={styles.btnGroup}>
        <TouchableOpacity style={styles.tipBtn} onPress={openHint}>
          <Text style={styles.btnFont}>提示({MAX_HINT - useHintCount})</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.resetBtn}
          onPress={() => resetCurrentLevel(curLevelIdx)}
        >
          <Text style={styles.btnFont}>重置</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.setBtn}
          onPress={() => setShowSettingPage(true)}
        >
          <Text style={styles.btnFont}>设置</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.selectLevelBtn}
          onPress={() => setShowLevelPage(true)}
        >
          <Text style={styles.btnFont}>选关</Text>
        </TouchableOpacity>
      </View>

      {isLevelWin && (
        <Animated.View
          style={[
            styles.winPopup,
            { transform: [{ scale: winScaleAnim.current }] },
          ]}
        >
          <Text style={styles.winTitle}>🎉 恭喜通关</Text>
          <Text style={styles.starShow}>{renderStar()}</Text>
          <Text style={styles.winInfo}>用时：{formatTime(gameTime)}</Text>
          <Text style={styles.winInfo}>点击次数：{clickCount}</Text>
          {curLevelIdx < LEVELS.length - 1 && (
            <TouchableOpacity
              style={styles.winNextBtn}
              onPress={() => resetCurrentLevel(curLevelIdx + 1)}
            >
              <Text style={styles.winNextBtnText}>下一关 ▶</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.winSelectBtn}
            onPress={() => setShowLevelPage(true)}
          >
            <Text style={styles.winSelectBtnText}>选择关卡</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
    paddingTop: 40,
    paddingHorizontal: 15,
  },
  topInfoBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  levelName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#2374e1",
  },
  liveTxt: { fontSize: 15, color: "#e63946" },
  timeTxt: { fontSize: 15, color: "#06a77d" },
  progressTxt: { fontSize: 15, color: "#f77f00" },
  imgBox: {
    width: IMG_WIDTH,
    height: IMG_HEIGHT,
    borderRadius: 12,
    overflow: "hidden",
    alignSelf: "center",
    marginBottom: 12,
  },
  imgStyle: {
    width: "100%",
    height: "100%",
  },
  markCircle: {
    position: "absolute",
    width: 40,
    height: 40,
    borderWidth: 5,
    borderColor: "#e63946",
    borderRadius: 999,
    backgroundColor: "rgba(230,57,70,0.15)",
  },
  hintCircle: {
    position: "absolute",
    width: 40,
    height: 40,
    borderWidth: 5,
    borderColor: "#ffbe0b",
    borderRadius: 999,
    backgroundColor: "rgba(255,190,11,0.25)",
  },
  btnGroup: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 10,
  },
  tipBtn: {
    backgroundColor: "#ffbe0b",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  resetBtn: {
    backgroundColor: "#6c757d",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  setBtn: {
    backgroundColor: "#9381ff",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  selectLevelBtn: {
    backgroundColor: "#2374e1",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  nextBtn: {
    backgroundColor: "#06a77d",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  btnFont: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 13,
  },
  winPopup: {
    position: "absolute",
    top: "35%",
    left: "12%",
    right: "12%",
    backgroundColor: "rgba(0,0,0,0.85)",
    paddingVertical: 25,
    borderRadius: 16,
    alignItems: "center",
  },
  winTitle: {
    fontSize: 22,
    color: "#fff",
    fontWeight: "bold",
    marginBottom: 8,
  },
  starShow: {
    fontSize: 28,
    marginBottom: 10,
  },
  winInfo: {
    fontSize: 15,
    color: "#ddd",
    marginVertical: 2,
  },
  winNextBtn: {
    backgroundColor: "#ff6b35",
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 18,
    shadowColor: "#ff6b35",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  winNextBtnText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 18,
  },
  winSelectBtn: {
    marginTop: 10,
    paddingVertical: 8,
  },
  winSelectBtnText: {
    color: "#aaa",
    fontSize: 14,
  },
  allClearedHint: {
    fontSize: 15,
    color: "#ffbe0b",
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 16,
  },
  pageWrap: {
    flex: 1,
    backgroundColor: "#f8f9fa",
    paddingTop: 50,
    paddingHorizontal: 20,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 30,
  },
  levelItem: {
    backgroundColor: "#2374e1",
    paddingVertical: 16,
    borderRadius: 10,
    marginBottom: 12,
    paddingHorizontal: 15,
  },
  lockItem: {
    backgroundColor: "#adb5bd",
  },
  levelText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  themeTxt: {
    color: "#e9ecef",
    fontSize: 12,
    marginTop: 4,
  },
  setRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  setTxt: {
    fontSize: 16,
  },
  backBtn: {
    marginTop: 30,
    alignItems: "center",
  },
  backTxt: {
    fontSize: 16,
    color: "#2374e1",
  },
});
