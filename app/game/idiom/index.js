import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '../../../contexts/OnlineContext';

const { width, height } = Dimensions.get('window');

const IDIOM_DICT = [
  '一心一意','一马当先','一鸣惊人','一见如故','一帆风顺','一箭双雕','一举两得','一落千丈','一目了然','一诺千金',
  '一丝不苟','一往无前','一言九鼎','一叶知秋','一针见血','一知半解','一纸空文','一柱擎天','一字千金','一败涂地',
  '两全其美','两小无猜','两袖清风','两败俱伤','两面三刀','两情相悦','三心二意','三言两语','三生有幸','三番五次',
  '三令五申','三头六臂','三顾茅庐','三教九流','四海为家','四面八方','四通八达','四分五裂','四平八稳','四面楚歌',
  '五光十色','五颜六色','五花八门','五湖四海','五体投地','五谷丰登','五大三粗','六神无主','六亲不认','六根清净',
  '七上八下','七嘴八舌','七手八脚','七拼八凑','七窍生烟','七情六欲','八仙过海','八面玲珑','八拜之交','八面威风',
  '九牛一毛','九死一生','九霄云外','九牛二虎','十全十美','十拿九稳','十万火急','十指连心','百发百中','百折不挠',
  '百闻不如一见','百战百胜','千变万化','千军万马','千丝万缕','千言万语','千辛万苦','千钧一发','千载难逢','千里迢迢',
  '万紫千红','万无一失','万众一心','万象更新','万马奔腾','万水千山','龙马精神','龙飞凤舞','龙腾虎跃','画龙点睛',
  '虎头蛇尾','虎背熊腰','狐假虎威','虎虎生威','虎口余生','虎视眈眈','兔死狐悲','守株待兔','狡兔三窟','兔起鹘落',
  '马到成功','快马加鞭','马不停蹄','老马识途','走马观花','人山人海','人云亦云','人尽其才','人才济济','人杰地灵',
  '海阔天空','海枯石烂','海纳百川','海市蜃楼','惊天动地','惊弓之鸟','惊涛骇浪','惊心动魄','天翻地覆','天衣无缝',
  '天花乱坠','天长地久','天经地义','天罗地网','天马行空','天涯海角','地大物博','地久天长','地动山摇','博学多才',
  '博大精深','深入浅出','深情厚谊','深不可测','深思熟虑','出类拔萃','出人头地','出奇制胜','出生入死','出口成章',
  '入木三分','入乡随俗','入不敷出','心花怒放','心旷神怡','心照不宣','心想事成','心血来潮','心安理得','心不在焉',
  '意气风发','意味深长','意想不到','意犹未尽','意气用事','想入非非','想方设法','花好月圆','花言巧语','花团锦簇',
  '风和日丽','风调雨顺','风起云涌','风平浪静','风花雪月','风雨同舟','雨过天晴','雨后春笋','云开雾散','云淡风轻',
  '山清水秀','山穷水尽','山盟海誓','山高水长','水落石出','水到渠成','水深火热','水泄不通','火上加油','火冒三丈',
  '火树银花','火中取栗','火眼金睛','日新月异','日积月累','日理万机','日月如梭','月明星稀','月下老人','月光如水',
  '星火燎原','星罗棋布','星移斗转','光明正大','光彩夺目','光明磊落','光阴似箭','光怪陆离','明察秋毫','明知故犯',
  '明辨是非','明目张胆','明哲保身','眉飞色舞','眉开眼笑','眉清目秀','眉来眼去','眼高手低','眼花缭乱','眼明手快',
  '手忙脚乱','手舞足蹈','手不释卷','手到擒来','足智多谋','足不出户','举足轻重','画蛇添足','美中不足','捷足先登',
  '大公无私','大器晚成','大智若愚','大同小异','大材小用','大刀阔斧','大功告成','大惊小怪','大快人心','大摇大摆',
  '小题大做','小心翼翼','小肚雞肠','小巧玲珑','小鸟依人','见义勇为','见异思迁','见多识广','见缝插针','见利忘义',
  '开门见山','开天辟地','开卷有益','开宗明义','开门揖盗','承上启下','承前启后','言行一致','言简意赅','言而有信',
  '言行不一','言归正传','行尸走肉','行云流水','行之有效','行色匆匆','后来居上','后生可畏','后顾之忧','后继有人',
  '来龙去脉','来日方长','来之不易','来者不拒','居高临下','居安思危','居高不下','前功尽弃','前车之鉴','前仆后继',
  '前所未有','前因后果','里应外合','里通外国','内外交困','内忧外患','外强中干','外柔内刚','高瞻远瞩','高枕无忧',
  '高谈阔论','高风亮节','高高在上','低声下气','低三下四','眼高手低','低眉顺眼','下笔成文','下落不明','下里巴人',
  '上行下效','上下其手','上善若水','上下同心','左顾右盼','左邻右舍','左右逢源','左右为难','东张西望','东施效颦',
  '东山再起','东窗事发','南辕北辙','南腔北调','南征北战','北风呼啸','西窗剪烛','中流砥柱','中庸之道','中规中矩',
  '国泰民安','国色天香','国计民生','家喻户哓','家常便饭','家徒四壁','家和万事兴','天下为公','天下无双','天下太平',
  '名正言顺','名列前茅','名副其实','名不虚传','名胜古迹','利欲熏心','利令智昏','利害攸关','功成名就','功亏一篑',
  '功德无量','功败垂成','事半功倍','事倍功半','事在人为','事与愿违','物极必反','物以类聚','物华天宝','物是人非',
  '锦上添花','锦囊妙计','锦绣前程','锦心绣口','花枝招展','春暖花开','春风化雨','春风得意','春雨如油','春华秋实',
  '秋风送爽','秋高气爽','秋毫无犯','冰天雪地','冰雪聪明','冰清玉洁','冰释前嫌','雪中送炭','雪上加霜','阳春白雪',
  '金碧辉煌','金榜题名','金口玉言','金玉良言','金蝉脱壳','银装素裹','铜墙铁壁','铁面无私','铁石心肠','铁杵成针',
  '珠联璧合','珠光宝气','珠圆玉润','玉石俱焚','玉洁冰清','守口如瓶','守株待兔','守望相助','安分守己','安居乐业',
  '安步当车','安然无恙','安之若素','柳暗花明','暗度陈仓','暗箭难防','暗无天日','草长莺飞','草菅人命','草木皆兵',
  '花红柳绿','绿树成荫','青出于蓝','青梅竹马','青红皂白','青天白日','黄粱一梦','黄金时代','黄道吉日','红红火火',
  '面红耳赤','红光满面','姹紫嫣红','白手起家','白头偕老','白驹过隙','黑白分明','黑白颠倒','黑灯瞎火',
];

