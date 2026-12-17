import type { TripStatus } from "../types";

// Trip dates are plain "YYYY-MM-DD" strings with no timezone. new Date() reads them
// as UTC, so they are also stepped and formatted in UTC to avoid shifting by a day.
const DAY = 24 * 60 * 60 * 1000;
const isDay = (value?: string): value is string => !!value && !Number.isNaN(new Date(value).getTime());

// Today's date where the user is
export function localToday(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, "0")).join("-");
}

// Worked out from the dates each time, because a saved status goes stale as time passes
export function tripStatus(trip: { startDate?: string; endDate?: string; status?: TripStatus }, now = new Date()): TripStatus {
  if (!isDay(trip.startDate) || !isDay(trip.endDate)) return trip.status || "upcoming";
  const today = localToday(now);
  if (today < trip.startDate) return "upcoming";
  return today > trip.endDate ? "completed" : "ongoing";
}

export function tripYear(trip: { startDate?: string; year: number }): number {
  return isDay(trip.startDate) ? new Date(trip.startDate).getUTCFullYear() : trip.year;
}

export function formatDay(date: string | undefined, options: Intl.DateTimeFormatOptions): string {
  return isDay(date) ? new Date(date).toLocaleDateString(undefined, { ...options, timeZone: "UTC" }) : "";
}

// Every date from start to end, inclusive
export function getDatesInRange(startDate: string, endDate: string): string[] {
  if (!isDay(startDate) || !isDay(endDate)) return [];
  const dates: string[] = [];
  const end = new Date(endDate).getTime();
  for (let day = new Date(startDate).getTime(); day <= end; day += DAY) dates.push(new Date(day).toISOString().slice(0, 10));
  return dates;
}
