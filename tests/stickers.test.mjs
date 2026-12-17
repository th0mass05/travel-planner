import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/helpers/stickers.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function load(answer) {
  const exports = {}, asked = [];
  const fetch = async address => {
    const url = new URL(address);
    asked.push(url);
    const body = answer(url);
    return { ok: !!body, status: body ? 200 : 503, json: async () => body };
  };
  vm.runInNewContext(code, { exports, fetch, URLSearchParams });
  return { ...exports, asked };
}
const set = (names, body = "<path/>") => ({ width: 24, height: 24, icons: Object.fromEntries(names.map(name => [name, { body }])) });
const signal = new AbortController().signal;

test("keeps one drawing per sticker, skips crossed-out ones and evens out line thickness", async () => {
  const { searchStickers, isSticker, asked } = load(url => ({
    "/search": { icons: ["ph:boat", "ph:boat-bold", "ph:boat-fill", "tabler:boat", "tabler:boat-off", "material-symbols-light:ramen-dining", "material-symbols-light:ramen-dining-outline-rounded", "unknown:boat"] },
    "/ph.json": set(["boat-thin"]),
    "/tabler.json": set(["boat"], '<path stroke-width="2"/>'),
    "/material-symbols-light.json": set(["ramen-dining", "ramen-dining-outline"]),
  })[url.pathname]);
  const stickers = await searchStickers("boat & ramen", signal);
  assert.equal(stickers.map(sticker => sticker.id).join(), "ph:boat-thin,tabler:boat,material-symbols-light:ramen-dining-outline");
  assert.equal(stickers[2].name, "ramen dining");
  assert.ok(stickers.every(sticker => isSticker(sticker.url) && sticker.ratio === 1));
  assert.match(decodeURIComponent(stickers[1].url), /stroke-width="0.79"/);
  assert.equal(asked[0].searchParams.get("query"), "boat & ramen");
});

test("starting stickers load without a search", async () => {
  const { startingStickers, asked } = load(url => set(url.searchParams.get("icons").split(",")));
  assert.ok((await startingStickers(signal)).length > 60);
  assert.ok(asked.every(url => url.pathname !== "/search"));
});

test("one set failing does not lose the others, but all failing is an error", async () => {
  const search = { icons: ["ph:boat", "tabler:boat"] };
  const partly = load(url => ({ "/search": search, "/tabler.json": set(["boat"]) })[url.pathname]);
  assert.equal((await partly.searchStickers("boat", signal)).length, 1);
  await assert.rejects(load(url => url.pathname === "/search" && search).searchStickers("boat", signal));
  await assert.rejects(load(() => null).searchStickers("boat", signal));
  assert.equal((await load(() => ({ icons: [] })).searchStickers("zzz", signal)).length, 0);
});
