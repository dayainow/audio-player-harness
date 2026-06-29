"use client";

import { PlayerHarness } from "audio-player-harness";
import { harnessAdapter } from "./adapter";

export default function PlayerHarnessPage() {
  return (
    <PlayerHarness
      adapter={harnessAdapter}
      productionPlayerHref="/player"
      publicMediaApiPath="/api/harness/media"
      storageKey="my-app-harness"
    />
  );
}
