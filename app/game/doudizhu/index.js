import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import GameHeader from "../../../components/game/GameHeader";

const bgImg = require("./assets/imgs/background/t_bg.jpg");
const portrait1 = require("./assets/imgs/portraits/portrait1.jpg");
const portrait2 = require("./assets/imgs/portraits/portrait2.jpg");
const landlordImg = require("./assets/imgs/portraits/dizhu.jpg");

const RANKS = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2", "小王", "大王"];

function asSvg(mod) {
  return mod.default || mod;
}

const CARD_SVGS = {
  "3-0": asSvg(require("./assets/imgs/cards/3_of_spade.svg")),
  "3-1": asSvg(require("./assets/imgs/cards/3_of_heart.svg")),
  "3-2": asSvg(require("./assets/imgs/cards/3_of_club.svg")),
  "3-3": asSvg(require("./assets/imgs/cards/3_of_diamond.svg")),
  "4-0": asSvg(require("./assets/imgs/cards/4_of_spade.svg")),
  "4-1": asSvg(require("./assets/imgs/cards/4_of_heart.svg")),
  "4-2": asSvg(require("./assets/imgs/cards/4_of_club.svg")),
  "4-3": asSvg(require("./assets/imgs/cards/4_of_diamond.svg")),
  "5-0": asSvg(require("./assets/imgs/cards/5_of_spade.svg")),
  "5-1": asSvg(require("./assets/imgs/cards/5_of_heart.svg")),
  "5-2": asSvg(require("./assets/imgs/cards/5_of_club.svg")),
  "5-3": asSvg(require("./assets/imgs/cards/5_of_diamond.svg")),
  "6-0": asSvg(require("./assets/imgs/cards/6_of_spade.svg")),
  "6-1": asSvg(require("./assets/imgs/cards/6_of_heart.svg")),
  "6-2": asSvg(require("./assets/imgs/cards/6_of_club.svg")),
  "6-3": asSvg(require("./assets/imgs/cards/6_of_diamond.svg")),
  "7-0": asSvg(require("./assets/imgs/cards/7_of_spade.svg")),
  "7-1": asSvg(require("./assets/imgs/cards/7_of_heart.svg")),
  "7-2": asSvg(require("./assets/imgs/cards/7_of_club.svg")),
  "7-3": asSvg(require("./assets/imgs/cards/7_of_diamond.svg")),
  "8-0": asSvg(require("./assets/imgs/cards/8_of_spade.svg")),
  "8-1": asSvg(require("./assets/imgs/cards/8_of_heart.svg")),
  "8-2": asSvg(require("./assets/imgs/cards/8_of_club.svg")),
  "8-3": asSvg(require("./assets/imgs/cards/8_of_diamond.svg")),
  "9-0": asSvg(require("./assets/imgs/cards/9_of_spade.svg")),
  "9-1": asSvg(require("./assets/imgs/cards/9_of_heart.svg")),
  "9-2": asSvg(require("./assets/imgs/cards/9_of_club.svg")),
  "9-3": asSvg(require("./assets/imgs/cards/9_of_diamond.svg")),
  "10-0": asSvg(require("./assets/imgs/cards/10_of_spade.svg")),
  "10-1": asSvg(require("./assets/imgs/cards/10_of_heart.svg")),
  "10-2": asSvg(require("./assets/imgs/cards/10_of_club.svg")),
  "10-3": asSvg(require("./assets/imgs/cards/10_of_diamond.svg")),
  "J-0": asSvg(require("./assets/imgs/cards/J_of_spade.svg")),
  "J-1": asSvg(require("./assets/imgs/cards/J_of_heart.svg")),
  "J-2": asSvg(require("./assets/imgs/cards/J_of_club.svg")),
  "J-3": asSvg(require("./assets/imgs/cards/J_of_diamond.svg")),
  "Q-0": asSvg(require("./assets/imgs/cards/Q_of_spade.svg")),
  "Q-1": asSvg(require("./assets/imgs/cards/Q_of_heart.svg")),
  "Q-2": asSvg(require("./assets/imgs/cards/Q_of_club.svg")),
  "Q-3": asSvg(require("./assets/imgs/cards/Q_of_diamond.svg")),
  "K-0": asSvg(require("./assets/imgs/cards/K_of_spade.svg")),
  "K-1": asSvg(require("./assets/imgs/cards/K_of_heart.svg")),
  "K-2": asSvg(require("./assets/imgs/cards/K_of_club.svg")),
  "K-3": asSvg(require("./assets/imgs/cards/K_of_diamond.svg")),
  "A-0": asSvg(require("./assets/imgs/cards/ace_of_spade.svg")),
  "A-1": asSvg(require("./assets/imgs/cards/ace_of_heart.svg")),
  "A-2": asSvg(require("./assets/imgs/cards/ace_of_club.svg")),
  "A-3": asSvg(require("./assets/imgs/cards/ace_of_diamond.svg")),
  "2-0": asSvg(require("./assets/imgs/cards/2_of_spade.svg")),
  "2-1": asSvg(require("./assets/imgs/cards/2_of_heart.svg")),
  "2-2": asSvg(require("./assets/imgs/cards/2_of_club.svg")),
  "2-3": asSvg(require("./assets/imgs/cards/2_of_diamond.svg")),
  SJ: asSvg(require("./assets/imgs/cards/black_joker.svg")),
  BJ: asSvg(require("./assets/imgs/cards/red_joker.svg")),
};

