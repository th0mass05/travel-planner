"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { geoOrthographic } from "d3-geo";
import { GLOBE_RADIUS, nearestLng, pinPosition, type GlobePoint, type GlobeView } from "../../helpers/globe";
import { countriesAt, paintGlobe } from "../../helpers/globeMap";
import type { TripStatus } from "../../types";

export type GlobeTrip = GlobePoint & { id: number; status: TripStatus };
type Props = {
  markers: GlobeTrip[];
  focus: (GlobePoint & { id: number }) | null; // Turn to face this place, or drift slowly when empty
  instant?: boolean; // Start already facing the place, as when coming back from a trip
  onArrived?: () => void;
};

const REST_TILT = 18; // Degrees of north tipped towards you while resting
const DRIFT = 0.0069; // Degrees turned per millisecond while resting
const ZOOM = 1.2; // How far it leans in on arrival
// Starts and ends gently, for something moving across the screen
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

type Move = { from: [number, number, number]; to: [number, number, number]; start: number; duration: number; ease: (t: number) => number; done?: () => void };

// Pin colours: trips to come in red, trips happening now in green, finished trips in blue
const PAINT: Record<TripStatus, [string, string, string]> = {
  upcoming: ["#f5a39a", "#d23f31", "#8c231a"],
  ongoing: ["#b5e3c3", "#2e9a57", "#1a5c35"],
  completed: ["#b7d0ee", "#3f72b5", "#22497d"],
};

function Pin({ status }: { status: TripStatus }) {
  const [light, middle, dark] = PAINT[status];
  const id = `pin-${status}`;
  return (
    // The needle's tip is at the place; the pin is drawn above it
    <svg width="22" height="38" viewBox="0 0 22 38" className="absolute -left-[11px] -top-[37px] overflow-visible">
      <defs>
        <radialGradient id={id} cx="0.36" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.18" stopColor={light} />
          <stop offset="0.62" stopColor={middle} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <path d="M11 16 L11 37" stroke="#6f6861" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M11.6 16.5 L11.6 36" stroke="#fff" strokeOpacity="0.5" strokeWidth="0.5" />
      <circle cx="11" cy="9.5" r="7.5" fill={`url(#${id})`} />
    </svg>
  );
}

