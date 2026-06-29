"use client";

import { PlayerHarness } from "audio-player-harness";
import { puddingHarnessAdapter } from "./puddingAdapter";

export default function PlayerHarnessPage() {
  return (
    <PlayerHarness
      adapter={puddingHarnessAdapter}
      productionPlayerHref="/music/player"
      publicMediaApiPath="/api/harness/media"
      storageKey="pudding-front-harness"
    />
  );
}
