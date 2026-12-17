import { useEffect, useMemo, useState } from "react";
import { useJsApiLoader } from "@react-google-maps/api";
import { mapLibraries } from "../../helpers/helpers";
import { joinBoxes, locateArea, sameStay, segmentForHotel, stayDates, usableSegments, type Area } from "../../helpers/hotelStay";
import { formatDay } from "../../helpers/tripDates";
import { HotelData, HotelDialogProps, TripSegment } from "../../types";
import PlaceInput from "../shared/PlaceInput";

const shortDay = (date: string) => formatDay(date, { day: "numeric", month: "short" });

export default function HotelDialog({ onClose, onAdd, initialData, defaultDate, trip, hotels = [] }: HotelDialogProps) {
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries: mapLibraries,
  });
  const [formData, setFormData] = useState<HotelData>(
    initialData || {
      name: "", address: "", 
      checkIn: defaultDate || "", 
      checkOut: defaultDate || "", 
      confirmationNumber: "", link: "", status: "potential",
      price: "", details: "", createdAt: new Date().toISOString(),
    }
  );
  const [error, setError] = useState("");
  const [chosenId, setChosenId] = useState(""); // The trip location this hotel is for
  const [datesSet, setDatesSet] = useState(!!initialData); // Dates someone entered are never replaced on their own
  const [areas, setAreas] = useState<Record<string, Area | null>>({}); // By what was looked up

  const segments = useMemo(() => usableSegments(trip?.segments), [trip?.segments]);
  const country = trip?.country?.trim() || "";
  const searchFor = (segment: TripSegment) => country && !segment.location.toLowerCase().includes(country.toLowerCase()) ? `${segment.location}, ${country}` : segment.location;
  const chosen = segments.find(segment => segment.id === chosenId);
  const stay = chosen && stayDates(chosen, segments);

  // Find the trip's locations on the map, to favour hotels near them
  const lookups = JSON.stringify(segments.length ? [...new Set(segments.map(searchFor))] : [country || trip?.destination].filter(Boolean));
  useEffect(() => {
    if (!isLoaded) return;
    let open = true;
    for (const query of JSON.parse(lookups) as string[]) {
      locateArea(query).then(area => { if (open) setAreas(previous => ({ ...previous, [query]: area })); });
    }
    return () => { open = false; };
  }, [isLoaded, lookups]);
  const nearby = chosen && areas[searchFor(chosen)] ? [areas[searchFor(chosen)]] : Object.values(areas);
  const nearKey = JSON.stringify(joinBoxes(nearby.flatMap(area => area ? [area.box] : [])) ?? null);
  const near = useMemo(() => JSON.parse(nearKey) ?? undefined, [nearKey]);

  const chooseSegment = (segment: TripSegment) => {
    setChosenId(segment.id);
    setFormData(previous => ({ ...previous, ...stayDates(segment, segments) }));
    setDatesSet(false);
  };
  const pickHotel = (place: google.maps.places.PlaceResult, from: "name" | "address") => {
    const name = place.name || "", address = place.formatted_address || name;
    const segment = segmentForHotel(
      { name, address, point: place.geometry?.location?.toJSON() }, segments,
      Object.fromEntries(segments.map(entry => [entry.id, areas[searchFor(entry)]])),
      hotels.filter(hotel => hotel.id !== initialData?.id),
    );
    // Keep a location chosen by hand if this hotel fits it too, as when a place is visited twice
    const match = segment && chosen?.location === segment.location ? chosen : segment;
    setChosenId(match?.id ?? "");
    setFormData(previous => ({
      ...previous,
      name: from === "name" ? name || previous.name : previous.name || name,
      address,
      googleMapsUrl: place.url || "",
      ...(match && !datesSet ? stayDates(match, segments) : {}),
    }));
  };

  const handleSave = () => {
    setError("");
    if (!formData.name || !formData.address || !formData.checkIn || !formData.checkOut) {
      setError("Please provide a hotel name, address, and check-in/check-out dates.");
      return;
    }
    if (formData.checkOut < formData.checkIn) {
      setError("The check-out date can't be before check-in.");
      return;
    }
    
    onAdd({ ...formData, checkOut: formData.checkOut || formData.checkIn });
  };
  return (
    <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-serif text-stone-900 mb-6">
          {initialData ? "Edit Accommodation" : "Add Accommodation"}
        </h3>
        
        <div className="space-y-5">
          {segments.length > 0 && (
            <div>
              <p className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Part of the trip</p>
              <div className="flex flex-wrap gap-2">
                {segments.map(segment => {
                  const dates = stayDates(segment, segments);
                  return (
                    <button
                      key={segment.id} type="button" data-segment={segment.id} aria-pressed={segment.id === chosenId} onClick={() => chooseSegment(segment)}
                      className={`max-w-full truncate rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${segment.id === chosenId ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-900 hover:text-stone-900"}`}
                    >
                      {segment.location} <span className="font-medium opacity-70">{shortDay(dates.checkIn)} – {shortDay(dates.checkOut)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="hotel-name" className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Hotel Name</label>
            <PlaceInput
              id="hotel-name" ready={isLoaded} type="lodging" near={near} value={formData.name}
              onType={name => setFormData(previous => ({ ...previous, name }))} onPick={place => pickHotel(place, "name")}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none transition-all"
              placeholder="Start typing, e.g. Grand Hyatt Tokyo"
            />
          </div>

          <div>
            <label htmlFor="hotel-address" className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Address</label>
            <PlaceInput
              id="hotel-address" ready={isLoaded} near={near} value={formData.address}
              onType={address => setFormData(previous => ({ ...previous, address, googleMapsUrl: "" }))} onPick={place => pickHotel(place, "address")}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none transition-all"
              placeholder="Filled in when you pick a hotel, or type it"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Check-in</label>
              <input
                type="date"
                value={formData.checkIn}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setDatesSet(true);
                  setFormData({
                    ...formData,
                    checkIn: newDate,
                    // Check-out follows if it is empty or would now be too early
                    checkOut: formData.checkOut > newDate ? formData.checkOut : newDate
                  });
                }}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Check-out</label>
              <input
                type="date"
                value={formData.checkOut}
                onChange={(e) => { setDatesSet(true); setFormData({ ...formData, checkOut: e.target.value }); }}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              />
            </div>
          </div>

          {chosen && stay && (
            <p role="status" className="!mt-2 text-xs text-stone-500">
              {sameStay(formData, stay) ? `These are your ${chosen.location} dates. You can change them.` : <>
                Your {chosen.location} dates are {shortDay(stay.checkIn)} – {shortDay(stay.checkOut)}.{" "}
                <button type="button" onClick={() => chooseSegment(chosen)} className="font-bold text-stone-900 underline underline-offset-2 hover:no-underline">Use these</button>
              </>}
            </p>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
               <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Conf. Number</label>
               <input
                 type="text"
                 value={formData.confirmationNumber}
                 onChange={(e) => setFormData({ ...formData, confirmationNumber: e.target.value })}
                 className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
                 placeholder="#12345"
               />
            </div>
            <div>
               <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Total Cost</label>
               <input
                 type="text"
                 value={formData.price}
                 onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                 className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
                 placeholder="e.g. £450"
               />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Details</label>
            <textarea
              value={formData.details}
              onChange={(e) => setFormData({ ...formData, details: e.target.value })}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              rows={2}
              placeholder="Room type, breakfast included..."
            />
          </div>

          <div>
             <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Booking Link</label>
             <input
               type="url"
               value={formData.link}
               onChange={(e) => setFormData({ ...formData, link: e.target.value })}
               className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
               placeholder="https://..."
             />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Status</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as HotelData["status"] })}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none bg-white cursor-pointer"
            >
              <option value="potential">Potential Option</option>
              <option value="confirmed">Confirmed</option>
            </select>
          </div>
          {error && (
            <div className="text-rose-600 text-sm font-medium bg-rose-50 p-3 rounded-lg border border-rose-100 animate-in fade-in slide-in-from-bottom-2">
              {error}
            </div>
          )}      
          <div className="flex gap-3 pt-4">
            <button
              onClick={handleSave}
              className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg"
            >
              {initialData ? "Save Changes" : "Add Hotel"}
            </button>
            <button
              onClick={onClose}
              className="px-6 py-3 border border-stone-200 text-stone-600 font-bold rounded-lg hover:bg-stone-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}