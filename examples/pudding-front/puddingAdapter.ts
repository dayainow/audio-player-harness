"use client";

import { createZustandHarnessAdapter } from "audio-player-harness/createZustandAdapter";
import type { AudioPlayerHarnessAdapter } from "audio-player-harness";
import { useAudioPlayerStore } from "@/stores/useAudioPlayerStore";
import type { MusicItemProps } from "@/models/music";

const SAMPLE_MP3 =
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3";

function createTrack(
  id: number,
  overrides: Partial<MusicItemProps>,
): MusicItemProps {
  return {
    id,
    title: `Sample Track ${id}`,
    thumbnailImageUrl: "/icons/music-player/playlist.svg",
    fileUrl: SAMPLE_MP3,
    ageLimit: 0,
    isMain: false,
    lyrics: "",
    lyricist: "",
    songwriter: "",
    artistMusic: [],
    ...overrides,
  };
}

export const puddingHarnessAdapter = createZustandHarnessAdapter({
  useStore: useAudioPlayerStore as never,
  createTrack,
}) as AudioPlayerHarnessAdapter<MusicItemProps>;
