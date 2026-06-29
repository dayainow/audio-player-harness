import type { HarnessSample } from "./types";

export const BUILTIN_SAMPLES: HarnessSample[] = [
  {
    id: "soundhelix-1",
    title: "SoundHelix Song 1",
    artistName: "SoundHelix",
    fileUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    format: "MP3",
    source: "builtin",
  },
  {
    id: "soundhelix-2",
    title: "SoundHelix Song 2",
    artistName: "SoundHelix",
    fileUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    format: "MP3",
    source: "builtin",
  },
  {
    id: "soundhelix-3",
    title: "SoundHelix Song 3",
    artistName: "SoundHelix",
    fileUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    format: "MP3",
    source: "builtin",
  },
  {
    id: "mux-hls",
    title: "Mux HLS Demo",
    artistName: "Mux",
    fileUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    format: "HLS",
    source: "builtin",
  },
  {
    id: "broken-stream",
    title: "Broken Stream (에러 테스트)",
    artistName: "Harness",
    fileUrl: "https://example.com/invalid-stream.m3u8",
    format: "HLS",
    source: "builtin",
  },
];

export const BROKEN_STREAM_URL = BUILTIN_SAMPLES[4].fileUrl;

export function getFormatLabel(url: string): HarnessSample["format"] | "Other" {
  if (url.includes(".m3u8")) return "HLS";
  if (url.endsWith(".mp3") || url.includes(".mp3")) return "MP3";
  return "Other";
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
