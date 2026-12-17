// Server-only helpers shared by the API routes.

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

// In-memory limiter: counts are per server instance, so this deters casual
// abuse but is not a hard cap across multiple Vercel instances.
export function createRateLimiter(windowMs: number, message: string) {
  const rates = new Map<string, { count: number; expires: number }>();
  return (key: string, limit: number) => {
    const now = Date.now();
    for (const [id, entry] of rates) if (entry.expires <= now) rates.delete(id);
    const entry = rates.get(key) || { count: 0, expires: now + windowMs };
    if (entry.count >= limit || (!rates.has(key) && rates.size >= 2000)) throw new ApiError(message, 429);
    entry.count++;
    rates.set(key, entry);
  };
}

export function bearerToken(request: Request): string {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || token.length > 8192) throw new ApiError("Please sign in to continue.", 401);
  return token;
}

// Verifies the caller and their trip membership, returning their user ID.
// checkUser runs once the user is known, before the trip is read; throw from it
// to apply rate limits or account restrictions.
export async function authorizeTrip(token: string, tripId: number, checkUser?: (uid: string) => void): Promise<string> {
  const firebaseKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!firebaseKey || !project) throw new ApiError("Sign-in verification is not configured yet.", 503);
  // Verify through Firebase instead of trusting decoded browser claims. No
  // service-account key is needed; the trip read uses the caller's security rules.
  const account = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseKey)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }),
    cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (account.status >= 500 || account.status === 429) throw new ApiError("Sign-in verification is temporarily unavailable. Please try again.", 503);
  if (!account.ok) throw new ApiError("Please sign in again to continue.", 401);
  const user = (await account.json()).users?.[0];
  if (!user?.localId || user.disabled) throw new ApiError("Please sign in again to continue.", 401);
  checkUser?.(user.localId);
  const trip = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents/travelData/${encodeURIComponent(`trip:${tripId}`)}`, {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (trip.status >= 500 || trip.status === 429) throw new ApiError("Could not check trip access. Please try again.", 503);
  if (!trip.ok) throw new ApiError("You must be a member of this trip to do that.", 403);
  const fields = (await trip.json()).fields;
  const isOwner = fields?.ownerId?.stringValue === user.localId;
  const isMember = fields?.members?.arrayValue?.values?.some((member: { stringValue?: string }) => member.stringValue === user.localId);
  if (!isOwner && !isMember) throw new ApiError("You must be a member of this trip to do that.", 403);
  return user.localId;
}
