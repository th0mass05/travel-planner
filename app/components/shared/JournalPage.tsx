import { useEffect, useRef, useState } from "react";
import {
  AirplaneIcon, ArrowsClockwiseIcon, BoatIcon, CarIcon, CircleNotchIcon, FrameCornersIcon, ImageIcon, PencilSimpleIcon, PersonSimpleWalkIcon, StickerIcon, TextAaIcon, TextTIcon, TrainIcon, TrashIcon,
} from "@phosphor-icons/react";
import { uploadDualImages } from "../../helpers/helpers";
import {
  LABEL_W, PAGE_W, TEXT_EMS, layoutJournal, mergeJournal, restorePatch,
  type JournalPhoto, type JournalStop, type PlacedPhoto, type PlacedStop, type PlacedText, type PlacedTrail,
} from "../../helpers/journal";
import type { JournalDoc, JournalPatch, JournalText, LabelPosition, TrailMode } from "../../types";
import { isSticker, type Sticker } from "../../helpers/stickers";
import StickerDialog from "../dialogs/StickerDialog";
import PhotoCredit from "./PhotoCredit";

const LETTERING = { fontFamily: "var(--font-journal), monospace" };
// A thin paper-coloured outline keeps words readable over a trail without fading the trail
const OUTLINE = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].map(([x, y]) => `${x}px ${y}px 0 #fbf7ee`).join(", ");
const MIN_SCALE = 0.55; // Smaller screens scroll sideways rather than shrink the writing further
const LABELS: LabelPosition[] = ["below", "right", "above", "left"];
const MODES: { mode: TrailMode; label: string; Icon: typeof TrainIcon }[] = [
  { mode: "walk", label: "Foot", Icon: PersonSimpleWalkIcon },
  { mode: "train", label: "Train", Icon: TrainIcon },
  { mode: "road", label: "Road", Icon: CarIcon },
  { mode: "flight", label: "Flight", Icon: AirplaneIcon },
  { mode: "ferry", label: "Ferry", Icon: BoatIcon },
];
const BUTTON = "inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-stone-600 transition-colors hover:border-stone-900 hover:text-stone-900 disabled:opacity-50";

type Selection = { kind: "stop" | "photo" | "image" | "trail" | "icon" | "text"; id: string };
type Box = { x: number; y: number; w: number; h: number; rot: number };
type Drag = { pointerId: number; startX: number; startY: number; move: (dx: number, dy: number, x: number, y: number) => JournalPatch };

type Props = {
  tripId: number;
  stops: JournalStop[];
  photos: JournalPhoto[];
  doc: JournalDoc;
  onPatch: (patch: JournalPatch) => void;
  onTidy: () => void;
};

function Trail({ trail, selected, onSelect }: { trail: PlacedTrail; selected: boolean; onSelect: () => void }) {
  const line = { d: trail.path, fill: "none", strokeLinecap: "round" as const };
  const label = MODES.find(option => option.mode === trail.mode)!.label.toLowerCase();
  return (
    <g>
      {selected && <path {...line} stroke="#e7d9b8" strokeWidth={28} opacity={0.7} />}
      {trail.mode === "walk" && <path {...line} stroke="#6f8558" strokeWidth={4} strokeDasharray="0.1 9" />}
      {trail.mode === "train" && <>
        <path {...line} strokeLinecap="butt" stroke="#a8926b" strokeWidth={20} strokeDasharray="4 10" />
        <path {...line} strokeLinecap="butt" stroke="#5f4b3c" strokeWidth={12} />
        <path {...line} strokeLinecap="butt" stroke="#fbf7ee" strokeWidth={8} />
        <path {...line} strokeLinecap="butt" stroke="#a8926b" strokeWidth={8} strokeDasharray="4 10" />
      </>}
      {trail.mode === "road" && <>
        <path {...line} stroke="#8d8378" strokeWidth={16} />
        <path {...line} strokeLinecap="butt" stroke="#fbf7ee" strokeWidth={2} strokeDasharray="12 9" />
      </>}
      {trail.mode === "flight" && <path {...line} stroke="#5c7080" strokeWidth={2.5} strokeDasharray="10 8" />}
      {trail.mode === "ferry" && <path {...line} stroke="#5d93a8" strokeWidth={4} strokeDasharray="14 8 3 8" />}
      <path
        {...line} data-trail={trail.id} stroke="transparent" strokeWidth={30} pointerEvents="stroke" className="cursor-pointer outline-none"
        role="button" tabIndex={0} aria-label={`Trail: travelled by ${label}. Select to change how you travelled.`}
        onPointerDown={event => { event.stopPropagation(); onSelect(); }} onFocus={onSelect}
      />
    </g>
  );
}

