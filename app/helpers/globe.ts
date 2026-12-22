import type { TripData, TripSegment } from "../types";

export type GlobePoint = { lat: number; lng: number };
export type TripPlace = GlobePoint & { query: string };
type Trip = Pick<TripData, "destination" | "country" | "segments">;

// The globe is described by the place facing you (lng, lat, in degrees) and how far it leans in (zoom).
export type GlobeView = { lng: number; lat: number; zoom: number };
export const GLOBE_RADIUS = 0.4; // The globe's radius as a share of its square drawing, before zooming

// The same longitude as `target`, but the fewest degrees away from `current`, so it never spins the long way round
export function nearestLng(current: number, target: number): number {
  return target + Math.round((current - target) / 360) * 360;
}

// Where a place appears on the globe's square drawing (the same orthographic view d3 draws).
// x and y run from 0 to 1 across the drawing. depth is 1 facing you, 0 at the edge, below 0 out of sight.
export function pinPosition({ lat, lng }: GlobePoint, view: GlobeView) {
  const rad = Math.PI / 180;
  const a = lat * rad, a0 = view.lat * rad, d = (lng - view.lng) * rad;
  const across = Math.cos(a) * Math.sin(d);
  const up = Math.cos(a0) * Math.sin(a) - Math.sin(a0) * Math.cos(a) * Math.cos(d);
  const size = GLOBE_RADIUS * view.zoom;
  return {
    x: 0.5 + across * size,
    y: 0.5 - up * size,
    depth: Math.sin(a0) * Math.sin(a) + Math.cos(a0) * Math.cos(a) * Math.cos(d),
  };
}

const withCountry = (place: string, country: string) =>
  country && !place.toLowerCase().includes(country.toLowerCase()) ? `${place}, ${country}` : place;

// The trip's first stop, as something to look up
export function stopQuery(trip: Trip): string {
  const first = [...(trip.segments || [])]
    .filter((segment: TripSegment) => segment.location?.trim())
    .sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""))[0];
  return first ? withCountry(first.location.trim(), trip.country?.trim() || "") : "";
}

// Words that describe the trip rather than where it is, as in "Lisbon weekend 2027" or "Friends in Seoul"
const TRIP_WORDS = /\b(?:road ?trip|city break|new years?|trips?|travels?|holidays?|vacations?|weekends?|getaways?|break|honeymoon|adventures?|journeys?|tours?|visit(?:ing)?|escapes?|ski(?:ing)?|family|friends|girls|boys|lads|hen|stag|bachelor(?:ette)?|summer|winter|spring|autumn|christmas|easter|our|my|the)\b/gi;
const LINKS = /^(?:in|to|at|around|through|across|of|and)\s+|\s+(?:in|to|at|around|through|across|of|and)$/i;

// Places the trip's name might be, most likely first. "Niseko-Tokyo 2027" gives "Niseko-Tokyo", then "Niseko".
export function nameGuesses(destination = "", country = ""): string[] {
  let cleaned = destination.replace(/\b(?:19|20)\d{2}\b|['’]\d{2}\b/g, " ").replace(/['’]s\b/g, "").replace(TRIP_WORDS, " ").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) cleaned = cleaned.replace(/^[-–—&,/+.!\s]+|[-–—&,/+.!\s]+$/g, "").replace(LINKS, "").trim();
  const parts = cleaned.split(/\s*(?:[-–—&/+,]|\bto\b|\band\b)\s*/i).map(part => part.trim()).filter(Boolean);
  const guesses = [cleaned, ...(parts.length > 1 ? [parts[0]] : [])];
  const seen = new Set([country.trim().toLowerCase()]);
  return guesses.filter(guess => {
    const key = guess.toLowerCase();
    if (guess.length < 2 || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Everything the place was worked out from. When any of it changes, the trip is looked up again.
export function placeKey(trip: Trip): string {
  const country = trip.country?.trim() || "";
  const parts = [stopQuery(trip), nameGuesses(trip.destination, country).join("/"), country];
  return parts.some(Boolean) ? parts.join("|") : "";
}

// Trips whose place on the globe is missing, or was found from details that have since changed
export const needsPlace = (trip: TripData) => !trip.isPendingInvite && !!placeKey(trip) && trip.globe?.query !== placeKey(trip);

export type Found = { point: GlobePoint; kinds: string[]; country?: string };
export type Geocode = (query: string) => Promise<Found | null>;

const BROAD = new Set(["country", "continent", "political"]);

// Where to put a trip: its first stop, or the place in its name, or else the middle of its country.
// A guess only counts if it is somewhere more exact than a country, and inside the trip's country.
export async function findTripPlace(trip: Trip, geocode: Geocode): Promise<GlobePoint | null> {
  const country = trip.country?.trim() || "";
  const attempt = (query: string) => geocode(query).catch(() => null);
  const home = country ? await attempt(country) : null;
  const queries = [stopQuery(trip), ...nameGuesses(trip.destination, country).map(guess => withCountry(guess, country))].filter(Boolean);
  for (const query of queries) {
    const found = await attempt(query);
    const exact = !!found && found.kinds.some(kind => !BROAD.has(kind));
    const inCountry = !home?.country || !found?.country || found.country === home.country;
    if (found && exact && inCountry) return found.point;
  }
  return home?.point ?? null;
}

// Google's lookup, remembered for the visit so the same place is never asked twice
const asked = new Map<string, Promise<Found | null>>();
export const googleGeocode: Geocode = query => {
  const known = asked.get(query);
  if (known) return known;
  const lookup = (async () => {
    const { results } = await new google.maps.Geocoder().geocode({ address: query });
    const best = results[0];
    if (!best) return null;
    return {
      point: best.geometry.location.toJSON(),
      kinds: best.types,
      country: best.address_components.find(part => part.types.includes("country"))?.short_name,
    };
  })();
  lookup.catch(() => asked.delete(query)); // Try again next time
  asked.set(query, lookup);
  return lookup;
};
