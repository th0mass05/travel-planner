"use client";
import { useEffect, useState } from "react";
import { CheckCircleIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import ConfirmDialog from "../dialogs/ConfirmDialog";
import MotionList from "./MotionList";

// Styled stand-ins for the browser's own alert() and confirm() boxes, usable from anywhere:
//   notify("Saved")            a short message in the corner that goes away on its own
//   await askToConfirm({...})  a confirm box; true if the person agreed

type Tone = "done" | "problem";
type Notice = { id: number; message: string; tone: Tone };
type Question = { title: string; message: string; confirmLabel: string };
type Asking = Question & { answer: (agreed: boolean) => void };

let showNotice: ((notice: Omit<Notice, "id">) => void) | null = null;
let showQuestion: ((asking: Asking) => void) | null = null;

export function notify(message: string, tone: Tone = "done") {
  if (showNotice) showNotice({ message, tone });
  else console.info(message); // Nothing on the page to show it yet
}

// For a message that should still be seen when the page is about to reload
const AFTER_RELOAD = "notice-after-reload";
export function notifyAfterReload(message: string) {
  try { sessionStorage.setItem(AFTER_RELOAD, message); } catch { notify(message); }
}

export function askToConfirm(question: Question): Promise<boolean> {
  return new Promise(answer => {
    if (showQuestion) showQuestion({ ...question, answer });
    else answer(window.confirm(`${question.title}\n\n${question.message}`));
  });
}

const STAY_MS = 4000;
const PROBLEM_STAY_MS = 7000; // Longer, so there is time to read what went wrong

export default function NoticeHost() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [asking, setAsking] = useState<Asking | null>(null);

  useEffect(() => {
    let next = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    showNotice = notice => {
      const id = next++;
      setNotices(current => [...current.slice(-2), { ...notice, id }]);
      const timer = setTimeout(() => { timers.delete(timer); setNotices(current => current.filter(entry => entry.id !== id)); }, notice.tone === "problem" ? PROBLEM_STAY_MS : STAY_MS);
      timers.add(timer);
    };
    showQuestion = setAsking;
    try {
      const waiting = sessionStorage.getItem(AFTER_RELOAD);
      sessionStorage.removeItem(AFTER_RELOAD);
      if (waiting) showNotice({ message: waiting, tone: "done" });
    } catch {} // Storage can be turned off
    return () => { showNotice = null; showQuestion = null; timers.forEach(clearTimeout); };
  }, []);

  const close = (id: number) => setNotices(current => current.filter(entry => entry.id !== id));

  return (
    <>
      {/* When one goes, it fades where it was and the others slide into its place */}
      <MotionList aria-live="polite" watch={notices.map(notice => notice.id).join()} fadeNew={false} style={{ position: "fixed" }} className="pointer-events-none inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
        {notices.map(notice => {
          const Icon = notice.tone === "problem" ? WarningCircleIcon : CheckCircleIcon;
          return (
            <div key={notice.id} data-motion-key={notice.id} role={notice.tone === "problem" ? "alert" : "status"} className="notice-enter pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl bg-stone-900 px-4 py-3 text-sm text-white shadow-xl">
              <Icon size={18} weight="fill" className={`mt-px shrink-0 ${notice.tone === "problem" ? "text-rose-300" : "text-emerald-300"}`} />
              <p className="flex-1 leading-snug">{notice.message}</p>
              <button type="button" onClick={() => close(notice.id)} aria-label="Dismiss" className="-m-1 shrink-0 rounded p-1 text-stone-400 transition-colors hover:text-white">
                <XIcon size={14} />
              </button>
            </div>
          );
        })}
      </MotionList>
      {asking && (
        <ConfirmDialog
          title={asking.title} message={asking.message} confirmLabel={asking.confirmLabel}
          onConfirm={() => { asking.answer(true); setAsking(null); }}
          onClose={() => { asking.answer(false); setAsking(null); }}
        />
      )}
    </>
  );
}