function deck() {
  const cards = [];
  RANKS.slice(0, 13).forEach((rank, order) => {
    for (let suit = 0; suit < 4; suit += 1) cards.push({ id: `${rank}-${suit}`, rank, order, suit });
  });
  cards.push({ id: "SJ", rank: "小王", order: 13, suit: 0 });
  cards.push({ id: "BJ", rank: "大王", order: 14, suit: 1 });
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function sort(cards) {
  cards.sort((a, b) => a.order - b.order || a.suit - b.suit);
}

function combo(cards) {
  if (!cards.length) return null;
  const same = cards.every((c) => c.rank === cards[0].rank);
  if (same) return { type: "same", count: cards.length, order: cards[0].order };
  const s = [...cards].sort((a, b) => a.order - b.order);
  const straight = cards.length >= 5 && s.every((c, i) => c.order < 12 && (i === 0 || c.order === s[i - 1].order + 1));
  return straight ? { type: "straight", count: cards.length, order: s[s.length - 1].order } : null;
}

function beat(now, last) {
  if (!now) return false;
  if (!last) return true;
  if (now.type === "same" && now.count === 4 && last.count !== 4) return true;
  return now.type === last.type && now.count === last.count && now.order > last.order;
}

function makeGame() {
  const d = deck();
  const hands = { player: d.slice(0, 17), left: d.slice(17, 34), right: d.slice(34, 51) };
  Object.values(hands).forEach(sort);
  return { phase: "bid", landlord: null, hands, pot: d.slice(51), turn: "player", selected: new Set(), table: [], last: null, lastActor: null, message: "请选择是否叫地主", over: false, win: false };
}

function next(actor) {
  return actor === "player" ? "left" : actor === "left" ? "right" : "player";
}

export default function DoudizhuGame() {
  const [game, setGame] = useState(makeGame);
  const ref = useRef(game);
  ref.current = game;
  const commit = useCallback(() => setGame({ ...ref.current, selected: new Set(ref.current.selected), table: [...ref.current.table], hands: { player: [...ref.current.hands.player], left: [...ref.current.hands.left], right: [...ref.current.hands.right] } }), []);
  const restart = useCallback(() => setGame(makeGame()), []);

  const finish = (actor) => {
    const g = ref.current;
    if (g.hands[actor].length) return;
    const playerFarm = g.landlord !== "player";
    g.win = actor === "player" || (playerFarm && actor !== g.landlord);
    g.over = true;
    g.message = g.win ? "你赢了" : "你输了";
  };

  const ai = useCallback((actor) => {
    const g = ref.current;
    if (g.phase !== "play" || g.turn !== actor || g.over) return;
    const target = g.lastActor === actor ? null : g.last;
    let chosen = [];
    for (const c of g.hands[actor]) {
      if (beat(combo([c]), target)) {
        chosen = [c];
        break;
      }
    }
    if (!chosen.length && !target) chosen = [g.hands[actor][0]];
    if (!chosen.length) {
      g.message = `${actor === "left" ? "左家" : "右家"} 不出`;
      g.turn = next(actor);
      commit();
      return;
    }
    const ids = new Set(chosen.map((c) => c.id));
    g.hands[actor] = g.hands[actor].filter((c) => !ids.has(c.id));
    g.table = chosen;
    g.last = combo(chosen);
    g.lastActor = actor;
    g.message = `${actor === "left" ? "左家" : "右家"} 出牌`;
    finish(actor);
    if (!g.over) g.turn = next(actor);
    commit();
  }, [commit]);

  useEffect(() => {
    if (game.phase === "play" && game.turn !== "player" && !game.over) {
      const id = setTimeout(() => ai(game.turn), 650);
      return () => clearTimeout(id);
    }
  }, [ai, game.over, game.phase, game.turn]);

  const bid = (yes) => {
    const g = ref.current;
    if (yes) {
      g.landlord = "player";
      g.hands.player.push(...g.pot);
      sort(g.hands.player);
      g.turn = "player";
      g.message = "你是地主，先出牌";
    } else {
      g.landlord = "right";
      g.hands.right.push(...g.pot);
      sort(g.hands.right);
      g.turn = "right";
      g.message = "右家地主先出牌";
    }
    g.phase = "play";
    commit();
  };

  const toggle = (card) => {
    const g = ref.current;
    if (g.turn !== "player" || g.over) return;
    if (g.selected.has(card.id)) g.selected.delete(card.id);
    else g.selected.add(card.id);
    commit();
  };

  const play = () => {
    const g = ref.current;
    const cards = g.hands.player.filter((c) => g.selected.has(c.id));
    const c = combo(cards);
    const target = g.lastActor === "player" ? null : g.last;
    if (!beat(c, target)) {
      g.message = "牌型不合法或压不过";
      commit();
      return;
    }
    const ids = new Set(cards.map((card) => card.id));
    g.hands.player = g.hands.player.filter((card) => !ids.has(card.id));
    g.table = cards;
    g.last = c;
    g.lastActor = "player";
    g.selected = new Set();
    g.message = "你已出牌";
    finish("player");
    if (!g.over) g.turn = "left";
    commit();
  };

  const pass = () => {
    const g = ref.current;
    g.selected = new Set();
    g.message = "你选择不出";
    g.turn = "left";
    commit();
  };

  const hint = () => {
    const g = ref.current;
    const target = g.lastActor === "player" ? null : g.last;
    g.selected = new Set();
    const card = g.hands.player.find((c) => beat(combo([c]), target));
    if (card) g.selected.add(card.id);
    commit();
  };

  const hand = game.hands.player;
  const gap = Math.min(19, 330 / Math.max(1, hand.length));
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <GameHeader title="斗地主" onBack={() => router.back()} onRestart={restart} />
      <ImageBackground source={bgImg} style={styles.table} resizeMode="cover">
        <View style={styles.opponents}>
          <View style={styles.opponent}><Image source={portrait1} style={styles.avatar} /><Text style={styles.name}>左家 {game.hands.left.length}</Text></View>
          <View style={styles.opponent}><Image source={portrait2} style={styles.avatar} /><Text style={styles.name}>右家 {game.hands.right.length}</Text></View>
        </View>
        <View style={styles.centerPile}>
          <Text style={styles.message}>{game.message}</Text>
          <View style={styles.tableCards}>{game.table.map((card) => <Card key={card.id} card={card} small />)}</View>
        </View>
        <View style={styles.hand}>
          {hand.map((card, i) => (
            <Pressable key={card.id} onPress={() => toggle(card)} style={{ position: "absolute", left: i * gap, bottom: game.selected.has(card.id) ? 22 : 0 }}>
              <Card card={card} />
            </Pressable>
          ))}
        </View>
        <Image source={game.landlord === "player" ? landlordImg : portrait1} style={styles.selfAvatar} />
        {game.phase === "bid" ? (
          <View style={styles.buttons}><Action text="叫地主" onPress={() => bid(true)} /><Action text="不叫" onPress={() => bid(false)} /></View>
        ) : (
          <View style={styles.buttons}><Action text="提示" onPress={hint} /><Action text="出牌" onPress={play} /><Action text="不出" onPress={pass} /></View>
        )}
        {game.over ? (
          <Pressable style={styles.overlay} onPress={restart}>
            <Text style={styles.overlayTitle}>{game.message}</Text>
            <Text style={styles.overlayText}>点击重开</Text>
          </Pressable>
        ) : null}
      </ImageBackground>
    </SafeAreaView>
  );
}

