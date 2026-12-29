// Field checks that read the same on the server and in the browser: each rule returns
// the line to show under the field, or null when the value is fine.

/** A check for one value: the message to show, or null when it passes. */
export type Rule = (value: string) => string | null;

/** Field name to its rules, checked in order; the first message wins. */
export type Schema = Record<string, Rule[]>;

/** Field name to the message that field failed with. Empty when everything passed. */
export type Problems = Record<string, string>;

export const required =
  (message = "Fill this in."): Rule =>
  (v) =>
    v.trim() === "" ? message : null;

export const maxLength =
  (max: number, message = `Up to ${max} characters.`): Rule =>
  (v) =>
    [...v].length > max ? message : null;

export const minLength =
  (min: number, message = `${min} or more characters.`): Rule =>
  (v) =>
    [...v].length < min ? message : null;

export const pattern =
  (re: RegExp, message: string): Rule =>
  (v) =>
    v === "" || re.test(v) ? null : message;

/** Letters, numbers and _ only, up to `max` characters (32 by default). */
export const username = (max = 32): Rule[] => [
  required("Pick a username."),
  maxLength(max, `Up to ${max} characters.`),
  pattern(/^[A-Za-z0-9_]+$/, "Letters, numbers and _ only. No dots, dashes or spaces."),
];

/** One @, something before it, and a dot in the part after it. The confirmation mail is the real check. */
export const email = (): Rule[] => [
  required("Add an email."),
  maxLength(254),
  pattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "That doesn't look like an email."),
];

/** At least `min` characters (8 by default), with a letter and a number. */
export const password = (min = 8): Rule[] => {
  const message = `${min} or more characters, including a letter and a number.`;
  return [required(message), minLength(min, message), pattern(/\p{L}/u, message), pattern(/\p{N}/u, message)];
};

/** Runs every field's rules against the values. Works anywhere, no DOM needed. */
export function check(values: Record<string, string>, schema: Schema): Problems {
  const problems: Problems = {};
  for (const [name, rules] of Object.entries(schema)) {
    for (const rule of rules) {
      const message = rule(values[name] ?? "");
      if (message) {
        problems[name] = message;
        break;
      }
    }
  }
  return problems;
}
