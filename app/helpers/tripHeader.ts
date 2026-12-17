import type { PhotoPosition, PlaceType, StoredPlace, TripData } from "../types";

export const CENTRE: PhotoPosition = { x: 50, y: 50 };
export const cssPosition = (position?: PhotoPosition) => `${position?.x ?? 50}% ${position?.y ?? 50}%`;

// The header shows the trip's main photo unless it has been given its own
export function headerPhoto(trip: Pick<TripData, "imageUrl" | "headerImageUrl" | "headerPosition" | "headerCredit">) {
  return {
    url: trip.headerImageUrl || trip.imageUrl || "",
    position: trip.headerPosition ?? CENTRE,
    credit: (trip.headerImageUrl && trip.headerCredit) || null,
  };
}

// Unsplash links are 1080px wide by default, which looks blurry across a whole screen
export function wideUrl(url: string) {
  if (!url.startsWith("https://images.unsplash.com/")) return url;
  const wide = new URL(url);
  wide.searchParams.set("w", "1920");
  return wide.toString();
}

export type HeaderIdea = { label: string; query: string; namedOnly: boolean };

const NOT_SCENIC: PlaceType[] = ["eat", "nightlife", "shopping"];
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// "Niseko-Tokyo 2027" becomes Niseko and Tokyo, but "Aix-en-Provence" and "Saint-Denis" stay whole
function placesInName(name: string): string[] {
  return name
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\b(trip|holiday|vacation|honeymoon|getaway|tour|adventure|journey|visit)\b/gi, " ")
    .split(/\s+-\s+|[–—,/&+|]|\s(?:and|to)\s/i)
    .flatMap(part => {
      const words = part.trim().split("-");
      const separate = words.length > 1 && words.every(word => /^\p{Lu}/u.test(word)) && !/^(saint|sainte|st|san|santa|port)$/i.test(words[0]);
      return separate ? words : [part];
    })
    .map(part => part.replace(/\s+/g, " ").replace(/^[\s-]+|[\s-]+$/g, ""))
    .filter(part => /\p{L}{2}/u.test(part));
}

// Things to search for, from the trip's name, its locations and its saved places
export function headerIdeas(trip: Pick<TripData, "destination" | "country" | "segments">, places: Pick<StoredPlace, "name" | "category" | "confirmed">[]) {
  const country = (trip.country || "").trim();
  const unique = (names: string[]) => names.filter((name, i) => name && names.findIndex(other => same(other, name)) === i);
  const locations = unique([...placesInName(trip.destination || ""), ...(trip.segments || []).map(segment => (segment.location || "").split(",")[0].trim())])
    .filter(name => !same(name, country)).slice(0, 5)
    .map((label): HeaderIdea => ({ label, query: `${label} ${country}`.trim().slice(0, 100), namedOnly: false }));
  // A photo of some other shrine would be misleading, so places must be mentioned by name
  const scenic = places.filter(place => !NOT_SCENIC.includes(place.category)).sort((a, b) => Number(!!b.confirmed) - Number(!!a.confirmed));
  const saved = unique(scenic.map(place => (place.name || "").trim()))
    .filter(name => !same(name, country) && !locations.some(({ label }) => same(label, name))).slice(0, 4)
    .map((label): HeaderIdea => ({ label, query: label.slice(0, 100), namedOnly: true }));
  const whole: HeaderIdea[] = country ? [{ label: country, query: country.slice(0, 100), namedOnly: false }] : [];
  return {
    all: [...locations, ...saved, ...whole],
    first: [...locations.slice(0, 3), ...saved, ...whole].slice(0, 4), // Searched straight away; Unsplash limits searches per hour
  };
}
