// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pager } from "../src/index.js";

const page = (keys: string[], next?: string) =>
  keys.map((k) => `<li data-key="${k}"><img src="/p/${k}.jpg"></li>`).join("") +
  (next ? `<a rel="next" href="${next}">Load more</a>` : "") +
  `<script>window.ran = true</script>`;

beforeEach(() => {
  document.body.innerHTML = `<ul id="g"><li data-key="1"></li><li data-key="2"></li></ul><a id="more" href="/gallery?page=2">Load more</a>`;
});

const setup = (load: (href: string) => Promise<string>, extra = {}) =>
  pager({ list: document.getElementById("g")!, link: document.getElementById("more") as HTMLAnchorElement, load, auto: false, ...extra });

describe("pager", () => {
  it("adds the next page's new items and follows its next link", async () => {
    const load = vi.fn(async (href: string) => (href.endsWith("page=2") ? page(["2", "3"], "/gallery?page=3") : page(["4"])));
    const onAdd = vi.fn();
    const p = setup(load, { onAdd });
    await p.more();
    expect([...document.querySelectorAll("#g li")].map((li) => li.getAttribute("data-key"))).toEqual(["1", "2", "3"]);
    expect(document.getElementById("more")!.getAttribute("href")).toBe("/gallery?page=3");
    expect(onAdd.mock.calls[0]![0]).toHaveLength(1);
    await p.more();
    expect(p.done).toBe(true);
    expect(document.getElementById("more")!.hasAttribute("href")).toBe(false);
    expect(document.getElementById("more")!.textContent).toBe("That's everything");
    await p.more();
    expect(load).toHaveBeenCalledTimes(2);
    expect((window as unknown as { ran?: boolean }).ran).toBeUndefined();
  });

  it("asks for one page at a time", async () => {
    let release!: (s: string) => void;
    const load = vi.fn(() => new Promise<string>((r) => (release = r)));
    const p = setup(load);
    const a = p.more();
    void p.more();
    release(page(["3"]));
    await a;
    expect(load).toHaveBeenCalledOnce();
  });

  it("a click loads instead of opening the page", async () => {
    const load = vi.fn(async () => page(["3"]));
    setup(load);
    const click = new MouseEvent("click", { cancelable: true });
    document.getElementById("more")!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(load).toHaveBeenCalledOnce();
  });
});
