import { useState } from "react";
import { CameraIcon } from "@phosphor-icons/react";
import { tripStatus, tripYear } from "../../helpers/tripDates";
import { CENTRE } from "../../helpers/tripHeader";
import { prepareTripImage } from "../../helpers/tripImages";
import PhotoPositioner from "../shared/PhotoPositioner";
import { TripFormData, TripDialogProps } from "../../types";

export default function TripDialog({ initialData, onClose, onSubmit }: TripDialogProps) {
  const [formData, setFormData] = useState<TripFormData>(
    initialData
      ? {
          destination: initialData.destination,
          country: initialData.country,
          startDate: initialData.startDate,
          endDate: initialData.endDate,
          year: initialData.year, // Keep as number
          tagline: initialData.tagline,
          imageUrl: initialData.imageUrl || "",
          imagePosition: initialData.imagePosition || CENTRE,
          headerImageUrl: initialData.headerImageUrl || "",
          headerPosition: initialData.headerPosition || CENTRE,
          headerCredit: initialData.headerCredit || null,
          bgGradient: initialData.bgGradient || "from-stone-200 to-stone-300",
          status: initialData.status || "upcoming",
        }
      : {
          destination: "",
          country: "",
          startDate: "",
          endDate: "",
          year: new Date().getFullYear(), 
          tagline: "",
          imageUrl: "",
          imagePosition: CENTRE,
          headerImageUrl: "",
          headerPosition: CENTRE,
          headerCredit: null,
          bgGradient: "from-rose-100 to-teal-100",
          status: "upcoming",
        }
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const choosePhoto = async (event: React.ChangeEvent<HTMLInputElement>, use: "main" | "header") => {
    const file = event.target.files?.[0];
    event.target.value = ""; // So the same file can be chosen again
    if (!file) return;
    setError("");
    try {
      const url = await prepareTripImage(file);
      setFormData(previous => use === "header"
        ? { ...previous, headerImageUrl: url, headerPosition: CENTRE, headerCredit: null }
        : { ...previous, imageUrl: url, imagePosition: CENTRE, ...(previous.headerImageUrl ? {} : { headerPosition: CENTRE }) });
    } catch (issue) {
      console.error(issue);
      setError("That image could not be opened. Please try a different one.");
    }
  };

  const handleSubmit = async () => {
    setError(""); 

    if (!formData.destination || !formData.startDate || !formData.endDate) {
      setError("Please fill in the destination, start date, and end date."); 
      return;
    }
    if (formData.endDate < formData.startDate) {
      setError("The end date can't be before the start date.");
      return;
    }
    
    setLoading(true);
    try {
      await onSubmit({ ...formData, year: tripYear(formData), status: tripStatus(formData) });
    } catch (issue) {
      console.error("Could not save the trip", issue);
      setError("Your journey could not be saved. Please check your connection and try again.");
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-serif text-stone-900 mb-6">
          {initialData ? "Edit Journey" : "Start New Journey"}
        </h3>

        <div className="space-y-5">
          {/* Destination & Country */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Destination</label>
              <input
                autoFocus
                type="text"
                value={formData.destination}
                onChange={(e) => { setFormData({ ...formData, destination: e.target.value }); setError(""); }}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
                placeholder="e.g. Kyoto"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Country</label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
                placeholder="e.g. Japan"
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => { setFormData({ ...formData, startDate: e.target.value }); setError(""); }}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">End Date</label>
              <input
                type="date"
                value={formData.endDate}
                onChange={(e) => { setFormData({ ...formData, endDate: e.target.value }); setError(""); }}
                className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              />
            </div>
          </div>

          {/* Tagline */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Tagline / Caption</label>
            <textarea
              value={formData.tagline}
              onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              placeholder="e.g. Cherry blossoms and ancient temples..."
              rows={2}
            />
          </div>

          {/* Cover Image */}
          <div>
            <p className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Cover Image</p>
            {formData.imageUrl ? (
              <div className="space-y-4">
                <div>
                  <p className="mb-1.5 text-sm text-stone-500">Top of the trip page</p>
                  <PhotoPositioner
                    url={formData.headerImageUrl || formData.imageUrl} position={formData.headerPosition || CENTRE} label="Top of the trip page" className="aspect-[4/1]" sharpWidth={1400}
                    onChange={headerPosition => setFormData(previous => ({ ...previous, headerPosition }))}
                  />
                </div>
                <div className="flex gap-4">
                  <div className="w-40 shrink-0">
                    <p className="mb-1.5 text-sm text-stone-500">All Journeys card</p>
                    <PhotoPositioner
                      url={formData.imageUrl} position={formData.imagePosition || CENTRE} label="All Journeys card" className="aspect-[4/3]"
                      onChange={imagePosition => setFormData(previous => ({ ...previous, imagePosition }))}
                    />
                  </div>
                  <div className="flex flex-col items-start justify-center gap-2.5 pt-6 text-left text-xs font-bold text-stone-500">
                    <label className="cursor-pointer transition-colors focus-within:text-stone-900 hover:text-stone-900">
                      Change photo
                      <input type="file" accept="image/*" className="sr-only" onChange={event => choosePhoto(event, "main")} />
                    </label>
                    <label className="cursor-pointer transition-colors focus-within:text-stone-900 hover:text-stone-900">
                      {formData.headerImageUrl ? "Change header photo" : "Use a different photo for the header"}
                      <input type="file" accept="image/*" className="sr-only" onChange={event => choosePhoto(event, "header")} />
                    </label>
                    {formData.headerImageUrl && (
                      <button type="button" className="text-left transition-colors hover:text-stone-900" onClick={() => setFormData(previous => ({ ...previous, headerImageUrl: "", headerPosition: CENTRE, headerCredit: null }))}>
                        Use the same photo for both
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <label className="flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 text-stone-400 transition-all focus-within:border-stone-900 hover:border-stone-400">
                <CameraIcon size={24} className="mb-2" />
                <span className="text-xs font-bold">Upload Cover Photo</span>
                <input type="file" accept="image/*" className="sr-only" onChange={event => choosePhoto(event, "main")} />
              </label>
            )}
          </div>
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 text-sm font-medium rounded-lg animate-in fade-in slide-in-from-bottom-2">
              {error}
            </div>
          )}
          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg disabled:opacity-50"
            >
              {loading ? "Saving..." : initialData ? "Update Journey" : "Create Journey"}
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