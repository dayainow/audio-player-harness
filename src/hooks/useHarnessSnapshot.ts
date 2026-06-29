"use client";

import { useEffect, useState } from "react";
import type {
  HarnessStateSnapshot,
  HarnessTrack,
  AudioPlayerHarnessAdapter,
} from "../types";

function shouldUpdateSnapshot<TTrack extends HarnessTrack>(
  prev: HarnessStateSnapshot<TTrack>,
  next: HarnessStateSnapshot<TTrack>,
): boolean {
  if (prev === next) return false;
  if (prev.isPlaying !== next.isPlaying) return true;
  if (prev.isLoading !== next.isLoading) return true;
  if (prev.error !== next.error) return true;
  if (prev.currentTrack !== next.currentTrack) return true;
  if (prev.playlist !== next.playlist) return true;
  if (prev.currentIndex !== next.currentIndex) return true;
  if (prev.repeatMode !== next.repeatMode) return true;
  if (prev.isShuffled !== next.isShuffled) return true;
  if (prev.isMiniPlayerVisible !== next.isMiniPlayerVisible) return true;
  if (prev.volume !== next.volume) return true;
  if (prev.isMuted !== next.isMuted) return true;
  if (Math.floor(prev.duration) !== Math.floor(next.duration)) return true;
  if (
    next.isPlaying &&
    Math.floor(prev.currentTime) !== Math.floor(next.currentTime)
  ) {
    return true;
  }
  return false;
}

export function useHarnessSnapshot<TTrack extends HarnessTrack>(
  adapter: AudioPlayerHarnessAdapter<TTrack>,
) {
  const [snapshot, setSnapshot] = useState<HarnessStateSnapshot<TTrack>>(() =>
    adapter.getSnapshot(),
  );

  useEffect(() => {
    const sync = () => {
      setSnapshot((prev) => {
        const next = adapter.getSnapshot();
        return shouldUpdateSnapshot(prev, next) ? next : prev;
      });
    };
    sync();
    return adapter.subscribe(sync);
  }, [adapter]);

  return snapshot;
}
