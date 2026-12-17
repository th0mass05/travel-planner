import { storage } from "../../firebaseStore";
import type { ItineraryDay, ItineraryItem, StoredFlight, StoredHotel, StoredTransport } from "../types";

// The itinerary entries a confirmed booking creates. Confirming and editing both
// use these, so the entries keep the same names after an edit.
export type BookingEntry = { date: string; item: Omit<ItineraryItem, "id"> };

export function flightEntries(flight: StoredFlight): BookingEntry[] {
  const shared = {
    transitStart: flight.departure, transitEnd: flight.arrival,
    iconType: "flight" as const, sourceId: `flight:${flight.id}`,
  };
  const name = `${flight.airline} ${flight.flightNumber}`;
  return [
    { date: flight.date, item: { ...shared, leg: "departure", time: flight.time || "", activity: `Departure: ${name}`, location: flight.departure, notes: `Arriving at ${flight.arrival}` } },
    { date: flight.arrivalDate || flight.date, item: { ...shared, leg: "arrival", time: flight.arrivalTime || "", activity: `Arrival: ${name}`, location: flight.arrival } },
  ];
}

export function transportEntries(transport: StoredTransport): BookingEntry[] {
  const shared = {
    transitStart: transport.departure, transitEnd: transport.arrival,
    iconType: "transport" as const, sourceId: `transport:${transport.id}`,
  };
  return [
    { date: transport.date || "", item: { ...shared, leg: "departure", time: transport.time || "", activity: `Leaving: ${transport.departure} (${transport.type})`, location: transport.departure, notes: transport.details || "" } },
    { date: transport.arrivalDate || transport.date || "", item: { ...shared, leg: "arrival", time: transport.arrivalTime || "", activity: `Arriving: ${transport.arrival} (${transport.type})`, location: transport.arrival } },
  ];
}

export function hotelEntries(hotel: StoredHotel): BookingEntry[] {
  return [{ date: hotel.checkIn, item: {
    time: "15:00", // Default standard check-in time
    activity: `Check-in: ${hotel.name}`, location: hotel.address,
    notes: `Conf: ${hotel.confirmationNumber || "N/A"}`, iconType: "hotel", sourceId: `hotel:${hotel.id}`,
  } }];
}

// Entries saved before "leg" existed are recognised by name. Anything that is not
// an arrival is the departure, including ones an older edit renamed "Flight: ...".
export const legOf = (item: ItineraryItem) => item.leg ?? (/^Arriv(al|ing):/.test(item.activity) ? "arrival" : "departure");

// Updates a booking's existing entries, moving them if their date changed. Entries
// the user deleted stay deleted. All days are saved together, so a failed write
// cannot lose or duplicate an entry.
export async function syncBookingEntries(tripId: number, entries: BookingEntry[]) {
  const prefix = `itinerary:${tripId}:date:`;
  const sourceId = entries[0].item.sourceId;
  const days = (await storage.getAll<ItineraryDay>(prefix)).filter(day => day.date);
  const itemsByDate = new Map(days.map(day => [day.date, [...(day.items || [])]]));
  const changed = new Set<string>();

  for (const day of days) {
    for (const item of day.items || []) {
      if (item.sourceId !== sourceId) continue;
      const entry = entries.length === 1 ? entries[0] : entries.find(({ item: next }) => next.leg === legOf(item));
      if (!entry) continue;
      const target = entry.date || day.date;
      itemsByDate.set(day.date, itemsByDate.get(day.date)!.filter(other => other.id !== item.id));
      itemsByDate.set(target, [...(itemsByDate.get(target) || []), { ...item, ...entry.item }]);
      changed.add(day.date).add(target);
    }
  }

  if (changed.size === 0) return;
  await storage.updateMany([...changed].map(date => ({
    key: `${prefix}${date}`,
    value: { date, items: itemsByDate.get(date)!.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99")) },
  })));
}