// The turning handle sits above an item, or below it where the top of the page would cut it off
const handleBelow = ({ y, h, rot }: Box) => y + h / 2 - (h / 2 + 32) * Math.cos((rot * Math.PI) / 180) < 12;

function Handles({ box, onTurn, onResize }: { box: Box; onTurn: (event: React.PointerEvent) => void; onResize: (event: React.PointerEvent) => void }) {
  const handle = "pointer-events-auto absolute z-20 h-6 w-6 rounded-full border-2 border-stone-900 bg-white";
  return <>
    <span data-handle="rotate" title="Turn" onPointerDown={onTurn} className={`${handle} left-1/2 -translate-x-1/2 cursor-crosshair ${handleBelow(box) ? "-bottom-11" : "-top-11"}`} style={{ touchAction: "none" }} />
    <span data-handle="resize" title="Resize" onPointerDown={onResize} className={`${handle} -bottom-3 -right-3 cursor-nwse-resize`} style={{ touchAction: "none" }} />
  </>;
}

const turnBox = (box: Box, patch: (change: Partial<Box>) => JournalPatch): Drag["move"] => {
  const offset = handleBelow(box) ? -90 : 90;
  return (_dx, _dy, x, y) => {
    const angle = (Math.atan2(y - box.y - box.h / 2, x - box.x - box.w / 2) * 180) / Math.PI + offset;
    const turned = angle > 180 ? angle - 360 : angle <= -180 ? angle + 360 : angle;
    return patch({ rot: Math.abs(turned) < 3 ? 0 : turned });
  };
};
const resizeBox = (box: Box, min: number, max: number, patch: (change: Partial<Box>) => JournalPatch): Drag["move"] => (dx, dy) => {
  const turn = (box.rot * Math.PI) / 180;
  return patch({ w: Math.min(Math.max(box.w + dx * Math.cos(turn) + dy * Math.sin(turn), min), max) });
};

const kindName = (photo: PlacedPhoto) => photo.kind === "photo" ? "Photo" : isSticker(photo.url) ? "Sticker" : "Image";
// Photos stack in the order they were touched. Stickers are small, so they stay above photos and text
const photoLayer = (photo: PlacedPhoto, selected: boolean) =>
  kindName(photo) === "Sticker" ? (selected ? 960 : 935) : selected ? 900 : Math.min(photo.z, 899);

const WRITING = "whitespace-pre-wrap break-words";

