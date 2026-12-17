// Stickers come from Iconify, a free library of open-source icons that needs no account.
// These sets are all outline drawings whose licences do not ask for a credit on the page.
const API = "https://api.iconify.design";
const SETS: Record<string, { variant?: RegExp; names?: (base: string) => string[] }> = {
  ph: { variant: /-(bold|duotone|fill|light|thin)$/, names: base => [`${base}-thin`] },
  "material-symbols-light": { variant: /(-outline)?(-rounded|-sharp)?$/, names: base => [`${base}-outline`, base] },
  hugeicons: {},
  "icon-park-outline": {},
  tabler: { variant: /-filled$/ },
  lucide: {},
  iconoir: { variant: /-solid$/ },
};
// Shown before anything is searched for
const START: Record<string, string> = {
  ph: "airplane-tilt suitcase-rolling camera map-trifold compass globe-hemisphere-west tent campfire mountains island umbrella-simple sunglasses bicycle train-simple sailboat anchor coffee ice-cream pizza wine martini fish-simple shrimp sun-horizon moon-stars cloud-sun rainbow snowflake heart star ticket map-pin signpost flower-lotus butterfly paw-print music-notes shopping-bag tree-palm",
  hugeicons: "passport eiffel-tower sushi-01 noodles taj-mahal china-temple hot-air-balloon pisa-tower cactus beach backpack-03",
  "material-symbols-light": "ramen-dining temple-buddhist castle surfing hiking scuba-diving kayaking beach-access",
  tabler: "torii building-lighthouse sunset",
  lucide: "luggage ferris-wheel croissant shell binoculars",
};
const LINE = 0.033; // Line thickness compared to the width, to match the vehicle pictures
const MAX_RESULTS = 120;
const MAX_LENGTH = 20000; // Stickers are saved inside the journal page, so very detailed ones are skipped

export type Sticker = { id: string; name: string; url: string; ratio: number };
type Icon = { body: string; width?: number; height?: number; left?: number; top?: number };
type IconSet = Omit<Icon, "body"> & { icons?: Record<string, Icon> };

export const isSticker = (url: string) => url.startsWith("data:image/svg+xml");

async function load<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${API}${path}`, { signal });
  if (!response.ok) throw new Error(`Sticker library answered ${response.status}`);
  return response.json();
}

function drawSticker(prefix: string, name: string, icon: Icon, set: IconSet): Sticker {
  const width = icon.width ?? set.width ?? 16, height = icon.height ?? set.height ?? 16;
  const body = icon.body.replace(/stroke-width="[^"]*"/g, `stroke-width="${+(width * LINE).toFixed(2)}"`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${icon.left ?? set.left ?? 0} ${icon.top ?? set.top ?? 0} ${width} ${height}">${body}</svg>`;
  return { id: `${prefix}:${name}`, name: name.replace(/-(thin|outline)$/, "").replace(/-/g, " "), url: `data:image/svg+xml,${encodeURIComponent(svg)}`, ratio: height / width };
}

export function startingStickers(signal: AbortSignal): Promise<Sticker[]> {
  return loadStickers(new Map(Object.entries(START).map(([prefix, names]) => [prefix, new Set(names.split(" "))])), signal);
}

export async function searchStickers(query: string, signal: AbortSignal): Promise<Sticker[]> {
  const search = new URLSearchParams({ query, prefixes: Object.keys(SETS).join(","), limit: "300" });
  const { icons } = await load<{ icons: string[] }>(`/search?${search}`, signal);

  // Sets list the same drawing in several weights. Keep one of each, and leave out crossed-out ones
  const bases = new Map<string, Set<string>>();
  for (const id of icons) {
    const [prefix, name] = id.split(":");
    if (!SETS[prefix] || /(^|-)(off|slash)(-|$)/.test(name)) continue;
    const base = name.replace(SETS[prefix].variant ?? "", "");
    bases.set(prefix, (bases.get(prefix) ?? new Set()).add(base));
  }
  return loadStickers(bases, signal);
}

async function loadStickers(bases: Map<string, Set<string>>, signal: AbortSignal): Promise<Sticker[]> {
  const groups = await Promise.allSettled([...bases].map(async ([prefix, all]) => {
    const names = SETS[prefix].names ?? (base => [base]);
    const wanted = [...all].slice(0, 40);
    const set = await load<IconSet>(`/${prefix}.json?icons=${wanted.flatMap(names).join(",")}`, signal);
    return wanted.flatMap(base => {
      const name = names(base).find(option => set.icons?.[option]);
      const sticker = name && drawSticker(prefix, name, set.icons![name], set);
      return sticker && sticker.url.length < MAX_LENGTH ? [sticker] : [];
    });
  }));
  const loaded = groups.flatMap(group => group.status === "fulfilled" ? [group.value] : []);
  if (groups.length && !loaded.length) throw new Error("Could not load any stickers");

  // Take turns between sets, so the first few results are not all from one
  const longest = Math.max(0, ...loaded.map(group => group.length));
  return Array.from({ length: longest }, (_, i) => loaded.flatMap(group => group[i] ?? [])).flat().slice(0, MAX_RESULTS);
}
