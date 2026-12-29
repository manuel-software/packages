// A "Load more" link under a list that the server pages, for example a photo gallery.
// Without JavaScript the link opens the next page; with it, the next page's items are
// added under the ones already shown, by a click or by scrolling to the end.

export interface PagerOptions {
  /** The element the items go in. */
  list: HTMLElement;
  /** The "Load more" link. Its href is the next page. */
  link: HTMLAnchorElement;
  /**
   * Reads one page. By default it fetches the link's href and returns the HTML text.
   * The HTML must come from your own server: it is parsed, though scripts in it never run.
   */
  load?: (href: string) => Promise<string>;
  /** Selector for an item in the reply. Default: the list's own children's tag, or `li`. */
  item?: string;
  /** Selector for the next link in the reply. Default `a[rel=next]`. */
  next?: string;
  /** What makes two items the same, so one already shown is not added twice. Default: `data-key`, else the first image's src. */
  key?: (item: Element) => string | null;
  /** Text for the link after the last page. */
  doneText?: string;
  /** Load when the link scrolls into view. Default true. */
  auto?: boolean;
  /** Runs after new items are added, for example to enhance their forms. */
  onAdd?: (items: Element[]) => void;
}

export interface Pager {
  /** Loads the next page now. Resolves when it is in, at once when busy or done. */
  more(): Promise<void>;
  readonly done: boolean;
  stop(): void;
}

export function pager(o: PagerOptions): Pager {
  const { list, link } = o;
  const doc = list.ownerDocument;
  const itemSel = o.item ?? list.firstElementChild?.tagName.toLowerCase() ?? "li";
  const nextSel = o.next ?? "a[rel=next]";
  const keyOf = o.key ?? ((el: Element) => el.getAttribute("data-key") ?? el.querySelector("img")?.getAttribute("src") ?? null);
  const load = o.load ?? (async (href: string) => (await fetch(href, { credentials: "same-origin" })).text());
  let busy = false;
  let done = false;
  let observer: IntersectionObserver | undefined;

  const finish = () => {
    done = true;
    link.removeAttribute("href");
    link.setAttribute("aria-disabled", "true");
    link.textContent = o.doneText ?? "That's everything";
    observer?.disconnect();
  };

  const more = async () => {
    const href = link.getAttribute("href");
    if (busy || done || !href) return;
    busy = true;
    link.setAttribute("aria-busy", "true");
    try {
      // A <template> parses the reply without running its scripts or loading its images early.
      const holder = doc.createElement("template");
      holder.innerHTML = await load(new URL(href, doc.baseURI).href);
      const shown = new Set([...list.children].map(keyOf).filter((k): k is string => k !== null));
      const added: Element[] = [];
      for (const el of holder.content.querySelectorAll(itemSel)) {
        if (el.closest(nextSel) || el.matches(nextSel)) continue;
        const key = keyOf(el);
        if (key !== null && shown.has(key)) continue;
        if (key !== null) shown.add(key);
        const node = doc.importNode(el, true);
        list.append(node);
        added.push(node);
      }
      const next = holder.content.querySelector<HTMLAnchorElement>(nextSel)?.getAttribute("href");
      if (next) link.setAttribute("href", next);
      else finish();
      if (added.length) o.onAdd?.(added);
    } finally {
      busy = false;
      link.removeAttribute("aria-busy");
    }
  };

  const onClick = (event: MouseEvent) => {
    event.preventDefault();
    void more();
  };
  link.addEventListener("click", onClick);
  if (o.auto !== false && typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void more();
    });
    observer.observe(link);
  }
  if (!link.getAttribute("href")) finish();

  return {
    more,
    get done() {
      return done;
    },
    stop() {
      observer?.disconnect();
      link.removeEventListener("click", onClick);
    },
  };
}
