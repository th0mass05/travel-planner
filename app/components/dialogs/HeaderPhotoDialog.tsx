import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, CircleNotchIcon, MagnifyingGlassIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { CENTRE, headerIdeas, headerPhoto, wideUrl, type HeaderIdea } from "../../helpers/tripHeader";
import { prepareTripImage } from "../../helpers/tripImages";
import type { PhotoSuggestion, StoredPlace, TripData, TripHeaderChange } from "../../types";
import PhotoCredit from "../shared/PhotoCredit";
import PhotoPositioner from "../shared/PhotoPositioner";
import { requestPlacePhotos } from "../shared/PhotoSuggestions";
import BusyLabel from "../shared/BusyLabel";

const PILL = "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-within:border-stone-900 hover:border-stone-900";
const PLAIN = `${PILL} border-stone-200 bg-white text-stone-600 hover:text-stone-900`;
const CHOSEN = `${PILL} border-stone-900 bg-stone-900 text-white`;
type Found = { photos: PhotoSuggestion[]; error: string };

type Props = {
  trip: TripData;
  places: StoredPlace[] | null; // null while they load
  onSave: (change: TripHeaderChange, downloadLocation?: string) => Promise<void>;
  onClose: () => void;
  findPhotos?: (body: Record<string, unknown>, signal?: AbortSignal) => Promise<{ photos: PhotoSuggestion[] }>;
};

