import { CaretLeftIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { tripYear } from "../../helpers/tripDates";
import { cssPosition, headerPhoto } from "../../helpers/tripHeader";
import type { TripData } from "../../types";
import NotificationToggle from "./NotificationToggle";
import PhotoCredit from "./PhotoCredit";

export default function TripHeader({ trip, onBack, onEdit }: { trip: TripData; onBack: () => void; onEdit: () => void }) {
  const photo = headerPhoto(trip);
  return (
    <div data-trip-header className="group relative h-[40vh] min-h-[300px] w-full md:h-[50vh]">
      <button
        onClick={onBack}
        className="absolute top-6 left-6 z-20 px-4 py-2 bg-white/90 backdrop-blur-md rounded-full shadow-sm hover:bg-white transition-all text-sm font-bold text-stone-800 flex items-center gap-2"
      >
        <CaretLeftIcon size={16} /> All Journeys
      </button>

      {photo.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt={trip.destination} className="w-full h-full object-cover brightness-[0.85]" style={{ objectPosition: cssPosition(photo.position) }} />
      ) : (
        <div className={`w-full h-full bg-gradient-to-br ${trip.bgGradient}`} />
      )}

      <div className="absolute bottom-0 left-0 w-full bg-gradient-to-t from-black/60 via-black/30 to-transparent pt-20 pb-8 px-8">
        <div className="max-w-7xl mx-auto flex items-end justify-between gap-4">
          <div className="min-w-0 text-white">
            <div className="flex items-center gap-3 mb-2 opacity-90">
              <span className="uppercase tracking-widest text-xs font-bold">{trip.country}</span>
              <span>•</span>
              <span className="font-serif italic">{tripYear(trip)}</span>
            </div>
            <h1 className="text-5xl md:text-7xl font-serif mb-2 tracking-tight">{trip.destination}</h1>
            <p className="text-white/80 text-lg font-light max-w-xl">{trip.tagline}</p>
          </div>

          <div className="mb-2 flex shrink-0 flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <button type="button" onClick={onEdit} title="Change header photo" aria-label="Change header photo" className="rounded-full bg-stone-100 p-2 text-stone-600 transition-colors hover:bg-white hover:text-stone-900">
                <PencilSimpleIcon size={20} />
              </button>
              <NotificationToggle tripId={trip.id} />
            </div>
            <PhotoCredit credit={photo.credit} className="max-w-32 text-right text-white/80 sm:max-w-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
