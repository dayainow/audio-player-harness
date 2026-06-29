import type { RefObject } from "react";

export interface HarnessTrack {
  id: number | string;
  title: string;
  fileUrl: string;
  artistName?: string;
  thumbnailImageUrl?: string;
}

export interface HarnessStateSnapshot<TTrack extends HarnessTrack = HarnessTrack> {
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
}

export interface HarnessActions<TTrack extends HarnessTrack = HarnessTrack> {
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
  playTrackAtIndex: (index: number) => void;
  /** 하네스 전용 오디오 엔진 — 스토어 audioRef 등록 */
  registerAudioRef?: (ref: RefObject<HTMLAudioElement | null>) => void;
  updateCurrentTime?: (time: number) => void;
  updateDuration?: (duration: number) => void;
  /** 단일/다중 트랙 주입 후 즉시 재생 (스토어에 있으면 사용) */
  playImmediate?: (tracks: TTrack[]) => void;
  getAudioElement?: () => HTMLAudioElement | null;
}

export interface AudioPlayerHarnessAdapter<
  TTrack extends HarnessTrack = HarnessTrack,
> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => HarnessStateSnapshot<TTrack>;
  actions: HarnessActions<TTrack>;
  createTrack: (id: number, overrides: Partial<TTrack>) => TTrack;
}

export interface HarnessSample {
  id: string;
  title: string;
  fileUrl: string;
  format: "MP3" | "HLS" | "Other";
  source: "builtin" | "upload" | "public" | "url";
  artistName?: string;
  /** upload 소스는 새로고침 후 재업로드 필요 */
  needsReupload?: boolean;
}

export interface PlayerHarnessProps<
  TTrack extends HarnessTrack = HarnessTrack,
> {
  adapter: AudioPlayerHarnessAdapter<TTrack>;
  /** 실제 플레이어 페이지 링크 (선택) */
  productionPlayerHref?: string;
  /** public 미디어 목록 API (선택) — 예: /api/harness/media */
  publicMediaApiPath?: string;
  /** localStorage 키 prefix (레포별 분리) */
  storageKey?: string;
  className?: string;
}
