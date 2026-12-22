import { useState } from "react";
import { notify } from "../shared/Notices";
import { 
  PhotoSuggestion, PlaceType, PlaceFormData, PlaceDialogProps 
} from "../../types"; 
import { getAvailableLocations, compressImage } from "../../helpers/helpers";
import Autocomplete from "react-google-autocomplete";
import PhotoCredit from "../shared/PhotoCredit";
import PhotoSuggestions, { requestPlacePhotos } from "../shared/PhotoSuggestions";
export default function PlaceDialog({ 
  tripId,
  onClose, 
  onAdd, 
  initialData, 
  initialCategory = "visit", 
  initialLocationPath = [],
  allPlaces = [],
}: PlaceDialogProps) {
  const [formData, setFormData] = useState<PlaceFormData>(
    initialData || { 
      name: "",
      description: "",
      address: "",
      rating: "",
      imageUrl: "",
      link: "",
      visited: false,
      category: initialCategory,
      locationPath: initialLocationPath,
    }
  );

  // Local state just to hold the text the user is currently typing before hitting Enter
  const [locInput, setLocInput] = useState("");

  // Suggestions update when the user finishes a field, not on every key press
  const [photoSearch, setPhotoSearch] = useState({ name: formData.name, link: formData.link });
  const [showSuggestions, setShowSuggestions] = useState(!formData.imageUrl);
  const [chosenPhoto, setChosenPhoto] = useState<PhotoSuggestion | null>(null);

  const choosePhoto = (photo: PhotoSuggestion) => {
    setChosenPhoto(photo);
    setFormData(previous => ({ ...previous, imageUrl: photo.url, imageCredit: photo.credit }));
  };

  const removeImage = () => {
    setChosenPhoto(null);
    setShowSuggestions(true);
    setFormData(previous => ({ ...previous, imageUrl: "", imageCredit: null }));
  };

  const handleSave = () => {
    if (chosenPhoto?.downloadLocation) {
      requestPlacePhotos({ tripId, used: chosenPhoto.downloadLocation }).catch(err => console.error("Could not record photo use", err));
    }
    onAdd(formData);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressedBase64 = await compressImage(file);
        setChosenPhoto(null);
        setFormData(previous => ({ ...previous, imageUrl: compressedBase64, imageCredit: null }));
      } catch (err) {
        console.error("Image compression failed", err);
        notify("That image couldn't be loaded. Try a different photo.", "problem");
      }
    }
  };
  const currentDepth = (formData.locationPath || []).length;
  const suggestions = getAvailableLocations(allPlaces, currentDepth, formData.locationPath || [])
    // Automatically filter the suggestions as the user types
    .filter(loc => loc.toLowerCase().includes(locInput.toLowerCase()));
  return (
    <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-serif text-stone-900 mb-6">
          {initialData ? "Edit Place" : `Add ${formData.category === "eat" ? "Restaurant" : "Place"}`}
        </h3>
        <div className="space-y-5">
          
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Category</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value as PlaceType })}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none bg-white cursor-pointer"
            >
              <option value="eat">Food & Drink</option>
              <option value="landmark">Landmark</option>
              <option value="day-trip">Area / Day Trip</option>
              <option value="shopping">Shopping</option>
              <option value="experience">Experience</option>
              <option value="nature">Nature</option>
              <option value="entertainment">Entertainment</option>
              <option value="culture">Culture</option>
              <option value="nightlife">Nightlife</option>
              <option value="visit">Other Visit</option>
            </select>
          </div>

          {/* UPDATED: Interactive Breadcrumb / Tag Input */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
              Location Path (Optional)
            </label>
            
            {/* Faux Input Container */}
            <div className="flex flex-wrap items-center gap-2 w-full px-4 py-2.5 border border-stone-300 rounded-lg focus-within:border-stone-900 bg-white transition-colors">
              
              {(formData.locationPath || []).map((loc, index) => (
                <div key={index} className="flex items-center gap-1 bg-stone-100 text-stone-800 px-2 py-1 rounded-md text-sm border border-stone-200 shadow-sm">
                  <span className="font-medium">{loc}</span>
                  <button
                    type="button" // Prevent form submission
                    onClick={() => {
                      const newPath = (formData.locationPath || []).slice(0, index);
                      setFormData({ ...formData, locationPath: newPath });
                    }}
                    className="text-stone-400 hover:text-rose-500 ml-1 text-lg leading-none outline-none"
                    title="Remove this and sub-locations"
                  >
                    &times;
                  </button>
                </div>
              ))}

              <input
                type="text"
                value={locInput}
                onChange={(e) => setLocInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const val = locInput.trim();
                    if (val) {
                      setFormData({
                        ...formData,
                        locationPath: [...(formData.locationPath || []), val]
                      });
                      setLocInput(""); 
                    }
                  }
                }}
                className="flex-1 min-w-[140px] outline-none bg-transparent py-1 text-sm"
                placeholder={
                  (formData.locationPath || []).length === 0 
                    ? "e.g., Tokyo (Press Enter)" 
                    : "Add sub-location..."
                }
              />
            </div>

            {/* NEW UI: Clickable Suggestion Chips */}
            {suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="text-xs font-bold text-stone-400 uppercase tracking-widest">
                  Suggestions:
                </span>
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setFormData({
                        ...formData,
                        locationPath: [...(formData.locationPath || []), suggestion]
                      });
                      setLocInput(""); // Clear the input
                    }}
                    className="px-2.5 py-1 bg-stone-50 hover:bg-stone-100 text-stone-600 text-xs font-medium rounded border border-stone-200 transition-colors"
                  >
                    + {suggestion}
                  </button>
                ))}
              </div>
            )}
            
            <p className="text-xs text-stone-500 mt-2">
              Type a location and press <strong>Enter</strong> or click a suggestion above.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              onBlur={() => setPhotoSearch(previous => ({ ...previous, name: formData.name }))}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              placeholder={formData.category === "eat" ? "e.g., Sushi Saito" : "e.g., Tokyo Tower"}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Description</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              rows={2}
              placeholder="Brief description"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Address</label>
            <Autocomplete
              apiKey={process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}
              defaultValue={formData.address}
              onPlaceSelected={(place) => {
                if (place) {
                  setPhotoSearch(previous => ({ ...previous, name: formData.name || place.name || "" }));
                  setFormData({ 
                    ...formData, 
                    address: place.formatted_address || place.name || "",
                    name: formData.name || place.name || "", 
                    googleMapsUrl: place.url || "",
                    lat: place.geometry?.location?.lat(),
                    lng: place.geometry?.location?.lng()
                  });
                }
              }}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              placeholder="Start typing a place or address..."
              options={{ types: [], fields: ["name", "formatted_address", "url", "geometry"] }}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Website Link (optional)</label>
            <input
              type="url"
              value={formData.link}
              onChange={(e) => setFormData({ ...formData, link: e.target.value })}
              onBlur={() => setPhotoSearch(previous => ({ ...previous, link: formData.link }))}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none"
              placeholder="https://..."
            />
          </div>
          
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Image (optional)</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-stone-100 file:text-stone-700 hover:file:bg-stone-200"
            />
            {formData.imageUrl && (
              <div className="mt-2">
                <img
                  src={formData.imageUrl}
                  alt="Preview"
                  className="w-32 h-32 object-cover rounded-lg border border-stone-200"
                />
                <PhotoCredit credit={formData.imageCredit} className="mt-1 block text-stone-500" />
                <div className="mt-1 flex gap-3 text-xs font-bold text-stone-500">
                  <button type="button" onClick={removeImage} className="hover:text-rose-600">Remove</button>
                  {!showSuggestions && <button type="button" onClick={() => setShowSuggestions(true)} className="hover:text-stone-900">Suggest photos</button>}
                </div>
              </div>
            )}
            {showSuggestions && (
              <PhotoSuggestions
                tripId={tripId}
                name={photoSearch.name}
                link={photoSearch.link}
                category={formData.category}
                selectedUrl={formData.imageUrl}
                onSelect={choosePhoto}
              />
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={handleSave}
              className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg"
            >
              {initialData ? "Save Changes" : `Add ${formData.category === "eat" ? "Restaurant" : "Place"}`}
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