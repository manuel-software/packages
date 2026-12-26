import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Camera, CaptureError, cameraSupport, clipType, fit } from "../src/index.js";

const track = () => ({ stop: vi.fn() });
const stream = (tracks = [track()]) => ({ getTracks: () => tracks });
const videoEl = () => ({ play: async () => {}, srcObject: null as unknown, videoWidth: 1920, videoHeight: 1080 }) as unknown as HTMLVideoElement;

class FakeRecorder {
  static isTypeSupported = (t: string) => t === "video/mp4" || t.startsWith("video/webm");
  state = "inactive";
  ondataavailable?: (e: { data: Blob }) => void;
  onstop?: () => void;
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["frames"]) });
    this.onstop?.();
  }
}

let getUserMedia: ReturnType<typeof vi.fn>;
beforeEach(() => {
  getUserMedia = vi.fn(async () => stream());
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia, enumerateDevices: async () => [] } });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("support", () => {
  it("has no live camera on plain http", async () => {
    vi.stubGlobal("isSecureContext", false);
    expect(cameraSupport()).toEqual({ secure: false, live: false, video: false });
    await expect(new Camera(videoEl()).start()).rejects.toMatchObject({ code: "insecure" });
  });
  it("prefers mp4 and copes without a recorder", () => {
    expect(clipType()).toBe("video/mp4");
    vi.stubGlobal("MediaRecorder", undefined);
    expect(cameraSupport()).toEqual({ secure: true, live: true, video: false });
  });
});

describe("camera", () => {
  it("asks for the back camera and no microphone", async () => {
    await new Camera(videoEl()).start();
    expect(getUserMedia.mock.calls[0]![0]).toMatchObject({ audio: false, video: { facingMode: { ideal: "environment" } } });
  });
  it.each([["NotAllowedError", "denied"], ["NotFoundError", "missing"], ["NotReadableError", "busy"], ["TypeError", "unsupported"]])(
    "turns %s into %s", async (name, code) => {
      getUserMedia.mockRejectedValue(Object.assign(new Error(), { name }));
      const e = await new Camera(videoEl()).start().catch((x) => x);
      expect(e).toBeInstanceOf(CaptureError);
      expect(e.code).toBe(code);
    });
  it("switches off a camera that arrives after close", async () => {
    const t = track();
    let arrive!: (s: unknown) => void;
    getUserMedia.mockReturnValue(new Promise((ok) => { arrive = ok; }));
    const camera = new Camera(videoEl());
    const starting = camera.start();
    camera.close();
    arrive(stream([t]));
    await starting;
    expect(t.stop).toHaveBeenCalled();
    expect(camera.open).toBe(false);
  });
  it("flips to the front camera and stops the back one", async () => {
    const t = track();
    getUserMedia.mockResolvedValueOnce(stream([t]));
    const camera = new Camera(videoEl());
    await camera.start();
    await camera.flip();
    expect(t.stop).toHaveBeenCalled();
    expect(camera.facing).toBe("user");
  });
});

describe("clips", () => {
  it("stops by itself at the limit", async () => {
    vi.useFakeTimers();
    const camera = new Camera(videoEl());
    await camera.start();
    const left: number[] = [];
    const r = camera.record({ maxSeconds: 3, onTick: (s) => left.push(s) });
    vi.advanceTimersByTime(3100);
    expect(await r.clip).toMatchObject({ kind: "video", type: "video/mp4" });
    expect(left.at(-1)).toBe(0);
  });
  it("keeps the clip when the camera closes", async () => {
    const camera = new Camera(videoEl());
    await camera.start();
    const r = camera.record();
    camera.close();
    expect((await r.clip).blob.size).toBeGreaterThan(0);
  });
});

it("fits a photo without enlarging it", () => {
  expect(fit(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
  expect(fit(800, 600, 1600)).toEqual({ width: 800, height: 600 });
});
