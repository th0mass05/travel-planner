"use client";
import React, { useEffect, useState, useRef, useMemo } from "react";
import Map, { Marker, Source, Layer, MapRef } from "react-map-gl/mapbox";
import { useJsApiLoader } from "@react-google-maps/api";
import { CircleNotchIcon } from "@phosphor-icons/react";
import { ItineraryDay, StoredHotel } from "../../types"; 
import { storage } from "../../../firebaseStore"; 
import { mapLibraries } from "../../helpers/helpers"; 
import { CATEGORY_COLORS } from "../../styling/styling"; 
import { drawnSoFar, journeyLine, legKind } from "../../helpers/dayRoute";

type MapPoint = { id: string; lat: number; lng: number; name: string; type: string; isItineraryItem: boolean; numericId?: number; sourceId?: string; leg?: "departure" | "arrival"; };

export default function DayMinimap({ 
  dayData, 
  date, 
  tripId, 
  onPinClick 
}: { 
  dayData: ItineraryDay; 
  date: string; 
  tripId: number; 
  onPinClick?: (itemId: number) => void; 
}) {
  const { isLoaded } = useJsApiLoader({ 
    id: 'google-map-script', 
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "", 
    libraries: mapLibraries 
  });
  
  const mapRef = useRef<MapRef>(null);
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  // The whole route once worked out; the map draws it in bit by bit (see below)
  const [route, setRoute] = useState<number[][][] | null>(null);
  // Helper function to get the road path
  const getRoadPath = async (segmentPoints: MapPoint[]) => {
    const coordsString = segmentPoints.map(p => `${p.lng},${p.lat}`).join(';');
    try {
      const query = await fetch(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${coordsString}?geometries=geojson&access_token=${process.env.NEXT_PUBLIC_MAPBOX_TOKEN}`
      );
      const json = await query.json();
      return json.routes?.[0]?.geometry?.coordinates || null;
    } catch (e) {
      return null;
    }
  };
  // Work out the route between the day's points
  useEffect(() => {
    // The old day's route goes at once, before the new one is worked out
    setRoute(null);
    let current = true;

    const generateMasterPath = async () => {
      if (points.length < 2) return;

      setIsProcessing(true);
      // The route is drawn as separate pieces, so a leg with no road route leaves a gap rather than a straight line
      const pieces: number[][][] = [];

      for (let i = 0; i < points.length - 1; i++) {
        const start = points[i];
        const end = points[i + 1];
        const kind = legKind(start, end);

        if (kind === "flight" || kind === "transport") {
          // A flight or transport confirmed in Admin: from its departure to its arrival
          pieces.push(journeyLine(start, end, kind));
        } else {
          const segmentCoords = await getRoadPath([start, end]);
          if (segmentCoords?.length >= 2) pieces.push(segmentCoords);
        }
      }
      if (!current) return;
      setIsProcessing(false);
      setRoute(pieces.length ? pieces : null);
    };

    generateMasterPath();
    return () => { current = false; };
  }, [points]);

  // Draw the route along the day, in order, once the map has finished moving to it. It takes the same time on
  // every screen (longer routes a little longer), and goes straight to the map rather than through React each frame.
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!route || !map) return;
    const total = route.reduce((sum, piece) => sum + piece.length, 0);
    const show = (coordinates: number[][][]) => {
      const source = map.getSource("route-source") as { setData?: (data: unknown) => void } | undefined;
      source?.setData?.({ type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates } });
      return !!source?.setData;
    };
    // If the map wasn't ready for the line in time, it appears whole once it is
    const finish = () => { if (!show(route)) map.once("idle", finish); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return () => { map.off("idle", finish); };
    }
    const duration = Math.min(1800, 1200 + total * 2);
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    let frame = 0, began = 0;
    const draw = (now: number) => {
      began ||= now;
      const progress = Math.min(1, (now - began) / duration);
      if (progress === 1) finish();
      else {
        show(drawnSoFar(route, Math.floor(easeInOut(progress) * total)));
        frame = requestAnimationFrame(draw);
      }
    };
    const start = () => { frame = requestAnimationFrame(draw); };
    if (map.isMoving()) map.once("moveend", start);
    else start();
    return () => { cancelAnimationFrame(frame); map.off("moveend", start); map.off("idle", finish); };
  }, [route]);

  useEffect(() => {
    if (!isLoaded || !dayData) return;

    const buildRoute = async () => {
      setIsProcessing(true);
      const geocoder = new window.google.maps.Geocoder();
      const routePoints: MapPoint[] = [];

      const getCoords = async (address: string) => {
        if (!address) return null;
        try {
          const res = await geocoder.geocode({ address });
          if (res.results[0]) return { lat: res.results[0].geometry.location.lat(), lng: res.results[0].geometry.location.lng() };
        } catch (e) { console.warn("Geocode failed:", address); }
        return null;
      };

      try {
        const hotelKeys = await storage.list(`hotel:${tripId}:`);
        const allHotels: StoredHotel[] = [];
        for (const key of hotelKeys.keys || []) {
          const snap = await storage.get(key);
          if (snap?.value) {
            const h = JSON.parse(snap.value) as StoredHotel;
            if (h.status === "confirmed") allHotels.push(h);
          }
        }

        const morningHotel = allHotels.find(h => h.checkOut === date || (h.checkIn < date && h.checkOut > date));
        const eveningHotel = allHotels.find(h => h.checkIn === date || (h.checkIn < date && h.checkOut > date));

        // 1. Start: Morning Hotel
        if (morningHotel) {
          const coords = await getCoords(morningHotel.address);
          if (coords) {
            routePoints.push({ id: `hotel-morning-${morningHotel.id}`, ...coords, name: morningHotel.name, type: 'hotel', isItineraryItem: false });
          }
        }

        // 2. Middle: Itinerary Items (Stations/Places)
        if (dayData && dayData.items) {
          for (const item of dayData.items) {
            const query = item.iconType === "flight" ? `${item.location} Airport` : item.location;
            const coords = await getCoords(query);
            if (coords) {
              routePoints.push({ id: `item-${item.id}`, ...coords, name: item.activity, type: item.iconType, isItineraryItem: true, numericId: item.id, sourceId: item.sourceId, leg: item.leg });
            }
          }
        }

        // 3. End: Evening Hotel
        if (eveningHotel) {
          const coords = await getCoords(eveningHotel.address);
          if (coords) {
            const isDuplicate = routePoints.some(p => p.lat === coords.lat && p.lng === coords.lng);
            if (!isDuplicate) {
              routePoints.push({ id: `hotel-evening-${eveningHotel.id}`, ...coords, name: eveningHotel.name, type: 'hotel', isItineraryItem: false });
            }
          }
        }

      } catch (err) { console.error(err); }

      setPoints(routePoints);
      setIsProcessing(false);
    };

    buildRoute();
  }, [dayData, date, tripId, isLoaded]);

  useEffect(() => {
    if (points.length > 0 && mapRef.current) {
      mapRef.current.resize();
      const lngs = points.map(p => p.lng);
      const lats = points.map(p => p.lat);
      mapRef.current.fitBounds(
        [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]],
        // Quick enough that the route can start drawing soon; no flight at all with reduced motion
        { padding: 60, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900 }
      );
    }
  }, [points]);

  // Starts empty; the drawing effect above fills it in
  const emptyLine = useMemo(() => route && { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: [] } }, [route]);

  if (!isLoaded) return <div className="w-full h-full bg-stone-100 rounded-2xl animate-pulse" />;

  return (
    <div className="w-full h-full rounded-2xl border border-stone-200 overflow-hidden shadow-sm flex flex-col relative bg-[#f8f9fa]">
      <div className="absolute top-4 left-4 right-4 bg-white/90 backdrop-blur-sm p-3 rounded-xl shadow-sm border border-stone-200 z-10 flex justify-between items-center pointer-events-none">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mb-1">Day {dayData.day} Route</p>
          <p className="text-sm font-serif text-stone-900 leading-tight">
            {dayData?.items?.length || 0} stops mapped
          </p>
        </div>
        {isProcessing && <CircleNotchIcon size={14} className="text-stone-300 animate-spin" />}
      </div>

      <Map
        ref={mapRef}
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
        mapStyle="mapbox://styles/th0masc05/cmnj6whmn007y01sedkhwh1iu"
        projection={{ name: 'globe' }}
        interactive={true}
      >
        {emptyLine && (
          <Source 
            id="route-source" 
            key={`route-${date}`} // This forces a fresh source when you change days
            type="geojson" 
            data={emptyLine as any}
          >
            <Layer 
              id="route-line"
              type="line"
              paint={{
                'line-color': '#292524', // Deep Stone
                'line-width': 1.8, 
                'line-dasharray': [3, 2], 
                'line-cap': 'round', // Makes corners look hand-drawn
                'line-join': 'round', // Prevents sharp "spikes" on tight street corners
                'line-opacity': 0.8 
              }}
            />
          </Source>
        )}

        {points.map((p, index) => {
          const isHotel = p.type === 'hotel';
          const pinColor = isHotel ? "#1c1917" : CATEGORY_COLORS[p.type] || "#f43f5e";
          
          
          // It counts how many itinerary items exist in the points array up to this index.
          const stopNumber = p.isItineraryItem 
            ? points.slice(0, index + 1).filter(item => item.isItineraryItem).length 
            : null;

          return (
            <Marker key={`${p.id}-${index}`} longitude={p.lng} latitude={p.lat} anchor="center">
              <div 
                onClick={(e) => {
                    if (p.isItineraryItem && p.numericId && onPinClick) {
                      e.stopPropagation();
                      onPinClick(p.numericId);
                    }
                  }}
                className="rounded-full flex items-center justify-center text-white font-bold shadow-md border-2 border-white transition hover:scale-125 cursor-help"
                style={{ 
                  backgroundColor: pinColor, 
                  width: isHotel ? '22px' : '20px', 
                  height: isHotel ? '22px' : '20px', 
                  fontSize: isHotel ? '11px' : '10px' 
                }}
                title={p.name}
              >
                {/* Show "H" for hotels, otherwise show the sequential stop number */}
                {isHotel ? "H" : stopNumber}
              </div>
            </Marker>
          );
        })}
      </Map>
    </div>
  );
}