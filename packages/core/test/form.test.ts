// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bindChecks, enhanceForm, formBody, password, showProblems, username } from "../src/index.js";

const form = () => document.querySelector("form")!;
const submit = () => form().dispatchEvent(new Event("submit", { cancelable: true }));
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  document.body.innerHTML = `
    <form method="post" action="/signup">
      <input name="username" value="ada" aria-describedby="u-hint"><p id="u-hint">Letters only.</p>
      <input name="password" value="short" aria-describedby="p-hint"><p id="p-hint">8 or more.</p>
      <input type="checkbox" name="news" value="yes">
      <input type="checkbox" name="terms" value="yes" checked>
    </form>`;
});

describe("formBody", () => {
  it("leaves unticked boxes out, like a normal post", () => {
    expect(formBody(form()).toString()).toBe("username=ada&password=short&terms=yes");
  });
});

describe("enhanceForm", () => {
  it("posts in the background and hands over the JSON reply", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true, likes: 3 }), { status: 200 }));
    const onReply = vi.fn();
    enhanceForm(form(), { onReply, fetch, extra: { xhr: "1" } });
    submit();
    await flush();
    expect(onReply).toHaveBeenCalledWith({ ok: true, likes: 3 }, form());
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/signup$/);
    expect(init.method).toBe("POST");
    expect(String(init.body)).toBe("username=ada&password=short&terms=yes&xhr=1");
  });

  it("hands an error status to onError", async () => {
    const onError = vi.fn();
    enhanceForm(form(), { onReply: vi.fn(), onError, fetch: async () => new Response("no", { status: 500 }) });
    submit();
    await flush();
    expect(onError.mock.calls[0]![0].message).toMatch(/500/);
  });

  it("can be undone", () => {
    const fetch = vi.fn();
    const undo = enhanceForm(form(), { onReply: vi.fn(), onError: vi.fn(), fetch });
    undo();
    submit();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("checks in the browser", () => {
  it("marks the bad field and puts the hint back when it is fixed", () => {
    showProblems(form(), { password: "Too short." });
    const p = document.querySelector<HTMLInputElement>("[name=password]")!;
    expect(p.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById("p-hint")!.textContent).toBe("Too short.");
    expect(document.getElementById("p-hint")!.classList.contains("invalid")).toBe(true);
    showProblems(form(), {});
    expect(p.hasAttribute("aria-invalid")).toBe(false);
    expect(document.getElementById("p-hint")!.textContent).toBe("8 or more.");
  });

  it("stops a submit that fails, before a background post sees it", async () => {
    const fetch = vi.fn();
    bindChecks(form(), { username: username(), password: password() });
    enhanceForm(form(), { onReply: vi.fn(), fetch });
    const event = new Event("submit", { cancelable: true });
    form().dispatchEvent(event);
    await flush();
    expect(event.defaultPrevented).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    expect(document.activeElement?.getAttribute("name")).toBe("password");
  });

  it("lets a good form through", async () => {
    document.querySelector<HTMLInputElement>("[name=password]")!.value = "longer123";
    const fetch = vi.fn(async () => new Response("{}"));
    bindChecks(form(), { username: username(), password: password() });
    enhanceForm(form(), { onReply: vi.fn(), fetch });
    submit();
    await flush();
    expect(fetch).toHaveBeenCalledOnce();
  });
});