export default function HeaderPhotoDialog({ trip, places, onSave, onClose, findPhotos = requestPlacePhotos }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<ReturnType<typeof headerPhoto> & { picked?: PhotoSuggestion }>(() => headerPhoto(trip));
  const [chosen, setChosen] = useState<HeaderIdea | null>(null); // null: a mix of everything
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<Record<string, Found>>({}); // Kept by search, so going back to one is instant
  const [broken, setBroken] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const ideas = headerIdeas(trip, places ?? []);
  const searches = chosen ? [chosen] : places ? ideas.first : [];
  const wanted = JSON.stringify(searches);
  const loading = (!places && !chosen) || searches.some(({ query }) => !found[query]);
  const asked = useRef(new Set<string>());

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    for (const { query, namedOnly } of JSON.parse(wanted) as HeaderIdea[]) {
      if (asked.current.has(query)) continue; // Each search is only sent once
      asked.current.add(query);
      findPhotos({ tripId: trip.id, query, namedOnly })
        .then(({ photos }): Found => ({ photos, error: "" }), (issue): Found => ({ photos: [], error: issue instanceof Error ? issue.message : "Could not load photo suggestions." }))
        .then(result => setFound(previous => ({ ...previous, [query]: result })));
    }
  }, [wanted, trip.id, findPhotos]);

  // Take turns between searches, so the first few photos are not all of one place
  const groups = searches.map(({ query }) => found[query]?.photos ?? []);
  const mixed = Array.from({ length: Math.max(0, ...groups.map(group => group.length)) }, (_, i) => groups.flatMap(group => group[i] ?? [])).flat();
  const photos = mixed.filter((photo, i) => !broken.includes(photo.id) && mixed.findIndex(other => other.id === photo.id) === i).slice(0, 12);
  const failure = searches.map(({ query }) => found[query]?.error).find(Boolean);

  const search = () => {
    const query = typed.trim();
    if (!query) return;
    if (found[query]?.error) asked.current.delete(query); // Searching again retries one that failed
    setChosen({ label: query, query, namedOnly: false });
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      const url = await prepareTripImage(file);
      setDraft({ url, position: CENTRE, credit: null });
    } catch { setError("That image could not be opened. Please try a different one."); }
  };
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave({ headerImageUrl: draft.url === trip.imageUrl ? "" : draft.url, headerPosition: draft.position, headerCredit: draft.credit }, draft.picked?.downloadLocation);
      onClose();
    } catch (issue) {
      console.error("Could not save the header photo", issue);
      setError("The header photo could not be saved. Please check your connection and try again.");
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="header-photo-title"
      onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}
      className="mx-auto mb-0 mt-auto h-[92dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-2xl bg-white text-stone-900 shadow-2xl animate-in slide-in-from-bottom-4 duration-200 backdrop:bg-stone-900/40 backdrop:backdrop-blur-sm sm:m-auto sm:h-[min(50rem,92dvh)] sm:max-w-2xl sm:rounded-2xl"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 p-5 pb-4 sm:p-6 sm:pb-4">
          <div>
            <h3 id="header-photo-title" className="font-serif text-2xl">Header photo</h3>
            <p className="mt-1 text-sm text-stone-500">This only changes the top of this trip. The photo on All Journeys stays the same.</p>
          </div>
          <button type="button" aria-label="Close" disabled={saving} onClick={onClose} className="rounded-full p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"><XIcon size={18} weight="bold" /></button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-5 pt-1 sm:px-6">
          <div>
            {draft.url ? (
              <PhotoPositioner url={draft.url} position={draft.position} onChange={position => setDraft(previous => ({ ...previous, position }))} label="Header photo" className="aspect-[3/1] sm:aspect-[4/1]" sharpWidth={1400}>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-4 pb-3 pt-8 font-serif text-2xl text-white">{trip.destination}</div>
              </PhotoPositioner>
            ) : <div className="flex aspect-[4/1] items-center justify-center rounded-xl border border-dashed border-stone-300 text-sm text-stone-500">Choose a photo below</div>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className={PLAIN}>
                <UploadSimpleIcon size={14} /> Upload your own
                <input type="file" accept="image/*" className="sr-only" onChange={event => { const file = event.target.files?.[0]; event.target.value = ""; upload(file); }} />
              </label>
              {trip.imageUrl && draft.url !== trip.imageUrl && <button type="button" className={PLAIN} onClick={() => setDraft({ url: trip.imageUrl, position: CENTRE, credit: null })}>Use the trip&apos;s main photo</button>}
              <PhotoCredit credit={draft.credit} className="ml-auto text-stone-500" />
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">Suggested for this trip</span>
              {loading && <CircleNotchIcon size={16} className="animate-spin text-stone-400" />}
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              <button type="button" aria-pressed={!chosen} className={chosen ? PLAIN : CHOSEN} onClick={() => setChosen(null)}>Mix</button>
              {ideas.all.map(idea => (
                <button key={idea.label} type="button" data-idea={idea.label} aria-pressed={chosen?.label === idea.label} className={chosen?.label === idea.label ? CHOSEN : PLAIN} onClick={() => setChosen(idea)}>
                  <span className="max-w-40 truncate">{idea.label}</span>
                </button>
              ))}
            </div>
            <div className="relative mb-3">
              <MagnifyingGlassIcon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text" value={typed} maxLength={100} aria-label="Search for a header photo" placeholder="Or search, e.g. snowy mountains"
                onChange={event => setTyped(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); search(); } }}
                className="w-full rounded-lg border border-stone-300 bg-white py-2 pl-9 pr-20 text-sm outline-none focus:border-stone-900"
              />
              <button type="button" onClick={search} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md px-3 py-1 text-xs font-bold text-stone-600 hover:bg-stone-100">Search</button>
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {photos.map(photo => {
                  const selected = draft.picked?.id === photo.id;
                  return (
                    <button
                      key={photo.id} type="button" data-suggestion={photo.id} aria-pressed={selected} aria-label={`Use photo: ${photo.alt || photo.credit.name}`}
                      onClick={() => setDraft({ url: wideUrl(photo.url), position: CENTRE, credit: photo.credit, picked: photo })}
                      className={`relative h-24 overflow-hidden rounded-lg border-2 transition-colors ${selected ? "border-stone-900" : "border-transparent hover:border-stone-400"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.thumb} alt="" onError={() => setBroken(previous => [...previous, photo.id])} className="h-full w-full object-cover" />
                      <span className="absolute inset-x-0 bottom-0 truncate bg-black/50 px-1.5 py-0.5 text-left text-[10px] text-white">{photo.credit.name}</span>
                      {selected && <CheckCircleIcon weight="fill" size={20} className="absolute right-1 top-1 text-white drop-shadow" />}
                    </button>
                  );
                })}
              </div>
            ) : <p role="status" className="py-6 text-center text-sm text-stone-500">{loading ? "Finding photos..." : failure || "No matching photos found. Try different words, or upload your own."}</p>}
          </div>
        </div>

        <div className="border-t border-stone-200 p-4 sm:px-6">
          {error && <p role="alert" className="mb-3 rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-600">{error}</p>}
          <div className="flex gap-3">
            <button type="button" disabled={saving || !draft.url} onClick={save} className="flex-1 rounded-lg bg-stone-900 px-6 py-3 font-bold text-white shadow-lg transition-colors hover:bg-stone-800 disabled:opacity-50"><BusyLabel busy={saving} busyText="Saving…">Save header</BusyLabel></button>
            <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-stone-200 px-6 py-3 font-bold text-stone-600 transition-colors hover:bg-stone-50">Cancel</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
