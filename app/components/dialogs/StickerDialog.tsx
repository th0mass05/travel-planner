import { useEffect, useRef, useState } from "react";
import { CircleNotchIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { searchStickers, startingStickers, type Sticker } from "../../helpers/stickers";

type Props = { onPick: (sticker: Sticker) => void; onClose: () => void };

export default function StickerDialog({ onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<{ key: string; stickers: Sticker[] | null } | null>(null); // null stickers: the search failed
  const term = query.trim();
  const key = `${term}|${attempt}`;
  const loading = found?.key !== key;

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // On phones this would open the keyboard over the stickers
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const timer = setTimeout(async () => {
      let stickers: Sticker[] | null = null;
      try { stickers = await (term ? searchStickers(term, signal) : startingStickers(signal)); } catch (issue) {
        if (!controller.signal.aborted) console.warn("Sticker search failed", issue);
      }
      if (!controller.signal.aborted) setFound({ key, stickers });
    }, term ? 300 : 0); // Wait for a pause in typing
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, key]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="sticker-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="mx-auto mb-0 mt-auto h-[75dvh] max-h-none w-full max-w-none overflow-hidden rounded-t-2xl bg-white text-stone-900 shadow-2xl animate-in slide-in-from-bottom-4 duration-200 backdrop:bg-stone-900/40 backdrop:backdrop-blur-sm sm:m-auto sm:h-[min(40rem,85dvh)] sm:max-w-xl sm:rounded-2xl"
    >
      <div className="flex h-full flex-col">
        <div className="space-y-4 border-b border-stone-200 p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 id="sticker-title" className="font-serif text-2xl">Add a sticker</h3>
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-2 text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900"><XIcon size={18} weight="bold" /></button>
          </div>
          <div className="relative">
            <MagnifyingGlassIcon size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              ref={input} type="search" aria-label="Search stickers" placeholder="Try ramen, castle or sunset" value={query} maxLength={60} autoComplete="off"
              onChange={event => setQuery(event.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pl-10 pr-10 outline-none focus:border-stone-900 [&::-webkit-search-cancel-button]:hidden"
            />
            {loading && <CircleNotchIcon size={18} className="absolute right-3.5 top-1/2 -mt-[9px] animate-spin text-stone-400" />}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5" aria-busy={loading}>
          {found?.stickers?.length ? (
            <div className={`grid grid-cols-4 gap-2 transition-opacity sm:grid-cols-6 ${loading ? "opacity-40" : ""}`}>
              {found.stickers.map(sticker => (
                <button
                  key={sticker.id} type="button" data-sticker={sticker.id} aria-label={sticker.name} title={sticker.name} disabled={loading} onClick={() => onPick(sticker)}
                  className="flex aspect-square items-center justify-center rounded-xl border border-transparent p-3 transition-colors hover:border-stone-200 hover:bg-stone-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sticker.url} alt="" draggable={false} className="h-full max-h-12 w-full object-contain" />
                </button>
              ))}
            </div>
          ) : (
            <div role="status" className="py-16 text-center text-stone-500">
              {loading ? "Finding stickers..." : found?.stickers ? "No stickers found. Try a simpler word, like \"boat\" or \"food\"." : <>
                <p>Stickers could not be loaded. Please check your connection.</p>
                <button type="button" onClick={() => setAttempt(attempt + 1)} className="mt-4 rounded-lg border border-stone-200 px-5 py-2.5 font-bold text-stone-600 transition-colors hover:bg-stone-50">Try again</button>
              </>}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
