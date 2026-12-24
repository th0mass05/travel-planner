"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

// The frame every dialog sits in: a dimmed backdrop and the dialog's own panel (the child).
// It animates in and out, closes on Escape, keeps Tab inside, stops the page behind from scrolling,
// and hands focus back to whatever opened it.
//
// It stays an ordinary overlay rather than the browser's <dialog>, because Google's place suggestions
// attach to the page body and would be hidden behind a <dialog>.

type Props = {
  children: ReactNode;
  onClose?: () => void; // Escape (and the backdrop, if closeOnBackdrop) call this; leave it out to handle them yourself
  closeOnBackdrop?: boolean;
  className?: string; // Usually just the layer, e.g. "z-50"
  backdropClassName?: string;
  labelledBy?: string; // The id of the dialog's title
  describedBy?: string; // The id of the text that explains it
};

const stack: HTMLElement[] = []; // Open dialogs, newest last: only the top one answers the keyboard
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const LEAVE_MS = 200; // A little longer than the closing animation, in case it never reports finishing

// Google's place suggestions are open: Escape should close those, not the whole form
const suggestionsOpen = () =>
  [...document.querySelectorAll<HTMLElement>(".pac-container")].some(list => list.offsetParent !== null && list.childElementCount > 0);

function keepTabInside(event: KeyboardEvent, element: HTMLElement) {
  const controls = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(control => control.offsetParent !== null);
  if (!controls.length) { event.preventDefault(); return; }
  const first = controls[0], last = controls[controls.length - 1];
  const inside = element.contains(document.activeElement);
  if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus(); }
}

// A still copy of the dialog as it looked when it closed, so it can fade away after React has removed the real one
function snapshot(element: HTMLElement) {
  const copy = element.cloneNode(true) as HTMLElement;
  const from = [element, ...element.querySelectorAll<HTMLElement>("*")];
  const to = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
  const scrolled: [HTMLElement, number][] = [];
  from.forEach((original, i) => {
    const twin = to[i];
    if (original instanceof HTMLInputElement || original instanceof HTMLTextAreaElement || original instanceof HTMLSelectElement) {
      (twin as HTMLInputElement).value = original.value;
    }
    if (original.scrollTop) scrolled.push([twin, original.scrollTop]);
    // The copy must never be mistaken for the real form: no ids, names or labels pointing at them
    twin.removeAttribute("id");
    twin.removeAttribute("name");
    twin.removeAttribute("for");
  });
  copy.classList.add("is-leaving");
  copy.setAttribute("inert", "");
  copy.setAttribute("aria-hidden", "true");
  return { copy, scrolled, parent: element.parentElement };
}

function playLeaving({ copy, scrolled, parent }: ReturnType<typeof snapshot>) {
  // Back where it was, so it keeps the page's fonts and colours; the page itself if that has gone too
  (parent?.isConnected ? parent : document.body).appendChild(copy);
  for (const [element, top] of scrolled) element.scrollTop = top;
  const remove = () => copy.remove();
  copy.addEventListener("animationend", event => { if (event.target === copy.lastElementChild) remove(); });
  setTimeout(remove, LEAVE_MS);
}

export default function Modal({ children, onClose, closeOnBackdrop, className = "z-50", backdropClassName = "bg-stone-900/40 backdrop-blur-sm", labelledBy, describedBy }: Props) {
  const overlay = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  // Whatever had focus when the dialog first rendered: usually the button that opened it
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));

  useLayoutEffect(() => {
    const element = overlay.current;
    if (!element) return;
    stack.push(element);
    document.documentElement.classList.add("modal-open");
    if (!element.contains(document.activeElement)) element.focus({ preventScroll: true });

    const onKey = (event: KeyboardEvent) => {
      if (stack[stack.length - 1] !== element || event.defaultPrevented) return;
      if (event.key === "Escape" && close.current && !suggestionsOpen()) { event.preventDefault(); close.current(); }
      if (event.key === "Tab") keepTabInside(event, element);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(element), 1);
      if (!stack.length) document.documentElement.classList.remove("modal-open");
      const still = snapshot(element);
      // React removes the dialog straight after this. While developing, React also runs this when it is only
      // testing the effect, and then the dialog stays: only a dialog that has really gone plays its exit.
      queueMicrotask(() => {
        if (element.isConnected) return;
        playLeaving(still);
        const focused = document.activeElement;
        if (opener?.isConnected && (!focused || focused === document.body)) opener.focus({ preventScroll: true });
      });
    };
  }, [opener]);

  return (
    <div
      ref={overlay} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} tabIndex={-1}
      className={`modal fixed inset-0 flex items-center justify-center p-4 outline-none ${className}`}
      onClick={closeOnBackdrop ? event => { if (event.target === event.currentTarget || event.target === backdrop.current) close.current?.(); } : undefined}
    >
      <div ref={backdrop} aria-hidden className={`modal-backdrop absolute inset-0 ${backdropClassName}`} />
      {children}
    </div>
  );
}
