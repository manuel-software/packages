// A full-screen camera, ready to use: await capture() and get a photo, a clip or null.

import { Camera, CaptureError, cameraSupport, shrinkPhoto, type CameraOptions, type PhotoOptions, type Shot } from "./camera.js";

export interface Labels {
  title: string;
  photo: string;
  video: string;
  take: string;
  record: string;
  stop: string;
  flip: string;
  close: string;
  use: string;
  again: string;
  library: string;
  /** Buttons that open the phone's own camera app */
  phonePhoto: string;
  phoneVideo: string;
  insecure: string;
  denied: string;
  missing: string;
  busy: string;
  unsupported: string;
}

export const english: Labels = {
  title: "Camera",
  photo: "Photo",
  video: "Video",
  take: "Take photo",
  record: "Record video",
  stop: "Stop recording",
  flip: "Flip camera",
  close: "Close",
  use: "Use this",
  again: "Take again",
  library: "Choose from phone",
  phonePhoto: "Take a photo",
  phoneVideo: "Record a video",
  insecure: "The camera inside the page needs an https address. You can use your phone's camera app instead.",
  denied: "The browser isn't allowed to use the camera. Allow it in the browser's settings, or use your phone's camera app.",
  missing: "No camera was found.",
  busy: "The camera is busy. Close other apps that use it and try again.",
  unsupported: "This browser can't open the camera here. You can use your phone's camera app instead.",
};

export interface CaptureOptions extends CameraOptions, PhotoOptions {
  /** What may be captured. Defaults to both. */
  kinds?: Shot["kind"][];
  maxSeconds?: number;
  bitsPerSecond?: number;
  labels?: Partial<Labels>;
}

