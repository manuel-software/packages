// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { notify } from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("notify", () => {
  it("shows text, never HTML, in one live region", () => {
    notify("<b>hi</b>");
    notify("second", { tone: "success" });
    const regions = document.querySelectorAll(".ms-notices");
    expect(regions).toHaveLength(1);
    expect(regions[0]!.getAttribute("aria-live")).toBe("polite");
    const items = regions[0]!.querySelectorAll(".ms-notice");
    expect(items[0]!.querySelector("span")!.textContent).toBe("<b>hi</b>");
    expect(items[0]!.querySelector("b")).toBeNull();
    expect(items[1]!.classList.contains("ms-notice-success")).toBe(true);
  });

  it("goes away after a while, errors stay until closed", () => {
    vi.useFakeTimers();
    notify("saved", { ms: 1000 });
    notify("broken", { tone: "error" });
    vi.advanceTimersByTime(60_000);
    const left = document.querySelectorAll(".ms-notice");
    expect(left).toHaveLength(1);
    expect(left[0]!.getAttribute("role")).toBe("alert");
    left[0]!.querySelector("button")!.click();
    expect(document.querySelectorAll(".ms-notice")).toHaveLength(0);
  });
});
