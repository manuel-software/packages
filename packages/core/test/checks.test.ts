import { describe, expect, it } from "vitest";
import { check, email, maxLength, password, required, username } from "../src/index.js";

describe("rules", () => {
  it("username: letters, numbers and _ up to 32", () => {
    const s = { username: username() };
    expect(check({ username: "walk_ada1" }, s)).toEqual({});
    expect(check({ username: "" }, s).username).toBe("Pick a username.");
    expect(check({ username: "a.b" }, s).username).toMatch(/Letters, numbers and _/);
    expect(check({ username: "a".repeat(33) }, s).username).toBe("Up to 32 characters.");
  });

  it("email: needs an @ and a dot after it", () => {
    expect(check({ e: "ada@example.org" }, { e: email() })).toEqual({});
    expect(check({ e: "ada@example" }, { e: email() }).e).toMatch(/doesn't look/);
  });

  it("password: length, a letter and a number, one message", () => {
    const s = { p: password() };
    expect(check({ p: "abcd1234" }, s)).toEqual({});
    for (const bad of ["", "abc1", "abcdefgh", "12345678"]) expect(check({ p: bad }, s).p).toMatch(/^8 or more/);
    expect(check({ p: "ñandú123" }, s)).toEqual({});
  });

  it("first failing rule wins, a missing value counts as empty", () => {
    expect(check({}, { x: [required("A"), maxLength(1, "B")] })).toEqual({ x: "A" });
    expect(check({ x: "ab" }, { x: [required("A"), maxLength(1, "B")] })).toEqual({ x: "B" });
  });

  it("counts characters, not UTF-16 units", () => {
    expect(check({ x: "😀😀" }, { x: [maxLength(2)] })).toEqual({});
  });
});
