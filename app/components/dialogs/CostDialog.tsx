import { useState, useEffect } from "react";
import CreatorBadge from "../../hooks/CreatorBadge";
import { StarIcon } from "@phosphor-icons/react";
import { storage } from "../../../firebaseStore";
export default function CostDialog({
  item,
  tripId,
  onClose,
  onSave,
  showRating = false // 👈 NEW: Controls if rating shows
}:{
  item:{ item:string, currentRating?: string }, // 👈 NEW: Accepts existing rating
  tripId:number,
  showRating?: boolean,
  onClose:()=>void,
  onSave:(cost:string, paidBy:{uid:string,amount:number}[], rating?: string)=>void // 👈 NEW: Passes rating back
}){
  const [noCost,setNoCost] = useState(false);
  const [cost,setCost]=useState("");
  const [rating, setRating] = useState(item.currentRating || ""); // 👈 NEW: Rating state
  const [members,setMembers]=useState<string[]>([]);
  const [selected,setSelected]=useState<string[]>([]);
  const [mode,setMode]=useState<"equal"|"custom">("equal");
  const [custom,setCustom]=useState<Record<string,string>>({});
  const [hoverRating, setHoverRating] = useState(0);
  const [error, setError] = useState("");

  useEffect(()=>{
    const load=async()=>{
      const t=await storage.get(`trip:${tripId}`);
      if(t?.value){
        const trip=JSON.parse(t.value);
        
        // Tell TypeScript explicitly that this is an array of strings
        const uniqueMembers = Array.from(new Set( (trip.members as string[]) || [] )); 
        
        setMembers(uniqueMembers);
      }
    };
    load();
  },[tripId]);

  const toggle=(uid:string)=>{
    setSelected(s=>s.includes(uid)?s.filter(u=>u!==uid):[...s,uid]);
  };

  const save = async () => {
    setError(""); //  Clear any previous errors first
    if (!noCost && !cost) {
      setError("Please enter a total cost or check 'No cost'.");
      return;
    }

    const numericCost = noCost ? 0 : Number(cost || 0);

    if (numericCost < 0) {
      setError("Cost cannot be negative."); //  Nice inline error
      return;
    }

    if (!noCost && selected.length === 0) {
      setError("Please select at least one person who paid."); //  Nice inline error
      return;
    }

    let paidBy:{uid:string;amount:number}[] = [];

    if(!noCost){
      if(mode==="equal"){
        const each = numericCost / selected.length;
        paidBy = selected.map(uid=>({
          uid,
          amount:each
        }));
      }else{
        paidBy = selected.map(uid=>({
          uid,
          amount:Number(custom[uid] || 0)
        }));
      }
    }

    await onSave(
      String(numericCost),
      paidBy,
      rating
    );
  };


  return(
  <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-8 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto space-y-5 text-stone-900">
      
      <h3 className="text-2xl font-serif">Add cost</h3>
      {/* INTERACTIVE 5-STAR RATING */}
      {showRating && (
        <div className="mb-2">
           <p className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Rating</p>
           <div className="flex gap-1">
             {[1, 2, 3, 4, 5].map((star) => {
               const currentVal = Number(rating) || 0;
               // Star is active if it's <= the hovered star, OR <= the saved rating
               const isActive = star <= (hoverRating || currentVal);
               
               return (
                 <button
                   key={star}
                   type="button" // Prevents accidentally submitting forms
                   onClick={() => setRating(String(star))}
                   onMouseEnter={() => setHoverRating(star)}
                   onMouseLeave={() => setHoverRating(0)}
                   className={`p-1 transition-all hover:scale-110 ${
                     isActive ? "text-amber-400" : "text-stone-200"
                   }`}
                 >
                   <StarIcon 
                     size={28} 
                   />
                 </button>
               );
             })}
           </div>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="accent-stone-900"
          checked={noCost}
          onChange={(e)=>setNoCost(e.target.checked)}
        />
        No cost
      </label>


      <input
        type="number"
        min="0"
        placeholder="Total cost"
        value={noCost ? "0" : cost}
        disabled={noCost}
        onChange={e => { setCost(e.target.value); setError(""); }}
        className="w-full px-4 py-2.5 border border-stone-300 rounded-lg focus:border-stone-900 outline-none disabled:bg-stone-100"
      />

      
      {!noCost && (
            <div>

        <p className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Who paid?</p>
        <div className="space-y-1">
          {members.map(uid=>(
            <label key={uid} className="flex gap-2 items-center">
              <input
                type="checkbox"
          className="accent-stone-900"
                checked={selected.includes(uid)}
                onChange={() => { toggle(uid); setError(""); }}
              />
              <CreatorBadge uid={uid}/>
            </label>
          ))}
        </div>

        <button
          className="mt-2 text-xs font-bold text-stone-500 hover:text-stone-900 transition-colors"
          onClick={()=>setSelected(members)}
        >
          Select all
        </button>
      </div>)}

      {!noCost && (
          <div>

        <p className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">Split</p>

        <label className="mr-4 text-sm">
          <input type="radio" className="accent-stone-900" checked={mode==="equal"} onChange={()=>setMode("equal")} />
          Equal
        </label>

        <label className="text-sm">
          <input type="radio" className="accent-stone-900" checked={mode==="custom"} onChange={()=>setMode("custom")} />
          Custom
        </label>
      </div>)}

      {!noCost && mode==="custom" && (
        <div className="space-y-2">
          {selected.map(uid=>(
            <div key={uid} className="flex justify-between items-center">
              <CreatorBadge uid={uid}/>
              <input
                type="number"
                value={custom[uid]||""}
                onChange={e=>setCustom({...custom,[uid]:e.target.value})}
                className="px-3 py-2 border border-stone-300 rounded-lg bg-white focus:border-stone-900 outline-none w-28"
              />
            </div>
          ))}
        </div>
      )}
      
      {error && (
        <div className="text-rose-600 text-sm font-medium bg-rose-50 p-3 rounded-lg border border-rose-100 animate-in fade-in slide-in-from-bottom-2">
          {error}
        </div>
      )}

      <div className="flex gap-3 pt-4">
        <button onClick={save} className="flex-1 px-6 py-3 bg-stone-900 text-white font-bold rounded-lg hover:bg-stone-800 transition-colors shadow-lg">Save</button>
        <button onClick={onClose} className="px-6 py-3 border border-stone-200 text-stone-600 font-bold rounded-lg hover:bg-stone-50 transition-colors">Cancel</button>
      </div>

    </div>
  </div>
  );
}