// A hidden copy of the words sizes the box, so it grows as you type
function TextEditor({ initial, onDone }: { initial: string; onDone: (text: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="relative">
      <div aria-hidden className={`invisible ${WRITING}`}>{value ? `${value}\u200b` : "Write something..."}</div>
      <textarea
        autoFocus value={value} maxLength={1000} aria-label="Journal text" placeholder="Write something..."
        onChange={event => setValue(event.target.value)}
        onFocus={event => event.target.setSelectionRange(event.target.value.length, event.target.value.length)}
        onBlur={() => onDone(value)}
        onPointerDown={event => event.stopPropagation()}
        onKeyDown={event => { event.stopPropagation(); if (event.key === "Escape") event.currentTarget.blur(); }}
        className={`absolute left-0 top-0 h-full w-[calc(100%+4px)] cursor-text select-text resize-none overflow-hidden bg-transparent p-0 outline-none placeholder:text-stone-400 ${WRITING}`}
      />
    </div>
  );
}

type TextItemProps = {
  item: PlacedText; selected: boolean; editing: boolean;
  onSelect: () => void; onEdit: () => void; onDone: (text: string) => void;
  onDrag: (event: React.PointerEvent, move: Drag["move"]) => void;
};

function TextItem({ item, selected, editing, onSelect, onEdit, onDone, onDrag }: TextItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }); // The words decide the size, so it has to be measured
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ w: element.offsetWidth, h: element.offsetHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const box: Box = { x: item.x, y: item.y, rot: item.rot, ...size };
  // Making the box wider makes the letters bigger, so lines never re-wrap
  const patch = ({ w, ...change }: Partial<Box>) => textPatch(item, { ...change, ...(w && box.w ? { size: item.size * w / box.w } : {}) });
  return (
    <div
      ref={ref} data-text={item.id} role={editing ? undefined : "button"} tabIndex={editing ? undefined : 0} aria-label={editing ? undefined : `Text: ${item.text}`}
      onPointerDown={event => onDrag(event, (dx, dy) => patch({ x: item.x + dx, y: item.y + dy }))} onFocus={onSelect} onDoubleClick={onEdit}
      // Grabbing the edge while writing moves the box without ending the writing
      onMouseDown={event => { if (editing && !(event.target instanceof HTMLTextAreaElement)) event.preventDefault(); }}
      className={`absolute w-max cursor-grab rounded p-1 before:absolute before:-inset-2 before:content-[''] text-left leading-[1.3] text-stone-800 outline-none active:cursor-grabbing ${selected ? "ring-2 ring-stone-900" : ""}`}
      style={{
        ...LETTERING, left: item.x, top: item.y, fontSize: item.size, maxWidth: `${TEXT_EMS}em`, transform: `rotate(${item.rot}deg)`,
        textShadow: OUTLINE, zIndex: selected ? 960 : 930, touchAction: selected ? "none" : "auto",
      }}
    >
      {editing ? <TextEditor initial={item.text} onDone={onDone} /> : <div className={WRITING}>{item.text}</div>}
      {selected && !editing && <Handles
        box={box}
        onTurn={event => onDrag(event, turnBox(box, patch))}
        onResize={event => onDrag(event, resizeBox(box, box.w * 10 / item.size, box.w * 120 / item.size, patch))}
      />}
    </div>
  );
}

const textPatch = (item: PlacedText, change: Partial<JournalText>): JournalPatch => {
  const next = { ...item, ...change };
  return { texts: { [item.id]: { x: Math.round(next.x), y: Math.round(next.y), size: Math.round(next.size * 10) / 10, rot: Math.round(next.rot * 10) / 10 } } };
};

