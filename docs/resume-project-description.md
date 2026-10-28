# GameHub · 聚玩 — 简历项目描述

> 提供「精简版 / 标准版 / 详细版」三个版本，按简历篇幅选用。建议正式简历用**标准版**，技术岗/突出深度用**详细版**。

---

## 一、精简版（2–3 行，适合项目列表 / 一句话介绍）

**GameHub · 聚玩**｜跨平台小游戏合集
基于 Expo + React Native 开发的 iOS / Android / Web 三端小游戏合集，集成 50+ 款游戏与 WebSocket 联机对战。独立完成整体架构设计、性能优化体系搭建与联机服务端实现。

---

## 二、标准版（推荐，适合大多数简历）

### GameHub · 聚玩 — 跨平台小游戏合集 App

**技术栈**：Expo 54、React Native 0.81（新架构）、React 19、TypeScript、expo-router、Zustand、React Native Skia、Three.js / expo-gl、Matter.js、Reanimated 4、Gesture Handler、expo-sqlite、expo-av、WebSocket、Node.js、EAS Build

**项目简介**：
一款覆盖 iOS / Android / Web 三端的小游戏合集应用，内置 50+ 款游戏，涵盖益智、消除、棋类、动作、趣味五大类，并支持局域网 / 在线 WebSocket 联机对战。独立负责从架构设计、游戏开发、联机服务端到构建发布的全流程。

**核心职责**：
- 基于 expo-router 文件式路由搭建应用骨架，采用 Zustand + React Context 管理全局与局部状态，设计底部 Tab + 游戏分类 + 收藏 + 个人中心的多层级导航体系。
- 开发并集成 50+ 款小游戏，覆盖网格规则、消除连线、棋类博弈、动作物理、卡牌等多种玩法，统一封装游戏头部、结果弹层、缩放棋盘等公共组件。
- 搭建联机对战系统：用 Node.js + ws 实现 WebSocket 信令服务器，支持匹配队列、房间管理、回合校验、断线清理与重开协商；客户端通过 OnlineContext 统一管理连接状态与消息分发。
- 基于 expo-sqlite（WAL 模式）设计本地数据层，持久化玩家档案、金币 / 经验 / 等级、游戏进度、最高分、收藏与游玩统计，支持金币经验奖励与头像框等级体系。
- 完成工程化与发布链路：配置 EAS Build 云构建、expo-updates OTA 热更新，编写 release.sh 统一管理 iOS / Android 版本号，通过 patch-native-modules 脚本处理原生模块兼容。
- 启用 React Native 新架构（newArchEnabled），适配 Reanimated 4 + Worklets 的 UI 线程动画与手势系统。

---

## 三、详细版（突出技术深度，适合技术岗 / 中高级岗位）

### GameHub · 聚玩 — 跨平台小游戏合集 App

**技术栈**：Expo 54、React Native 0.81（新架构）、React 19、TypeScript、expo-router、Zustand、React Native Skia、Three.js / expo-gl、Matter.js、Reanimated 4 + Worklets、Gesture Handler、expo-sqlite、expo-av、expo-haptics、expo-camera、WebSocket / TCP / UDP、Node.js、EAS Build、expo-updates

**项目简介**：
一款覆盖 iOS / Android / Web 三端的小游戏合集应用，内置 50+ 款游戏（益智、消除、棋类、动作、趣味五大类），支持局域网 / 在线 WebSocket 联机对战。独立完成架构设计、游戏开发、联机服务端、性能优化与多端发布的全流程，已迭代至 4.0 版本。

**核心职责与技术亮点**：

**1. 架构与工程化**
- 采用 expo-router 文件式路由组织 50+ 个游戏页面，配合 Zustand（跨组件状态切片）+ React Context（联机会话/主题）分层管理状态，避免单页面状态机膨胀。
- 启用 React Native 新架构，全面适配 Reanimated 4 + Worklets 的 UI 线程动画，将手势与动画运算下沉至工作线程，降低 JS 线程压力。
- 搭建 EAS Build 云构建 + expo-updates OTA 热更新发布链路，编写 release.sh 统一同步 app.json 与 iOS Info.plist 版本号，通过 patch-native-modules 脚本在 postinstall 阶段修补原生模块兼容性问题。

