import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useGameStore } from '@/store/useGameStore';

export type SoundEffect = 'tap' | 'ball' | 'line' | 'tick' | 'win' | 'lose' | 'emote';

const SOUND_SOURCES: Record<SoundEffect, number> = {
  tap: require('../../assets/sounds/tap.wav'),
  ball: require('../../assets/sounds/ball.wav'),
  line: require('../../assets/sounds/line.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  win: require('../../assets/sounds/win.wav'),
  lose: require('../../assets/sounds/lose.wav'),
  emote: require('../../assets/sounds/emote.wav'),
};

const players = new Map<SoundEffect, AudioPlayer>();
let audioModeInitialized = false;

async function ensureAudioMode(): Promise<void> {
  if (audioModeInitialized) return;
  audioModeInitialized = true;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
  } catch {
    // Non-fatal on web or unsupported environments
  }
}

function getOrCreatePlayer(effect: SoundEffect): AudioPlayer | null {
  const existing = players.get(effect);
  if (existing) return existing;

  try {
    const player = createAudioPlayer(SOUND_SOURCES[effect]);
    player.volume = effect === 'tick' ? 0.45 : effect === 'tap' ? 0.6 : 0.85;
    players.set(effect, player);
    return player;
  } catch {
    return null;
  }
}

export function playSound(effect: SoundEffect): void {
  if (useGameStore.getState().muted) return;

  void ensureAudioMode();
  const player = getOrCreatePlayer(effect);
  if (!player) return;

  try {
    void player.seekTo(0).then(() => {
      player.play();
    }).catch(() => {
      try {
        player.play();
      } catch {
        // Ignore playback errors (e.g., browser autoplay policy before first gesture)
      }
    });
  } catch {
    // Non-fatal
  }
}
