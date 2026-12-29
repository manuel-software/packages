// Short messages that appear at the bottom of the screen and are read out by screen readers.

export type Tone = "info" | "success" | "warning" | "error";

export interface NoticeOptions {
  tone?: Tone;
  /** Milliseconds before it goes away. 0 keeps it until closed. Default 5000, errors 0. */
  ms?: number;
  /** Where the notices live. Default `document.body`. */
  root?: HTMLElement;
}

function region(root: HTMLElement): HTMLElement {
  let list = root.querySelector<HTMLElement>(":scope > .ms-notices");
  if (!list) {
    list = root.ownerDocument.createElement("div");
    list.className = "ms-notices";
    list.setAttribute("role", "status");
    list.setAttribute("aria-live", "polite");
    root.append(list);
  }
  return list;
}

/**
 * Shows `text` as a notice. Text only: it is set with textContent, never parsed as HTML.
 * Returns a function that closes it.
 */
export function notify(text: string, o: NoticeOptions = {}): () => void {
  const tone = o.tone ?? "info";
  const list = region(o.root ?? document.body);
  const doc = list.ownerDocument;
  const item = doc.createElement("p");
  item.className = `ms-notice ms-notice-${tone}`;
  if (tone === "error") item.setAttribute("role", "alert");
  const words = doc.createElement("span");
  words.textContent = text;
  const close = doc.createElement("button");
  close.type = "button";
  close.className = "ms-notice-close";
  close.setAttribute("aria-label", "Close");
  close.textContent = "×";
  item.append(words, close);
  list.append(item);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const remove = () => {
    if (timer !== undefined) clearTimeout(timer);
    item.remove();
  };
  close.addEventListener("click", remove);
  const ms = o.ms ?? (tone === "error" ? 0 : 5000);
  if (ms > 0) timer = setTimeout(remove, ms);
  return remove;
}
