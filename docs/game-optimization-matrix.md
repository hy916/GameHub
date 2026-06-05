# 游戏库优化决策矩阵

这份矩阵记录本轮按 `Skia / Reanimated / Gesture Handler / Zustand / Audio / Matter.js` 做完取舍后的结果：确定收益高的已经替换，属于架构重迁但收益不明确的先保留。

## 已替换

- 全局：`app/_layout.js` 已接入 `GestureHandlerRootView`。
- 输入层：新增 `components/game/PanGestureView.js`，用 Gesture Handler 统一替代旧 `PanResponder` 和 `onTouch*`。
- 已迁 Gesture Handler：`2048`、`snake`、`tetris`、`breakout`、`spaceshooter`、`temprun`、`bubble`、`blockclear`、`fruitcrush`、`puzzle`、`solitaire`、`spider`、`doggodog`、`drawguess`、`klotski`、`maze`。
- 音效层：新增 `utils/gameAudio.js`，统一封装 `setAudioModeAsync`、`Sound.createAsync`、重播和卸载。
- 已迁 Audio 封装：`2048`、`snake`、`tetris`、`breakout`、`spaceshooter`、`bubble`、`blockclear`、`fruitcrush`、`puzzle`、`solitaire`、`spider`、`klotski`、`flappy`、`blackjack`、`memory`、`tictactoe`、`gomoku`、`go`、`othello`、`chess`、`chinesechess`、`animalchess`、`linklink`、`popstar`、`spotdiff`、`whacamole`、`spacejump`、`challenge100floors`、`stickmanarcher`、`codeandcode`。
- Skia：`challenge100floors` 已用 sprite sheet 绘制主画面和死亡弹窗；`bubble`、`stickmanarcher` 原本已是 Skia 场景，继续保留。
- Matter.js：`stickmanarcher` 已使用 Matter.js 做箭矢、敌人、墙体和受击区物理，继续保留。
- Zustand：`stickmanarcher` 已使用 Zustand 做局部游戏状态，继续保留。

## 保留 Reanimated

这些游戏已经在正确的位置使用 Reanimated，不需要重迁：

- `2048`：方块入场和合并反馈。
- `snake`：蛇头、食物、分数和结束层反馈。
- `tetris`：消行动画和结束层。
- `breakout`：球、挡板、得分反馈。
- `flappy`、`runner`、`spaceshooter`：角色/分数/结束反馈。
- `memory`、`tictactoe`、`whacamole`、`rps`、`wheel`、`gomoku`：翻牌、落子、命中、旋转等局部动效。

## 不重迁 Skia

以下游戏理论上能用 Skia 重画，但当前不建议强迁：它们主要是规则状态或组件布局，不是渲染瓶颈。强行改 Canvas 会扩大回归面，收益低于 Gesture/Audio 统一。

- `breakout`、`flappy`、`spaceshooter`、`runner`、`spacejump`：当前性能风险主要来自输入和音频生命周期，已先处理；完整 Skia 化需要重写碰撞/素材/动画层。
- `snake`、`tetris`、`fruitcrush`、`popstar`、`linklink`：离散网格规则明确，React Native View + Reanimated 更易维护。
- `puzzle`、`klotski`、`maze`、`drawguess`：交互已迁 Gesture；渲染不是当前瓶颈。

## 不重迁 Matter.js

Matter.js 只适合连续物理、弹道、刚体碰撞。当前需要它的只有 `stickmanarcher`。

- 不迁 `snake`、`tetris`、`fruitcrush`、`popstar`、`linklink`：这些是确定性网格规则，物理引擎会让判定更难控。
- 不迁 `breakout`、`flappy`：碰撞模型很小，当前手写物理更轻；除非后续加入复杂刚体、斜面、旋转障碍。
- 不迁棋类、纸牌、数独、扫雷：无连续物理需求。

## 不重迁 Zustand

Zustand 适合跨组件共享状态、跨弹窗/循环同步状态，或需要状态切片复用的游戏。本轮只保留已有 `stickmanarcher`，不把以下游戏硬迁：

- `solitaire`、`spider`：牌局状态和拖拽状态强耦合，当前单文件状态机更容易验证；迁 store 属于拆组件工程，不是性能修复。
- `doggodog`：已有 reducer 管理规则状态，迁 Zustand 不会明显减少渲染或交互风险。
- `puzzle`、`fruitcrush`、`tetris`、`snake`：状态范围仍在单页面内，先统一 Gesture/Audio 更划算。
- 棋类和表单类游戏：局部状态足够清晰，暂不引入全局 store。

## 暂不处理

- `guessnum`、`blackjack`、`minesweeper`、`sudoku`：主要是表单/棋盘 UI，不需要 Skia、Matter 或 Zustand。
- `pipes`、`onestroke`：当前交互不重，未发现必须迁移点；保留现状。
