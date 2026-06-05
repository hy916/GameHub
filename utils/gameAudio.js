import { Audio } from "expo-av";

const DEFAULT_AUDIO_MODE = {
  playsInSilentModeIOS: true,
  shouldDuckAndroid: true,
  staysActiveInBackground: false,
};

export async function configureGameAudioAsync(options = {}) {
  try {
    await Audio.setAudioModeAsync({ ...DEFAULT_AUDIO_MODE, ...options });
  } catch {}
}

export async function loadGameSoundAsync(source, status = {}) {
  try {
    await configureGameAudioAsync();
    const { sound } = await Audio.Sound.createAsync(source, status);
    return sound;
  } catch {
    return null;
  }
}

export async function createGameSoundAsync(source, status = {}) {
  await configureGameAudioAsync();
  return Audio.Sound.createAsync(source, status);
}

export async function replayGameSoundAsync(sound) {
  if (!sound) return;

  try {
    await sound.replayAsync();
    return;
  } catch {}

  try {
    await sound.setPositionAsync(0);
    await sound.playAsync();
  } catch {}
}

export async function unloadGameSoundAsync(sound) {
  if (!sound) return;

  try {
    await sound.unloadAsync();
  } catch {}
}

export async function unloadGameSoundsAsync(sounds) {
  await Promise.all(
    sounds.filter(Boolean).map((sound) => unloadGameSoundAsync(sound)),
  );
}

export async function playOneShotGameSoundAsync(source, status = {}) {
  const sound = await loadGameSoundAsync(source, {
    shouldPlay: true,
    ...status,
  });

  if (!sound) return;

  sound.setOnPlaybackStatusUpdate?.((playbackStatus) => {
    if (playbackStatus?.didJustFinish) {
      unloadGameSoundAsync(sound);
    }
  });
}