const MODE = { SELECT: 'select', SOLO: 'solo', ONLINE: 'online' };

function ModeSelect({ onSelect, onlineStatus }) {
  return (
    <ScrollView style={st.modeContainer} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={st.modeTitle}>选择模式</Text>

      <TouchableOpacity
        style={[st.modeCard, { backgroundColor: '#FFF8ED' }]}
        onPress={() => onSelect(MODE.SOLO)}
        activeOpacity={0.7}
      >
        <Text style={st.modeEmoji}>📖</Text>
        <View>
          <Text style={st.modeName}>单人练习</Text>
          <Text style={st.modeDesc}>不限时自由接龙</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[st.modeCard, { backgroundColor: '#F3F0FF' }]}
        onPress={() => {
          if (onlineStatus === 'idle') {
            alert('请先在游戏列表右上角连接联机服务器');
            return;
          }
          onSelect(MODE.ONLINE);
        }}
        activeOpacity={0.7}
      >
        <Text style={st.modeEmoji}>🌐</Text>
        <View>
          <Text style={st.modeName}>联机对战</Text>
          <Text style={st.modeDesc}>在线匹配轮流接龙</Text>
        </View>
      </TouchableOpacity>

      <View style={st.lanGuide}>
        <Text style={st.lanGuideTitle}>📡 如何联机？</Text>
        <Text style={st.lanGuideText}>
          1. 确保两台手机连接同一个 WiFi{'\n'}
          2. 电脑启动服务器：cd server && node server.js{'\n'}
          3. 游戏列表右上角「联机」按钮配置服务器 IP{'\n'}
          4. 两台手机连接后，进入游戏选「联机对战」{'\n'}
          5. 自动匹配对手，轮流接龙！
        </Text>
      </View>
    </ScrollView>
  );
}

