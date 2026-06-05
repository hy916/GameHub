import * as Haptics from "expo-haptics";
import {
  configureGameAudioAsync,
  createGameSoundAsync,
  replayGameSoundAsync,
  unloadGameSoundsAsync,
} from "../../../../utils/gameAudio";

const SOUND_ASSETS = {
  click: require("../../../../assets/audio/dianji.mp3"),
  eliminate: require("../../../../assets/audio/clear.mp3"),
  fail: require("../../../../assets/audio/weidazhong.mp3"),
  win: require("../../../../assets/audio/mvp.mp3"),
  hint: require("../../../../assets/audio/huodedaoju.mp3"),
  bgm: require("../../../../assets/audio/bgm.mp3"),
};

const cache = new Map();
let bgmSound = null;

export async function preloadGameSounds() {
  try {
    await configureGameAudioAsync({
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
          const { sound } = await createGameSoundAsync(asset, {
            shouldPlay: false,
            volume: key === "bgm" ? 0.35 : 0.8,
          });
          cache.set(key, sound);
        }),
    );
  } catch {
    // 音效不是核心流程，失败时静默降级。
  }
}

export async function playSound(name) {
  try {
    const sound = cache.get(name);
    if (!sound) return;
    await replayGameSoundAsync(sound);
  } catch {}
}

export async function startBgm() {
  try {
    const sound = cache.get("bgm");
    if (!sound || bgmSound) return;
    bgmSound = sound;
    await bgmSound.setIsLoopingAsync(true);
    await bgmSound.playAsync();
  } catch {}
}

export async function stopBgm() {
  try {
    if (!bgmSound) return;
    await bgmSound.stopAsync();
    bgmSound = null;
  } catch {}
}

export async function unloadGameSounds() {
  try {
    await unloadGameSoundsAsync(Array.from(cache.values()));
    cache.clear();
    bgmSound = null;
  } catch {}
}

export const haptic = {
  tap: () => Haptics.selectionAsync().catch(() => {}),
  hint: () =>
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  eliminate: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    ),
  fail: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
      () => {},
    ),
  win: () =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    ),
};
