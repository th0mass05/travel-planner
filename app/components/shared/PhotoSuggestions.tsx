import { useEffect, useState } from "react";
import { CheckCircleIcon, CircleNotchIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { auth } from "../../../firebase";
import type { PhotoSuggestion, PlaceType } from "../../types";
import { revealOnLoad } from "../../helpers/revealOnLoad";

// A photo of a different restaurant or shop is misleading, so for these only
// photos that mention the place by name are suggested.
const NAMED_ONLY: PlaceType[] = ["eat", "nightlife", "shopping"];
const FIRST_SHOWN = 4;

export async function requestPlacePhotos(body: Record<string, unknown>, signal?: AbortSignal) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Please sign in to see photo suggestions.");
  const res = await fetch("/api/place-photos", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "Could not load photo suggestions.");
  return data;
}

type Props = {
  tripId: number;
  name: string;
  link: string;
  category: PlaceType;
  selectedUrl: string;
  onSelect: (photo: PhotoSuggestion) => void;
};

export default function PhotoSuggestions({ tripId, name, link, category, selectedUrl, onSelect }: Props) {
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState(""); // The user's own search words, used instead of the name
  const [result, setResult] = useState<{ request: string; photos: PhotoSuggestion[]; error: string }>({ request: "", photos: [], error: "" });
  const [broken, setBroken] = useState<string[]>([]);
  const [expanded, setExpanded] = useState("");

  const query = (search || name).trim().slice(0, 100);
  const request = query || link.trim()
    ? JSON.stringify({ tripId, query, link: link.trim(), namedOnly: !search && NAMED_ONLY.includes(category) })
    : "";
  const loading = request !== "" && result.request !== request;

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    requestPlacePhotos(JSON.parse(request), controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ request, photos: data.photos, error: "" }); })
      .catch(issue => {
        if (!controller.signal.aborted) setResult({ request, photos: [], error: issue instanceof Error ? issue.message : "Could not load photo suggestions." });
      });
    return () => controller.abort();
  }, [request]);

  const photos = request && !loading ? result.photos.filter(photo => !broken.includes(photo.url)) : [];
  const shown = expanded === request ? photos : photos.slice(0, FIRST_SHOWN);
  const emptyMessage = !request ? "Enter a name to see photo suggestions."
    : result.error || "No matching photos found. Try different words, or upload your own.";

  return (
    <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">Suggested photos</span>
        {loading && <CircleNotchIcon size={16} className="animate-spin text-stone-400" />}
      </div>

      {shown.length > 0 && (
        // Appears with a short fade when suggestions first arrive; new searches just swap the photos
        <div className="results-in grid grid-cols-2 gap-2">
          {shown.map(photo => {
            const selected = photo.url === selectedUrl;
            return (
              <button
                key={photo.id}
                type="button"
                aria-pressed={selected}
                aria-label={`Use photo: ${photo.alt || photo.credit.name}`}
                onClick={() => onSelect(photo)}
                className={`relative h-24 overflow-hidden rounded-lg border-2 transition-colors ${selected ? "border-stone-900" : "border-transparent hover:border-stone-400"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img ref={revealOnLoad} src={photo.thumb} alt={photo.alt} onError={() => setBroken(previous => [...previous, photo.url])} className="reveal-img h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1.5 py-0.5 text-left text-[10px] text-white">{photo.credit.name}</span>
                {selected && <CheckCircleIcon weight="fill" size={20} className="absolute right-1 top-1 text-white drop-shadow" />}
              </button>
            );
          })}
        </div>
      )}

      {photos.length > shown.length && (
        <button type="button" onClick={() => setExpanded(request)} className="mt-2 text-xs font-bold text-stone-500 hover:text-stone-900">
          Show {photos.length - shown.length} more
        </button>
      )}

      {!loading && photos.length === 0 && <p role="status" className="text-xs text-stone-500">{emptyMessage}</p>}

      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={typed}
          maxLength={100}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setSearch(typed.trim()); } }}
          aria-label="Search for a different photo"
          placeholder="Search other words, e.g. canal at night"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-stone-900"
        />
        <button type="button" onClick={() => setSearch(typed.trim())} aria-label="Search photos" className="rounded-lg border border-stone-300 bg-white px-2.5 text-stone-600 hover:border-stone-900">
          <MagnifyingGlassIcon size={16} />
        </button>
      </div>
    </div>
  );
}
