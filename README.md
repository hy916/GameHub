# GameHub · 聚玩

50 款小游戏合集，基于 Expo + React Native。

## 游戏分类

| 分类 | 游戏 |
|------|------|
| 🧠 益智类 | 2048、数独、推箱子、华容道、一笔画、管道连接、迷宫、数字消除、记忆配对、数织 |
| 🎯 消除类 | 消消乐、泡泡龙、连连看、弹珠消除、宝石迷阵、水果消除、方块消除、水滴消除、糖果连线、合成大西瓜 |
| ♟️ 棋类 | 五子棋、中国象棋、围棋、井字棋、黑白棋、飞行棋、斗兽棋、国际象棋、纸牌接龙、蜘蛛纸牌 |
| 🎮 动作类 | 贪吃蛇、俄罗斯方块、打砖块、FlappyBird、切水果、打地鼠、神庙逃亡、酷跑、太空射击、跳一跳 |
| 🎲 趣味类 | 扫雷、你画我猜、成语接龙、幸运转盘、老虎机、剪刀石头布、猜数字、21点、找不同、拼图 |

## 启动

```bash
npm install
npx expo start
```

## 联机对战（五子棋）

```bash
cd server && npm install && node gomoku-server.js
```

两台手机连接同一 WiFi，在五子棋联机页面输入电脑 IP 后段即可匹配。

## 构建

```bash
# Android APK
eas build --platform android --profile android-dev

# iOS IPA（巨魔安装）
npx expo prebuild -p ios
cd ios && pod install
xcodebuild build -workspace app.xcworkspace -scheme app \
  -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  CODE_SIGNING_ALLOWED=NO
```
