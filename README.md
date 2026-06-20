# GameHub · 聚玩

这是一款小游戏合集，基于 Expo + React Native开发。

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

## 联机对战（五子棋）

```bash
cd server && npm install && node gomoku-server.js
```

两台手机连接同一 WiFi，在五子棋联机页面输入电脑 IP 后段即可匹配。

## 构建

```bash
# Android
## APK
eas build --platform android --profile android-dev

#本地构建Release的apk包并且把apk复制到项目根目录
cd android && \
./gradlew clean assembleRelease && \
cp app/build/outputs/apk/release/app-release.apk ../

#上架正式版
eas build --platform android --profile production


#iOS
## 重新编译
cd ios && xcodebuild build \
  -workspace app.xcworkspace \
  -scheme app \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  CODE_SIGNING_ALLOWED=NO

## 重新打包
cd /tmp && rm -rf Payload && mkdir Payload && \
cp -R ~/Library/Developer/Xcode/DerivedData/app-*/Build/Products/Release-iphoneos/app.app Payload/ && \
zip -r9 GameHub.ipa Payload/ >/dev/null && \
mv GameHub.ipa ~/GameHub/
```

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
