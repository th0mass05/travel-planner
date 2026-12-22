// How each leg of a day's route is drawn on the day map.

export type RouteStop = { lat: number; lng: number; sourceId?: string; leg?: "departure" | "arrival" };
export type LegKind = "flight" | "transport" | "road";

/**
 * A leg is only drawn as a flight arc or a straight transport line when it runs from the departure to the
 * arrival of the same booking confirmed in Admin (flights and transport add both ends to the itinerary).
 * Every other leg follows the roads.
 */
export function legKind(from: RouteStop, to: RouteStop): LegKind {
  const booking = from.sourceId;
  if (!booking || booking !== to.sourceId || from.leg !== "departure" || to.leg !== "arrival") return "road";
  if (booking.startsWith("flight:")) return "flight";
  if (booking.startsWith("transport:")) return "transport";
  return "road";
}

/** The line for a booked journey: a gentle arc for a flight, straight for a train, bus or ferry. As [lng, lat] pairs. */
export function journeyLine(from: RouteStop, to: RouteStop, kind: "flight" | "transport", steps = 60): number[][] {
  const line: number[][] = [];
  const arcHeight = kind === "flight" ? Math.abs(to.lng - from.lng) * 0.2 : 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    line.push([from.lng + (to.lng - from.lng) * t, from.lat + (to.lat - from.lat) * t + Math.sin(Math.PI * t) * arcHeight]);
  }
  return line;
}

/** The first `count` points of a route made of separate pieces, keeping the gaps between pieces. */
export function drawnSoFar(pieces: number[][][], count: number): number[][][] {
  const shown: number[][][] = [];
  let left = Math.floor(count);
  for (const piece of pieces) {
    if (left <= 0) break;
    const part = piece.slice(0, left);
    if (part.length >= 2) shown.push(part);
    left -= piece.length;
  }
  return shown;
}