**2. 渲染与性能优化（核心亮点）**
- 建立「游戏库优化决策矩阵」，对 Skia / Reanimated / Gesture Handler / Zustand / Audio / Matter.js 六大技术方案做系统化取舍，按收益高低分批迁移，避免盲目重构扩大回归面。
- 统一输入层：用 Gesture Handler 替代旧 PanResponder / onTouch*，覆盖 2048、贪吃蛇、俄罗斯方块、华容道、迷宫等 16 款游戏，提升手势响应与一致性。
- 统一音效层：封装 gameAudio.js 统一管理 setAudioModeAsync、Sound 生命周期、重播与卸载，覆盖 30+ 款游戏，修复音频资源泄漏与重播卡顿。
- 高性能渲染选型：对连续物理 / 高帧场景采用 React Native Skia（如 100 层挑战用 sprite sheet 绘制主画面与死亡弹窗，泡泡龙、弓箭手用 Skia 场景）；离散网格规则游戏保留 View + Reanimated 以兼顾可维护性。
- 引入 Matter.js 物理引擎实现弓箭手游戏的箭矢弹道、刚体碰撞与受击判定；3D 场景结合 Three.js + expo-gl 渲染。

**3. 联机对战系统**
- 用 Node.js + ws 实现 WebSocket 信令服务器：维护按游戏类型分桶的匹配队列、房间 Map、回合状态，支持 find_match / move / restart_offer / leave 等协议，close 时自动清理队列与房间并通知对手。
- 客户端通过 OnlineContext 统一封装连接、匹配、落子、重开、断线回调，以 ref 持有回调避免重渲染，状态机覆盖 idle → connecting → connected → matching → playing 全生命周期。
- 支持五子棋、黑白棋、21 点等多游戏联机，对黑白棋跳回合、21 点自定义动作协议做差异化处理；配合 expo-camera 扫码快速加入房间。

**4. 本地数据与玩家体系**
- 基于 expo-sqlite 设计本地数据库（WAL 模式），建表管理玩家档案、收藏、游玩次数、最近游玩、游戏进度五类数据，单例懒加载 + initPromise 保证初始化只执行一次。
- 实现金币 / 经验奖励、玩家等级、头像框等级（经验分档）体系，游戏结算自动结算奖励并更新最高分与进度。
- 封装统一的 get/save 进度键值接口，支持各游戏按 gameId 存取最高分、关卡进度、彩蛋解锁等状态。

**5. 用户体验细节**
- 集成 expo-haptics 触觉反馈、expo-linear-gradient 渐变、react-native-svg / qrcode-svg 矢量与二维码，配合自定义 TabBar、通知弹窗、响应式布局组件库（nexplay）。
- 适配 iOS / Android 双端启动屏、自适应图标、edge-to-edge 沉浸式布局与屏幕旋转锁定。

---

## 附：可量化数据（按实际情况微调）

| 维度 | 数据 |
| --- | --- |
| 游戏数量 | 50+ 款，覆盖 5 大类 |
| 支持平台 | iOS / Android / Web 三端 |
| 联机游戏 | 五子棋、黑白棋、21 点等多款 |
| 迁移 Gesture Handler 游戏 | 16 款 |
| 迁移统一音效层游戏 | 30+ 款 |
| 项目版本 | 已迭代至 4.0 |
| 技术方案取舍 | Skia / Reanimated / Gesture / Zustand / Audio / Matter.js 六项系统化决策 |

---

> **使用提示**：
> 1. 若为团队项目，请将「独立完成」改为实际角色（如「负责 XX 模块」）。
> 2. 量化数据请按真实情况核对后使用。
> 3. 若简历空间有限，优先保留「渲染与性能优化」和「联机对战系统」两块——技术含量最高。
