"use client";

import { createZustandHarnessAdapter } from "audio-player-harness/createZustandAdapter";
import type { AudioPlayerHarnessAdapter, HarnessTrack } from "audio-player-harness";
import { useYourAudioStore } from "@/stores/useYourAudioStore";

export const harnessAdapter = createZustandHarnessAdapter({
  useStore: useYourAudioStore,
  createTrack: (id, overrides) =>
    ({
      id,
      title: `Track ${id}`,
      fileUrl: "",
      artistName: "Harness",
      thumbnailImageUrl: "/placeholder.svg",
      ...overrides,
    }) satisfies HarnessTrack,
}) as AudioPlayerHarnessAdapter<HarnessTrack>;
