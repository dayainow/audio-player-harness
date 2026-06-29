"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import Hls from "hls.js";
import { useHarnessSnapshot } from "./hooks/useHarnessSnapshot";
import type { AudioPlayerHarnessAdapter, HarnessTrack } from "./types";

export interface HarnessAudioEngineHandle {
  /** 클릭 핸들러 안에서 호출 — 브라우저 자동재생 정책 + AbortError 방지 */
  playFromUserGesture: (fileUrl: string) => void;
}

interface HarnessAudioEngineProps<TTrack extends HarnessTrack> {
  adapter: AudioPlayerHarnessAdapter<TTrack>;
}

function resolveUrl(url: string): string {
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
}

function pathsMatch(audio: HTMLAudioElement, url: string): boolean {
  if (!audio.src || !url) return false;
  try {
    const a = new URL(audio.src);
    const b = new URL(resolveUrl(url));
    return (
      a.origin === b.origin &&
      decodeURIComponent(a.pathname) === decodeURIComponent(b.pathname)
    );
  } catch {
    return audio.src === resolveUrl(url);
  }
}

function HarnessAudioEngineInner<TTrack extends HarnessTrack>(
  { adapter }: HarnessAudioEngineProps<TTrack>,
  ref: React.Ref<HarnessAudioEngineHandle>,
) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const loadedUrlRef = useRef<string | null>(null);
  const playPendingRef = useRef(false);
  const { actions } = adapter;
  const snapshot = useHarnessSnapshot(adapter);

  useEffect(() => {
    actions.registerAudioRef?.(audioRef);
  }, [actions]);

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
  }, []);

  const assignSource = useCallback(
    (url: string): boolean => {
      const audio = audioRef.current;
      if (!audio || !url) return false;

      if (pathsMatch(audio, url) && loadedUrlRef.current === url) {
        return false;
      }

      loadedUrlRef.current = url;
      playPendingRef.current = false;
      destroyHls();

      if (url.endsWith(".m3u8")) {
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hls.loadSource(url);
          hls.attachMedia(audio);
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal) actions.setError("Failed to load HLS stream");
          });
          hlsRef.current = hls;
        } else if (audio.canPlayType("application/vnd.apple.mpegurl")) {
          audio.src = url;
        } else {
          actions.setError("HLS not supported");
        }
        return true;
      }

      audio.src = url;
      return true;
    },
    [actions, destroyHls],
  );

  const tryPlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !adapter.getSnapshot().isPlaying) return;
    if (playPendingRef.current) return;

    playPendingRef.current = true;
    const promise = audio.play();
    if (!promise) {
      playPendingRef.current = false;
      return;
    }

    promise
      .then(() => {
        playPendingRef.current = false;
        actions.setLoading(false);
        actions.setError(null);
      })
      .catch((err: Error) => {
        playPendingRef.current = false;
        if (err.name === "AbortError") return;
        actions.setError(err.message || "Failed to play audio");
        actions.setLoading(false);
      });
  }, [actions, adapter]);

  useImperativeHandle(
    ref,
    () => ({
      playFromUserGesture(fileUrl: string) {
        actions.play();
        actions.setError(null);
        assignSource(fileUrl);
        tryPlay();
      },
    }),
    [actions, assignSource, tryPlay],
  );

  // 트랙 URL 변경 시 소스 로드 (비제스처 경로: next/previous 등)
  useEffect(() => {
    const url = snapshot.currentTrack?.fileUrl;
    if (!url) {
      loadedUrlRef.current = null;
      return;
    }
    if (loadedUrlRef.current === url && pathsMatch(audioRef.current!, url)) {
      return;
    }
    actions.setLoading(true);
    assignSource(url);
  }, [snapshot.currentTrack?.fileUrl, actions, assignSource]);

  // 재생 / 일시정지
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!snapshot.isPlaying) {
      audio.pause();
      return;
    }

    const url = snapshot.currentTrack?.fileUrl;
    if (!url || !pathsMatch(audio, url)) return;

    if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      tryPlay();
    }
  }, [snapshot.isPlaying, snapshot.currentTrack?.fileUrl, tryPlay]);

  // 볼륨 / 음소거
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = snapshot.volume / 100;
    audio.muted = snapshot.isMuted;
  }, [snapshot.volume, snapshot.isMuted]);

  // 오디오 이벤트 → 스토어 동기화
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      actions.updateCurrentTime?.(audio.currentTime);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration)) {
        actions.updateDuration?.(audio.duration);
      }
      actions.setLoading(false);
    };
    const onCanPlay = () => {
      actions.setLoading(false);
      if (adapter.getSnapshot().isPlaying) tryPlay();
    };
    const onPlaying = () => {
      actions.setLoading(false);
      actions.setError(null);
    };
    const onWaiting = () => actions.setLoading(true);
    const onEnded = () => actions.next();
    const onError = () => {
      actions.setError("Failed to load audio");
      actions.setLoading(false);
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [actions, adapter, tryPlay]);

  useEffect(() => () => destroyHls(), [destroyHls]);

  return (
    <audio
      ref={audioRef}
      preload="auto"
      className="sr-only"
      aria-hidden
      playsInline
      suppressHydrationWarning
    />
  );
}

export const HarnessAudioEngine = forwardRef(HarnessAudioEngineInner) as <
  TTrack extends HarnessTrack,
>(
  props: HarnessAudioEngineProps<TTrack> & {
    ref?: React.Ref<HarnessAudioEngineHandle>;
  },
) => React.ReactElement;
