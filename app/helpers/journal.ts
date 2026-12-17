import { legOf } from "./bookingItinerary";
import type {
  ItineraryItem, JournalDoc, JournalPatch, JournalText, LabelPosition, PhotoCreditData, PhotoData, StoredPlace, StoredTransport, TrailMode,
} from "../types";

// Pages use fixed coordinates and are scaled to fit the screen, so a layout
// looks the same for everyone who shares the journal.
export const PAGE_W = 1100;
export const LABEL_W = 200;
const MIN_HEIGHT = 620;
const PHOTO_W = 190;
const LOOSE_W = 220;
const LABEL_H = 150;
const GAP = 14;
const ICON_W = 40;
const TOP = 70;

export type JournalStop = {
  id: string; title: string; time: string; note: string;
  sourceId?: string; leg?: "departure" | "arrival"; mode?: TrailMode;
};
export type JournalPhoto = { key: string; url: string; caption: string; credit?: PhotoCreditData | null; stopId: string | null };
export type AlbumPhoto = PhotoData & { id: number };
type Side = "left" | "right";

export type PlacedStop = JournalStop & { x: number; y: number; side: Side; label: LabelPosition; labelDx: number };
export type PlacedPhoto = {
  id: string; kind: "photo" | "image"; url: string; caption: string; credit?: PhotoCreditData | null; stopId: string | null;
  x: number; y: number; w: number; h: number; rot: number; z: number; framed: boolean; ratio: number;
  baseX: number; baseY: number; // Photos beside a place are stored relative to it, so they move together
};
export type PlacedIcon = { x: number; y: number; w: number; h: number; rot: number; flip: boolean; baseX: number; baseY: number };
export type PlacedTrail = {
  id: string; from: string; to: string; mode: TrailMode; path: string;
  icon: PlacedIcon; // The vehicle picture where the trail sets off
};
export type PlacedText = JournalText & { id: string };
export type PlacedPage = { texts: PlacedText[]; stops: PlacedStop[]; photos: PlacedPhoto[]; trails: PlacedTrail[]; height: number; hidden: number };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const plain = (text?: string) => (text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// A fixed "random" number from -1 to 1 for an item, so pages look hand-placed
// but do not change each time they are opened.
function wobble(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return ((hash ^ (hash >>> 13)) >>> 0) / 2147483648 - 1;
}

// Framed photos share one shape; unframed images keep their own
export const photoHeight = (w: number, framed: boolean, ratio: number) => Math.round(framed ? w * 0.8 + 46 : w * ratio);

export function transportMode(type?: string): TrailMode {
  const text = plain(type);
  if (/train|rail|shinkansen|metro|subway|underground|tube|tram|eurostar|\bjr\b/.test(text)) return "train";
  if (/flight|plane|fly|helicopter/.test(text)) return "flight";
  if (/ferry|boat|ship|cruise/.test(text)) return "ferry";
  return "road";
}

// Hotel bookings add their confirmation number to the notes, which does not belong on a shared page
const withoutConfirmation = (notes: string) => notes.replace(/^[ \t]*conf(irmation)?\b[^\n:]*:.*$/gim, "").trim();

export function journalStops(items: ItineraryItem[], transports: StoredTransport[]): JournalStop[] {
  return items.map(item => {
    const [kind, sourceKey] = (item.sourceId || "").split(":");
    const transport = kind === "transport" ? transports.find(entry => String(entry.id) === sourceKey) : undefined;
    const booking = kind === "flight" || kind === "transport";
    // Journey notes are practical details (platforms, seats), not memories. This covers ones added by hand too
    const journey = booking || item.iconType === "flight" || item.iconType === "transport";
    const hotel = kind === "hotel" || item.iconType === "hotel";
    const note = journey ? "" : item.notes || "";
    return {
      id: String(item.id), title: item.activity, time: item.time || "", note: hotel ? withoutConfirmation(note) : note, sourceId: item.sourceId,
      ...(booking ? { leg: legOf(item), mode: kind === "flight" ? "flight" as const : transportMode(transport?.type || item.activity) } : {}),
    };
  });
}

// Place pictures go with their place. Album photos go with a place when their
// location names it, and otherwise sit loose on the page.
export function journalPhotos(items: ItineraryItem[], places: StoredPlace[], album: AlbumPhoto[], date: string): JournalPhoto[] {
  const photos: JournalPhoto[] = [];
  const names: { stopId: string; name: string }[] = [];
  for (const item of items) {
    const stopId = String(item.id);
    const place = item.sourceId?.startsWith("place:") ? places.find(entry => `place:${entry.id}` === item.sourceId) : undefined;
    if (place?.imageUrl) photos.push({ key: `place-${stopId}`, url: place.imageUrl, caption: place.name, credit: place.imageCredit, stopId });
    for (const name of [plain(place?.name), plain(item.activity)]) if (name.length > 2) names.push({ stopId, name });
  }
  for (const photo of album) {
    if (photo.date !== date) continue;
    const location = ` ${plain(photo.location)} `;
    const match = names.find(({ name }) => location.includes(` ${name} `));
    photos.push({ key: `photo-${photo.id}`, url: photo.url, caption: photo.caption || "", stopId: match?.stopId ?? null });
  }
  return photos;
}

// Adds changes on top of a saved page, item by item. Firestore merges the same way,
// so two people moving different things do not undo each other.
export function mergeJournal(doc: JournalDoc, patch: JournalPatch): JournalDoc {
  const merge = <T extends object>(saved: Record<string, T> = {}, changes: Record<string, Partial<T>> = {}) => {
    const result = { ...saved };
    for (const [id, change] of Object.entries(changes)) result[id] = { ...result[id], ...change };
    return result;
  };
  return {
    ...doc,
    stops: merge(doc.stops, patch.stops),
    photos: merge(doc.photos, patch.photos),
    images: merge(doc.images, patch.images),
    modes: { ...doc.modes, ...patch.modes },
    icons: merge(doc.icons, patch.icons),
    texts: merge(doc.texts, patch.texts),
  };
}

// Forgets where things were moved to, but keeps what was removed, added or chosen
export function tidyJournal(doc: JournalDoc): JournalDoc {
  const removed = (items: Record<string, { hidden?: boolean }> = {}) =>
    Object.fromEntries(Object.entries(items).filter(([, item]) => item.hidden).map(([id]) => [id, { hidden: true }]));
  return { date: doc.date, stops: removed(doc.stops), photos: removed(doc.photos), images: doc.images || {}, modes: doc.modes || {}, texts: doc.texts || {} };
}

export function restorePatch(doc: JournalDoc): JournalPatch {
  const shown = (items: Record<string, { hidden?: boolean }> = {}) =>
    Object.fromEntries(Object.entries(items).filter(([, item]) => item.hidden).map(([id]) => [id, { hidden: false }]));
  return { stops: shown(doc.stops), photos: shown(doc.photos), images: shown(doc.images), texts: shown(doc.texts) };
}

// How a trail gets between two stops: the booking it belongs to, otherwise on foot
function trailMode(stops: JournalStop[], from: number): TrailMode {
  for (let i = from; i >= 0; i--) {
    const departure = stops[i];
    if (departure.leg !== "departure" || !departure.mode) continue;
    const arrival = stops.findIndex((stop, index) => index > i && stop.leg === "arrival" && stop.sourceId === departure.sourceId);
    if (arrival > from) return departure.mode;
  }
  return "walk";
}

// Draws the trail purely from where its two ends are, so it follows as they move.
// Side by side it makes a gentle wave; one above the other it swings round the outside.
export function trailPath(from: { x: number; y: number; label?: LabelPosition }, to: { x: number; y: number }, mode: TrailMode) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const steep = clamp((Math.abs(dy) / (Math.abs(dx) + Math.abs(dy) || 1) - 0.4) / 0.4, 0, 1);
  const swing = steep * steep * (3 - 2 * steep);
  const middle = (from.x + to.x) / 2 - PAGE_W / 2;
  const bulge = clamp(middle / 120, -1, 1) * Math.min(260, distance * 0.9);
  const wave = mode === "flight" ? 0 : Math.min(45, distance * 0.12);
  const lift = mode === "flight" ? Math.min(130, distance * 0.28) : 0;
  const mix = (flat: number, steepValue: number) => flat + (steepValue - flat) * swing;
  const point = (x: number, y: number) => ({ x: clamp(x, -60, PAGE_W + 60), y: Math.max(y - lift * (1 - swing), 10) });
  const a = point(mix(from.x + dx * 0.35, from.x + bulge), mix(from.y + dy * 0.1 - wave, from.y));
  const b = point(mix(to.x - dx * 0.35, to.x + bulge), mix(to.y - dy * 0.1 + wave, to.y));
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    path: `M ${round(from.x)} ${round(from.y)} C ${round(a.x)} ${round(a.y)}, ${round(b.x)} ${round(b.y)}, ${round(to.x)} ${round(to.y)}`,
    icon: trailIcon(from, a),
  };
}

