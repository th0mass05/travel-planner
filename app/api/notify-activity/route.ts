import { NextResponse } from "next/server";
import { ApiError, authorizeTrip, bearerToken, createRateLimiter } from "../../helpers/tripAuth";

export const runtime = "nodejs";

const MAX_BODY = 10_000;
const EMAILS_PER_HOUR = 30;
const MAX_RECIPIENTS = 20;
const takeRate = createRateLimiter(60 * 60_000, "You've sent a lot of notifications this hour. Please try again later.");

const str = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

// Reads one travelData document with the caller's own token, so their security rules apply.
async function readDoc(token: string, key: string) {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project || "")}/databases/(default)/documents/travelData/${encodeURIComponent(key)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError("Could not load trip details.", 503);
  return (await res.json()).fields ?? null;
}

async function readInput(req: Request) {
  if (Number(req.headers.get("content-length")) > MAX_BODY) throw new ApiError("Request is too large.", 413);
  const text = await req.text();
  if (text.length > MAX_BODY) throw new ApiError("Request is too large.", 413);
  let body;
  try { body = JSON.parse(text); } catch { throw new ApiError("Invalid request", 400); }
  const { tripId, date, activity } = body ?? {};
  const a = activity ?? {};
  if (!Number.isSafeInteger(tripId) || tripId <= 0
    || !str(date, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !str(a.activity, 200) || !a.activity.trim()
    || !str(a.location ?? "", 200)
    || !str(a.time ?? "", 5) || !/^(\d{2}:\d{2})?$/.test(a.time ?? "")
    || !str(a.notes ?? "", 1000)) {
    throw new ApiError("Invalid request", 400);
  }
  return {
    tripId: tripId as number,
    date: date as string,
    activity: { name: a.activity as string, location: (a.location ?? "") as string, time: (a.time ?? "") as string, notes: (a.notes ?? "") as string },
  };
}

function calendarLink(name: string, location: string, notes: string, date: string, time: string) {
  const day = date.replace(/-/g, "");
  const start = time ? time.replace(":", "") + "00" : "090000";
  const endHour = Math.min(parseInt(start.slice(0, 2), 10) + 1, 23);
  const end = `${String(endHour).padStart(2, "0")}${start.slice(2)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE", text: name, dates: `${day}T${start}/${day}T${end}`,
    details: `${notes}\n\nAdded via Travel Journal`, location,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export async function POST(req: Request) {
  try {
    const token = bearerToken(req);
    const { tripId, date, activity } = await readInput(req);

    // Only signed-in trip members can send, and only so many per hour
    const senderUid = await authorizeTrip(token, tripId, uid => takeRate(uid, EMAILS_PER_HOUR));

    // Recipients come from the database, never from the request
    const trip = await readDoc(token, `trip:${tripId}`);
    const members = new Set<string>([
      trip?.ownerId?.stringValue,
      ...(trip?.members?.arrayValue?.values ?? []).map((m: { stringValue?: string }) => m.stringValue),
    ].filter(Boolean));

    const settings = await readDoc(token, `settings:${tripId}:notifications`);
    const recipients = Object.entries(settings ?? {})
      .filter(([uid]) => members.has(uid) && uid !== senderUid)
      .map(([, entry]) => (entry as { mapValue?: { fields?: Record<string, { booleanValue?: boolean; stringValue?: string }> } }).mapValue?.fields)
      .filter(fields => fields?.enabled?.booleanValue === true)
      .map(fields => fields?.email?.stringValue ?? "")
      .filter(email => /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email))
      .slice(0, MAX_RECIPIENTS);

    if (recipients.length === 0) return NextResponse.json({ sent: 0 });

    const { EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY } = process.env;
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY || !EMAILJS_PRIVATE_KEY) {
      throw new ApiError("Email notifications are not configured.", 503);
    }

    const where = activity.location ? ` in ${activity.location}` : "";
    const when = activity.time ? `${date} at ${activity.time}` : date;
    const message = [
      "Hey! A new activity has been added to the trip.",
      "",
      `What: ${activity.name}`,
      `When: ${when}`,
      `Where: ${activity.location || "-"}`,
      "",
      "Add to Google Calendar:",
      calendarLink(activity.name, activity.location, activity.notes, date, activity.time),
    ].join("\n");

    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        accessToken: EMAILJS_PRIVATE_KEY,
        template_params: { subject: `New Activity: ${activity.name}${where}`, message, to_email: recipients.join(",") },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("EmailJS error", res.status, await res.text());
      throw new ApiError("Could not send the notification.", 502);
    }

    return NextResponse.json({ sent: recipients.length });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, {
        status: error.status,
        headers: error.status === 429 ? { "Retry-After": "3600" } : undefined,
      });
    }
    console.error("notify-activity error", error);
    return NextResponse.json({ error: "Could not send the notification." }, { status: 500 });
  }
}