function OnlineWaiting({ onCancel }) {
  return (
    <View style={st.waitingContainer}>
      <ActivityIndicator size="large" color="#42a5f5" />
      <Text style={st.waitingText}>正在匹配对手...</Text>
      <TouchableOpacity style={st.cancelBtn} onPress={onCancel}>
        <Text style={st.cancelBtnText}>取消匹配</Text>
      </TouchableOpacity>
    </View>
  );
}

function Overlay({ title, subtitle, onRestart, onRestartLabel, onBack }) {
  return (
    <View style={st.overlay}>
      <View style={st.overlayCard}>
        <Text style={st.overlayEmoji}>{title.includes('赢') || title.includes('胜') ? '🎉' : '🤝'}</Text>
        <Text style={st.overlayTitle}>{title}</Text>
        {subtitle ? <Text style={st.overlaySubtitle}>{subtitle}</Text> : null}
        {onRestart ? (
          <TouchableOpacity style={st.overlayBtn} onPress={onRestart}>
            <Text style={st.overlayBtnText}>{onRestartLabel || '再来一局'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={st.overlayBackBtn} onPress={onBack}>
          <Text style={st.overlayBackText}>返回首页</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function IdiomChain() {
  const [gameMode, setGameMode] = useState(MODE.SELECT);
  const [chain, setChain] = useState([]);
  const [input, setInput] = useState('');
  const [score, setScore] = useState(0);
  const [hint, setHint] = useState('');
  const [message, setMessage] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [gameOver, setGameOver] = useState(false);

  const {
    status: onlineStatus,
    opponentLeft,
    restartOffered: opponentRestart,
    restartSent,
    joinGame,
    sendMsg,
    leaveGame,
    offerRestart,
    acceptRestart,
  } = useOnline();

  const MIN_BTN = width >= 768 ? 64 : 48;
  const chainRef = useRef(chain);
  chainRef.current = chain;
  const gameModeRef = useRef(gameMode);
  gameModeRef.current = gameMode;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const myTurnRef = useRef(true);
  const gameOverRef = useRef(false);
  gameOverRef.current = gameOver;

  // Reset everything
  const resetGame = useCallback(() => {
    const first = IDIOM_DICT[Math.floor(Math.random() * IDIOM_DICT.length)];
    setChain([first]);
        setScore(0);
    setInput('');
    setHint('');
    setMessage('');
    setGameOver(false);
    gameOverRef.current = false;
    myTurnRef.current = true;
  }, []);

  // Enter online mode
  const enterOnline = useCallback(() => {
    if (onlineStatus === 'playing') {
      alert('当前已有对局进行中');
      return;
    }
    setGameMode(MODE.ONLINE);
    resetGame();
    joinGame('idiom', {
      onMove: (data) => {
        if (gameOverRef.current) return;
        if (data.idiom) {
          // Opponent submitted an idiom
          const idiom = data.idiom;
          setChain((c) => {
            const last = c[c.length - 1];
            const lastChar = last[last.length - 1];
            if (idiom[0] !== lastChar || c.includes(idiom)) return c;
            return [...c, idiom];
          });
          myTurnRef.current = true;
          setMessage('轮到你了');
          if (data.win) {
            setGameOver(true);
            gameOverRef.current = true;
          }
        } else if (data.first) {
          // Game start: receive first idiom from the starting player (black)
          setChain([data.first]);
                    myTurnRef.current = true;
          setMessage('轮到你了');
        }
      },
      onGameStart: (data) => {
        resetGame();
        if (data.color === 'black') {
          // Black goes first: pick first idiom
          const first = IDIOM_DICT[Math.floor(Math.random() * IDIOM_DICT.length)];
          setChain([first]);
          sendMsg({ type: 'move', first });
          myTurnRef.current = false;
          setMessage('等待对手接龙...');
        } else {
          // White: wait for first idiom
          myTurnRef.current = false;
          setChain([]);
          setMessage('等待对手出题...');
        }
      },
    });
  }, [onlineStatus, joinGame, resetGame, sendMsg]);

  const cancelMatch = useCallback(() => {
    leaveGame();
    setGameMode(MODE.SELECT);
  }, [leaveGame]);

  const handleBack = () => {
    if (gameMode === MODE.ONLINE) {
      Alert.alert('退出对战', '确定要退出当前对局吗？', [
        { text: '取消', style: 'cancel' },
        { text: '确定退出', style: 'destructive', onPress: () => { leaveGame(); router.back(); } },
      ]);
      return;
    }
    router.back();
  };

  // Opponent left
  useEffect(() => {
    if (gameModeRef.current === MODE.ONLINE && opponentLeft) {
      Alert.alert('对手已退出', '对手已退出对战，你获胜了！', [
        { text: '确定', onPress: () => { leaveGame(); setGameMode(MODE.SELECT); } },
      ]);
    }
  }, [opponentLeft, leaveGame]);

  const findHint = useCallback(() => {
    const last = chainRef.current[chainRef.current.length - 1];
    if (!last) return;
    const lastChar = last[last.length - 1];
    const matches = IDIOM_DICT.filter(
      (idiom) => idiom[0] === lastChar && !chainRef.current.includes(idiom)
    );
    if (matches.length > 0) {
      setHint('提示：' + matches[Math.floor(Math.random() * matches.length)]);
    } else {
      setHint('找不到可接的成语了！');
    }
  }, []);

  const submitIdiom = useCallback(() => {
    if (gameOver) return;

    const isOnline = gameModeRef.current === MODE.ONLINE;
    if (isOnline && !myTurnRef.current) {
      setMessage('还没轮到你');
      return;
    }

    const trimmed = input.trim();
    if (!trimmed) {
      setMessage('请输入成语');
      return;
    }
    if (trimmed.length !== 4) {
      setMessage('成语必须是四个字');
      return;
    }
    if (!IDIOM_DICT.includes(trimmed)) {
      setMessage('「' + trimmed + '」不在词库中');
      return;
    }
    if (chain.includes(trimmed)) {
      setMessage('成语不能重复使用');
      return;
    }
    const last = chain[chain.length - 1];
    const lastChar = last[last.length - 1];
    if (trimmed[0] !== lastChar) {
      setMessage('必须以「' + lastChar + '」开头');
      return;
    }

    setChain((c) => [...c, trimmed]);
    setInput('');
    setScore((s) => s + 10);
    setMessage('✅ 接上了！+10分');
    setHint('');

    if (isOnline) {
      // Check if opponent can continue
      const nextChar = trimmed[trimmed.length - 1];
      const oppCanMove = IDIOM_DICT.some(
        (idiom) => idiom[0] === nextChar && ![...chain, idiom].includes(idiom)
      );
      sendMsg({ type: 'move', idiom: trimmed, win: !oppCanMove });
      myTurnRef.current = false;
      if (oppCanMove) {
        setMessage('等待对手接龙...');
      } else {
        setGameOver(true);
        gameOverRef.current = true;
      }
    }
  }, [input, chain, gameOver, sendMsg]);

  const handleRestart = useCallback(() => {
    if (gameMode === MODE.ONLINE) {
      if (opponentRestart) {
        acceptRestart();
        resetGame();
        // Black (who went first) picks new first idiom
        // We need to negotiate who picks... let the server handle via game_start
      } else if (!restartSent) {
        offerRestart();
      }
    } else {
      resetGame();
    }
  }, [gameMode, opponentRestart, restartSent, acceptRestart, offerRestart, resetGame]);

  // Mode selection
  if (gameMode === MODE.SELECT) {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={handleBack}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>成语接龙</Text>
          <View style={{ width: 50 }} />
        </View>
        <ModeSelect
          onSelect={(mode) => {
            if (mode === MODE.ONLINE) {
              enterOnline();
            } else {
              resetGame();
              setGameMode(mode);
            }
          }}
          onlineStatus={onlineStatus}
        />
      </SafeAreaView>
    );
  }

  // Online waiting
  if (gameMode === MODE.ONLINE && onlineStatus !== 'playing') {
    return (
      <SafeAreaView style={st.container} edges={['top']}>
        <View style={st.topBar}>
          <TouchableOpacity style={st.backBtn} onPress={cancelMatch}>
            <Text style={st.backText}>← 返回</Text>
          </TouchableOpacity>
          <Text style={st.title}>成语接龙</Text>
          <View style={{ width: 50 }} />
        </View>
        <OnlineWaiting onCancel={cancelMatch} />
      </SafeAreaView>
    );
  }

  const isOnline = gameMode === MODE.ONLINE;
  const isMyTurn = !isOnline || myTurnRef.current;

  return (
    <SafeAreaView style={st.container} edges={['top']}>
      <View style={st.topBar}>
        <TouchableOpacity style={st.backBtn} onPress={handleBack}>
          <Text style={st.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={st.title}>
          成语接龙{isOnline ? ' · 联机' : ' · 练习'}
        </Text>
        <View style={st.topActions}>
          <TouchableOpacity
            style={st.helpBtn}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowHelp(true); }}
          >
            <Text style={st.helpBtnText}>?</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              st.restartBtn,
              isOnline && opponentRestart && { backgroundColor: '#4CAF50' },
            ]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); handleRestart(); }}
          >
            <Text style={st.restartText}>
              {isOnline
                ? opponentRestart ? '✓' : restartSent ? '⏳' : '↻'
                : '↻'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={st.scoreRow}>
        <Text style={st.scoreText}>得分：{score}</Text>
        <Text style={st.countText}>{chain.length} 个</Text>
        {isOnline && (
          <Text style={[st.turnText, isMyTurn && st.myTurnText]}>
            {isMyTurn ? '轮到你' : '等待对手'}
          </Text>
        )}
      </View>

      <View style={st.chainWrap}>
        <ScrollView style={st.chainList} contentContainerStyle={{ paddingBottom: 8 }}>
          {chain.map((idiom, idx) => {
            const isOpp = isOnline && idx > 0 && idx % 2 === 1;
            return (
              <View key={idx} style={[st.chainItem, isOpp && st.chainOpp]}>
                <Text style={st.chainIdx}>{idx + 1}</Text>
                <View style={[st.idiomBox, isOpp && st.idiomBoxOpp]}>
                  {idiom.split('').map((char, ci) => (
                    <Text
                      key={ci}
                      style={[
                        st.idiomChar,
                        idx === chain.length - 1 && ci === idiom.length - 1 && st.lastChar,
                        isOpp && st.oppChar,
                      ]}
                    >
                      {char}
                    </Text>
                  ))}
                </View>
                {isOpp && <Text style={st.oppTag}>对手</Text>}
              </View>
            );
          })}
        </ScrollView>
      </View>

      {chain.length > 0 && isMyTurn && (
        <View style={st.lastInfo}>
          <Text style={st.lastLabel}>
            下一个需以 「{chain[chain.length - 1][chain[chain.length - 1].length - 1]}」 开头
          </Text>
        </View>
      )}

      {isMyTurn && !gameOver && (
        <View style={st.inputRow}>
          <TextInput
            style={st.input}
            value={input}
            onChangeText={setInput}
            placeholder="输入成语..."
            placeholderTextColor="#aaa"
            maxLength={4}
            autoCorrect={false}
            onSubmitEditing={submitIdiom}
          />
          <TouchableOpacity style={[st.submitBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); submitIdiom(); }}>
            <Text style={st.submitText}>确定</Text>
          </TouchableOpacity>
        </View>
      )}

      {!isMyTurn && isOnline && !gameOver && (
        <View style={st.waitingTurn}>
          <ActivityIndicator size="small" color="#42a5f5" />
          <Text style={st.waitingTurnText}>等待对手接龙...</Text>
        </View>
      )}

      {message ? (
        <Text style={[st.msg, message.includes('✅') && st.msgOk]}>
          {message}
        </Text>
      ) : null}

      {hint ? (
        <View style={st.hintBox}>
          <Text style={st.hintText}>{hint}</Text>
        </View>
      ) : null}

      {isMyTurn && !gameOver && (
        <TouchableOpacity style={[st.hintBtn, { minHeight: MIN_BTN }]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); findHint(); }}>
          <Text style={st.hintBtnText}>💡 提示</Text>
        </TouchableOpacity>
      )}

      {gameOver && (
        <Overlay
          title={isOnline
            ? (myTurnRef.current ? '对手无法接龙，你赢了！' : '你无法继续接龙')
            : `接龙了 ${chain.length} 个成语`}
          subtitle={isOnline
            ? `共接龙 ${chain.length} 个成语，得分 ${score}`
            : `得分 ${score}`}
          onRestart={isOnline ? handleRestart : resetGame}
          onRestartLabel={
            isOnline
              ? opponentRestart ? '同意重新开始' : restartSent ? '已发送重新开始请求' : '重新开始'
              : '再来一局'
          }
          onBack={handleBack}
        />
      )}

      <Modal visible={showHelp} transparent animationType="fade">
        <View style={st.helpOverlay}>
          <View style={st.helpCard}>
            <ScrollView style={{ maxHeight: height * 0.6 }}>
              <Text style={st.helpTitle}>玩法介绍</Text>
              <Text style={st.helpText}>
                根据上一个成语的最后一个字，接一个以该字开头的四字成语。不可重复。{'\n\n'}
                · 单人练习：不限时自由接龙，挑战更长连锁{'\n'}
                · 联机对战：与在线玩家轮流接龙，无法接龙者败
              </Text>
            </ScrollView>
            <TouchableOpacity style={[st.helpCloseBtn, { minHeight: MIN_BTN }]} onPress={() => setShowHelp(false)}>
              <Text style={st.helpCloseText}>知道了</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fdf6e3' },
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, marginTop: 10,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backText: { fontSize: 16, color: '#42a5f5', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#333' },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  helpBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#ddd', justifyContent: 'center', alignItems: 'center' },
  helpBtnText: { fontSize: 16, fontWeight: '800', color: '#666' },
  restartBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#42a5f5', justifyContent: 'center', alignItems: 'center',
  },
  restartText: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  scoreRow: {
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingVertical: 10,
  },
  scoreText: { fontSize: 16, fontWeight: '600', color: '#43a047' },
  countText: { fontSize: 16, fontWeight: '600', color: '#555' },
  turnText: { fontSize: 14, fontWeight: '600', color: '#999' },
  myTurnText: { color: '#42a5f5' },
  chainWrap: { flex: 1, paddingHorizontal: 16 },
  chainList: { flex: 1 },
  chainItem: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 8,
  },
  chainOpp: {
    justifyContent: 'flex-end',
  },
  chainIdx: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#e8dcc8', textAlign: 'center', lineHeight: 28,
    fontSize: 12, fontWeight: '700', color: '#666',
  },
  idiomBox: {
    flexDirection: 'row', gap: 4,
    backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  idiomBoxOpp: {
    backgroundColor: '#f0e8ff', borderColor: '#d5c8e8',
  },
  idiomChar: { fontSize: 18, fontWeight: '600', color: '#333' },
  oppChar: { color: '#7c4dff' },
  oppTag: { fontSize: 11, color: '#7c4dff', fontWeight: '600' },
  lastChar: { color: '#e53935', fontWeight: '800' },
  lastInfo: {
    alignItems: 'center', paddingVertical: 12,
  },
  lastLabel: { fontSize: 16, fontWeight: '600', color: '#42a5f5' },
  inputRow: {
    flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 8,
  },
  input: {
    flex: 1, backgroundColor: '#fff', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 18,
    borderWidth: 1, borderColor: '#e0d8c8',
  },
  submitBtn: {
    backgroundColor: '#42a5f5', borderRadius: 12,
    paddingHorizontal: 24, justifyContent: 'center',
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  waitingTurn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 12, gap: 8,
  },
  waitingTurnText: { fontSize: 14, color: '#999' },
  msg: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: '#e53935', marginBottom: 4 },
  msgOk: { color: '#43a047' },
  hintBox: {
    marginHorizontal: 16, backgroundColor: '#fff3cd', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 10, marginBottom: 8,
    borderWidth: 1, borderColor: '#ffc107',
  },
  hintText: { fontSize: 16, fontWeight: '600', color: '#856404', textAlign: 'center' },
  hintBtn: {
    alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 8,
    borderRadius: 20, backgroundColor: '#e8dcc8', marginBottom: 12,
  },
  hintBtnText: { fontSize: 14, fontWeight: '600', color: '#555' },

  // Mode select
  modeContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 40 },
  modeTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 30 },
  modeCard: {
    flexDirection: 'row', alignItems: 'center',
    padding: 20, borderRadius: 16, marginBottom: 16, gap: 16,
  },
  modeEmoji: { fontSize: 36 },
  modeName: { fontSize: 18, fontWeight: '700', color: '#333' },
  modeDesc: { fontSize: 13, color: '#888', marginTop: 4 },
  lanGuide: {
    marginTop: 28, backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: '#e0e0e0',
  },
  lanGuideTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 10 },
  lanGuideText: { fontSize: 13, color: '#555', lineHeight: 22 },

  // Waiting
  waitingContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20,
  },
  waitingText: { fontSize: 18, color: '#666', fontWeight: '600' },
  cancelBtn: {
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24, backgroundColor: '#e0e0e0',
  },
  cancelBtnText: { fontSize: 16, color: '#666', fontWeight: '600' },

  // Overlay
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', zIndex: 100,
  },
  overlayCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 36,
    alignItems: 'center', minWidth: 260,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2, shadowRadius: 16, elevation: 10,
  },
  overlayEmoji: { fontSize: 48, marginBottom: 12 },
  overlayTitle: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  overlaySubtitle: { fontSize: 16, color: '#ff4578', fontWeight: '600', marginBottom: 12 },
  overlayBtn: {
    backgroundColor: '#42a5f5', paddingHorizontal: 32, paddingVertical: 12,
    borderRadius: 24, marginBottom: 10,
  },
  overlayBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  overlayBackBtn: { paddingVertical: 8 },
  overlayBackText: { color: '#888', fontSize: 14 },

  // Help
  helpOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  helpCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginHorizontal: 24, maxHeight: height * 0.7 },
  helpTitle: { fontSize: 20, fontWeight: 'bold', color: '#333', textAlign: 'center', marginBottom: 12 },
  helpText: { fontSize: 15, color: '#555', lineHeight: 24 },
  helpCloseBtn: { marginTop: 16, backgroundColor: '#42a5f5', borderRadius: 20, paddingVertical: 12, alignItems: 'center' },
  helpCloseText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
