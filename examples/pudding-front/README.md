# pudding_front 연동 예시

pudding_front에서 오디오 플레이어 하네스를 다시 붙일 때 참고용 스니펫입니다.

## 설치

```bash
# GitHub에서 직접 설치
yarn add github:dayainow/audio-player-harness

# 또는 로컬 개발
yarn add file:../ax/audio-player-harness
```

## 파일 복사

| 이 폴더 | pudding_front 대상 |
|---------|-------------------|
| `page.tsx` | `src/app/harness/player/page.tsx` |
| `puddingAdapter.ts` | `src/app/harness/player/puddingAdapter.ts` |
| `../templates/nextjs/layout.tsx` | `src/app/harness/layout.tsx` (webview와 공유 가능) |
| `../templates/api/harness-media-route.ts` | `src/app/api/harness/media/route.ts` |

## next.config.ts

```ts
transpilePackages: ["audio-player-harness"],
```

## tsconfig paths (선택)

패키지 `exports`로 해결되면 paths 불필요. 로컬 링크 시:

```json
"audio-player-harness": ["./node_modules/audio-player-harness/src/index.ts"],
"audio-player-harness/*": ["./node_modules/audio-player-harness/src/*"]
```

## ClientLayoutWrapper

`/harness/player`에서 전역 `AudioEngine`과 충돌하지 않도록:

```tsx
const skipGlobalAudio = pathname?.startsWith("/harness/player");
{!skipGlobalAudio ? <AudioEngine /> : null}
{!skipGlobalAudio ? <MiniPlayer /> : null}
```

## 로컬 미디어

`public/harness-media/`에 mp3를 넣고 API 라우트가 목록을 반환합니다.
