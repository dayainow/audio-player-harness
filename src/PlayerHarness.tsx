"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  AudioPlayerHarnessAdapter,
  HarnessSample,
  HarnessTrack,
  HarnessStateSnapshot,
  HarnessActions,
  PlayerHarnessProps,
} from "./types";
import { useHarnessSnapshot } from "./hooks/useHarnessSnapshot";
import {
  HarnessAudioEngine,
  type HarnessAudioEngineHandle,
} from "./HarnessAudioEngine";
import {
  BUILTIN_SAMPLES,
  BROKEN_STREAM_URL,
  formatTime,
  getFormatLabel,
} from "./presets";
import {
  addUrlSample,
  loadUploadedSamples,
  loadUrlSamples,
  mergeSampleLibrary,
  persistUploadedFile,
  removeUploadedSample,
  removeUrlSample,
  urlSamplesToHarness,
} from "./sample-library";

type SideTab = "samples" | "scenarios" | "advanced";

const FORMAT_STYLES: Record<string, string> = {
  MP3: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  HLS: "bg-violet-500/15 text-violet-300 ring-violet-500/30",
  Other: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
};

function harnessSampleTrackId(sampleId: string): number {
  let hash = 0;
  for (let i = 0; i < sampleId.length; i++) {
    hash = (Math.imul(31, hash) + sampleId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

export function PlayerHarness<TTrack extends HarnessTrack>({
  adapter,
  productionPlayerHref,
  publicMediaApiPath = "/api/harness/media",
  storageKey = "audio-player-harness",
  className = "",
}: PlayerHarnessProps<TTrack>) {
  const snapshot = useHarnessSnapshot(adapter);
  const { actions, createTrack } = adapter;

  const [sideTab, setSideTab] = useState<SideTab>("samples");
  const [rightTab, setRightTab] = useState<"monitor" | "json">("monitor");
  const [samples, setSamples] = useState<HarnessSample[]>(BUILTIN_SAMPLES);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [playbackRate, setPlaybackRate] = useState(1);
  const [seekTarget, setSeekTarget] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioEngineRef = useRef<HarnessAudioEngineHandle>(null);
  const [audioEngineMounted, setAudioEngineMounted] = useState(false);

  useEffect(() => {
    setAudioEngineMounted(true);
  }, []);

  const notify = useCallback((msg: string) => setToast(msg), []);

  const playFromGesture = useCallback(
    (fileUrl?: string) => {
      if (!fileUrl) return;
      audioEngineRef.current?.playFromUserGesture(fileUrl);
    },
    [],
  );

  const refreshSamples = useCallback(async () => {
    const [uploaded, publicRes] = await Promise.all([
      loadUploadedSamples().catch(() => [] as HarnessSample[]),
      publicMediaApiPath
        ? fetch(publicMediaApiPath)
            .then((r) => (r.ok ? r.json() : { files: [] }))
            .catch(() => ({ files: [] }))
        : Promise.resolve({ files: [] }),
    ]);

    const publicFiles: HarnessSample[] = (
      publicRes.files as { name: string; url: string }[]
    ).map((f) => ({
      id: `public-${f.name}`,
      title: f.name.replace(/\.[^.]+$/, ""),
      fileUrl: f.url,
      format: getFormatLabel(f.url),
      source: "public" as const,
      artistName: "public/",
    }));

    const urlSaved = urlSamplesToHarness(loadUrlSamples(storageKey));
    setSamples(
      mergeSampleLibrary(uploaded, urlSaved, publicFiles, true),
    );
  }, [publicMediaApiPath, storageKey]);

  useEffect(() => {
    void refreshSamples();
  }, [refreshSamples]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    setSeekTarget(Math.floor(snapshot.currentTime));
  }, [snapshot.currentTime]);

  useEffect(() => {
    const audio = actions.getAudioElement?.();
    if (audio) audio.playbackRate = playbackRate;
  }, [playbackRate, snapshot.currentTrack?.id, actions]);

  const progressPercent = useMemo(() => {
    if (!snapshot.duration) return 0;
    return Math.min(100, (snapshot.currentTime / snapshot.duration) * 100);
  }, [snapshot.currentTime, snapshot.duration]);

  const formattedState = useMemo(
    () => JSON.stringify(snapshot, null, 2),
    [snapshot],
  );

  const sampleToTrack = useCallback(
    (sample: HarnessSample, id: number): TTrack =>
      createTrack(id, {
        title: sample.title,
        artistName: sample.artistName ?? "Harness",
        fileUrl: sample.fileUrl,
        thumbnailImageUrl: "/icons/music-player/playlist.svg",
      } as Partial<TTrack>),
    [createTrack],
  );

  const injectTracks = useCallback(
    (tracks: TTrack[], autoPlay: boolean) => {
      if (tracks.length === 0) return;
      try {
        actions.setPlaylist(tracks, 0, autoPlay);
        if (autoPlay) playFromGesture(tracks[0]?.fileUrl);
        notify(
          autoPlay
            ? `${tracks.length}곡 주입 후 재생`
            : `${tracks.length}곡 주입됨`,
        );
      } catch (e) {
        console.error("[PlayerHarness] injectTracks failed:", e);
        notify("주입 실패 — 콘솔 확인");
      }
    },
    [actions, notify, playFromGesture],
  );

  const togglePlay = useCallback(() => {
    if (snapshot.isPlaying) {
      actions.pause();
      return;
    }
    playFromGesture(snapshot.currentTrack?.fileUrl);
  }, [actions, playFromGesture, snapshot.currentTrack?.fileUrl, snapshot.isPlaying]);

  const playSample = useCallback(
    (sample: HarnessSample, autoPlay = true) => {
      const track = sampleToTrack(sample, harnessSampleTrackId(sample.id));
      injectTracks([track], autoPlay);
      notify(`재생 목록에 추가: ${sample.title}`);
    },
    [injectTracks, notify, sampleToTrack],
  );

  const playAllMp3 = useCallback(() => {
    const mp3s = samples.filter(
      (s) => s.format === "MP3" && s.id !== "broken-stream",
    );
    if (!mp3s.length) {
      notify("MP3 샘플이 없습니다");
      return;
    }
    const tracks = mp3s.map((s, i) => sampleToTrack(s, 100 + i));
    injectTracks(tracks, true);
    notify(`${tracks.length}곡 플레이리스트 주입 후 재생`);
  }, [injectTracks, notify, sampleToTrack, samples]);

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) =>
        /\.(mp3|m4a|wav|ogg|m3u8)$/i.test(f.name),
      );
      if (!list.length) {
        notify("mp3 · m4a · wav · ogg · m3u8 파일만 지원합니다");
        return;
      }
      setUploading(true);
      try {
        for (const file of list) {
          const sample = await persistUploadedFile(file);
          playSample(sample, list.length === 1);
        }
        await refreshSamples();
        notify(`${list.length}개 파일 추가됨 (IndexedDB 저장)`);
      } catch {
        notify("파일 저장 실패");
      } finally {
        setUploading(false);
      }
    },
    [notify, playSample, refreshSamples],
  );

  const saveCustomUrl = () => {
    const url = customUrl.trim();
    if (!url) {
      notify("URL을 입력하세요");
      return;
    }
    const sample = addUrlSample(storageKey, {
      title: customTitle.trim() || url.split("/").pop() || "Custom",
      fileUrl: url,
    });
    void refreshSamples();
    playSample(sample);
    setCustomUrl("");
    setCustomTitle("");
  };

  const removeSample = async (sample: HarnessSample) => {
    if (sample.source === "upload") await removeUploadedSample(sample.id);
    if (sample.source === "url") removeUrlSample(storageKey, sample.id);
    await refreshSamples();
    notify("샘플 삭제됨");
  };

  const runScenario = (type: "hls" | "broken" | "drm") => {
    if (type === "hls") {
      playSample(BUILTIN_SAMPLES[3]);
      return;
    }
    if (type === "broken") {
      playSample(BUILTIN_SAMPLES[4], false);
      notify("깨진 URL 로드 — 재생 시 에러 확인");
      return;
    }
    actions.pause();
    actions.setError("DRM 라이선스가 만료되었습니다.");
    notify("DRM 에러 주입");
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden bg-[#0c0c10] text-zinc-100 ${className}`}
    >
      {audioEngineMounted ? (
        <HarnessAudioEngine ref={audioEngineRef} adapter={adapter} />
      ) : null}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-rose-500/10 blur-[100px]" />
        <div className="absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      {toast ? (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/10 bg-zinc-900/95 px-5 py-2 text-sm shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      ) : null}

      {/* Header */}
      <header className="relative z-10 flex shrink-0 items-center justify-between border-b border-white/5 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-orange-400 text-lg font-bold text-white shadow-lg shadow-rose-500/20">
            ♪
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight">
              Audio Player Harness
            </h1>
            <p className="text-[11px] text-zinc-500">
              샘플 주입 · 상태 모니터 · 크로스 레포
            </p>
          </div>
          <span className="ml-1 rounded-md bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/25">
            Dev
          </span>
        </div>
        {productionPlayerHref ? (
          <a
            href={productionPlayerHref}
            className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-zinc-300 transition hover:bg-white/10"
          >
            실제 플레이어 →
          </a>
        ) : null}
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col lg:flex-row pointer-events-auto">
        {/* Left */}
        <aside className="flex w-full shrink-0 flex-col border-b border-white/5 lg:w-[min(420px,40vw)] lg:border-b-0 lg:border-r">
          <nav className="flex shrink-0 gap-1 border-b border-white/5 p-2">
            {(
              [
                ["samples", "샘플"],
                ["scenarios", "시나리오"],
                ["advanced", "고급"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSideTab(id);
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${
                  sideTab === id
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto p-4">
            {sideTab === "samples" ? (
              <div className="space-y-4">
                {/* Upload zone */}
                <div
                  role="button"
                  tabIndex={0}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    void handleFiles(e.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      fileInputRef.current?.click();
                  }}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                    dragOver
                      ? "border-rose-400/60 bg-rose-500/10"
                      : "border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".mp3,.m4a,.wav,.ogg,.m3u8,audio/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length)
                        void handleFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <p className="text-sm font-medium text-zinc-200">
                    {uploading ? "저장 중…" : "파일 드래그 또는 클릭"}
                  </p>
                  <p className="mt-1.5 text-xs text-zinc-500">
                    mp3 · m4a · wav · ogg · m3u8 — IndexedDB에 저장되어
                    새로고침 후에도 유지됩니다
                  </p>
                </div>

                {/* URL add */}
                <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-3.5">
                  <p className="mb-2 text-xs font-medium text-zinc-400">
                    URL로 샘플 추가
                  </p>
                  <input
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    placeholder="/harness-media/song.mp3 또는 https://..."
                    className="mb-2 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-rose-500/50"
                  />
                  <input
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="제목 (선택)"
                    className="mb-2 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none focus:border-rose-500/50"
                  />
                  <button
                    type="button"
                    onClick={saveCustomUrl}
                    className="w-full rounded-lg bg-gradient-to-r from-rose-500 to-orange-500 py-2 text-sm font-medium text-white"
                  >
                    저장 후 재생
                  </button>
                </div>

                {/* Sample list */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      라이브러리 · {samples.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => void refreshSamples()}
                      className="text-[11px] text-zinc-500 hover:text-zinc-300"
                    >
                      새로고침
                    </button>
                  </div>
                  <ul className="space-y-1.5">
                    {samples.map((sample) => (
                      <li
                        key={sample.id}
                        className="group flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2.5 transition hover:border-white/10 hover:bg-white/[0.04]"
                      >
                        <button
                          type="button"
                          onClick={() => playSample(sample)}
                          className="flex min-w-0 flex-1 flex-col text-left"
                        >
                          <span className="truncate text-sm font-medium text-zinc-100">
                            {sample.title}
                          </span>
                          <span className="mt-0.5 flex items-center gap-2 text-[10px] text-zinc-500">
                            <span
                              className={`rounded px-1.5 py-0.5 ring-1 ${FORMAT_STYLES[sample.format] ?? FORMAT_STYLES.Other}`}
                            >
                              {sample.format}
                            </span>
                            {sample.source}
                          </span>
                        </button>
                        {(sample.source === "upload" ||
                          sample.source === "url") && (
                          <button
                            type="button"
                            onClick={() => void removeSample(sample)}
                            className="shrink-0 rounded-lg px-2 py-1 text-[10px] text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            삭제
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {sideTab === "scenarios" ? (
              <div className="space-y-2">
                <ScenarioBtn
                  title="MP3 플레이리스트 + 재생"
                  desc="라이브러리 MP3를 모두 넣고 재생"
                  onClick={playAllMp3}
                />
                <ScenarioBtn
                  title="HLS 스트리밍"
                  desc="Mux 공개 m3u8"
                  onClick={() => runScenario("hls")}
                />
                <ScenarioBtn
                  title="스트림 로드 실패"
                  desc="깨진 URL → Failed to play audio"
                  danger
                  onClick={() => runScenario("broken")}
                />
                <ScenarioBtn
                  title="DRM 만료 시뮬레이션"
                  desc="store.error 주입"
                  warn
                  onClick={() => runScenario("drm")}
                />
                <button
                  type="button"
                  onClick={() => {
                    actions.reset();
                    notify("플레이어 초기화");
                  }}
                  className="mt-2 w-full rounded-xl border border-white/10 py-2.5 text-sm text-zinc-400 hover:bg-white/5"
                >
                  전체 초기화
                </button>
              </div>
            ) : null}

            {sideTab === "advanced" ? (
              <div className="space-y-4">
                <TransportGrid
                  snapshot={snapshot}
                  actions={actions}
                  onTogglePlay={togglePlay}
                />
                <div className="grid grid-cols-2 gap-2">
                  <SmallBtn
                    label="로딩 ON"
                    onClick={() => actions.setLoading(true)}
                  />
                  <SmallBtn
                    label="로딩 OFF"
                    onClick={() => actions.setLoading(false)}
                  />
                  <SmallBtn
                    label="네트워크 오류"
                    onClick={() => {
                      actions.pause();
                      actions.setError("네트워크 단절로 재생이 중단되었습니다.");
                    }}
                  />
                  <SmallBtn
                    label="에러 해제"
                    onClick={() => actions.setError(null)}
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-zinc-500">
                    <span>재생 속도</span>
                    <span>{playbackRate.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    className="w-full accent-rose-500"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={0}
                    value={seekTarget}
                    onChange={(e) => setSeekTarget(Number(e.target.value))}
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => actions.seek(seekTarget)}
                    className="rounded-lg border border-white/10 px-4 py-2 text-sm"
                  >
                    시킹
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        {/* Right monitor */}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center gap-2 border-b border-white/5 px-4 py-2">
            {(["monitor", "json"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRightTab(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  rightTab === tab
                    ? "bg-white/10 text-white"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {tab === "monitor" ? "모니터" : "JSON"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 lg:p-5">
            {rightTab === "monitor" ? (
              <MonitorPanel
                snapshot={snapshot}
                progressPercent={progressPercent}
                onPlayIndex={(i) => {
                  const track = snapshot.playlist[i];
                  actions.playTrackAtIndex(i);
                  playFromGesture(track?.fileUrl);
                }}
                onTogglePlay={togglePlay}
              />
            ) : (
              <pre className="h-full min-h-[40vh] overflow-auto rounded-2xl border border-white/8 bg-black/50 p-4 font-mono text-xs leading-relaxed text-zinc-400">
                {formattedState}
              </pre>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function ScenarioBtn({
  title,
  desc,
  onClick,
  danger,
  warn,
}: {
  title: string;
  desc: string;
  onClick: () => void;
  danger?: boolean;
  warn?: boolean;
}) {
  const ring = danger
    ? "border-rose-500/20 hover:border-rose-400/40"
    : warn
      ? "border-amber-500/20 hover:border-amber-400/40"
      : "border-white/8 hover:border-white/15";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border bg-white/[0.02] p-3.5 text-left transition ${ring}`}
    >
      <p className="text-sm font-medium text-zinc-100">{title}</p>
      <p className="mt-1 text-xs text-zinc-500">{desc}</p>
    </button>
  );
}

function SmallBtn({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-white/10 py-2 text-xs text-zinc-400 hover:bg-white/5"
    >
      {label}
    </button>
  );
}

function PlayIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M8 5.14v13.72L19 12 8 5.14z" />
    </svg>
  );
}

function PauseIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
    </svg>
  );
}

function TransportGrid<TTrack extends HarnessTrack>({
  snapshot,
  actions,
  onTogglePlay,
}: {
  snapshot: HarnessStateSnapshot<TTrack>;
  actions: HarnessActions<TTrack>;
  onTogglePlay: () => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <button
        type="button"
        onClick={actions.previous}
        className="rounded-xl border border-white/10 py-3 text-xs"
      >
        ⏮ 이전
      </button>
      <button
        type="button"
        onClick={snapshot.isPlaying ? actions.pause : onTogglePlay}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 py-3 text-sm font-medium text-white"
      >
        {snapshot.isPlaying ? (
          <>
            <PauseIcon className="h-4 w-4" />
            정지
          </>
        ) : (
          <>
            <PlayIcon className="h-4 w-4 translate-x-px" />
            재생
          </>
        )}
      </button>
      <button
        type="button"
        onClick={actions.next}
        className="rounded-xl border border-white/10 py-3 text-xs"
      >
        다음 ⏭
      </button>
    </div>
  );
}

function MonitorPanel<TTrack extends HarnessTrack>({
  snapshot,
  progressPercent,
  onPlayIndex,
  onTogglePlay,
}: {
  snapshot: HarnessStateSnapshot<TTrack>;
  progressPercent: number;
  onPlayIndex: (i: number) => void;
  onTogglePlay: () => void;
}) {
  const hasTrack = Boolean(snapshot.currentTrack);

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-white/8 bg-gradient-to-br from-white/[0.04] to-transparent p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Pill active={snapshot.isPlaying} label={snapshot.isPlaying ? "재생" : "정지"} />
          <Pill active={snapshot.isLoading} label={snapshot.isLoading ? "로딩" : "준비"} />
          <Pill label={`반복 ${snapshot.repeatMode}`} />
          {snapshot.isShuffled ? <Pill active label="셔플" /> : null}
        </div>

        <div className="mt-5 flex items-start gap-4">
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!hasTrack}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow-lg shadow-rose-500/30 transition hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"
            aria-label={snapshot.isPlaying ? "일시정지" : "재생"}
          >
            {snapshot.isPlaying ? (
              <PauseIcon />
            ) : (
              <PlayIcon className="translate-x-0.5" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-semibold tracking-tight">
              {snapshot.currentTrack?.title ?? "트랙 없음"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {snapshot.currentTrack?.artistName ?? "왼쪽 샘플을 선택하세요"}
            </p>
            {hasTrack && !snapshot.isPlaying ? (
              <p className="mt-2 text-xs text-amber-400/90">
                재생이 안 되면 ▶ 버튼을 눌러 주세요
              </p>
            ) : null}
          </div>
        </div>

        {snapshot.currentTrack?.fileUrl ? (
          <p className="mt-3 truncate rounded-lg bg-black/40 px-3 py-2 font-mono text-[11px] text-zinc-500">
            {String(snapshot.currentTrack.fileUrl)}
          </p>
        ) : null}

        <div className="mt-5">
          <div className="mb-1 flex justify-between font-mono text-xs text-zinc-500">
            <span>{formatTime(snapshot.currentTime)}</span>
            <span>{formatTime(snapshot.duration)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {snapshot.error ? (
          <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
            ⚠ {snapshot.error}
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-white/8 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Playlist · {snapshot.playlist.length}
        </p>
        {snapshot.playlist.length === 0 ? (
          <p className="mt-4 py-8 text-center text-sm text-zinc-600">
            샘플을 재생하면 여기에 표시됩니다
          </p>
        ) : (
          <ul className="mt-2 space-y-1">
            {snapshot.playlist.map((track, i) => (
              <li key={`${track.id}-${i}`}>
                <button
                  type="button"
                  onClick={() => onPlayIndex(i)}
                  className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm ${
                    i === snapshot.currentIndex
                      ? "bg-rose-500/10 text-rose-100 ring-1 ring-rose-500/30"
                      : "text-zinc-400 hover:bg-white/5"
                  }`}
                >
                  <span className="w-5 font-mono text-xs text-zinc-600">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{track.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Pill({
  label,
  active,
}: {
  label: string;
  active?: boolean;
}) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${
        active
          ? "bg-rose-500/15 text-rose-200 ring-rose-500/30"
          : "bg-white/5 text-zinc-500 ring-white/10"
      }`}
    >
      {label}
    </span>
  );
}

export { BROKEN_STREAM_URL };