const CSS = `
.ms-capture { border: 0; padding: 0; margin: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; background: #000; color: #fff; font: inherit; overflow: hidden; border-radius: 0; animation: none; }
.ms-capture[open] { display: grid; grid-template-rows: auto 1fr auto; }
.ms-capture [hidden] { display: none !important; }
.ms-capture button, .ms-capture label { font: inherit; font-weight: 600; color: inherit; background: none; border: 0; min-height: 48px; padding: 0 16px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; touch-action: manipulation; position: relative; border-radius: 10px; }
.ms-capture button:focus-visible, .ms-capture label:focus-within { outline: 3px solid #fff; outline-offset: -3px; }
.ms-capture input { position: absolute; inset: 0; opacity: 0; width: 100%; cursor: pointer; }
.ms-capture-top { display: flex; justify-content: space-between; padding: env(safe-area-inset-top) 4px 0; }
.ms-capture-stage { position: relative; min-height: 0; display: grid; place-items: center; }
.ms-capture-stage video, .ms-capture-stage img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.ms-capture-stage video.mirror { transform: scaleX(-1); }
.ms-capture-note { position: relative; max-width: 34ch; padding: 24px; text-align: center; line-height: 1.45; }
.ms-capture-left { position: absolute; top: 12px; padding: 4px 12px; border-radius: 99px; background: #c4281c; font-weight: 600; font-variant-numeric: tabular-nums; }
.ms-capture-foot { padding: 12px 16px calc(16px + env(safe-area-inset-bottom)); display: grid; gap: 12px; }
.ms-capture-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.ms-capture-row > :first-child { justify-self: start; } .ms-capture-row > :last-child { justify-self: end; }
.ms-capture-modes { display: flex; justify-content: center; gap: 8px; }
.ms-capture-modes button[aria-pressed="true"] { background: #fff; color: #000; }
.ms-capture .ms-capture-shutter { width: 76px; height: 76px; border-radius: 50%; border: 4px solid #fff; padding: 5px; }
.ms-capture-shutter::before { content: ""; width: 100%; height: 100%; border-radius: 50%; background: #fff; transition: border-radius .15s, transform .15s; }
.ms-capture-shutter.video::before { background: #e23b2e; }
.ms-capture-shutter.on::before { border-radius: 22%; transform: scale(.55); }
.ms-capture-shutter:disabled { opacity: .4; }
.ms-capture-stack { display: grid; gap: 10px; width: 100%; max-width: 480px; margin: 0 auto; }
.ms-capture-stack > * { background: rgb(255 255 255 / .16) !important; }
.ms-capture-stack > .main { background: #fff !important; color: #000 !important; }
@media (prefers-reduced-motion: reduce) { .ms-capture-shutter::before { transition: none; } }
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Turns a file from the phone's camera app or library into a Shot. */
export async function fromFile(file: File, o: PhotoOptions = {}): Promise<Shot> {
  if (file.type.startsWith("video/")) return { kind: "video", blob: file, type: file.type.split(";")[0]! };
  return shrinkPhoto(file, o);
}

/** Opens the camera full screen. Resolves with the photo or clip, or null when closed. Call it from a tap. */
export function capture(o: CaptureOptions = {}): Promise<Shot | null> {
  const t: Labels = { ...english, ...o.labels };
  const kinds = o.kinds?.length ? o.kinds : (["photo", "video"] as const);
  const support = cameraSupport();

  return new Promise((resolve) => {
    let mode: Shot["kind"] = kinds[0]!;
    let shot: Shot | null = null;
    let url = "";
    let recording: ReturnType<Camera["record"]> | null = null;
    let finished = false;

    const dialog = el("dialog", "ms-capture");
    dialog.setAttribute("aria-label", t.title);
    const style = el("style", "", CSS);

    const button = (text: string, onClick: () => void, cls = "") => {
      const b = el("button", cls, text);
      b.type = "button";
      b.onclick = onClick;
      return b;
    };
    /** Opens the phone's own camera or library. Works without https. */
    const picker = (text: string, accept: string, own: boolean) => {
      const label = el("label", "", text);
      const input = el("input");
      input.type = "file";
      input.accept = accept;
      if (own) input.setAttribute("capture", o.facing ?? "environment");
      input.onchange = async () => {
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        try {
          show(await fromFile(file, o));
        } catch {
          fail(new CaptureError("unsupported"));
        }
      };
      label.append(input);
      return label;
    };

    const closeButton = button(t.close, () => dialog.close());
    const flip = button(t.flip, async () => {
      try {
        await camera.flip();
        video.classList.toggle("mirror", camera.facing === "user");
      } catch (e) {
        fail(e);
      }
    });
    flip.hidden = true;
    const top = el("div", "ms-capture-top");
    top.append(closeButton, flip);

    const video = el("video");
    const still = el("img");
    still.alt = "";
    const clip = el("video");
    Object.assign(clip, { controls: true, playsInline: true, loop: true, muted: true, autoplay: true });
    const note = el("p", "ms-capture-note");
    note.setAttribute("role", "status");
    const left = el("p", "ms-capture-left");
    const stage = el("div", "ms-capture-stage");
    stage.append(video, still, clip, note, left);

    const shutter = button("", () => void press(), "ms-capture-shutter");
    const accept = kinds.map((k) => (k === "photo" ? "image/*" : "video/*")).join(",");
    const row = el("div", "ms-capture-row");
    row.append(picker(t.library, accept, false), shutter, el("span"));
    const modes = el("div", "ms-capture-modes");
    const modeButtons = kinds.map((k) => {
      const b = button(t[k], () => setMode(k));
      modes.append(b);
      return [k, b] as const;
    });
    const live = el("div", "ms-capture-foot");
    live.append(modes, row);

    const review = el("div", "ms-capture-foot");
    const reviewStack = el("div", "ms-capture-stack");
    reviewStack.append(
      button(t.use, () => { finished = true; dialog.close(); }, "main"),
      button(t.again, () => void again()),
    );
    review.append(reviewStack);

    const own = el("div", "ms-capture-foot");
    const ownStack = el("div", "ms-capture-stack");
    if (kinds.includes("photo")) ownStack.append(picker(t.phonePhoto, "image/*", true));
    if (kinds.includes("video")) ownStack.append(picker(t.phoneVideo, "video/*", true));
    ownStack.append(picker(t.library, accept, false));
    own.append(ownStack);

    dialog.append(style, top, stage, live, review, own);
    const camera = new Camera(video, o);

    /** Only one part of the screen is on at a time. */
    function view(part: "live" | "review" | "own") {
      live.hidden = part !== "live";
      review.hidden = part !== "review";
      own.hidden = part !== "own";
      video.hidden = part !== "live";
      still.hidden = !(part === "review" && shot?.kind === "photo");
      clip.hidden = !(part === "review" && shot?.kind === "video");
      note.hidden = part !== "own";
      left.hidden = true;
      if (part !== "live") flip.hidden = true;
    }
    function setMode(k: Shot["kind"]) {
      mode = k;
      for (const [name, b] of modeButtons) b.setAttribute("aria-pressed", String(name === k));
      shutter.classList.toggle("video", k === "video");
      shutter.setAttribute("aria-label", k === "video" ? t.record : t.take);
    }
    function fail(e: unknown) {
      camera.close();
      note.textContent = t[e instanceof CaptureError ? e.code : "unsupported"];
      view("own");
    }
    function show(s: Shot) {
      camera.close();
      shot = s;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(s.blob);
      if (s.kind === "photo") still.src = url;
      else clip.src = url;
      view("review");
    }
    async function again() {
      shot = null;
      clip.removeAttribute("src");
      if (!support.live) {
        note.textContent = t[support.secure ? "unsupported" : "insecure"];
        return view("own");
      }
      view("live");
      shutter.disabled = true;
      try {
        await camera.start();
        shutter.disabled = false;
        video.classList.toggle("mirror", camera.facing === "user");
        flip.hidden = !(await camera.canFlip()) || !camera.open;
      } catch (e) {
        fail(e);
      }
    }
    async function press() {
      if (recording) return recording.stop();
      try {
        if (mode === "photo") {
          shutter.disabled = true;
          show(await camera.photo(o));
          return;
        }
        const max = o.maxSeconds ?? 20;
        recording = camera.record({
          maxSeconds: max,
          bitsPerSecond: o.bitsPerSecond,
          onTick: (s) => { left.textContent = `${Math.ceil(s)} s`; },
        });
        left.textContent = `${max} s`;
        left.hidden = false;
        modes.hidden = flip.hidden = true;
        shutter.classList.add("on");
        shutter.setAttribute("aria-label", t.stop);
        const s = await recording.clip;
        if (dialog.open) show(s);
      } catch (e) {
        if (dialog.open) fail(e);
      } finally {
        recording = null;
        shutter.disabled = false;
        shutter.classList.remove("on");
        modes.hidden = kinds.length < 2;
        setMode(mode);
      }
    }
    // The phone takes the camera away when the page is hidden, so keep what was recorded
    const hidden = () => {
      if (document.visibilityState === "hidden") recording?.stop();
      else if (!live.hidden && !recording && !shot && !video.srcObject) void again();
    };

    dialog.onclose = () => {
      document.removeEventListener("visibilitychange", hidden);
      camera.close();
      if (url) URL.revokeObjectURL(url);
      dialog.remove();
      resolve(finished ? shot : null);
    };
    document.addEventListener("visibilitychange", hidden);
    // Clicks and Escape stay inside, so a dialog underneath does not close too
    for (const type of ["click", "cancel", "close"]) dialog.addEventListener(type, (e) => e.stopPropagation());
    document.body.append(dialog);
    modes.hidden = kinds.length < 2;
    setMode(mode);
    dialog.showModal();
    void again();
  });
}
