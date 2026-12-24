import React from "react";
import { MapPinIcon, TrashIcon, UsersIcon } from "@phosphor-icons/react";
import {TripCardProps, TripStatus } from "../../types";
import { TripAuthorInfo } from "../../helpers";
import { categoryIcons } from "../../styling/styling";
import { formatDay, tripStatus, tripYear } from "../../helpers/tripDates";
import { cssPosition } from "../../helpers/tripHeader";
import { revealOnLoad } from "../../helpers/revealOnLoad";

export default function TripCard({ trip, onClick, onDelete, onEdit, isInvited, onAccept, onDecline }: TripCardProps) {
  const statusConfig: Record<TripStatus, { label: string; className: string }> = {
    upcoming: { label: "Upcoming", className: "bg-red-600" },
    ongoing:  { label: "Happening now", className: "bg-green-600 motion-safe:animate-pulse" },
    completed:{ label: "Completed", className: "bg-blue-600" },
  };
  const config = statusConfig[tripStatus(trip)];

  return (
    <div
      onClick={onClick}
      // The card itself stays still on hover (moving it made the edge flicker under the pointer); its shadow and photo respond
      className={`group relative flex h-full flex-col bg-white rounded-2xl ${!isInvited ? "cursor-pointer" : ""}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl shadow-md group-hover:shadow-xl transition-shadow duration-200 ease-out">
         {trip.imageUrl ? (
          <img ref={revealOnLoad} src={trip.imageUrl} alt={trip.destination} style={{ objectPosition: cssPosition(trip.imagePosition) }} className="reveal-img w-full h-full object-cover transform motion-safe:group-hover:scale-105 transition-transform duration-500 ease-out" />
        ) : (
          <div className={`w-full h-full bg-gradient-to-br ${trip.bgGradient || "from-stone-200 to-stone-300"}`} />
        )}
        {isInvited && (
          <div className="absolute top-4 left-4 z-10 bg-stone-900 text-white px-3 py-1.5 rounded-full shadow-lg text-xs font-bold flex items-center gap-1.5"><UsersIcon size={12} /> Invited</div>
        )}
      </div>

      <div className="pt-5 px-2 pb-2 flex-1 flex flex-col">
        <div className="flex justify-between items-start mb-1">
          <h3 className="text-2xl font-serif text-stone-900 group-hover:text-rose-900 transition-colors">{trip.destination}</h3>
          <span className="font-serif text-stone-400 text-lg italic">{tripYear(trip)}</span>
        </div>
        <div className="flex items-center gap-1.5 text-stone-500 text-sm font-medium mb-3">
          <MapPinIcon size={14} className="text-rose-400" />{trip.country}
        </div>
        <p className="text-stone-600 text-sm leading-relaxed line-clamp-2 mb-4">{trip.tagline}</p>

        {/* Footer Actions */}
        <div className="mt-auto pt-4 border-t border-stone-100 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium text-stone-500">
               {formatDay(trip.startDate, { month: 'short', day: 'numeric' })} – {formatDay(trip.endDate, { month: 'short', day: 'numeric' })}
               {!isInvited && <><span aria-hidden className={`h-1.5 w-1.5 rounded-full ${config.className}`} /><span className="text-stone-400">{config.label}</span></>}
            </span>

            {isInvited ? (
               <div className="flex gap-2">
                 <button onClick={(e) => { e.stopPropagation(); onDecline?.(); }} className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold">Decline</button>
                 <button onClick={(e) => { e.stopPropagation(); onAccept?.(); }} className="px-3 py-1.5 rounded-lg bg-stone-900 text-white hover:bg-stone-800 text-xs font-bold shadow-md">Accept</button>
               </div>
            ) : (
              <div className="flex gap-1">
                {/* Edit Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                  className="px-2.5 py-1.5 hover:bg-stone-100 rounded-full transition-colors text-stone-400 hover:text-stone-700"
                  title="Edit Trip"
                >
                  <span className="text-xs font-bold">Edit</span> 
                </button>

                {/* Delete Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                  className="p-2 hover:bg-red-50 rounded-full transition-colors group/delete"
                  title="Delete Trip"
                  aria-label="Delete trip"
                >
                  <TrashIcon size={16} className="text-stone-400 group-hover/delete:text-red-500 transition-colors" />
                </button>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}