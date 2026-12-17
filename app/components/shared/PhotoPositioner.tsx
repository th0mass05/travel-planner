import { useRef, useState } from "react";
import { ArrowsOutCardinalIcon } from "@phosphor-icons/react";
import { cssPosition } from "../../helpers/tripHeader";
import type { PhotoPosition } from "../../types";

const clamp = (value: number) => Math.round(Math.min(Math.max(value, 0), 100) * 10) / 10;

type Props = {
  url: string;
  position: PhotoPosition;
  onChange: (position: PhotoPosition) => void;
  label: string;
  className: string; // Sets the shape the photo is cropped to
  sharpWidth?: number; // Warn when the photo is narrower than this
  children?: React.ReactNode;
};

// Shows a photo cropped as it will appear, and lets it be dragged to choose the visible part
export default function PhotoPositioner({ url, position, onChange, label, className, sharpWidth = 0, children }: Props) {
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; from: PhotoPosition; spareX: number; spareY: number } | null>(null);
  const [loaded, setLoaded] = useState({ url: "", width: 0 });
  const tooSmall = loaded.url === url && loaded.width > 0 && loaded.width < sharpWidth;

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const photo = image.current;
    if (event.button !== 0 || !photo?.naturalWidth) return;
    const scale = Math.max(photo.clientWidth / photo.naturalWidth, photo.clientHeight / photo.naturalHeight);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX, y: event.clientY, from: position,
      spareX: photo.naturalWidth * scale - photo.clientWidth, spareY: photo.naturalHeight * scale - photo.clientHeight, // How much is cropped off
    };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    onChange({
      x: start.spareX > 1 ? clamp(start.from.x - ((event.clientX - start.x) / start.spareX) * 100) : start.from.x,
      y: start.spareY > 1 ? clamp(start.from.y - ((event.clientY - start.y) / start.spareY) * 100) : start.from.y,
    });
  };
  const stop = () => { drag.current = null; };
  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
    if (!step) return;
    event.preventDefault();
    onChange({ x: clamp(position.x + step[0]), y: clamp(position.y + step[1]) });
  };

  return (
    <div>
      <div
        role="slider" tabIndex={0} aria-label={`${label}: drag, or use the arrow keys, to choose the visible part`}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(position.y)} aria-valuetext={`${Math.round(position.x)}% across, ${Math.round(position.y)}% down`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop} onKeyDown={onKeyDown}
        className={`relative cursor-grab touch-none select-none overflow-hidden rounded-xl bg-stone-100 outline-none ring-stone-900 ring-offset-2 focus-visible:ring-2 active:cursor-grabbing ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={image} src={url} alt="" draggable={false} onLoad={event => setLoaded({ url, width: event.currentTarget.naturalWidth })}
          className="pointer-events-none h-full w-full object-cover" style={{ objectPosition: cssPosition(position) }}
        />
        {children}
        <span className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-[10px] font-bold text-white"><ArrowsOutCardinalIcon size={12} /> Drag</span>
      </div>
      {tooSmall && <p role="status" className="mt-2 text-xs text-amber-700">This photo is only {loaded.width}px wide, so it may look blurry in the header.</p>}
    </div>
  );
}
