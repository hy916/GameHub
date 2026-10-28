# GameHub · 聚玩

这是一款小游戏合集，基于 Expo + React Native开发。

## 当前版本定位

当前为本地/局域网版本：昵称、收藏、进度和成绩仅保存在当前设备。账号登录、云端同步、支付会员、全球榜、好友系统和随机匹配入口会继续保留在界面中，但尚未接入实际服务。局域网对战仅适用于受信任的同一 Wi‑Fi，创建者会提供 IP 与 6 位房间码。

## 游戏分类

| 分类      | 游戏                                                                                     |
| --------- | ---------------------------------------------------------------------------------------- |
| 🧠 益智类 | 2048、数独、华容道、一笔画、管道连接、迷宫、数字消除、记忆配对、数织                     |
| 🎯 消除类 | 消消乐、泡泡龙、连连看、弹珠消除、水果消除、方块消除、水滴消除、糖果连线、合成大西瓜     |
| ♟️ 棋类   | 五子棋、中国象棋、围棋、井字棋、黑白棋、飞行棋、斗兽棋、国际象棋、纸牌接龙、蜘蛛纸牌     |
| 🎮 动作类 | 贪吃蛇、俄罗斯方块、打砖块、FlappyBird、切水果、打地鼠、神庙逃亡、酷跑、太空射击、跳一跳 |
| 🎲 趣味类 | 扫雷、你画我猜、成语接龙、幸运转盘、剪刀石头布、猜数字、21点、找不同、拼图               |

## 启动

```bash
npm install
npx expo start
```

## 局域网对战

不需要启动 Node 服务。两台设备连接同一受信任 Wi‑Fi 后，在支持对战的游戏中创建或加入房间；加入方需要输入房主展示的 IP 与 6 位房间码，或扫描房主二维码。

请勿在公共或不可信网络中使用局域网对战。`server/` 为历史 WebSocket 实验代码，不属于当前本地版的运行链路，也不应直接部署。

## 构建

```bash
# Android APK
eas build --platform android --profile android-dev

# 商店正式包
eas build --platform android --profile production


#iOS
# 内测或商店包
eas build --platform ios --profile production
```

当前仓库没有受版本控制的 `android/` 原生目录；请以 EAS 构建为准，避免使用过时的本地 Gradle 命令。

# 快捷变更版本号

## 统一用脚本自动改版本

```txt
发版前：
自动同时修改：

app.json
ios/app/Info.plist
```

---

# 做一个 release.sh

例如：

```bash
#!/bin/bash

VERSION=$1
BUILD=$2

echo "Updating to version $VERSION ($BUILD)"

# app.json
sed -i '' "s/\"version\": \".*\"/\"version\": \"$VERSION\"/" app.json
sed -i '' "s/\"versionCode\": [0-9]*/\"versionCode\": $BUILD/" app.json
sed -i '' "s/\"buildNumber\": \".*\"/\"buildNumber\": \"$BUILD\"/" app.json

# iOS plist
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" ios/app/Info.plist
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD" ios/app/Info.plist

echo "Done."
```

---

# 使用方式

```bash
./release.sh 3.8.0 88
```

自动：

## Android

```txt
version: 2.0.0
versionCode: 12
```

## iOS

```txt
CFBundleShortVersionString: 2.0.0
CFBundleVersion: 12
```

---
