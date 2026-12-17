import { useState } from "react";
import { TripData, TripSegment } from "../../types"; 

export default function LocationManagerDialog({
  trip,
  onClose,
  onSave,
}: {
  trip: TripData;
  onClose: () => void;
  onSave: (segments: TripSegment[]) => void;
}) {
  const [segments, setSegments] = useState<TripSegment[]>(trip.segments || []);
  const [newLoc, setNewLoc] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [color, setColor] = useState("bg-blue-100 text-blue-800 border-blue-200");

  const colors = [
    { label: "Blue", val: "bg-blue-100 text-blue-800 border-blue-200" },
    { label: "Rose", val: "bg-rose-100 text-rose-800 border-rose-200" },
    { label: "Green", val: "bg-green-100 text-green-800 border-green-200" },
    { label: "Amber", val: "bg-amber-100 text-amber-800 border-amber-200" },
    { label: "Purple", val: "bg-purple-100 text-purple-800 border-purple-200" },
  ];

  const add = () => {
    if (!newLoc || !start || !end) return;
    setSegments([
      ...segments,
      { id: Date.now().toString(), location: newLoc, startDate: start, endDate: end, color },
    ]);
    setNewLoc("");
    setStart("");
    setEnd("");
  };

  const remove = (id: string) => {
    setSegments(segments.filter((s) => s.id !== id));
  };

  return (
    <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
        <h3 className="text-2xl font-serif text-stone-900 mb-6">Manage Trip Locations</h3>
        
        {/* Existing Segments */}
        <div className="space-y-2 mb-6">
          {segments.map((s) => (
            <div key={s.id} className={`flex justify-between items-center p-3 rounded-lg border ${s.color}`}>
              <div>
                <span className="font-bold">{s.location}</span>
                <span className="text-sm ml-2 opacity-80">{s.startDate} → {s.endDate}</span>
              </div>
              <button onClick={() => remove(s.id)} className="text-sm font-bold hover:underline">
                Remove
              </button>
            </div>
          ))}
          {segments.length === 0 && <p className="text-sm text-stone-500 italic">No locations defined yet.</p>}
        </div>

        {/* Add New */}
        <div className="bg-stone-50 border border-stone-200 p-4 rounded-lg space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">Add New Segment</h4>
          <input
            className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white focus:border-stone-900 outline-none"
            placeholder="Location (e.g., Tokyo)"
            value={newLoc}
            onChange={(e) => setNewLoc(e.target.value)}
          />
          <div className="flex gap-2">
            <input type="date" className="w-1/2 px-3 py-2 border border-stone-300 rounded-lg bg-white focus:border-stone-900 outline-none" value={start} onChange={(e) => setStart(e.target.value)} />
            <input type="date" className="w-1/2 px-3 py-2 border border-stone-300 rounded-lg bg-white focus:border-stone-900 outline-none" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="flex gap-2">
            {colors.map((c) => (
              <button
                key={c.val}
                onClick={() => setColor(c.val)}
                className={`w-6 h-6 rounded-full border-2 ${c.val.split(" ")[0]} ${color === c.val ? "border-stone-900" : "border-transparent"}`}
              />
            ))}
          </div>
          <button onClick={add} className="w-full py-2.5 border border-stone-300 bg-white text-stone-700 text-sm font-bold rounded-lg hover:border-stone-900 transition-colors">Add Segment</button>
        </div>

        <div className="flex gap-3 pt-6">
          <button onClick={() => onSave(segments)} className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg">Save Changes</button>
          <button onClick={onClose} className="px-6 py-3 border border-stone-200 text-stone-600 font-bold rounded-lg hover:bg-stone-50 transition-colors">Cancel</button>
        </div>
      </div>
    </div>
  );
}