// The camera itself, without any screen around it. Grown out of the editor page of
// secure-photobooth: open the camera, freeze a frame, and always switch the light off.

export type CaptureErrorCode =
  /** The page is not on https, so the browser hides the camera */
  | "insecure"
  /** The person, or the phone's settings, said no */
  | "denied"
  /** No camera on this device */
  | "missing"
  /** Another app is using the camera */
  | "busy"
  /** This browser cannot do it */
  | "unsupported";

export class CaptureError extends Error {
  readonly code: CaptureErrorCode;
  constructor(code: CaptureErrorCode, cause?: unknown) {
    super(`Camera: ${code}`, { cause });
    this.name = "CaptureError";
    this.code = code;
  }
}

export type Facing = "environment" | "user";

export interface Shot {
  kind: "photo" | "video";
  blob: Blob;
  /** Without codecs: image/jpeg, video/mp4 or video/webm */
  type: string;
}

export interface CameraOptions {
  /** Defaults to the camera on the back of the phone */
  facing?: Facing;
  /** Record sound with video. Off by default, so the browser never asks for the microphone. */
  audio?: boolean;
}

export interface PhotoOptions {
  /** Longest side in pixels. Defaults to 1600. */
  maxSize?: number;
  /** JPEG quality from 0 to 1. Defaults to 0.85. */
  quality?: number;
}

export interface RecordOptions {
  /** Recording stops by itself after this long. Defaults to 20. */
  maxSeconds?: number;
  /** Defaults to 2.5 million, about 6 MB for 20 seconds */
  bitsPerSecond?: number;
  /** Called about four times a second */
  onTick?: (secondsLeft: number) => void;
}

export interface Recording {
  stop(): void;
  /** The clip, once stopped by hand, by the time limit or by the camera going away */
  clip: Promise<Shot>;
}

/** What this browser can do on this page. Ask before showing a camera button. */
export function cameraSupport(): { live: boolean; video: boolean; secure: boolean } {
  const secure = globalThis.isSecureContext === true;
  const live = secure && typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  return { secure, live, video: live && clipType() !== null };
}

const CLIP_TYPES = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

/** The best recording format here. MP4 first, because every phone plays it. */
export function clipType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return CLIP_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

function explain(e: unknown): CaptureError {
  const name = (e as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return new CaptureError("denied", e);
  if (name === "NotFoundError" || name === "OverconstrainedError") return new CaptureError("missing", e);
  if (name === "NotReadableError" || name === "AbortError") return new CaptureError("busy", e);
  return new CaptureError("unsupported", e);
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Shot>((ok, no) =>
    canvas.toBlob(
      (blob) => (blob ? ok({ kind: "photo", blob, type: "image/jpeg" }) : no(new CaptureError("unsupported"))),
      "image/jpeg",
      quality,
    ));

/** Fits width and height inside a square of `max`, never enlarging. */
export function fit(width: number, height: number, max: number): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

function draw(source: CanvasImageSource, width: number, height: number, o: PhotoOptions = {}): Promise<Shot> {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fit(width, height, o.maxSize ?? 1600));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return toJpeg(canvas, o.quality ?? 0.85);
}

/** Turns a picture from the phone's own camera or library into the same JPEG that photo() gives. */
export async function shrinkPhoto(file: Blob, o: PhotoOptions = {}): Promise<Shot> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return await draw(img, img.naturalWidth, img.naturalHeight, o);
  } catch (e) {
    throw e instanceof CaptureError ? e : new CaptureError("unsupported", e);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export class Camera {
  readonly #video: HTMLVideoElement;
  readonly #audio: boolean;
  #stream: MediaStream | null = null;
  #facing: Facing;
  #recording: Recording | null = null;
  /** Counts openings, so a camera that arrives after close() is switched off again */
  #turn = 0;

  /** `video` shows the live picture. */
  constructor(video: HTMLVideoElement, o: CameraOptions = {}) {
    this.#video = video;
    this.#audio = o.audio ?? false;
    this.#facing = o.facing ?? "environment";
  }

  get facing(): Facing {
    return this.#facing;
  }
  get open(): boolean {
    return this.#stream !== null;
  }

  /** Asks for the camera and starts the live picture. Throws a CaptureError. */
  async start(facing: Facing = this.#facing): Promise<void> {
    if (!cameraSupport().secure) throw new CaptureError("insecure");
    if (!cameraSupport().live) throw new CaptureError("unsupported");
    this.close();
    const turn = this.#turn;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: this.#audio,
        video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch (e) {
      throw explain(e);
    }
    if (turn !== this.#turn) {
      for (const t of stream.getTracks()) t.stop();
      return;
    }
    this.#stream = stream;
    this.#facing = facing;
    const v = this.#video;
    v.muted = true;
    v.playsInline = true;
    v.srcObject = stream;
    // Rejects when close() comes before the first frame, which is fine
    await v.play().catch(() => {});
  }

  /** Swaps between the back and front camera. */
  flip(): Promise<void> {
    return this.start(this.#facing === "environment" ? "user" : "environment");
  }

  /** Whether there is a second camera to flip to. Only known once the camera is open. */
  async canFlip(): Promise<boolean> {
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    return all.filter((d) => d.kind === "videoinput").length > 1;
  }

  /** One frame as a JPEG. */
  async photo(o: PhotoOptions = {}): Promise<Shot> {
    const v = this.#video;
    if (!this.#stream || !v.videoWidth) throw new CaptureError("busy");
    return draw(v, v.videoWidth, v.videoHeight, o);
  }

  /** Starts a clip. It ends with stop(), at maxSeconds, or when the camera closes. */
  record(o: RecordOptions = {}): Recording {
    const mimeType = clipType();
    if (!this.#stream) throw new CaptureError("busy");
    if (!mimeType) throw new CaptureError("unsupported");
    if (this.#recording) return this.#recording;

    const max = o.maxSeconds ?? 20;
    const recorder = new MediaRecorder(this.#stream, { mimeType, videoBitsPerSecond: o.bitsPerSecond ?? 2_500_000 });
    const parts: Blob[] = [];
    const began = Date.now();
    const stop = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    const tick = setInterval(() => {
      const left = max - (Date.now() - began) / 1000;
      o.onTick?.(Math.max(0, left));
      if (left <= 0) stop();
    }, 250);

    const clip = new Promise<Shot>((ok, no) => {
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onerror = (e) => {
        clearInterval(tick);
        this.#recording = null;
        no(new CaptureError("unsupported", e));
      };
      recorder.onstop = () => {
        clearInterval(tick);
        this.#recording = null;
        const type = mimeType.split(";")[0]!;
        const blob = new Blob(parts, { type });
        if (blob.size) ok({ kind: "video", blob, type });
        else no(new CaptureError("busy"));
      };
    });
    recorder.start(1000);
    return (this.#recording = { stop, clip });
  }

  /** Ends any clip and switches the camera off. Safe to call twice. */
  close(): void {
    this.#turn += 1;
    this.#recording?.stop();
    for (const t of this.#stream?.getTracks() ?? []) t.stop();
    this.#stream = null;
    this.#video.srcObject = null;
  }
}
