import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { locales, preparedLocales } from "./routing";

type Tree = { [k: string]: string | Tree };
const load = (l: string): Tree => JSON.parse(readFileSync(new URL(`../../messages/${l}.json`, import.meta.url), "utf8"));

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "string" ? { ...acc, [key]: v } : { ...acc, ...flatten(v, key) };
  }, {});
}

// Top-level ICU argument names, e.g. "{count, plural, ...}" -> count, "{name}" -> name.
const args = (s: string) => [...new Set([...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]))].sort();

const reference = flatten(load("sk"));

describe("translations", () => {
  for (const locale of [...locales, ...preparedLocales]) {
    it(`${locale} has exactly the same keys and variables as sk`, () => {
      const messages = flatten(load(locale));
      expect(Object.keys(messages).sort()).toEqual(Object.keys(reference).sort());
      for (const [key, value] of Object.entries(reference)) {
        expect(args(messages[key]), `${locale}: ${key}`).toEqual(args(value));
      }
    });
  }

  it("fully translated locales have no empty strings", () => {
    for (const locale of locales) {
      const empty = Object.entries(flatten(load(locale))).filter(([, v]) => v.trim() === "");
      expect(empty, locale).toEqual([]);
    }
  });
});
