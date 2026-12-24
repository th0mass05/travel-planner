import { useEffect, useState } from "react";
import { CaretLeftIcon } from "@phosphor-icons/react";
import { storage } from "../../../firebaseStore";
import { journalPhotos, journalStops, mergeJournal, tidyJournal, type AlbumPhoto } from "../../helpers/journal";
import { formatDay, getDatesInRange, localToday } from "../../helpers/tripDates";
import type { ItineraryDay, JournalDoc, JournalPatch, ScrapbookTabProps, StoredPlace, StoredTransport } from "../../types";
import ConfirmDialog from "../dialogs/ConfirmDialog";
import JournalPage from "../shared/JournalPage";
import useFirstLoad from "../../hooks/useFirstLoad";
import TabLoading from "../shared/TabLoading";

const ARROW = "rounded-full border border-stone-200 bg-white p-2.5 text-stone-600 transition-colors hover:border-stone-900 hover:text-stone-900 disabled:opacity-30 disabled:hover:border-stone-200";

export default function ScrapbookTab({ trip }: ScrapbookTabProps) {
  const { loaded, done: markLoaded } = useFirstLoad(["journal"]);
  const dates = getDatesInRange(trip.startDate, trip.endDate);
  const [date, setDate] = useState(() => {
    const today = localToday();
    return dates.includes(today) ? today : dates[0] || "";
  });
  const [days, setDays] = useState<ItineraryDay[] | null>(null);
  const [places, setPlaces] = useState<StoredPlace[]>([]);
  const [album, setAlbum] = useState<AlbumPhoto[]>([]);
  const [transports, setTransports] = useState<StoredTransport[]>([]);
  const [journals, setJournals] = useState<Record<string, JournalDoc>>({});
  const [confirmingTidy, setConfirmingTidy] = useState(false);
  const [saveError, setSaveError] = useState("");

  // Everything is live, so the page keeps up with the rest of the trip
  useEffect(() => {
    const unsubscribers = [
      storage.subscribeToList(`itinerary:${trip.id}:date:`, setDays),
      storage.subscribeToList(`place:${trip.id}:`, setPlaces),
      storage.subscribeToList(`photo:${trip.id}:`, setAlbum),
      storage.subscribeToList(`transport:${trip.id}:`, setTransports),
      storage.subscribeToList(`journal:${trip.id}:date:`, (docs: JournalDoc[]) => { setJournals(Object.fromEntries(docs.map(doc => [doc.date, doc]))); markLoaded("journal"); }),
    ];
    return () => unsubscribers.forEach(unsubscribe => unsubscribe());
  }, [trip.id, markLoaded]);

  const index = dates.indexOf(date);
  const items = days?.find(day => day.date === date)?.items || [];
  const doc = journals[date] || { date };
  const key = `journal:${trip.id}:date:${date}`;

  const save = async (write: Promise<void>) => {
    setSaveError("");
    try { await write; } catch (issue) {
      console.error("Could not save the journal", issue);
      setSaveError("Your last change could not be saved. Please check your connection and try again.");
    }
  };
  const onPatch = (patch: JournalPatch) => {
    setJournals(previous => ({ ...previous, [date]: mergeJournal(previous[date] || { date }, patch) }));
    save(storage.updateMany([{ key, value: { date, ...patch } }]));
  };
  const onTidy = () => {
    const tidied = tidyJournal(doc);
    setJournals(previous => ({ ...previous, [date]: tidied }));
    save(storage.set(key, tidied));
  };

  if (!loaded) return <TabLoading variant="page" />;

  return (
    <div className="loaded-in space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-serif text-stone-900">Travel Journal</h2>
          <p className="mt-3 font-light text-stone-500">Your days, drawn from your itinerary and photos. Everyone on the trip can edit it.</p>
        </div>
        {index >= 0 && (
          <div className="flex items-center gap-4">
            <button type="button" aria-label="Previous day" disabled={index === 0} onClick={() => setDate(dates[index - 1])} className={ARROW}><CaretLeftIcon size={18} /></button>
            <div className="min-w-36 text-center">
              <span className="block font-serif text-xl text-stone-900">Day {index + 1} of {dates.length}</span>
              <span className="text-sm text-stone-500">{formatDay(date, { weekday: "short", month: "long", day: "numeric" })}</span>
            </div>
            <button type="button" aria-label="Next day" disabled={index === dates.length - 1} onClick={() => setDate(dates[index + 1])} className={ARROW}><CaretLeftIcon size={18} mirrored /></button>
          </div>
        )}
      </div>

      {saveError && <p role="alert" className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-600">{saveError}</p>}

      {index < 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-200 bg-white py-20 text-center text-stone-500">Set your trip&apos;s start and end dates to create its journal.</p>
      ) : days === null ? (
        <p role="status" className="py-20 text-center text-stone-500">Opening your journal...</p>
      ) : (
        <JournalPage
          key={date}
          tripId={trip.id}
          stops={journalStops(items, transports)}
          photos={journalPhotos(items, places, album, date)}
          doc={doc}
          onPatch={onPatch}
          onTidy={() => setConfirmingTidy(true)}
        />
      )}

      {confirmingTidy && (
        <ConfirmDialog
          title="Tidy up this day?"
          message="Places and photos will go back to their automatic positions, for everyone on the trip. Text, stickers and images you added yourself will stay where they are."
          confirmLabel="Tidy up"
          onConfirm={onTidy}
          onClose={() => setConfirmingTidy(false)}
        />
      )}
    </div>
  );
}