// A calm globe drawn like an inked atlas, in the journal's paper colours, with a pin in each trip
export default function TripGlobe({ markers, focus, instant, onArrived }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<GlobeView>({ lng: 20, lat: REST_TILT, zoom: 1 });
  const move = useRef<Move | null>(null);
  const pins = useRef(new Map<number, HTMLDivElement>());
  const trips = useRef(markers);
  const chosen = useRef<number | null>(null);
  const emphasis = useRef(0); // 0 resting, 1 when a trip has been chosen
  const arrived = useRef(onArrived);
  useEffect(() => { arrived.current = onArrived; trips.current = markers; chosen.current = focus?.id ?? null; });
  const [size, setSize] = useState(0);
  const [reduced] = useState(() => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);

  // Keep the drawing sharp at whatever size the page gives it
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // It sits behind the cards, softened, so 1.5x sharpness is plenty and keeps each redraw light
  const ratio = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  const drawn = useRef("");
  // Countries with a finished trip are shaded a little darker
  const finishedPlaces = markers.filter(trip => trip.status === "completed").map(trip => `${trip.lat},${trip.lng}`).join(";");
  const visited = useMemo(
    () => countriesAt(finishedPlaces ? finishedPlaces.split(";").map(place => { const [lat, lng] = place.split(",").map(Number); return { lat, lng }; }) : []),
    [finishedPlaces],
  );
  const paint = (current: GlobeView) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !size) return;
    // Only redraw when the globe has actually moved
    const key = `${size}:${current.lng.toFixed(3)}:${current.lat.toFixed(3)}:${current.zoom.toFixed(4)}`;
    if (key === drawn.current) return;
    drawn.current = key;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const projection = geoOrthographic().clipAngle(90).precision(1)
      .translate([size / 2, size / 2]).scale(size * GLOBE_RADIUS * current.zoom).rotate([-current.lng, -current.lat]);
    paintGlobe(ctx, projection, visited);
  };

  // Turn towards the chosen place, or lean back out and drift
  const focusKey = focus ? `${focus.id}:${focus.lat}:${focus.lng}` : "";
  useEffect(() => {
    const now = performance.now();
    const { lng, lat, zoom } = view.current;
    if (focus) {
      const to: [number, number, number] = [nearestLng(lng, focus.lng), focus.lat, ZOOM];
      if (instant || reduced) {
        move.current = null;
        view.current = { lng: to[0], lat: to[1], zoom: to[2] };
        emphasis.current = 1;
        if (!instant) requestAnimationFrame(() => arrived.current?.());
        return;
      }
      // Longer journeys round the globe take a little longer, within limits
      const duration = Math.min(950, Math.max(700, 600 + (Math.abs(to[0] - lng) * Math.PI / 180) * 140));
      move.current = { from: [lng, lat, zoom], to, start: now, duration, ease: easeInOut, done: () => arrived.current?.() };
    } else if (zoom !== 1 || Math.abs(lat - REST_TILT) > 0.01) {
      move.current = { from: [lng, lat, zoom], to: [lng, REST_TILT, 1], start: now, duration: 600, ease: easeOut };
    }
  }, [focusKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const paintRef = useRef(paint);
  useEffect(() => { paintRef.current = paint; drawn.current = ""; });

  const focused = !!focus;
  useEffect(() => {
    let frame = 0, last = performance.now();
    const draw = (now: number) => {
      // The slow resting spin looks the same at 30 frames a second, at half the work; turns run every frame
      if (!move.current && now - last < 32) { frame = requestAnimationFrame(draw); return; }
      const step = Math.min(now - last, 50);
      last = now;
      const current = move.current;
      if (current) {
        const t = Math.min((now - current.start) / current.duration, 1);
        const e = current.ease(t);
        const [lng, lat, zoom] = current.from.map((from, i) => from + (current.to[i] - from) * e);
        view.current = { lng, lat, zoom };
        if (t === 1) { move.current = null; current.done?.(); }
      } else if (!focused && !reduced) {
        view.current = { ...view.current, lng: view.current.lng - DRIFT * step };
      }
      paintRef.current(view.current);

      // Place each pin over its trip. Pins lean outward towards the edge, as if stuck into a ball,
      // shrink and fade as they turn away, and the chosen one grows while the others step back.
      emphasis.current += ((focused ? 1 : 0) - emphasis.current) * Math.min(1, step / 90);
      const { zoom } = view.current;
      const width = box.current?.clientWidth || 0;
      for (const trip of trips.current) {
        const pin = pins.current.get(trip.id);
        if (!pin) continue;
        const { x, y, depth } = pinPosition(trip, view.current);
        const isChosen = trip.id === chosen.current;
        const lean = Math.atan2(x - 0.5, 0.5 - y) * (1 - clamp(depth)) * (180 / Math.PI);
        const grow = (0.62 + 0.38 * clamp(depth)) * Math.sqrt(zoom) * (isChosen ? 1 + 0.35 * emphasis.current : 1);
        const fade = clamp(depth / 0.18) * (isChosen ? 1 : 1 - 0.6 * emphasis.current);
        pin.style.transform = `translate3d(${(x * width).toFixed(1)}px, ${(y * width).toFixed(1)}px, 0) rotate(${lean.toFixed(1)}deg) scale(${grow.toFixed(3)})`;
        pin.style.opacity = fade.toFixed(3);
        pin.style.zIndex = String(Math.round(depth * 100) + (isChosen ? 200 : 0));
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [focused, reduced]);

  return (
    <div ref={box} className="relative aspect-square w-full">
      <canvas ref={canvas} width={size * ratio} height={size * ratio} className="h-full w-full" aria-hidden />
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {markers.map(trip => (
          <div
            key={trip.id} data-pin={trip.id} data-status={trip.status}
            ref={element => { if (element) pins.current.set(trip.id, element); else pins.current.delete(trip.id); }}
            className="absolute left-0 top-0 opacity-0 will-change-transform"
          >
            <span className="globe-pin-shadow" />
            {trip.status === "ongoing" && <span className="globe-pin-pulse" />}
            <Pin status={trip.status} />
          </div>
        ))}
      </div>
    </div>
  );
}
