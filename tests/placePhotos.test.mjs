import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";

const nodeRequire = createRequire(import.meta.url);
function load(path, modules, globals = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, URL, URLSearchParams, Response, Request, AbortSignal, console: { error() {} }, require: id => modules[id] ?? nodeRequire(id), ...globals });
  return exports;
}

const photo = (id, description) => ({
  id, description, slug: `photo-${id}`, alt_description: "a view",
  urls: { regular: `https://images.unsplash.com/${id}`, small: `https://images.unsplash.com/${id}?w=400` },
  links: { download_location: `https://api.unsplash.com/photos/${id}/download?ixid=x` },
  user: { name: "Ann", links: { html: "https://unsplash.com/@ann" } },
});

function fixture({ member = true, key = "private-key", status = 200, preview = null } = {}) {
  const calls = [];
  const fetch = async (input, options) => {
    const url = String(input);
    if (url.includes("accounts:lookup")) return Response.json({ users: [{ localId: "user1" }] });
    if (url.includes("firestore.googleapis")) return Response.json({ fields: { members: { arrayValue: { values: member ? [{ stringValue: "user1" }] : [] } } } });
    if (!url.startsWith("https://api.unsplash.com/")) throw new Error("Unexpected network request");
    calls.push({ url: new URL(url), options });
    return Response.json({ results: [photo("a", "Boats"), photo("b", "The Ōtaru canal"), photo("c", null)] }, { status });
  };
  const globals = { fetch, process: { env: { UNSPLASH_ACCESS_KEY: key, NEXT_PUBLIC_FIREBASE_API_KEY: "firebase", NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test" } } };
  const route = load("../app/api/place-photos/route.ts", {
    "next/server": { NextResponse: Response },
    "../../helpers/tripAuth": load("../app/helpers/tripAuth.ts", {}, globals),
    "../../helpers/linkPreview": { findPreviewImage: async () => preview },
  }, globals);
  const request = (body, token = "token") => route.POST(new Request("http://localhost/api/place-photos", {
    method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ tripId: 42, ...body }),
  }));
  const ids = async body => (await (await request(body)).json()).photos.map(item => item.id).join();
  return { request, ids, calls };
}

test("only trip members with valid input can search for photos", async () => {
  const f = fixture();
  assert.equal((await f.request({ query: "Otaru" }, "")).status, 401);
  for (const body of [{ query: "x".repeat(101) }, { query: 5 }, { tripId: "42" }, { link: "x".repeat(2001) }, { namedOnly: "yes" }]) {
    assert.equal((await f.request(body)).status, 400);
  }
  assert.equal(f.calls.length, 0);
  const outsider = fixture({ member: false });
  assert.equal((await outsider.request({ query: "Otaru" })).status, 403);
  assert.equal(outsider.calls.length, 0);
});

test("photos naming the place come first, are required when asked, and repeats are cached", async () => {
  const f = fixture();
  assert.equal(await f.ids({ query: "Otaru" }), "b,a,c");
  assert.equal(await f.ids({ query: " otaru ", namedOnly: true }), "b");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url.searchParams.get("query"), "Otaru");
  const response = await f.request({ query: "Otaru" });
  assert.ok(!(await response.text()).includes("private-key"));
});

test("a website preview comes first and survives an Unsplash failure", async () => {
  const preview = { image: "https://shop.example/a.jpg", page: "https://shop.example/", site: "shop.example" };
  assert.equal(await fixture({ preview }).ids({ query: "Otaru", link: "shop.example" }), "website,b,a,c");
  assert.equal(await fixture({ preview, status: 403 }).ids({ query: "Otaru", link: "shop.example" }), "website");
  assert.equal((await fixture({ status: 403 }).request({ query: "Otaru" })).status, 429);
  assert.equal((await fixture({ status: 500 }).request({ query: "Otaru" })).status, 502);
  assert.equal((await fixture({ key: "" }).request({ query: "Otaru" })).status, 503);
});

test("photo use is reported only to Unsplash's download address", async () => {
  const f = fixture();
  assert.equal((await f.request({ used: "https://api.unsplash.com/photos/ab-C_1/download?ixid=x" })).status, 200);
  assert.equal(f.calls.length, 1);
  for (const used of ["https://evil.example/photos/a/download", "https://api.unsplash.com/me", "https://api.unsplash.com/photos/a/../../me", "nope"]) {
    assert.equal((await f.request({ used })).status, 400);
  }
  assert.equal(f.calls.length, 1);
});

const resolveTo = addresses => ({ lookup: (_host, _options, done) => done(null, addresses.map(address => ({ address, family: address.includes(":") ? 6 : 4 }))) });

test("website previews never contact private addresses", async () => {
  const p = load("../app/helpers/linkPreview.ts", {});
  for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"]) {
    assert.equal(p.isPublicAddress(address), false, address);
  }
  for (const address of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(p.isPublicAddress(address), true, address);
  for (const link of ["http://127.0.0.1/", "http://[::1]/", "http://2130706433/", "http://localhost/", "https://a.example:8080/", "https://u:p@a.example/", "file:///etc/passwd", "javascript:alert(1)"]) {
    assert.equal(p.parsePublicUrl(link), null, link);
    assert.equal(await p.findPreviewImage(link), null, link);
  }
  assert.equal(p.parsePublicUrl("shop.example/menu").href, "https://shop.example/menu");

  const lookup = (addresses, all) => new Promise(resolve => {
    load("../app/helpers/linkPreview.ts", { "node:dns": resolveTo(addresses) }).publicLookup("a.example", { all }, (error, result) => resolve(error ? "blocked" : result));
  });
  assert.equal(await lookup(["8.8.8.8", "127.0.0.1"], true), "blocked");
  assert.equal(await lookup(["10.0.0.1"], false), "blocked");
  assert.equal(await lookup(["8.8.8.8"], false), "8.8.8.8");
  assert.equal((await lookup(["8.8.8.8"], true))[0].address, "8.8.8.8");
});

test("preview images are read from page metadata and made safe to show", () => {
  const { previewImage } = load("../app/helpers/linkPreview.ts", {});
  const page = new URL("https://shop.example/menu/");
  assert.equal(previewImage(`<meta content='http://cdn.example/a.jpg?x=1&amp;y=2' property="og:image">`, page), "https://cdn.example/a.jpg?x=1&y=2");
  assert.equal(previewImage(`<meta name="twitter:image" content="/b.jpg"><meta property="og:title" content="Shop">`, page), "https://shop.example/b.jpg");
  for (const content of ["javascript:alert(1)", "data:image/png;base64,AAAA", "http://127.0.0.1/a.png", ""]) {
    assert.equal(previewImage(`<meta property="og:image" content="${content}">`, page), null, content);
  }
});
