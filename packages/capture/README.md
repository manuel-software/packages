# @manuel-software/capture

Take a photo or record a short video clip with the phone's camera, from any web app. No framework, no dependencies. It grew out of the camera in [secure-photobooth](https://github.com/manuel-software/secure-photobooth).

## Install

```sh
npm install @manuel-software/capture   # or: pnpm add / bun add
```

## Use

```ts
import { capture } from "@manuel-software/capture";

button.onclick = async () => {
  const shot = await capture({ maxSeconds: 20 }); // null when closed
  if (!shot) return;
  await fetch("/upload", { method: "POST", headers: { "Content-Type": shot.type }, body: shot.blob });
};
```

`capture()` opens a full-screen camera with photo and video, flip, a countdown, and "Use this" or "Take again". `shot.kind` is `"photo"` (always a JPEG, longest side 1600 px) or `"video"` (MP4 where the browser can record it, otherwise WebM).

| Option | Default | |
| --- | --- | --- |
| `kinds` | `["photo", "video"]` | What may be captured |
| `maxSeconds` | `20` | A clip stops by itself after this |
| `audio` | `false` | Record sound with video. Asks for the microphone. |
| `facing` | `"environment"` | Back camera, or `"user"` for the front |
| `maxSize`, `quality` | `1600`, `0.85` | Photo size and JPEG quality |
| `bitsPerSecond` | `2_500_000` | About 6 MB for 20 seconds |
| `labels` | English | Any text on the screen, for translation |

## Without https

Browsers hide the camera from pages that are not on https (localhost is fine). `capture()` then offers the phone's own camera app instead, which works everywhere. The time limit does not apply there, and a clip keeps the format of the phone (often `video/quicktime`), so check size and type on the server.

## Your own screen

```ts
import { Camera } from "@manuel-software/capture";

const camera = new Camera(videoElement);
await camera.start();                       // throws CaptureError: insecure, denied, missing, busy, unsupported
const photo = await camera.photo();
const recording = camera.record({ maxSeconds: 10, onTick: (left) => {} });
const clip = await recording.clip;          // after recording.stop() or 10 seconds
camera.close();                             // switches the camera light off
```

## Licence

MIT.
