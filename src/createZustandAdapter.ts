import type { RefObject } from "react";
import type { HarnessTrack, AudioPlayerHarnessAdapter } from "./types";

/**
 * Zustand 스토어를 하네스 어댑터로 변환합니다.
 * 다른 레포에서는 자신의 스토어 shape에 맞게 map 함수만 수정하세요.
 */
export function createZustandHarnessAdapter<
  TTrack extends HarnessTrack,
  TState extends {
    isPlaying: boolean;
    currentTrack: TTrack | null;
    playlist: TTrack[];
    currentIndex: number;
    currentTime: number;
    duration: number;
    isLoading: boolean;
    error: string | null;
    volume: number;
    isMuted: boolean;
    repeatMode: string;
    isShuffled: boolean;
    lastActiveAt: number;
    isMiniPlayerVisible: boolean;
    audioRef?: { current: HTMLAudioElement | null } | null;
    setPlaylist: (tracks: TTrack[], startIndex?: number, autoPlay?: boolean) => void;
    play: () => void;
    pause: () => void;
    next: () => void;
    previous: () => void;
    toggleShuffle: () => void;
    cycleRepeatMode: () => void;
    setError: (error: string | null) => void;
    setLoading: (loading: boolean) => void;
    seek: (time: number) => void;
    reset: () => void;
    registerAudioRef: (ref: RefObject<HTMLAudioElement | null>) => void;
    updateCurrentTime: (time: number) => void;
    updateDuration: (duration: number) => void;
    playTrackAtIndex: (index: number) => void;
  },
>(config: {
  useStore: {
    getState: () => TState;
    subscribe: (listener: () => void) => () => void;
  };
  createTrack: (id: number, overrides: Partial<TTrack>) => TTrack;
}): AudioPlayerHarnessAdapter<TTrack> {
  const { useStore, createTrack } = config;

  return {
    subscribe: (listener) => useStore.subscribe(listener),
    getSnapshot: () => {
      const s = useStore.getState();
      return {
        isPlaying: s.isPlaying,
        currentTrack: s.currentTrack,
        playlist: s.playlist,
        currentIndex: s.currentIndex,
        currentTime: s.currentTime,
        duration: s.duration,
        isLoading: s.isLoading,
        error: s.error,
        volume: s.volume,
        isMuted: s.isMuted,
        repeatMode: s.repeatMode,
        isShuffled: s.isShuffled,
        lastActiveAt: s.lastActiveAt,
        isMiniPlayerVisible: s.isMiniPlayerVisible,
      };
    },
    actions: {
      setPlaylist: (...args) => useStore.getState().setPlaylist(...args),
      play: () => useStore.getState().play(),
      pause: () => useStore.getState().pause(),
      next: () => useStore.getState().next(),
      previous: () => useStore.getState().previous(),
      toggleShuffle: () => useStore.getState().toggleShuffle(),
      cycleRepeatMode: () => useStore.getState().cycleRepeatMode(),
      setError: (e) => useStore.getState().setError(e),
      setLoading: (l) => useStore.getState().setLoading(l),
      seek: (t) => useStore.getState().seek(t),
      reset: () => useStore.getState().reset(),
      playTrackAtIndex: (i) => useStore.getState().playTrackAtIndex(i),
      registerAudioRef: (ref) => useStore.getState().registerAudioRef(ref),
      updateCurrentTime: (t) => useStore.getState().updateCurrentTime(t),
      updateDuration: (d) => useStore.getState().updateDuration(d),
      playImmediate:
        typeof (useStore.getState() as { playImmediate?: (t: TTrack[]) => void })
          .playImmediate === "function"
          ? (tracks) =>
              (
                useStore.getState() as unknown as {
                  playImmediate: (t: TTrack[]) => void;
                }
              ).playImmediate(tracks)
          : undefined,
      getAudioElement: () => useStore.getState().audioRef?.current ?? null,
    },
    createTrack,
  };
}
