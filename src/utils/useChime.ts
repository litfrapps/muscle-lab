import { useCallback } from 'react';
import { useAudioPlayer } from 'expo-audio';

export function useChime() {
  const player = useAudioPlayer(require('./chime.wav'));
  return useCallback(async () => {
    try {
      await player.seekTo(0);
      player.play();
    } catch {
      // Audio may be unavailable while another app holds focus.
    }
  }, [player]);
}