export default function JournalPage({ tripId, stops, photos, doc, onPatch, onTidy }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [scale, setScale] = useState(1);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [draft, setDraft] = useState<JournalPatch | null>(null); // Where something is while being dragged
  const [newText, setNewText] = useState<PlacedText | null>(null); // Not saved until something is written
  const [editing, setEditing] = useState<string | null>(null);
  const [pickingSticker, setPickingSticker] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setScale(Math.max(MIN_SCALE, entry.contentRect.width / PAGE_W)));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const unsaved = newText ? mergeJournal(doc, { texts: { [newText.id]: newText } }) : doc;
  const page = layoutJournal(stops, photos, draft ? mergeJournal(unsaved, draft) : unsaved);
  const isSelected = (kind: Selection["kind"], id: string) => selection?.kind === kind && selection.id === id;
  const selectedStop = selection?.kind === "stop" ? page.stops.find(stop => stop.id === selection.id) : undefined;
  const selectedPhoto = selection?.kind === "photo" || selection?.kind === "image" ? page.photos.find(photo => photo.kind === selection.kind && photo.id === selection.id) : undefined;
  const selectedTrail = selection?.kind === "trail" || selection?.kind === "icon" ? page.trails.find(trail => trail.id === selection.id) : undefined;
  const selectedIcon = selection?.kind === "icon" && selectedTrail?.mode !== "walk" ? selectedTrail : undefined;
  const selectedText = selection?.kind === "text" ? page.texts.find(text => text.id === selection.id) : undefined;
  const topZ = Math.max(0, ...page.photos.map(photo => photo.z));

  // --- Saved changes ---
  const stopPatch = (stop: PlacedStop, x: number, y: number): JournalPatch => ({
    stops: { [stop.id]: { x: Math.round(Math.min(Math.max(x, 20), PAGE_W - 20)), y: Math.round(Math.max(y, 20)), side: stop.side } },
  });
  const photoPatch = (photo: PlacedPhoto, change: Partial<Pick<PlacedPhoto, "x" | "y" | "w" | "rot">>): JournalPatch => {
    const next = { ...photo, ...change };
    const place = { x: Math.round(next.x - photo.baseX), y: Math.round(next.y - photo.baseY), w: Math.round(next.w), rot: Math.round(next.rot * 10) / 10, z: photo.z && photo.z === topZ ? topZ : topZ + 1 };
    return photo.kind === "image" ? { images: { [photo.id]: place } } : { photos: { [photo.id]: { ...place, to: photo.stopId } } };
  };
  const iconPatch = ({ id, icon }: PlacedTrail, change: Partial<Box>): JournalPatch => {
    const next = { ...icon, ...change };
    return { icons: { [id]: { x: Math.round(next.x - icon.baseX), y: Math.round(next.y - icon.baseY), w: Math.round(next.w), rot: Math.round(next.rot * 10) / 10 } } };
  };
  const removeSelected = () => {
    if (selectedStop) onPatch({ stops: { [selectedStop.id]: { hidden: true } } });
    else if (selectedPhoto) onPatch(selectedPhoto.kind === "image" ? { images: { [selectedPhoto.id]: { hidden: true } } } : { photos: { [selectedPhoto.id]: { hidden: true } } });
    else if (selectedText) onPatch({ texts: { [selectedText.id]: { hidden: true } } });
    else return;
    setSelection(null);
  };

  // --- Dragging ---
  const startDrag = (event: React.PointerEvent, target: Selection, move: Drag["move"]) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const alreadySelected = isSelected(target.kind, target.id);
    setSelection(target);
    // On touch screens the first tap selects, so scrolling past cannot move things
    if (event.pointerType === "touch" && !alreadySelected) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, move };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    const rect = pageRef.current?.getBoundingClientRect();
    if (!drag || !rect || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (!draft && Math.hypot(dx, dy) < 4) return; // A click, not a drag
    setDraft(drag.move(dx / scale, dy / scale, (event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale));
  };
  const endDrag = (event: React.PointerEvent) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (draft && event.type === "pointerup") {
      const moved = newText && draft.texts?.[newText.id];
      if (moved) setNewText({ ...newText, ...moved }); // Saved once the writing is finished
      else onPatch(draft);
    }
    setDraft(null);
  };
  const dragPhoto = (photo: PlacedPhoto): Drag["move"] => (dx, dy) => photoPatch(photo, { x: photo.x + dx, y: photo.y + dy });

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") return setSelection(null);
    if ((event.key === "Delete" || event.key === "Backspace") && (selectedStop || selectedPhoto || selectedText)) { event.preventDefault(); return removeSelected(); }
    if (event.key === "Enter" && selectedText) { event.preventDefault(); return setEditing(selectedText.id); }
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (!step || (!selectedStop && !selectedPhoto && !selectedIcon && !selectedText)) return;
    event.preventDefault();
    if (selectedText) return onPatch(textPatch(selectedText, { x: selectedText.x + step[0], y: selectedText.y + step[1] }));
    if (selectedIcon) return onPatch(iconPatch(selectedIcon, { x: selectedIcon.icon.x + step[0], y: selectedIcon.icon.y + step[1] }));
    onPatch(selectedStop ? stopPatch(selectedStop, selectedStop.x + step[0], selectedStop.y + step[1]) : photoPatch(selectedPhoto!, { x: selectedPhoto!.x + step[0], y: selectedPhoto!.y + step[1] }));
  };

  // --- Adding text and images ---
  const visibleTop = (height: number) => { // Add things where the user is looking
    const rect = pageRef.current?.getBoundingClientRect();
    const middle = rect ? (window.innerHeight / 2 - rect.top) / scale - height / 2 : 80;
    return Math.round(Math.min(Math.max(middle, 30), Math.max(page.height - height - 30, 30)));
  };
  const visibleMiddle = () => {
    const frame = frameRef.current;
    return Math.round(frame ? (frame.scrollLeft + frame.clientWidth / 2) / scale : PAGE_W / 2);
  };
  const addText = () => {
    const id = `text-${Date.now()}`;
    setNewText({ id, text: "", x: visibleMiddle() - 110, y: visibleTop(30), size: 20, rot: 0 });
    setSelection({ kind: "text", id });
    setEditing(id);
  };
  const finishText = (item: PlacedText, value: string) => {
    const text = value.trim();
    setEditing(null);
    if (newText?.id === item.id) {
      setNewText(null);
      if (text) onPatch({ texts: { [item.id]: { text, x: item.x, y: item.y, size: item.size, rot: item.rot } } });
    } else if (!text) onPatch({ texts: { [item.id]: { hidden: true } } });
    else if (text !== item.text) onPatch({ texts: { [item.id]: { text } } });
  };
  // A sticker is an unframed image. Its drawing is saved in the journal, so it never needs fetching again
  const addSticker = ({ url, ratio }: Sticker) => {
    const id = `sticker-${Date.now()}`;
    const shift = (page.photos.filter(photo => photo.kind === "image").length % 6) * 24; // So several in a row do not hide each other
    onPatch({ images: { [id]: { url, ratio, x: visibleMiddle() - 40 + shift, y: visibleTop(80) + shift, w: 80, rot: 0, z: topZ + 1, framed: false } } });
    setSelection({ kind: "image", id });
    setPickingSticker(false);
  };
  const addImages = async (files: File[]) => {
    const top = visibleTop(220);
    setUploading(true);
    setError("");
    try {
      for (const [index, file] of files.entries()) {
        const ratio = await imageRatio(file);
        const { thumbnailUrl, originalUrl } = await uploadDualImages(file, String(tripId));
        // The compressed copy is a JPEG, which would lose a sticker's see-through background
        const sticker = /png|webp|gif|svg/.test(file.type);
        onPatch({ images: { [`img-${Date.now()}-${index}`]: {
          url: sticker ? originalUrl : thumbnailUrl, x: 420 + index * 30, y: Math.round(top + index * 30), w: 220, rot: 0, z: topZ + 1 + index, framed: !sticker, ratio,
        } } });
      }
    } catch (issue) {
      console.error("Journal image upload failed", issue);
      setError("Could not add that image. Please try a different one.");
    } finally {
      setUploading(false);
    }
  };

  const labelStyle = (stop: PlacedStop): React.CSSProperties => {
    if (stop.label === "right") return { left: 22, top: -20, textAlign: "left" };
    if (stop.label === "left") return { left: -22 - LABEL_W, top: -20, textAlign: "right" };
    if (stop.label === "above") return { left: -LABEL_W / 2, bottom: 20, textAlign: "center" };
    return { left: stop.labelDx, top: 20, textAlign: "center" };
  };

  return (
    <div className="space-y-3">
      {/* Toolbar: shows what can be done with whatever is selected */}
      <div className="fixed inset-x-3 bottom-3 z-40 flex min-h-12 flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white/95 px-3 py-2 shadow-lg backdrop-blur md:sticky md:inset-x-auto md:bottom-auto md:top-32 md:z-20 md:shadow-sm">
        {selectedStop ? <>
          <span className="mr-1 max-w-52 truncate text-sm font-bold text-stone-900">{selectedStop.title}</span>
          <button type="button" className={BUTTON} onClick={() => onPatch({ stops: { [selectedStop.id]: { label: LABELS[(LABELS.indexOf(selectedStop.label) + 1) % LABELS.length] } } })}><TextTIcon size={14} /> Move text</button>
          <button type="button" className={BUTTON} onClick={removeSelected}><TrashIcon size={14} /> Remove from trail</button>
        </> : selectedPhoto ? <>
          <span className="mr-1 text-sm font-bold text-stone-900">{kindName(selectedPhoto)}</span>
          {kindName(selectedPhoto) === "Image" && <button type="button" className={BUTTON} onClick={() => onPatch({ images: { [selectedPhoto.id]: { framed: !selectedPhoto.framed } } })}><FrameCornersIcon size={14} /> {selectedPhoto.framed ? "Remove frame" : "Add frame"}</button>}
          <button type="button" className={BUTTON} onClick={removeSelected}><TrashIcon size={14} /> Remove</button>
        </> : selectedText ? <>
          <span className="mr-1 text-sm font-bold text-stone-900">Text</span>
          <button type="button" className={BUTTON} onClick={() => setEditing(selectedText.id)}><PencilSimpleIcon size={14} /> Edit text</button>
          <button type="button" className={BUTTON} onClick={removeSelected}><TrashIcon size={14} /> Remove</button>
        </> : selectedTrail ? <>
          <span className="mr-1 text-sm font-bold text-stone-900">Travelled by</span>
          {MODES.map(({ mode, label, Icon }) => (
            <button key={mode} type="button" aria-pressed={selectedTrail.mode === mode} className={`${BUTTON} ${selectedTrail.mode === mode ? "!border-stone-900 !bg-stone-900 !text-white" : ""}`} onClick={() => onPatch({ modes: { [selectedTrail.id]: mode } })}>
              <Icon size={14} /> {label}
            </button>
          ))}
        </> : <span className="text-sm text-stone-500">Drag anything to move it. Select a place, photo or trail for more options.</span>}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {page.hidden > 0 && <button type="button" className={BUTTON} onClick={() => onPatch(restorePatch(doc))}>Restore removed ({page.hidden})</button>}
          <button type="button" className={BUTTON} onClick={onTidy}><ArrowsClockwiseIcon size={14} /> Tidy up</button>
          <button type="button" className={BUTTON} onClick={addText}><TextAaIcon size={14} /> Add text</button>
          <button type="button" className={BUTTON} onClick={() => setPickingSticker(true)}><StickerIcon size={14} /> Add sticker</button>
          <label className={`${BUTTON} cursor-pointer focus-within:border-stone-900`}>
            {uploading ? <CircleNotchIcon size={14} className="animate-spin" /> : <ImageIcon size={14} />} {uploading ? "Adding..." : "Add image"}
            <input type="file" accept="image/*" multiple disabled={uploading} className="sr-only" onChange={event => {
              const files = [...(event.target.files || [])];
              event.target.value = "";
              if (files.length) addImages(files);
            }} />
          </label>
        </div>
      </div>
      {pickingSticker && <StickerDialog onPick={addSticker} onClose={() => setPickingSticker(false)} />}
      {error && <p role="alert" className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-600">{error}</p>}

      <div ref={frameRef} className="overflow-x-auto rounded-2xl border border-stone-200 shadow-md">
        <div className="relative overflow-hidden" style={{ width: PAGE_W * scale, height: page.height * scale }}>
          <div
            ref={pageRef}
            onKeyDown={onKeyDown}
            onPointerDown={() => setSelection(null)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="absolute left-0 top-0 origin-top-left select-none"
            style={{
              width: PAGE_W, height: page.height, transform: `scale(${scale})`, backgroundColor: "#fbf7ee",
              backgroundImage: "radial-gradient(rgba(120,95,60,.10) 1px, transparent 1px), radial-gradient(rgba(120,95,60,.06) 1px, transparent 1px)",
              backgroundSize: "22px 22px, 13px 13px", backgroundPosition: "0 0, 7px 5px",
            }}
          >
            <svg width={PAGE_W} height={page.height} className="pointer-events-none absolute inset-0">
              {page.trails.map(trail => <Trail key={trail.id} trail={trail} selected={isSelected("trail", trail.id)} onSelect={() => setSelection({ kind: "trail", id: trail.id })} />)}
            </svg>

            {page.photos.map(photo => {
              const target = { kind: photo.kind, id: photo.id };
              const selected = isSelected(photo.kind, photo.id);
              return (
                <div
                  key={`${photo.kind}-${photo.id}`} data-photo={photo.id} role="button" tabIndex={0} aria-label={`${kindName(photo)}${photo.caption ? `: ${photo.caption}` : ""}`}
                  onPointerDown={event => startDrag(event, target, dragPhoto(photo))} onFocus={() => setSelection(target)}
                  className={`absolute cursor-grab outline-none active:cursor-grabbing ${selected ? "ring-2 ring-stone-900 ring-offset-2" : ""} ${photo.framed ? "bg-white p-2 shadow-lg" : ""}`}
                  style={{ left: photo.x, top: photo.y, width: photo.w, height: photo.h, transform: `rotate(${photo.rot}deg)`, zIndex: photoLayer(photo, selected), touchAction: selected ? "none" : "auto" }}
                >
                  {photo.framed && <span className="pointer-events-none absolute -top-3 left-1/2 z-10 h-6 w-20 -translate-x-1/2 -rotate-3 bg-[#e6d3a0]/80 shadow-sm" />}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={photo.caption} draggable={false} className={`pointer-events-none w-full ${photo.framed ? "object-cover" : "h-full object-contain"}`} style={photo.framed ? { height: photo.h - 46 } : undefined} />
                  {photo.framed && (
                    <div className="flex h-[30px] flex-col items-center justify-center overflow-hidden text-center text-stone-600">
                      {photo.caption && <span className="w-full truncate text-[12px] leading-[1.25]" style={LETTERING}>{photo.caption}</span>}
                      <PhotoCredit credit={photo.credit} className="w-full truncate !text-[8px] text-stone-400" />
                    </div>
                  )}
                </div>
              );
            })}

            {page.trails.filter(trail => trail.mode !== "walk").map(trail => {
              const { icon } = trail;
              const target = { kind: "icon" as const, id: trail.id };
              const selected = isSelected("icon", trail.id);
              const patch = (change: Partial<Box>) => iconPatch(trail, change);
              return (
                <div
                  key={trail.id} data-icon={trail.id} role="button" tabIndex={0} aria-label={`${MODES.find(option => option.mode === trail.mode)!.label} icon`}
                  onPointerDown={event => startDrag(event, target, (dx, dy) => patch({ x: icon.x + dx, y: icon.y + dy }))} onFocus={() => setSelection(target)}
                  // The invisible edge makes small icons easier to grab
                  className={`absolute cursor-grab outline-none before:absolute before:-inset-2 before:content-[''] active:cursor-grabbing ${selected ? "rounded ring-2 ring-stone-900 ring-offset-2 ring-offset-[#fbf7ee]" : ""}`}
                  style={{ left: icon.x, top: icon.y, width: icon.w, height: icon.h, transform: `rotate(${icon.rot}deg)`, zIndex: selected ? 960 : 940, touchAction: selected ? "none" : "auto" }}
                >
                  {/* The pictures face right, so they are mirrored on trails that set off to the left */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/journal/${trail.mode}.png`} alt="" draggable={false} className={`pointer-events-none h-full w-full ${icon.flip ? "-scale-x-100" : ""}`} />
                  {selected && <Handles
                    box={icon}
                    onTurn={event => startDrag(event, target, turnBox(icon, patch))}
                    onResize={event => startDrag(event, target, resizeBox(icon, 20, 300, patch))}
                  />}
                </div>
              );
            })}

            {/* Kept apart from the photo, so text and icons lying on top of it cannot cover its handles */}
            {selectedPhoto && (
              <div className="pointer-events-none absolute" style={{ left: selectedPhoto.x, top: selectedPhoto.y, width: selectedPhoto.w, height: selectedPhoto.h, transform: `rotate(${selectedPhoto.rot}deg)`, zIndex: 970 }}>
                <Handles
                  box={selectedPhoto}
                  onTurn={event => startDrag(event, { kind: selectedPhoto.kind, id: selectedPhoto.id }, turnBox(selectedPhoto, change => photoPatch(selectedPhoto, change)))}
                  onResize={event => startDrag(event, { kind: selectedPhoto.kind, id: selectedPhoto.id }, resizeBox(selectedPhoto, kindName(selectedPhoto) === "Sticker" ? 20 : 70, 700, change => photoPatch(selectedPhoto, change)))}
                />
              </div>
            )}

            {page.texts.map(text => {
              const target = { kind: "text" as const, id: text.id };
              return <TextItem
                key={text.id} item={text} selected={isSelected("text", text.id)} editing={editing === text.id}
                onSelect={() => setSelection(target)} onEdit={() => setEditing(text.id)} onDone={value => finishText(text, value)}
                onDrag={(event, move) => startDrag(event, target, move)}
              />;
            })}

            {page.stops.map(stop => {
              const target = { kind: "stop" as const, id: stop.id };
              const selected = isSelected("stop", stop.id);
              return (
                <div
                  key={stop.id} data-stop={stop.id} role="button" tabIndex={0} aria-label={`${stop.time} ${stop.title}`}
                  onPointerDown={event => startDrag(event, target, (dx, dy) => stopPatch(stop, stop.x + dx, stop.y + dy))} onFocus={() => setSelection(target)}
                  className="absolute h-0 w-0 cursor-grab outline-none active:cursor-grabbing"
                  style={{ left: stop.x, top: stop.y, zIndex: selected ? 951 : 950, touchAction: selected ? "none" : "auto" }}
                >
                  <span className={`absolute -left-3 -top-3 h-6 w-6 rounded-full border-[3px] border-[#fbf7ee] bg-[#b5533c] shadow ${selected ? "ring-2 ring-stone-900" : ""}`} />
                  <div className="absolute rounded-lg px-1.5 py-0.5" style={{ width: LABEL_W, textShadow: OUTLINE, ...labelStyle(stop) }}>
                    {stop.time && <span className="block text-[10px] leading-[1.3] font-bold tracking-wider text-[#6f8558]">{stop.time}</span>}
                    <span className="line-clamp-3 text-[16px] leading-[1.25] text-stone-800" style={LETTERING}>{stop.title}</span>
                    {stop.note && <span className="mt-1 line-clamp-2 text-[12px] leading-[1.4] text-stone-500" style={LETTERING}>{stop.note}</span>}
                  </div>
                </div>
              );
            })}

            {page.stops.length === 0 && page.photos.length === 0 && page.texts.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center text-stone-500">
                <p className="text-2xl" style={LETTERING}>Nothing here yet</p>
                <p className="mt-2 text-sm">Add activities to this day in the Itinerary tab, or add your own text, stickers and images.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function imageRatio(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image.naturalWidth ? image.naturalHeight / image.naturalWidth : 1); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Not a readable image")); };
    image.src = url;
  });
}
