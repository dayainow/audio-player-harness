# Audio Player Harness

React / Next.js 앱의 **오디오 플레이어 전역 스토어**에 트랙을 주입하고, 재생 상태를 실시간으로 모니터링하는 **범용 Dev Harness**입니다.

[dayainow](https://github.com/dayainow)의 `auth-permission-harness`, `frontend-standard-harness`와 같은 계열로, 백엔드·인증 없이 **MP3 / HLS / 로컬 파일 / 에러 시나리오**를 빠르게 검증할 수 있습니다.

---

## 왜 쓰나요?

- 플레이어 UI를 만들기 전에 **Zustand(또는 자체 스토어) 상태 주입**을 검증
- SoundHelix MP3, Mux HLS, 깨진 URL, DRM 에러 등 **시나리오 프리셋** 내장
- **어댑터 패턴** — 스토어 shape만 맞추면 어떤 레포에도 연결
- **전용 `HarnessAudioEngine`** — 프로덕션 `AudioEngine`과 분리해 재생 충돌 방지

---

## 기능

| 영역 | 내용 |
|------|------|
| **샘플** | 파일 업로드(IndexedDB), URL 저장(localStorage), public 폴더 스캔 |
| **시나리오** | MP3 플레이리스트, HLS, 스트림 실패, DRM 에러 주입 |
| **모니터** | 재생/로딩 배지, 진행바, Playlist, 에러 배너 |
| **JSON** | 스토어 스냅샷 실시간 덤프 |
| **고급** | transport, 시킹, 재생 속도, 로딩/에러 강제 주입 |

---

## 설치

### pudding_front 연동

`examples/pudding-front/`에 pudding 전용 어댑터·페이지 스니펫이 있습니다. [README](examples/pudding-front/README.md) 참고.

### 모노레포 (권장)

```bash
# 서브모듈 또는 packages/에 복사
git submodule add https://github.com/dayainow/audio-player-harness.git packages/audio-player-harness
```

```json
// apps/web/package.json
{
  "dependencies": {
    "audio-player-harness": "workspace:*"
  }
}
```

### 단일 레포

```bash
npm install github:dayainow/audio-player-harness
# 또는 package.json: "audio-player-harness": "file:../audio-player-harness"
```

### peer dependencies

```bash
npm install react react-dom zustand hls.js
```

---

## Next.js 연동 (5분)

### 1. tsconfig paths (소스 직접 참조 시)

```json
{
  "compilerOptions": {
    "paths": {
      "audio-player-harness": ["./packages/audio-player-harness/src/index.ts"],
      "audio-player-harness/*": ["./packages/audio-player-harness/src/*"]
    }
  }
}
```

`next.config.ts`:

```ts
transpilePackages: ["audio-player-harness"],
```

### 2. 어댑터

`templates/nextjs/adapter.example.ts` 참고 — `createZustandHarnessAdapter`로 스토어 연결.

스토어에 필요한 필드는 `src/createZustandAdapter.ts`의 `TState`를 참고하세요.

### 3. 페이지 + 레이아웃

`templates/nextjs/page.tsx`, `templates/nextjs/layout.tsx` 복사 → `app/harness/player/`

### 4. 전역 AudioEngine 분리 (중요)

하네스 라우트에서는 **프로덕션 AudioEngine을 끄고**, 하네스가 자체 엔진을 씁니다.

```tsx
// ClientLayoutWrapper.tsx
const isHarnessPage = pathname?.startsWith("/harness");
{!isHarnessPage && <AudioEngine />}
{!isHarnessPage && <MiniPlayer />}
```

`PlayerHarness` 내부에 `HarnessAudioEngine`이 포함되어 있습니다.

### 5. (선택) public 미디어 API

`templates/api/harness-media-route.ts` → `app/api/harness/media/route.ts`

```
public/harness-media/my-song.mp3  →  /harness-media/my-song.mp3
```

---

## Props

| Prop | 설명 | 기본값 |
|------|------|--------|
| `adapter` | 스토어 어댑터 (필수) | — |
| `productionPlayerHref` | 실제 플레이어 링크 | — |
| `publicMediaApiPath` | public 목록 API | `/api/harness/media` |
| `storageKey` | URL 샘플 localStorage prefix | `audio-player-harness` |

---

## 시나리오별 기대 결과

| 테스트 | 기대 |
|--------|------|
| builtin MP3 클릭 | `재생` 배지, duration 표시, 시간 증가 |
| public MP3 (로컬) | `/harness-media/...` 로드 후 재생 |
| HLS (Mux) | m3u8 로드, 긴 duration, 시간 증가 |
| 스트림 로드 실패 | 트랙 주입 후 ▶ 시 `Failed to load audio` |
| DRM 시뮬레이션 | `DRM 라이선스가 만료되었습니다.` 에러 주입 |
| MP3 플레이리스트 | 여러 곡 playlist, next/previous 동작 |

---

## 커스텀 어댑터 (Zustand 없이)

`AudioPlayerHarnessAdapter` 인터페이스를 직접 구현하면 Redux, Jotai 등에도 연결할 수 있습니다.

```ts
interface AudioPlayerHarnessAdapter<TTrack> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => HarnessStateSnapshot<TTrack>;
  actions: HarnessActions<TTrack>;
  createTrack: (id: number, overrides: Partial<TTrack>) => TTrack;
}
```

---

## Export

```ts
import {
  PlayerHarness,
  HarnessAudioEngine,
  createZustandHarnessAdapter,
  BUILTIN_SAMPLES,
  formatTime,
} from "audio-player-harness";
```

---

## 로컬 개발 (이 레포)

```bash
cd audio-player-harness
# 소비 앱에서 file: 링크로 연결 후 dev 서버 실행
```

---

## License

MIT © [dayainow](https://github.com/dayainow)
