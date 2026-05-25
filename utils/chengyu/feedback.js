import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';

const SOUND_ASSETS = {
  click: require('../../assets/audio/dianji.mp3'),
  eliminate: require('../../assets/audio/clear.mp3'),
  fail: require('../../assets/audio/weidazhong.mp3'),
  win: require('../../assets/audio/mvp.mp3'),
  hint: require('../../assets/audio/huodedaoju.mp3'),
  bgm: require('../../assets/audio/bgm.mp3'),
};

const cache = new Map();
let bgmSound = null;

export async function preloadGameSounds() {
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
    });
    await Promise.all(
      Object.entries(SOUND_ASSETS)
        .filter(([, asset]) => !!asset)
        .map(async ([key, asset]) => {
          if (cache.has(key)) return;
          const { sound } = await Audio.Sound.createAsync(asset, { shouldPlay: false, volume: key === 'bgm' ? 0.35 : 0.8 });
          cache.set(key, sound);
        })
    );
  } catch (e) {
    // 音效不是核心流程，失败时静默降级。
  }
}

export async function playSound(name) {
  try {
    const sound = cache.get(name);
    if (!sound) return;
    await sound.setPositionAsync(0);
    await sound.playAsync();
  } catch (e) {}
}

export async function startBgm() {
  try {
    const sound = cache.get('bgm');
    if (!sound || bgmSound) return;
    bgmSound = sound;
    await bgmSound.setIsLoopingAsync(true);
    await bgmSound.playAsync();
  } catch (e) {}
}

export async function stopBgm() {
  try {
    if (!bgmSound) return;
    await bgmSound.stopAsync();
    bgmSound = null;
  } catch (e) {}
}

export async function unloadGameSounds() {
  try {
    await Promise.all(Array.from(cache.values()).map(sound => sound.unloadAsync()));
    cache.clear();
    bgmSound = null;
  } catch (e) {}
}

export const haptic = {
  tap: () => Haptics.selectionAsync().catch(() => {}),
  hint: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  eliminate: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  fail: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}),
  win: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};
