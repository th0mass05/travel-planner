import { useEffect, useRef } from "react";

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

// The browser's own dialog element handles Escape, and keeps the keyboard inside while it is open
export default function ConfirmDialog({ title, message, confirmLabel, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    cancel.current?.focus();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white text-stone-900 shadow-2xl animate-in zoom-in-95 duration-200 backdrop:bg-stone-900/40 backdrop:backdrop-blur-sm"
    >
      <div className="p-6 sm:p-8">
        <h3 id="confirm-title" className="font-serif text-2xl">{title}</h3>
        <p id="confirm-message" className="mt-3 leading-relaxed text-stone-600">{message}</p>
        <div className="mt-8 flex gap-3">
          <button type="button" onClick={() => { onConfirm(); onClose(); }} className="flex-1 rounded-lg bg-stone-900 px-6 py-3 font-bold text-white shadow-lg transition-colors hover:bg-stone-800">{confirmLabel}</button>
          <button ref={cancel} type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-6 py-3 font-bold text-stone-600 transition-colors hover:bg-stone-50">Cancel</button>
        </div>
      </div>
    </dialog>
  );
}
