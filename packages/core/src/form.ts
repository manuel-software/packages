// Forms that still work without JavaScript, and post in the background when it runs.
import { check, type Problems, type Schema } from "./checks.js";

/**
 * The form's fields as the browser would post them: unticked boxes left out, and the
 * button that was pressed included when it has a name.
 */
export function formBody(form: HTMLFormElement, submitter?: HTMLElement | null): URLSearchParams {
  const body = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") body.append(name, value);
  }
  if (submitter instanceof HTMLButtonElement && submitter.name) body.append(submitter.name, submitter.value);
  return body;
}

export interface EnhanceOptions<T> {
  /** Runs with the parsed JSON reply. */
  onReply: (reply: T, form: HTMLFormElement) => void;
  /** Runs when the request fails or the reply is not 2xx JSON. By default the form posts the normal way. */
  onError?: (error: Error, form: HTMLFormElement) => void;
  /** Extra fields for the background post only, so the server can tell it apart (for example `{ xhr: "1" }`). */
  extra?: Record<string, string>;
  fetch?: typeof fetch;
}

/**
 * Posts the form in the background and hands the JSON reply to `onReply`, instead of loading
 * a new page. Without JavaScript the same form posts normally. Returns a function that undoes it.
 */
export function enhanceForm<T = unknown>(form: HTMLFormElement, o: EnhanceOptions<T>): () => void {
  const send = o.fetch ?? globalThis.fetch.bind(globalThis);
  let busy = false;
  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    form.setAttribute("aria-busy", "true");
    const body = formBody(form, event.submitter);
    for (const [k, v] of Object.entries(o.extra ?? {})) body.append(k, v);
    try {
      const reply = await send(form.action, {
        method: (form.getAttribute("method") ?? "post").toUpperCase(),
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
        credentials: "same-origin",
      });
      if (!reply.ok) throw new Error(`The server answered ${reply.status}.`);
      o.onReply((await reply.json()) as T, form);
    } catch (e) {
      const error = e instanceof Error ? e : new Error(String(e));
      if (o.onError) o.onError(error, form);
      else {
        form.removeEventListener("submit", onSubmit);
        form.submit();
      }
    } finally {
      busy = false;
      form.removeAttribute("aria-busy");
    }
  };
  form.addEventListener("submit", onSubmit);
  return () => form.removeEventListener("submit", onSubmit);
}

/** The hint under a field: the element its `aria-describedby` points at. */
function hintOf(field: Element): HTMLElement | null {
  const id = field.getAttribute("aria-describedby")?.split(/\s+/)[0];
  return id ? field.ownerDocument.getElementById(id) : null;
}

/**
 * Marks each field the way the server would: `aria-invalid` on the field, the message in
 * its hint (the element named by `aria-describedby`) with the class `invalid`. A field that
 * passes gets its first hint text back. Pass the server's own problems to show them on load.
 */
export function showProblems(form: HTMLFormElement, problems: Problems): void {
  for (const field of form.querySelectorAll<HTMLInputElement>("input[name], textarea[name], select[name]")) {
    const message = problems[field.name];
    const hint = hintOf(field);
    if (hint && hint.dataset.hint === undefined) hint.dataset.hint = hint.textContent ?? "";
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    if (hint) {
      hint.textContent = message ?? hint.dataset.hint ?? "";
      hint.classList.toggle("invalid", Boolean(message));
    }
  }
}

/**
 * Checks the form in the browser before it is sent: a field is checked again when the
 * visitor leaves it, and a submit with problems is stopped and the first bad field focused.
 * The server must still check: this only saves a round trip.
 */
export function bindChecks(form: HTMLFormElement, schema: Schema): () => Problems {
  const values = () => Object.fromEntries([...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string"));
  const run = () => {
    const problems = check(values(), schema);
    showProblems(form, problems);
    return problems;
  };
  form.noValidate = true;
  form.addEventListener("focusout", (event) => {
    const name = (event.target as HTMLInputElement | null)?.name;
    if (!name || !(name in schema)) return;
    const shown = { ...currentProblems(form) };
    const fresh = check(values(), { [name]: schema[name]! });
    if (fresh[name]) shown[name] = fresh[name];
    else delete shown[name];
    showProblems(form, shown);
  });
  // Capture phase, so a later enhanceForm() never sees a submit that failed the checks.
  form.addEventListener(
    "submit",
    (event) => {
      const problems = run();
      const first = Object.keys(problems)[0];
      if (first === undefined) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      form.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    },
    { capture: true },
  );
  return run;
}

function currentProblems(form: HTMLFormElement): Problems {
  const problems: Problems = {};
  for (const field of form.querySelectorAll<HTMLInputElement>("[aria-invalid=true][name]")) {
    problems[field.name] = hintOf(field)?.textContent ?? "";
  }
  return problems;
}
