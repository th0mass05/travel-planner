import { useState } from "react";
import { 
  PlaceType, ConfirmToItineraryDialogProps 
} from "../../types"; 
import { getAvailableLocations } from "../../helpers/helpers";

export default function ConfirmToItineraryDialog({
  onClose,
  onConfirm,
  title,
  defaultDate
}: ConfirmToItineraryDialogProps) {

  const [date, setDate] = useState<string>(defaultDate || "");
  const [time, setTime] = useState<string>("");


  return (
    <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-serif text-stone-900 mb-6">Confirm "{title}"</h3>

        <div className="space-y-5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Date</label>
            <input
              type="date"
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none cursor-pointer"
              value={date}
              onChange={(e)=>setDate(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Time</label>
            <input
              type="time"
              className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none cursor-pointer"
              value={time}
              onChange={(e)=>setTime(e.target.value)}
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              onClick={()=>onConfirm(date,time)}
              className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg"
            >
              Confirm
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