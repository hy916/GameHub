import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";

const COLS = 13;
const ROWS = 11;

function key(x, y) {
  return `${x},${y}`;
}

function makeGame() {
  const blocks = new Set();
  for (let y = 1; y < ROWS - 1; y += 1) {
    for (let x = 1; x < COLS - 1; x += 1) {
      if ((x === 1 && y === 1) || Math.random() > 0.25) continue;
      blocks.add(key(x, y));
    }
  }
  return {
    player: { x: 1, y: 1 },
    enemies: [{ x: 11, y: 9, t: 0 }, { x: 9, y: 1, t: 0 }, { x: 6, y: 8, t: 0 }],
    bombs: [],
    explosions: [],
    blocks,
    score: 0,
    over: false,
    win: false,
  };
}

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export default function MagicPlainGame() {
  const [game, setGame] = useState(makeGame);
  const ref = useRef(game);
  ref.current = game;
  const commit = useCallback(() => setGame({ ...ref.current, blocks: new Set(ref.current.blocks), enemies: ref.current.enemies.map((e) => ({ ...e })), bombs: ref.current.bombs.map((b) => ({ ...b })), explosions: ref.current.explosions.map((e) => ({ ...e, cells: [...e.cells] })), player: { ...ref.current.player } }), []);
  const restart = useCallback(() => setGame(makeGame()), []);

  const blocked = (x, y) => x <= 0 || y <= 0 || x >= COLS - 1 || y >= ROWS - 1 || ref.current.blocks.has(key(x, y));
  const explode = (bomb) => {
    const g = ref.current;
    const cells = [[bomb.x, bomb.y]];
    Object.values(DIRS).forEach(([dx, dy]) => {
      for (let i = 1; i <= 2; i += 1) {
        const x = bomb.x + dx * i;
        const y = bomb.y + dy * i;
        if (x <= 0 || y <= 0 || x >= COLS - 1 || y >= ROWS - 1) break;
        cells.push([x, y]);
        if (g.blocks.has(key(x, y))) {
          g.blocks.delete(key(x, y));
          break;
        }
      }
    });
    g.explosions.push({ cells, t: 0.35 });
  };

  useEffect(() => {
    const id = setInterval(() => {
      const g = ref.current;
      if (!g.over && !g.win) {
        g.bombs.forEach((b) => { b.t -= 0.1; });
        g.bombs.filter((b) => b.t <= 0).forEach(explode);
        g.bombs = g.bombs.filter((b) => b.t > 0);
        g.explosions.forEach((e) => { e.t -= 0.1; });
        g.explosions.forEach((e) => {
          if (e.cells.some(([x, y]) => x === g.player.x && y === g.player.y)) g.over = true;
          g.enemies = g.enemies.filter((enemy) => {
            const hit = e.cells.some(([x, y]) => x === enemy.x && y === enemy.y);
            if (hit) g.score += 1;
            return !hit;
          });
        });
        g.explosions = g.explosions.filter((e) => e.t > 0);
        g.enemies.forEach((enemy) => {
          enemy.t -= 0.1;
          if (enemy.t <= 0) {
            enemy.t = Math.random() * 0.5 + 0.25;
            const [dx, dy] = Object.values(DIRS)[Math.floor(Math.random() * 4)];
            const nx = enemy.x + dx;
            const ny = enemy.y + dy;
            if (!blocked(nx, ny)) {
              enemy.x = nx;
              enemy.y = ny;
            }
          }
          if (enemy.x === g.player.x && enemy.y === g.player.y) g.over = true;
        });
        if (!g.enemies.length) g.win = true;
      }
      commit();
    }, 100);
    return () => clearInterval(id);
  }, [commit]);

  const action = (name) => {
    const g = ref.current;
    if (g.over || g.win) return restart();
    if (name === "bomb") {
      if (!g.bombs.some((b) => b.x === g.player.x && b.y === g.player.y)) g.bombs.push({ x: g.player.x, y: g.player.y, t: 1.6 });
    } else {
      const [dx, dy] = DIRS[name];
      const nx = g.player.x + dx;
      const ny = g.player.y + dy;
      if (!blocked(nx, ny) && !g.bombs.some((b) => b.x === nx && b.y === ny)) {
        g.player.x = nx;
        g.player.y = ny;
      }
    }
    commit();
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader title="魔法平原" onBack={() => router.back()} onRestart={restart} />
      <View style={styles.wrap}>
        <Text style={styles.score}>敌人 {game.enemies.length}　得分 {game.score}</Text>
        <View style={styles.board}>
          {Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => {
            const wall = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
            const block = game.blocks.has(key(x, y));
            const bomb = game.bombs.some((b) => b.x === x && b.y === y);
            const boom = game.explosions.some((e) => e.cells.some(([cx, cy]) => cx === x && cy === y));
            const enemy = game.enemies.some((e) => e.x === x && e.y === y);
            const player = game.player.x === x && game.player.y === y;
            return <View key={key(x, y)} style={[styles.cell, wall && styles.wall, block && styles.block, boom && styles.boom]}>{bomb ? <Text style={styles.item}>●</Text> : enemy ? <Text style={styles.enemy}>◆</Text> : player ? <Text style={styles.player}>●</Text> : null}</View>;
          }))}
        </View>
        {(game.over || game.win) ? <Pressable style={styles.overlay} onPress={restart}><Text style={styles.overlayTitle}>{game.win ? "胜利" : "失败"}</Text><Text style={styles.overlayText}>点击重来</Text></Pressable> : null}
      </View>
      <View style={styles.controls}>
        {["up", "left", "bomb", "right", "down"].map((keyName) => <Pressable key={keyName} style={styles.btn} onPress={() => action(keyName)}><Text style={styles.btnText}>{({ up: "上", down: "下", left: "左", right: "右", bomb: "弹" })[keyName]}</Text></Pressable>)}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#142018" },
  wrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  score: { color: "#e8ffd6", fontSize: 18, fontWeight: "900", marginBottom: 14 },
  board: { width: 338, flexDirection: "row", flexWrap: "wrap", borderWidth: 2, borderColor: "#61745a" },
  cell: { width: 26, height: 26, alignItems: "center", justifyContent: "center", backgroundColor: "#365533", borderWidth: 0.5, borderColor: "#223622" },
  wall: { backgroundColor: "#647069" },
  block: { backgroundColor: "#8a6946" },
  boom: { backgroundColor: "#ffd45a" },
  item: { color: "#111", fontSize: 18 },
  enemy: { color: "#ff5864", fontSize: 16 },
  player: { color: "#7cff6e", fontSize: 18 },
  controls: { flexDirection: "row", gap: 8, padding: 12 },
  btn: { flex: 1, height: 54, borderRadius: 8, backgroundColor: "#263b2c", borderWidth: 1, borderColor: "#8ee774", alignItems: "center", justifyContent: "center" },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "900" },
  overlay: { position: "absolute", width: 220, height: 110, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.78)", alignItems: "center", justifyContent: "center" },
  overlayTitle: { color: "#fff", fontSize: 28, fontWeight: "900" },
  overlayText: { color: "#c7ffb5", marginTop: 8, fontWeight: "800" },
});
