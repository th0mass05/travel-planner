import { useEffect, useRef } from "react";
import Modal from "../shared/Modal";

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

// Asks before something that can't be undone. Escape or a click outside cancels.
// It sits above every other dialog, since it is often asked from inside one.
export default function ConfirmDialog({ title, message, confirmLabel, onConfirm, onClose }: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);

  return (
    <Modal onClose={onClose} closeOnBackdrop className="z-[400]" labelledBy="confirm-title" describedBy="confirm-message">
      <div className="w-full max-w-md rounded-2xl bg-white text-stone-900 shadow-2xl">
        <div className="p-6 sm:p-8">
          <h3 id="confirm-title" className="font-serif text-2xl">{title}</h3>
          <p id="confirm-message" className="mt-3 leading-relaxed text-stone-600">{message}</p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={() => { onConfirm(); onClose(); }} className="flex-1 rounded-lg bg-stone-900 px-6 py-3 font-bold text-white shadow-lg transition-colors hover:bg-stone-800">{confirmLabel}</button>
            <button ref={cancel} type="button" onClick={onClose} className="rounded-lg border border-stone-200 px-6 py-3 font-bold text-stone-600 transition-colors hover:bg-stone-50">Cancel</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