// Just after the circle and to one side of the trail: above it, unless the place's text is there
function trailIcon(from: { x: number; y: number; label?: LabelPosition }, towards: { x: number; y: number }) {
  const length = Math.hypot(towards.x - from.x, towards.y - from.y) || 1;
  const along = { x: (towards.x - from.x) / length, y: (towards.y - from.y) / length };
  const side = (along.x >= 0 ? 1 : -1) * (from.label === "above" ? -1 : 1);
  return {
    x: Math.round(clamp(from.x + along.x * 38 + along.y * side * 34, 24, PAGE_W - 24)),
    y: Math.round(Math.max(from.y + along.y * 38 - along.x * side * 34, 24)),
    flip: along.x < 0,
  };
}

// Roughly how much room some text needs, which is enough to keep it on the page
export const TEXT_EMS = 16; // The longest a line gets before it wraps, in letter heights
function textSize({ text, size }: JournalText) {
  const lines = text.split("\n").map(line => line.length * 0.6);
  return {
    w: Math.min(Math.max(...lines, 1), TEXT_EMS) * size,
    h: lines.reduce((sum, line) => sum + Math.max(Math.ceil(line / TEXT_EMS), 1), 0) * size * 1.3,
  };
}

export function layoutJournal(allStops: JournalStop[], allPhotos: JournalPhoto[], doc: JournalDoc): PlacedPage {
  const stops = allStops.filter(stop => !doc.stops?.[stop.id]?.hidden);
  const stopIds = new Set(allStops.map(stop => stop.id));
  const visible = new Set(stops.map(stop => stop.id));
  // Removing a place takes its pictures with it
  const photos = allPhotos.filter(photo => !doc.photos?.[photo.key]?.hidden && (!photo.stopId || visible.has(photo.stopId)));
  const beside = new Map(stops.map(stop => [stop.id, photos.filter(photo => photo.stopId === stop.id)]));
  const slotH = photoHeight(PHOTO_W, true, 1) + GAP;

  const placedStops: PlacedStop[] = [];
  const auto = new Map<string, { x: number; y: number; w: number }>(); // Relative to the stop, if there is one

  // Stops wind down the page two to a row: left to right, then back again
  let rowTop = TOP;
  let emptyCell: { column: number; y: number } | null = null;
  for (let row = 0; row * 2 < stops.length; row++) {
    const pair = stops.slice(row * 2, row * 2 + 2);
    const photoRows = Math.max(0, ...pair.map(stop => Math.ceil((beside.get(stop.id)!.length + 1) / 2) * Math.min(1, beside.get(stop.id)!.length)));
    const contentH = Math.max(LABEL_H, photoRows * slotH);
    pair.forEach((stop, index) => {
      const column = row % 2 === 0 ? index : 1 - index;
      const saved = doc.stops?.[stop.id];
      const side: Side = saved?.side || (column === 0 ? "left" : "right");
      const x = clamp(saved?.x ?? (column === 0 ? 250 : 850) + wobble(`${stop.id}x`) * 14, 20, PAGE_W - 20);
      const y = Math.max(saved?.y ?? rowTop + wobble(`${stop.id}y`) * 12, 20);
      const own = beside.get(stop.id)!;
      // Text sits towards the edge of the page and pictures towards the middle
      const textDx = side === "left" ? -145 : -55;
      const pictureDx = side === "left" ? 65 : -255;
      placedStops.push({ ...stop, x, y, side, label: saved?.label || "below",
        labelDx: clamp(x + (own.length ? textDx : -LABEL_W / 2), 4, PAGE_W - LABEL_W - 4) - x });
      own.forEach((photo, i) => {
        const column = i === 0 ? 1 : (i + 1) % 2 === 0 ? 0 : 1;
        auto.set(photo.key, { x: column ? pictureDx : textDx - 5, y: 26 + Math.floor((i + 1) / 2) * slotH, w: PHOTO_W });
      });
    });
    if (pair.length === 1) emptyCell = { column: row % 2 === 0 ? 1 : 0, y: rowTop };
    rowTop += 26 + contentH + 50;
  }

  // Loose photos fill the space after the last stop, then rows underneath
  const loose = photos.filter(photo => !photo.stopId);
  const besideLast = emptyCell ? loose.splice(0, 2) : [];
  besideLast.forEach((photo, i) => auto.set(photo.key, { x: (emptyCell!.column ? 620 : 70) + i * 210, y: emptyCell!.y + 10, w: PHOTO_W }));
  const looseTop = stops.length ? Math.max(rowTop, besideLast.length ? emptyCell!.y + slotH + 30 : 0) : 50;
  const looseH = photoHeight(LOOSE_W, true, 1) + 34;
  loose.forEach((photo, i) => auto.set(photo.key, {
    x: 45 + (i % 4) * 262 + wobble(`${photo.key}x`) * 12, y: looseTop + Math.floor(i / 4) * looseH + wobble(`${photo.key}y`) * 12, w: LOOSE_W,
  }));

  const byId = new Map(placedStops.map(stop => [stop.id, stop]));
  const placedPhotos: PlacedPhoto[] = photos.map(photo => {
    const saved = doc.photos?.[photo.key];
    const base = photo.stopId ? byId.get(photo.stopId)! : { x: 0, y: 0 };
    const start = auto.get(photo.key)!;
    // A saved position only makes sense next to the place it was saved beside
    const moved = saved?.x !== undefined && saved.y !== undefined && (saved.to ?? null) === photo.stopId;
    const w = saved?.w ?? start.w;
    return {
      id: photo.key, kind: "photo", url: photo.url, caption: photo.caption, credit: photo.credit, stopId: photo.stopId,
      // Photos can be dragged partly off the page, but are never put there automatically
      x: moved ? clamp(base.x + saved.x!, -w * 0.4, PAGE_W - w * 0.6) : clamp(base.x + start.x, 8, PAGE_W - w - 8), y: Math.max(base.y + (moved ? saved.y! : start.y), 0),
      w, h: photoHeight(w, true, 1), rot: saved?.rot ?? Math.round(wobble(`${photo.key}r`) * 50) / 10,
      z: saved?.z ?? 0, framed: true, ratio: 1, baseX: base.x, baseY: base.y,
    };
  });
  for (const [id, image] of Object.entries(doc.images || {})) {
    if (image.hidden || !image.url) continue;
    placedPhotos.push({
      id, kind: "image", url: image.url, caption: "", stopId: null,
      x: clamp(image.x, -image.w * 0.4, PAGE_W - image.w * 0.6), y: Math.max(image.y, 0), w: image.w, h: photoHeight(image.w, image.framed, image.ratio),
      rot: image.rot, z: image.z, framed: image.framed, ratio: image.ratio, baseX: 0, baseY: 0,
    });
  }

  // Each trail joins one visible stop to the next, so removing a stop leaves no gap.
  // The way of travelling still considers hidden stops, as the journey did not change.
  const trails = placedStops.slice(0, -1).map((from, i): PlacedTrail => {
    const to = placedStops[i + 1];
    const id = `${from.id}_${to.id}`;
    const mode = doc.modes?.[id] || trailMode(allStops, allStops.findIndex(stop => stop.id === from.id));
    const { path, icon } = trailPath(from, to, mode);
    const saved = doc.icons?.[id];
    const w = saved?.w ?? ICON_W;
    const baseX = icon.x - ICON_W / 2, baseY = icon.y - ICON_W / 2;
    return {
      id, from: from.id, to: to.id, mode, path,
      icon: {
        x: clamp(baseX + (saved?.x ?? 0), -w * 0.4, PAGE_W - w * 0.6), y: Math.max(baseY + (saved?.y ?? 0), 0),
        w, h: w, rot: saved?.rot ?? 0, flip: icon.flip, baseX, baseY,
      },
    };
  });

  const texts = Object.entries(doc.texts || {}).filter(([, item]) => !item.hidden && item.size && typeof item.text === "string").map(([id, text]): PlacedText => {
    const { w } = textSize(text);
    return { ...text, id, x: clamp(text.x, -w * 0.4, PAGE_W - w * 0.6), y: Math.max(text.y, 0) };
  });

  const height = Math.max(
    MIN_HEIGHT,
    ...placedStops.map(stop => stop.y + LABEL_H + 50),
    ...placedPhotos.map(photo => photo.y + photo.h + 50),
    ...trails.filter(trail => trail.mode !== "walk").map(({ icon }) => icon.y + icon.h + 50),
    ...texts.map(text => text.y + textSize(text).h + 50),
  );
  const isHidden = (item?: { hidden?: boolean }) => Number(!!item?.hidden);
  const hidden = [...stopIds].reduce((sum, id) => sum + isHidden(doc.stops?.[id]), 0)
    + allPhotos.reduce((sum, photo) => sum + isHidden(doc.photos?.[photo.key]), 0)
    + [...Object.values(doc.images || {}), ...Object.values(doc.texts || {})].reduce((sum, item) => sum + isHidden(item), 0);
  return { texts, stops: placedStops, photos: placedPhotos, trails, height: Math.round(height), hidden };
}