function Card({ card, small }) {
  const SvgCard = CARD_SVGS[card.id];
  if (SvgCard) {
    const width = small ? 36 : 50;
    const height = small ? 54 : 78;
    return (
      <View style={[styles.cardSvgFrame, small && styles.cardSvgFrameSmall]}>
        <SvgCard width={width} height={height} />
      </View>
    );
  }
  const red = card.suit % 2 === 1;
  return (
    <View style={[styles.card, small && styles.cardSmall]}>
      <Text style={[styles.cardText, red && styles.red, small && styles.cardTextSmall]}>{card.rank}</Text>
      <Text style={[styles.suit, red && styles.red]}>{red ? "♥" : "♠"}</Text>
    </View>
  );
}

function Action({ text, onPress }) {
  return <Pressable style={styles.action} onPress={onPress}><Text style={styles.actionText}>{text}</Text></Pressable>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#143923" },
  table: { flex: 1, padding: 14 },
  opponents: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  opponent: { alignItems: "center" },
  avatar: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: "#ffe09b" },
  name: { color: "#fff", fontWeight: "800", marginTop: 4 },
  centerPile: { position: "absolute", left: 20, right: 20, top: 175, height: 150, alignItems: "center" },
  message: { color: "#ffe09b", fontSize: 17, fontWeight: "900", marginBottom: 18 },
  tableCards: { flexDirection: "row", gap: 5 },
  hand: { position: "absolute", left: 16, right: 16, bottom: 88, height: 112 },
  selfAvatar: { position: "absolute", alignSelf: "center", bottom: 38, width: 52, height: 52, borderRadius: 26 },
  buttons: { position: "absolute", left: 20, right: 20, bottom: 16, flexDirection: "row", gap: 10 },
  action: { flex: 1, height: 42, borderRadius: 8, backgroundColor: "#f0b447", alignItems: "center", justifyContent: "center" },
  actionText: { color: "#3e1e0c", fontWeight: "900", fontSize: 16 },
  cardSvgFrame: { width: 50, height: 78, overflow: "hidden" },
  cardSvgFrameSmall: { width: 36, height: 54 },
  card: { width: 50, height: 78, borderRadius: 7, backgroundColor: "#fff8ea", borderWidth: 1, borderColor: "#6d3e1f", padding: 4 },
  cardSmall: { width: 36, height: 54 },
  cardText: { fontSize: 18, color: "#111", fontWeight: "900" },
  cardTextSmall: { fontSize: 12 },
  suit: { position: "absolute", right: 4, bottom: 2, color: "#111" },
  red: { color: "#c92828" },
  overlay: { position: "absolute", left: 60, right: 60, top: "40%", height: 118, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center" },
  overlayTitle: { color: "#fff", fontSize: 28, fontWeight: "900" },
  overlayText: { color: "#ffe09b", marginTop: 8, fontWeight: "800" },
});
