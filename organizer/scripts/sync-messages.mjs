// Adds keys missing in the prepared locales (cs, pl, es) from en.json, keeps existing translations,
// and removes keys that no longer exist. Run after adding UI texts: node scripts/sync-messages.mjs
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../messages/", import.meta.url);
const read = (l) => JSON.parse(readFileSync(new URL(`${l}.json`, dir), "utf8"));
const source = read("en");

function merge(src, existing) {
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === "object") out[k] = merge(v, existing?.[k] ?? {});
    else out[k] = typeof existing?.[k] === "string" && existing[k] !== "" ? existing[k] : v;
  }
  return out;
}

for (const locale of ["cs", "pl", "es"]) {
  let existing = {};
  try {
    existing = read(locale);
  } catch {}
  writeFileSync(new URL(`${locale}.json`, dir), JSON.stringify(merge(source, existing), null, 2) + "\n");
  console.log(`messages/${locale}.json synced`);
}
