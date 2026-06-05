import { configureGameAudioAsync, createGameSoundAsync } from "../gameAudio";
const SOUND_SOURCES = {
  tap: require("../../assets/audio/dianji.mp3"),
  match: require("../../assets/audio/clear.mp3"),
  fail: require("../../assets/audio/weidazhong.mp3"),
  win: require("../../assets/audio/mvp.mp3"),
};

const BGM_SOURCE = require("../../assets/audio/bgm.mp3");

const soundCache = new Map();
let bgm = null;

export const codeAudio = {
  async init() {
    await configureGameAudioAsync({
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      staysActiveInBackground: false,
    });
  },

  async play(name) {
    const source = SOUND_SOURCES[name];
    if (!source) return;

    try {
      let sound = soundCache.get(name);
      if (!sound) {
        const created = await createGameSoundAsync(source, { volume: 0.75 });
        sound = created.sound;
        soundCache.set(name, sound);
      }
      await sound.replayAsync();
    } catch {
      // Audio is optional in this game shell; failures should not block play.
    }
  },

  async startBgm() {
    if (bgm) return;

    try {
      const created = await createGameSoundAsync(BGM_SOURCE, {
        isLooping: true,
        volume: 0.22,
        shouldPlay: true,
      });
      bgm = created.sound;
    } catch {
      bgm = null;
    }
  },

  async stopBgm() {
    if (!bgm) return;

    try {
      await bgm.stopAsync();
      await bgm.unloadAsync();
    } finally {
      bgm = null;
    }
  },

  async dispose() {
    await this.stopBgm();

    for (const sound of soundCache.values()) {
      await sound.unloadAsync().catch(() => {});
    }
    soundCache.clear();
  },
};
