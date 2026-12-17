import type { HotelData, StoredHotel, TripSegment } from "../types";

export type Point = { lat: number; lng: number };
export type Box = { north: number; south: number; east: number; west: number };
export type Area = { centre: Point; box: Box };
export type Stay = { checkIn: string; checkOut: string };

const NEARBY_KM = 60; // Resort hotels are often listed under the next town over
const DAY = 24 * 60 * 60 * 1000;

// Finds a location on the map. Each one is only looked up once.
const found = new Map<string, Promise<Area | null>>();
export function locateArea(query: string): Promise<Area | null> {
  const known = found.get(query);
  if (known) return known;
  const lookup = (async () => new google.maps.Geocoder().geocode({ address: query }))().then(({ results }): Area | null => {
    const geometry = results[0]?.geometry;
    return geometry ? { centre: geometry.location.toJSON(), box: geometry.viewport.toJSON() } : null;
  }).catch(issue => {
    console.warn("Could not find this location on the map:", query, issue);
    found.delete(query); // Try again next time
    return null;
  });
  found.set(query, lookup);
  return lookup;
}

// One box around several areas. Boxes that cross the date line are skipped, as they cannot simply be joined.
export function joinBoxes(boxes: Box[]): Box | undefined {
  const usable = boxes.filter(box => box.west <= box.east);
  if (!usable.length) return boxes[0];
  return {
    north: Math.max(...usable.map(box => box.north)), south: Math.min(...usable.map(box => box.south)),
    east: Math.max(...usable.map(box => box.east)), west: Math.min(...usable.map(box => box.west)),
  };
}

export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(h, 1)));
}

const contains = ({ north, south, east, west }: Box, { lat, lng }: Point) =>
  lat <= north && lat >= south && (west <= east ? lng >= west && lng <= east : lng >= west || lng <= east);
const plain = (text: string) => ` ${text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const placeName = (segment: TripSegment) => plain(segment.location.split(",")[0]);

export const usableSegments = (segments: TripSegment[] = []) => segments
  .filter(({ location, startDate, endDate }) => location?.trim() && startDate && endDate && startDate <= endDate)
  .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));

// You check out on the day you move on. If the next location starts the day after this one
// ends, the last night is still spent here.
export function stayDates(segment: TripSegment, segments: TripSegment[]): Stay {
  const dayAfter = new Date(new Date(segment.endDate).getTime() + DAY).toISOString().slice(0, 10);
  const movesOnNextDay = segments.some(other => other.id !== segment.id && other.startDate === dayAfter)
    && !segments.some(other => other.id !== segment.id && other.startDate === segment.endDate);
  return { checkIn: segment.startDate, checkOut: movesOnNextDay ? dayAfter : segment.endDate };
}

// Which part of the trip a hotel is for: the nearest location, or one named in its address
export function segmentForHotel(
  hotel: { name: string; address: string; point?: Point },
  segments: TripSegment[],
  areas: Record<string, Area | null | undefined>, // By segment id
  booked: Pick<StoredHotel, "checkIn" | "checkOut" | "status">[] = [],
): TripSegment | undefined {
  const { point } = hotel;
  const address = plain(`${hotel.name} ${hotel.address}`);
  const score = (segment: TripSegment) => {
    const area = areas[segment.id];
    if (!point || !area) return address.includes(placeName(segment)) ? NEARBY_KM : Infinity;
    const distance = distanceKm(point, area.centre);
    // A location can be a whole region or country, whose middle may be far away
    return distance <= NEARBY_KM ? distance : contains(area.box, point) ? NEARBY_KM + distance : Infinity;
  };
  const ranked = segments.map(segment => ({ segment, score: score(segment) })).filter(entry => entry.score < Infinity);
  if (!ranked.length) return undefined;
  const best = ranked.reduce((a, b) => (b.score < a.score ? b : a)).segment;

  // The same place can come up twice, such as Tokyo on the way in and out. Use the first without a confirmed hotel.
  const visits = segments.filter(segment => placeName(segment) === placeName(best));
  return visits.find(segment => {
    const stay = stayDates(segment, segments);
    return !booked.some(other => other.status === "confirmed" && other.checkIn < stay.checkOut && other.checkOut > stay.checkIn);
  }) ?? best;
}

export const sameStay = (hotel: Pick<HotelData, "checkIn" | "checkOut">, stay: Stay) => hotel.checkIn === stay.checkIn && hotel.checkOut === stay.checkOut;
